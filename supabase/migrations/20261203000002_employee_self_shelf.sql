-- NV tự tạo bảng kiểm date cho CHÍNH MÌNH (03/12/2026).
-- Lý do (người dùng): SM bận, chỉ dặn miệng "kiểm date mấy mã này" → NV phải tự tạo bảng rồi ghi,
-- không chờ SM vào app giao. Trước đây chỉ SM/Admin tạo được kệ (RLS store_shelves = can_manage_store).
--
-- Giới hạn an toàn (qua RPC SECURITY DEFINER, không mở RLS insert cho NV):
--  * chỉ cửa hàng NV đang thuộc (my_member_stores), chỉ giao cho chính NV đó;
--  * tối đa 20 bảng tự tạo / NV / ngày (chống bấm nhầm hàng loạt);
--  * ghi created_by để SM thấy "NV tự tạo"; SM vẫn sửa/xóa như kệ thường.
-- Chạy được nhiều lần.

ALTER TABLE public.store_shelves ADD COLUMN IF NOT EXISTS created_by text;

CREATE OR REPLACE FUNCTION public.create_self_shelf(p_store_id text, p_name text, p_due_date date DEFAULT NULL)
RETURNS public.store_shelves
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me text := public.current_emp_id();
  clean_name text := left(btrim(coalesce(p_name, '')), 80);
  today_count int;
  new_code text;
  result public.store_shelves;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_store_id IS NULL OR p_store_id NOT IN (SELECT public.my_member_stores()) THEN
    RAISE EXCEPTION 'SELF_SHELF_WRONG_STORE';
  END IF;
  IF clean_name = '' THEN clean_name := 'Kiểm date ' || to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM'); END IF;

  SELECT count(*) INTO today_count FROM public.store_shelves
   WHERE created_by = me
     AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  IF today_count >= 20 THEN RAISE EXCEPTION 'SELF_SHELF_LIMIT'; END IF;

  new_code := 'NV-' || to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYMMDD-HH24MISS') || '-' || substr(md5(random()::text), 1, 4);

  INSERT INTO public.store_shelves (store_id, code, name, assignee_id, notify_days, due_date, created_by)
  VALUES (p_store_id, new_code, clean_name, me, 3,
          coalesce(p_due_date, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date), me)
  RETURNING * INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.create_self_shelf(text, text, date) FROM public;
GRANT EXECUTE ON FUNCTION public.create_self_shelf(text, text, date) TO authenticated;
