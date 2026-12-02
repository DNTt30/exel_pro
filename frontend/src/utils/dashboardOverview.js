import { WEEK_DAYS, getStaffingMatrix } from '../data/constants';
import { calculateStaffingGap, deptIncludes, normalizeShift } from './shiftHelper';
import { weekRecordKey } from './scheduleWeek';

// Số liệu cho các hình trực quan ở tab Tổng quan của Dashboard (02/12/2026).
// OFC chính là Admin: không phải nhân viên cửa hàng nên không cộng vào tổng nhân viên CH.

/** Phân loại 1 người: 'SM' | 'FT' | 'PT' | 'ADMIN'. Cùng quy tắc với biểu đồ tròn ở tab Báo cáo. */
export function staffKind(emp) {
  const type = String(emp?.type || '');
  const role = String(emp?.role || '');
  if (role.includes('SM') || role.includes('Cửa hàng trưởng') || type === 'SM') return 'SM';
  if (role.includes('OFC') || role.includes('khu vực') || type === 'OFC' || role === 'admin') return 'ADMIN';
  if (type === 'STPT' || type === 'PARTTIME' || role.includes('PT')) return 'PT';
  return 'FT';
}

const storeIdsOf = emp => String(emp?.dept || '').split(',').map(s => s.trim()).filter(Boolean);

/**
 * Tổng hợp nhân sự theo cửa hàng.
 * @returns {{ totals: {staff, SM, FT, PT, ADMIN}, stores: [{id, name, staff, SM, FT, PT}], shared: [emp], warnings: [{level, text}] }}
 */
export function staffOverview(employees = [], stores = []) {
  const active = employees.filter(e => e && e.isActive !== false);
  const totals = { staff: 0, SM: 0, FT: 0, PT: 0, ADMIN: 0 };
  active.forEach(emp => {
    const kind = staffKind(emp);
    totals[kind] += 1;
    if (kind !== 'ADMIN') totals.staff += 1;
  });
  const storeRows = stores.map(store => {
    const row = { id: store.id, name: store.name || store.id, staff: 0, SM: 0, FT: 0, PT: 0 };
    active.forEach(emp => {
      const kind = staffKind(emp);
      if (kind === 'ADMIN' || !deptIncludes(emp.dept, store.id)) return;
      row[kind] += 1;
      row.staff += 1;
    });
    // Ngày cần nhiều người nhất (theo định biên) để so với số nhân viên đang có.
    row.peakDemand = Math.max(0, ...WEEK_DAYS.map(day => Object.values(getStaffingMatrix(store, day)).reduce((s, n) => s + (Number(n) || 0), 0)));
    return row;
  });
  const shared = active.filter(emp => staffKind(emp) !== 'ADMIN' && storeIdsOf(emp).length > 1);

  const warnings = [];
  storeRows.forEach(row => {
    if (!row.staff) return;
    if (row.SM === 0) warnings.push({ level: 'danger', storeId: row.id, text: `${row.name} chưa có SM.` });
    if (row.SM > 1) warnings.push({ level: 'warn', storeId: row.id, text: `${row.name} có ${row.SM} SM.` });
    // Mỗi người cần ít nhất 1 ngày nghỉ/tuần: ít hơn ~1,2 lần nhu cầu ngày cao điểm là khó xếp đủ.
    if (row.peakDemand && row.staff < Math.ceil(row.peakDemand * 1.2)) {
      warnings.push({ level: 'danger', storeId: row.id, text: `${row.name} chỉ có ${row.staff} người, ngày đông nhất cần ${row.peakDemand} người/ngày: khó xếp đủ ngày nghỉ.` });
    }
    if (row.staff >= 4 && row.PT / row.staff > 0.7) warnings.push({ level: 'warn', storeId: row.id, text: `${row.name}: Part-time chiếm ${Math.round((row.PT / row.staff) * 100)}%.` });
  });
  return { totals, stores: storeRows, shared, warnings };
}

/**
 * Lưới thiếu người: mỗi cửa hàng × ngày × ca định biên.
 * @returns [{ id, name, shifts: [code], cells: { [day]: { [code]: { required, total, gap } } }, short }]
 */
export function coverageGrid(employees = [], weekSchedule = {}, stores = []) {
  const active = employees.filter(e => e && e.isActive !== false);
  return stores.map(store => {
    const cells = {};
    const shifts = new Set();
    let short = 0;
    WEEK_DAYS.forEach(day => {
      const matrix = Object.fromEntries(Object.entries(getStaffingMatrix(store, day)).filter(([, n]) => Number(n) > 0));
      Object.keys(matrix).forEach(code => shifts.add(code));
      const gap = calculateStaffingGap(active, weekSchedule, day, store.id, matrix);
      cells[day] = Object.fromEntries(Object.entries(gap).map(([code, g]) => [code, { required: g.required, total: g.total, gap: g.gap }]));
      Object.values(cells[day]).forEach(c => { if (c.gap < 0) short += -c.gap; });
    });
    return { id: store.id, name: store.name || store.id, shifts: [...shifts], cells, short };
  });
}

/**
 * Tiến độ lịch tuần của từng cửa hàng: bao nhiêu NV đã có dữ liệu (đăng ký/ca/OFF), lịch đã chốt chưa.
 * @returns [{ id, name, staff, withData, pct, status }]
 */
export function scheduleProgress(employees = [], weekSchedule = {}, stores = [], scheduleWeeks = {}, week = '') {
  const active = employees.filter(e => e && e.isActive !== false && staffKind(e) !== 'ADMIN');
  return stores.map(store => {
    const people = active.filter(emp => deptIncludes(emp.dept, store.id));
    const withData = people.filter(emp => WEEK_DAYS.some(day => normalizeShift(weekSchedule?.[emp.id]?.[day]).shift)).length;
    const status = scheduleWeeks?.[weekRecordKey(store.id, week)]?.status || 'draft';
    return { id: store.id, name: store.name || store.id, staff: people.length, withData, pct: people.length ? Math.round((withData / people.length) * 100) : 0, status };
  });
}
