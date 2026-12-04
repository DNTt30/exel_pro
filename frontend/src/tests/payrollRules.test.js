import { describe, it, expect } from 'vitest';
import { DEFAULT_PAYROLL_RULES as D, cycleOf, cycleCloseAt, isCycleClosed, compensationMinDate, salaryReportCycles, normalizePayrollRules, validatePayrollRules } from '../utils/payrollRules';
import { isFeedbackDateExpired, getFeedbackMinDate } from '../utils/dateHelper';

describe('quy định chốt công & báo sai lương', () => {
  it('kỳ công 26 → 25, hạn chốt mặc định 17:30 ngày 10 tháng sau', () => {
    expect(cycleOf('2026-12-03')).toMatchObject({ key: '2026-12', label: '12/2026', start: '2026-11-26', end: '2026-12-25' });
    expect(cycleOf('2026-12-26')).toMatchObject({ key: '2027-01', start: '2026-12-26', end: '2027-01-25' });
    expect(cycleCloseAt(cycleOf('2026-12-03'), D)).toEqual(new Date(2027, 0, 10, 17, 30));
  });
  it('mặc định giống quy tắc cũ', () => {
    const times = [new Date(2026, 9, 15), new Date(2026, 9, 10, 17, 29), new Date(2026, 9, 10, 17, 31), new Date(2026, 11, 27)];
    const dates = ['2026-09-25', '2026-09-26', '2026-08-30', '2026-10-01', '2026-11-26'];
    times.forEach(now => {
      expect(compensationMinDate(D, now)).toBe(getFeedbackMinDate(now));
      dates.forEach(d => expect(isCycleClosed(d, D, now)).toBe(isFeedbackDateExpired(d, now)));
    });
  });
  it('Admin đổi ngày/giờ chốt', () => {
    const rules = { ...D, closeDay: 5, closeTime: '12:00' };
    expect(isCycleClosed('2026-11-20', rules, new Date(2026, 11, 5, 11, 59))).toBe(false);
    expect(isCycleClosed('2026-11-20', rules, new Date(2026, 11, 5, 12, 1))).toBe(true);
  });
  it('kỳ được báo sai lương: đã chốt và còn trong số ngày cho phép', () => {
    const now = new Date(2026, 11, 3); // 03/12: kỳ 11 chưa chốt, kỳ 10 chốt 10/11
    expect(salaryReportCycles(D, now).map(c => c.label)).toEqual(['10/2026']);
    expect(salaryReportCycles({ ...D, salaryReportDays: 60 }, now).map(c => c.label)).toEqual(['10/2026', '09/2026']);
    expect(salaryReportCycles({ ...D, salaryReportDays: 20 }, now)).toEqual([]);
    expect(salaryReportCycles({ ...D, salaryReportEnabled: false }, now)).toEqual([]);
  });
  it('đọc dữ liệu DB và kiểm tra nhập', () => {
    expect(normalizePayrollRules({ close_day: 7, close_time: '09:00', salary_report_enabled: false, salary_report_days: 45, revision: 3 }))
      .toMatchObject({ closeDay: 7, closeTime: '09:00', salaryReportEnabled: false, salaryReportDays: 45, revision: 3 });
    expect(normalizePayrollRules({ close_day: 40, close_time: '25:00' })).toMatchObject({ closeDay: 10, closeTime: '17:30' });
    expect(validatePayrollRules({ ...D, closeDay: 0 })).toMatch(/1 đến 25/);
    expect(validatePayrollRules({ ...D, salaryReportDays: 500 })).toMatch(/1 đến 120/);
    expect(validatePayrollRules(D)).toBeNull();
  });
});
