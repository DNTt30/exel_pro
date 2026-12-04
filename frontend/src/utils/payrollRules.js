// Quy định chốt công & báo sai lương (03/12/2026) — Admin chỉnh trong Cài đặt đơn vị.
// Chu kỳ công cố định 26 tháng trước → 25 tháng này (gọi là "kỳ MM/YYYY" theo tháng kết thúc).
// Hạn chốt kỳ = ngày closeDay, giờ closeTime của tháng SAU tháng kết thúc kỳ.
// Bù công: chỉ gửi trước hạn chốt. Sau hạn chốt: "Báo sai lương" trong salaryReportDays ngày (nếu bật).

export const DEFAULT_PAYROLL_RULES = Object.freeze({
  closeDay: 10, closeTime: '17:30', salaryReportEnabled: true, salaryReportDays: 30,
  salaryReportNote: 'SM xác nhận, C&B điều chỉnh (truy lĩnh) vào kỳ lương sau.', revision: 0,
});

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function normalizePayrollRules(raw = {}) {
  const r = { ...DEFAULT_PAYROLL_RULES };
  const day = Number(raw.closeDay ?? raw.close_day);
  if (Number.isInteger(day) && day >= 1 && day <= 25) r.closeDay = day;
  const time = String(raw.closeTime ?? raw.close_time ?? '');
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) r.closeTime = time;
  const enabled = raw.salaryReportEnabled ?? raw.salary_report_enabled;
  if (typeof enabled === 'boolean') r.salaryReportEnabled = enabled;
  const days = Number(raw.salaryReportDays ?? raw.salary_report_days);
  if (Number.isInteger(days) && days >= 1 && days <= 120) r.salaryReportDays = days;
  const note = raw.salaryReportNote ?? raw.salary_report_note;
  if (typeof note === 'string') r.salaryReportNote = note.slice(0, 300);
  const rev = Number(raw.revision);
  if (Number.isInteger(rev) && rev >= 0) r.revision = rev;
  return r;
}

/** Lỗi nhập của Admin (null nếu hợp lệ). */
export function validatePayrollRules(r) {
  if (!Number.isInteger(r.closeDay) || r.closeDay < 1 || r.closeDay > 25) return 'Ngày chốt công phải từ 1 đến 25.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.closeTime)) return 'Giờ chốt công không hợp lệ (vd 17:30).';
  if (!Number.isInteger(r.salaryReportDays) || r.salaryReportDays < 1 || r.salaryReportDays > 120) return 'Số ngày cho phép báo sai lương phải từ 1 đến 120.';
  if (String(r.salaryReportNote || '').length > 300) return 'Ghi chú tối đa 300 ký tự.';
  return null;
}

/** Kỳ công chứa ngày dateStr (YYYY-MM-DD): { key: 'YYYY-MM', label: 'MM/YYYY', start, end } (start/end ISO). */
export function cycleOf(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  let y = Number(m[1]); let mo = Number(m[2]) - 1;
  if (Number(m[3]) >= 26) { mo += 1; if (mo > 11) { mo = 0; y += 1; } }
  return cycleByMonth(y, mo);
}
function cycleByMonth(y, mo0) {
  const end = new Date(y, mo0, 25);
  const start = new Date(y, mo0 - 1, 26);
  return { key: `${end.getFullYear()}-${pad(end.getMonth() + 1)}`, label: `${pad(end.getMonth() + 1)}/${end.getFullYear()}`, start: iso(start), end: iso(end) };
}

/** Hạn chốt công của kỳ (Date, giờ máy). */
export function cycleCloseAt(cycle, rules = DEFAULT_PAYROLL_RULES) {
  const [y, mo] = cycle.key.split('-').map(Number);
  const [h, mi] = rules.closeTime.split(':').map(Number);
  return new Date(y, mo, rules.closeDay, h, mi, 0, 0); // tháng mo (0-based) = tháng sau tháng kết thúc
}

export const isCycleClosed = (dateStr, rules = DEFAULT_PAYROLL_RULES, now = new Date()) => {
  const c = cycleOf(dateStr);
  return !!c && now.getTime() > cycleCloseAt(c, rules).getTime();
};

/** Ngày sớm nhất còn gửi bù công (đầu kỳ cũ nhất chưa chốt). */
export function compensationMinDate(rules = DEFAULT_PAYROLL_RULES, now = new Date()) {
  const current = cycleOf(iso(now));
  const [y, mo] = current.key.split('-').map(Number);
  const prev = cycleByMonth(y, mo - 2);
  return now.getTime() <= cycleCloseAt(prev, rules).getTime() ? prev.start : current.start;
}

/** Các kỳ đã chốt còn trong thời gian cho báo sai lương, mới nhất trước: [{ ...cycle, closeAt, reportUntil }]. */
export function salaryReportCycles(rules = DEFAULT_PAYROLL_RULES, now = new Date()) {
  if (!rules.salaryReportEnabled) return [];
  const current = cycleOf(iso(now));
  const [y, mo] = current.key.split('-').map(Number);
  const out = [];
  for (let back = 1; back <= 6; back++) {
    const c = cycleByMonth(y, mo - 1 - back);
    const closeAt = cycleCloseAt(c, rules);
    const reportUntil = new Date(closeAt.getTime() + rules.salaryReportDays * 86400000);
    if (now > closeAt && now <= reportUntil) out.push({ ...c, closeAt, reportUntil });
  }
  return out;
}

export const formatCloseAt = d => `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
