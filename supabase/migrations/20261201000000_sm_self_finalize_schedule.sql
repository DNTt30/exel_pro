-- SM tự chốt lịch tuần (bỏ bước "Gửi duyệt" → OFC/AM duyệt).
-- Quyết định người dùng 01/12/2026: đơn vị không dùng OFC duyệt lịch; SM bấm "Chốt lịch" là lịch có hiệu lực
-- và nhân viên nhận thông báo. Muốn sửa lịch đã chốt: "Mở lại để sửa" (bắt buộc lý do, lưu nhật ký) → về Nháp.
--
-- Chuyển trạng thái hợp lệ (người có quyền quản lý cửa hàng: SM/AM/Admin qua can_manage_store):
--   draft | rejected | pending  → approved   (Chốt lịch; pending là dữ liệu cũ còn kẹt)
--   approved                   → draft      (Mở lại để sửa, review_note bắt buộc)
--   pending                    → draft      (rút lại bản gửi cũ)
--   rejected                   → draft
--   draft | rejected           → pending    (giữ tương thích, UI không còn dùng)
--   pending | approved         → rejected   (chỉ AM/Admin, giữ tương thích)
BEGIN;

-- SM cần quyền 'schedule.review' để guard_operational_write cho phép ghi status 'approved'.
-- Quyền 'rejected' vẫn bị weeks_guard giới hạn cho AM/Admin.
INSERT INTO public.role_permission_keys VALUES ('sm','schedule.review') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.weeks_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('week:'||NEW.store_id||':'||NEW.week_date,0));
  -- ON CONFLICT chạy trigger INSERT trước UPDATE: kiểm tra chuyển trạng thái ở nhánh UPDATE.
  IF TG_OP='INSERT' THEN
    PERFORM 1 FROM public.schedule_weeks WHERE store_id=NEW.store_id AND week_date=NEW.week_date FOR UPDATE;
    IF FOUND THEN RETURN NEW; END IF;
  END IF;
  IF NOT public.can_manage_store(NEW.store_id) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
  IF TG_OP='UPDATE' AND (NEW.store_id IS DISTINCT FROM OLD.store_id OR NEW.week_date IS DISTINCT FROM OLD.week_date) THEN
    RAISE EXCEPTION 'WEEK_ID_IMMUTABLE';
  END IF;
  IF TG_OP='UPDATE' AND NEW.status=OLD.status THEN RETURN NEW; END IF;
  IF NEW.status='rejected' AND NOT (public.is_admin() OR public.has_role('AREA_MANAGER')) THEN
    RAISE EXCEPTION 'PERMISSION_DENIED: Only AM/admin can reject';
  END IF;
  IF TG_OP='INSERT' THEN
    IF NEW.status NOT IN ('draft','pending','approved') THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  ELSIF NOT (
    (OLD.status IN ('draft','rejected','pending') AND NEW.status='approved') OR
    (OLD.status IN ('approved','pending','rejected') AND NEW.status='draft') OR
    (OLD.status IN ('draft','rejected') AND NEW.status='pending') OR
    (OLD.status IN ('pending','approved') AND NEW.status='rejected')
  ) THEN RAISE EXCEPTION 'INVALID_TRANSITION: % -> %', OLD.status, NEW.status; END IF;
  -- Mở lại lịch đã chốt phải có lý do để nhân viên/quản lý biết vì sao lịch thay đổi.
  IF TG_OP='UPDATE' AND OLD.status='approved' AND NEW.status='draft'
     AND length(btrim(coalesce(NEW.review_note,'')))<3 THEN
    RAISE EXCEPTION 'REOPEN_REASON_REQUIRED';
  END IF;
  IF NEW.status='pending' THEN NEW.submitted_by:=public.current_emp_id(); NEW.submitted_at:=now(); END IF;
  IF NEW.status IN ('approved','rejected') OR (TG_OP='UPDATE' AND OLD.status='approved') THEN
    NEW.reviewed_by:=public.current_emp_id(); NEW.reviewed_at:=now();
  END IF;
  RETURN NEW;
END;
$$;

-- Thông báo nhân viên: "đã chốt" khi chốt; "đang được chỉnh sửa" khi SM mở lại lịch đã chốt.
CREATE OR REPLACE FUNCTION public.notify_schedule_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF TG_TABLE_NAME='schedules' THEN
  IF TG_OP='UPDATE' AND NEW.shifts IS NOT DISTINCT FROM OLD.shifts THEN RETURN NULL; END IF;
  IF NEW.emp_id IS DISTINCT FROM public.current_emp_id() THEN
   INSERT INTO employee_notifications(emp_id,week_date,kind,title,message)
   VALUES(NEW.emp_id,NEW.week_date,'schedule_changed','Lịch làm việc đã thay đổi','Lịch tuần '||NEW.week_date||' vừa được cập nhật. Mở lịch để xem chi tiết.')
   ON CONFLICT(emp_id,week_date,kind) DO UPDATE SET updated_at=clock_timestamp(),message=excluded.message;
  END IF;
 ELSIF NEW.status='approved' AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
  INSERT INTO employee_notifications(emp_id,week_date,kind,title,message)
  SELECT e.id,NEW.week_date,'schedule_approved','Lịch tuần đã chốt','Lịch tuần '||NEW.week_date||' tại '||NEW.store_id||' đã được chốt. Mở lịch để xem ca của bạn.'
  FROM employees e WHERE e.is_active AND EXISTS (
   SELECT 1 FROM unnest(string_to_array(e.dept,',')) d WHERE btrim(d)=NEW.store_id
  )
  ON CONFLICT(emp_id,week_date,kind) DO UPDATE SET updated_at=clock_timestamp(),title=excluded.title,message=excluded.message;
 ELSIF TG_OP='UPDATE' AND OLD.status='approved' AND NEW.status='draft' THEN
  INSERT INTO employee_notifications(emp_id,week_date,kind,title,message)
  SELECT e.id,NEW.week_date,'schedule_changed','Lịch tuần đang được chỉnh sửa','Lịch tuần '||NEW.week_date||' tại '||NEW.store_id||' đã được mở lại để sửa. Lý do: '||coalesce(NEW.review_note,'')||'. Chờ quản lý chốt lại.'
  FROM employees e WHERE e.is_active AND EXISTS (
   SELECT 1 FROM unnest(string_to_array(e.dept,',')) d WHERE btrim(d)=NEW.store_id
  )
  ON CONFLICT(emp_id,week_date,kind) DO UPDATE SET updated_at=clock_timestamp(),title=excluded.title,message=excluded.message;
 END IF;
 RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_schedule_change() FROM PUBLIC,anon,authenticated;

COMMIT;
