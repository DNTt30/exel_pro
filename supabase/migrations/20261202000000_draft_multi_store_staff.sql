-- 02/12/2026: nhân viên làm chung nhiều cửa hàng (dept = 'VN0497,VN0500') được đưa vào lịch nháp
-- của từng cửa hàng mình thuộc. Trước đây save_schedule_draft so khớp e.dept = p_store nên từ chối người này.
-- Chỉ đổi điều kiện phạm vi nhân viên; quyền và ghi lịch thật không đổi.
BEGIN;
DO $$ DECLARE body text;
  old_check constant text := 'e.dept = p_store AND coalesce(e.is_active,true)';
  new_check constant text := 'p_store = ANY (SELECT btrim(d) FROM unnest(string_to_array(e.dept, '','')) d) AND coalesce(e.is_active,true)';
BEGIN
  body := pg_get_functiondef('public.save_schedule_draft(text,date,jsonb,integer)'::regprocedure);
  IF position(new_check IN body) > 0 THEN RETURN; END IF; -- đã chạy rồi
  IF position(old_check IN body) = 0 THEN
    RAISE EXCEPTION 'Unexpected draft function; review employee scope change before applying';
  END IF;
  EXECUTE replace(body, old_check, new_check);
END $$;
COMMIT;
