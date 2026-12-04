-- Quy định chốt công & báo sai lương (03/12/2026). Admin chỉnh trong Cài đặt đơn vị; mọi người dùng đọc.
-- Chu kỳ công giữ cố định 26 → 25. Hạn chốt = close_day lúc close_time của tháng sau tháng kết thúc chu kỳ.
-- Sau hạn chốt: NV gửi "Báo sai lương" cho kỳ đã khóa trong salary_report_days ngày (nếu bật), không sửa bảng công đã chốt.
CREATE TABLE IF NOT EXISTS public.payroll_rules (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  close_day smallint NOT NULL DEFAULT 10 CHECK (close_day BETWEEN 1 AND 25),
  close_time text NOT NULL DEFAULT '17:30' CHECK (close_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  salary_report_enabled boolean NOT NULL DEFAULT true,
  salary_report_days smallint NOT NULL DEFAULT 30 CHECK (salary_report_days BETWEEN 1 AND 120),
  salary_report_note text NOT NULL DEFAULT 'SM xác nhận, C&B điều chỉnh (truy lĩnh) vào kỳ lương sau.' CHECK (char_length(salary_report_note) <= 300),
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
INSERT INTO public.payroll_rules (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.payroll_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payroll_rules FROM anon, authenticated;
GRANT SELECT ON public.payroll_rules TO authenticated;
DROP POLICY IF EXISTS payroll_rules_read ON public.payroll_rules;
CREATE POLICY payroll_rules_read ON public.payroll_rules FOR SELECT TO authenticated USING (true);

-- Lưu có kiểm tra phiên bản (tránh 2 người sửa đè nhau); chỉ Admin.
CREATE OR REPLACE FUNCTION public.save_payroll_rules(
  p_close_day integer, p_close_time text, p_salary_report_enabled boolean, p_salary_report_days integer,
  p_salary_report_note text, p_revision integer
) RETURNS public.payroll_rules LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.payroll_rules;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'PERMISSION_DENIED' USING ERRCODE = '42501'; END IF;
  UPDATE public.payroll_rules SET close_day = p_close_day, close_time = p_close_time,
    salary_report_enabled = p_salary_report_enabled, salary_report_days = p_salary_report_days,
    salary_report_note = coalesce(trim(p_salary_report_note), ''), revision = revision + 1,
    updated_at = now(), updated_by = public.current_emp_id()
  WHERE id = 1 AND revision = p_revision RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYROLL_RULES_CONFLICT'; END IF;
  RETURN r;
END;
$$;
REVOKE ALL ON FUNCTION public.save_payroll_rules(integer, text, boolean, integer, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_payroll_rules(integer, text, boolean, integer, text, integer) TO authenticated;
