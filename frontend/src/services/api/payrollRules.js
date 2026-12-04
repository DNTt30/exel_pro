import { db } from './client';
import { isAgentSandbox } from '../../lib/agentSandbox';
import { DEFAULT_PAYROLL_RULES, normalizePayrollRules, validatePayrollRules } from '../../utils/payrollRules';

// Quy định chốt công & báo sai lương (migration 20261203000001_payroll_rules.sql).
let sandboxRules = { ...DEFAULT_PAYROLL_RULES, revision: 1 };

export async function getPayrollRules() {
  if (isAgentSandbox) return { ...sandboxRules };
  const { data, error } = await db().from('payroll_rules').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error('Chưa tải được quy định chốt công. Kiểm tra kết nối và việc cập nhật database.', { cause: error });
  return normalizePayrollRules(data || {});
}

export async function savePayrollRules(rules) {
  const bad = validatePayrollRules(rules);
  if (bad) throw new Error(bad);
  if (isAgentSandbox) {
    if (rules.revision !== sandboxRules.revision) throw new Error('Quy định đã được thay đổi ở nơi khác. Tải lại trước khi lưu.');
    sandboxRules = { ...rules, revision: rules.revision + 1 };
    return { ...sandboxRules };
  }
  const { data, error } = await db().rpc('save_payroll_rules', {
    p_close_day: rules.closeDay, p_close_time: rules.closeTime, p_salary_report_enabled: rules.salaryReportEnabled,
    p_salary_report_days: rules.salaryReportDays, p_salary_report_note: rules.salaryReportNote, p_revision: rules.revision,
  });
  if (error) {
    if (error.message?.includes('PAYROLL_RULES_CONFLICT')) throw new Error('Quy định đã được thay đổi ở nơi khác. Tải lại trước khi lưu.');
    if (error.code === '42501') throw new Error('Chỉ Admin được thay đổi quy định chốt công.');
    throw new Error('Không lưu được quy định. Kiểm tra mạng và việc cập nhật database.', { cause: error });
  }
  return normalizePayrollRules(data || {});
}
