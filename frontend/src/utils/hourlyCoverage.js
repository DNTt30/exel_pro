import { WEEK_DAYS } from '../data/constants';
import { normalizeShift, parseShiftTimeRange } from './shiftHelper';

// Cảnh báo thiếu người THEO GIỜ (02/12/2026): người dùng cần biết giờ nào còn thiếu người,
// không phải "thiếu N ca". Mọi ca (kể cả 4h/6h/ca lệch/ca gãy) đều được tính theo giờ nó phủ;
// nhu cầu lấy từ định biên ca (6-14 ×2 nghĩa là 6h–14h cần 2 người, các mã cộng dồn theo giờ).

const ALIAS = { HC: '8-17' };
const rangesOf = code => String(code || '').split('/')
  .map(part => parseShiftTimeRange(ALIAS[part.trim().toUpperCase()] || part.trim()))
  .filter(Boolean);

export const deptIncludes = (dept, storeId) => String(dept || '').split(',').map(s => s.trim()).includes(storeId);

/** Nhãn giờ: 30 → "6h", 22 → "22h". */
export const hourLabel = h => `${((h % 24) + 24) % 24}h`;

/**
 * @param employees   danh sách nhân viên (gồm cả người chi viện)
 * @param weekSched   { [empId]: { T2: cell, ... } } của tuần đang xem
 * @param storeId     cửa hàng cần kiểm tra
 * @param matrixByDay { T2: { '6-14': 2, ... }, ... } định biên mỗi ngày
 * @returns { [day]: [{ start, end, required, actual, missing, label }] } — chỉ các khoảng giờ thiếu người,
 *          giờ tính tuyệt đối từ 0h của ngày đó (ca đêm 22-6 → 22..30). Chỉ đếm ca ĐÃ CHỐT/đã xếp.
 */
export function hourlyCoverageGaps(employees, weekSched, storeId, matrixByDay) {
  // Giờ làm của từng người tại cửa hàng này, tính theo giờ tuyệt đối trong tuần.
  const work = [];
  employees.forEach(emp => {
    if (emp.isActive === false) return;
    WEEK_DAYS.forEach((day, index) => {
      const cell = normalizeShift(weekSched?.[emp.id]?.[day]);
      if (!cell.shift || cell.shift === 'off' || cell.confirmed === false) return;
      const here = cell.covering_store ? cell.covering_store === storeId : deptIncludes(emp.dept, storeId);
      if (!here) return;
      rangesOf(cell.shift).forEach(r => work.push({ id: emp.id, start: r.start + index * 24, end: r.end + index * 24 }));
    });
  });

  const result = {};
  WEEK_DAYS.forEach((day, index) => {
    const demand = Object.entries(matrixByDay?.[day] || {}).flatMap(([code, n]) => (Number(n) > 0
      ? rangesOf(code).map(r => ({ code, start: r.start + index * 24, end: r.end + index * 24, n: Number(n) })) : []));
    if (!demand.length) return;
    const from = Math.min(...demand.map(d => d.start)), to = Math.max(...demand.map(d => d.end));
    const gaps = [];
    for (let h = from; h < to; h++) {
      const active = demand.filter(d => d.start <= h && d.end > h);
      const required = active.reduce((s, d) => s + d.n, 0);
      const key = active.map(d => d.code).join('|'); // không gộp qua ranh giới ca định biên (6-14 | 14-22)
      if (!required) continue;
      const actual = new Set(work.filter(w => w.start <= h && w.end > h).map(w => w.id)).size;
      if (actual >= required) continue;
      const last = gaps.at(-1);
      if (last && last.end === h && last.key === key && last.required === required && last.actual === actual) last.end = h + 1;
      else gaps.push({ key, start: h, end: h + 1, required, actual });
    }
    if (gaps.length) {
      result[day] = gaps.map(({ key: _k, ...g }) => ({ ...g, start: g.start - index * 24, end: g.end - index * 24 })).map(g => ({ ...g, missing: g.required - g.actual, label: `${hourLabel(g.start)}–${hourLabel(g.end)}` }));
    }
  });
  return result;
}
