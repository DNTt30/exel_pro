-- Đánh giá & góp ý về app (03/12/2026). Mọi người dùng gửi; chỉ Admin/OFC (AREA_MANAGER) đọc tất cả, người gửi đọc của mình.
-- Không lưu thông tin cá nhân ngoài mã NV người gửi; nội dung tối đa 1000 ký tự.
CREATE TABLE IF NOT EXISTS public.app_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emp_id text NOT NULL DEFAULT public.current_emp_id(),
  store_id text NOT NULL DEFAULT '',
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags text[] NOT NULL DEFAULT '{}',
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 1000),
  page text NOT NULL DEFAULT '' CHECK (char_length(page) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_feedback FROM anon, authenticated;
GRANT SELECT, INSERT ON public.app_feedback TO authenticated;
DROP POLICY IF EXISTS app_feedback_insert ON public.app_feedback;
CREATE POLICY app_feedback_insert ON public.app_feedback FOR INSERT TO authenticated
  WITH CHECK (public.current_emp_id() IS NOT NULL AND emp_id = public.current_emp_id());
DROP POLICY IF EXISTS app_feedback_read ON public.app_feedback;
CREATE POLICY app_feedback_read ON public.app_feedback FOR SELECT TO authenticated
  USING (emp_id = public.current_emp_id() OR public.is_admin() OR public.has_role('AREA_MANAGER'));
CREATE INDEX IF NOT EXISTS app_feedback_created ON public.app_feedback (created_at DESC);
