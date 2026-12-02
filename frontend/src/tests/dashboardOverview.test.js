import { describe, it, expect } from 'vitest';
import { staffKind, staffOverview, coverageGrid, scheduleProgress } from '../utils/dashboardOverview';

const store = (id, weekday = { '6-14': 1, '14-22': 1, '22-6': 0 }) => ({ id, name: id, staffing: { weekday, weekend: weekday } });
const emp = (id, dept, type = 'STPT', role = type) => ({ id, name: `NV ${id}`, dept, type, role, isActive: true });

describe('dashboardOverview', () => {
  it('OFC là Admin: tách riêng, không cộng vào tổng nhân viên cửa hàng', () => {
    expect(staffKind({ role: 'OFC', type: 'STFT' })).toBe('ADMIN');
    expect(staffKind({ role: 'Cửa hàng trưởng', type: 'STFT' })).toBe('SM');
    const { totals } = staffOverview([emp('1', 'A', 'STFT', 'Cửa hàng trưởng'), emp('2', 'A', 'STFT'), emp('3', 'A'), emp('4', 'A', 'STFT', 'OFC')], [store('A')]);
    expect(totals).toEqual({ staff: 3, SM: 1, FT: 1, PT: 1, ADMIN: 1 });
  });

  it('cảnh báo cửa hàng chưa có SM, quá ít người; đếm người làm chung', () => {
    const list = [emp('1', 'A'), emp('2', 'A,B'), emp('3', 'B', 'STFT', 'SM'), { ...emp('9', 'A'), isActive: false }];
    const { stores, shared, warnings } = staffOverview(list, [store('A'), store('B')]);
    expect(stores.find(s => s.id === 'A').staff).toBe(2);
    expect(shared.map(e => e.id)).toEqual(['2']);
    expect(warnings.some(w => w.storeId === 'A' && w.text.includes('chưa có SM'))).toBe(true);
    expect(warnings.some(w => w.storeId === 'A' && w.text.includes('khó xếp'))).toBe(true);
  });

  it('lưới thiếu người chỉ tính ca đã xếp, tính cả người làm chung', () => {
    const week = { 1: { T2: '6-14', T3: { shift: '14-22', confirmed: false } }, 2: { T2: '14-22' } };
    const [a] = coverageGrid([emp('1', 'A'), emp('2', 'A,B')], week, [store('A')]);
    expect(a.cells.T2['6-14']).toMatchObject({ total: 1, required: 1, gap: 0 });
    expect(a.cells.T2['14-22'].gap).toBe(0);
    expect(a.cells.T3['14-22'].gap).toBe(-1); // ca chưa chốt không tính
    expect(a.short).toBe(12); // 6 ngày còn lại × 2 ca
  });

  it('tiến độ: số người có lịch và trạng thái chốt', () => {
    const rows = scheduleProgress([emp('1', 'A'), emp('2', 'A'), emp('3', 'A', 'STFT', 'OFC')], { 1: { T5: 'off' } }, [store('A')], { 'A::2026-11-30': { status: 'approved' } }, '2026-11-30');
    expect(rows[0]).toMatchObject({ staff: 2, withData: 1, pct: 50, status: 'approved' });
  });
});

describe('định biên & cảnh báo theo giờ', () => {
  it('6-10 + 10-14 phủ đủ khi cần 1 người; cửa hàng đã cài định biên không bị tự thêm ca đêm', async () => {
    const { hourlyCoverageGaps } = await import('../utils/hourlyCoverage');
    const { buildStaffingByDay } = await import('../data/constants');
    const emps = [{ id: 'a', dept: 'S' }, { id: 'b', dept: 'S' }, { id: 'c', dept: 'S' }];
    const wk = { a: { T2: '6-10' }, b: { T2: '10-14' }, c: { T2: '14-22' } };
    expect(hourlyCoverageGaps(emps, wk, 'S', buildStaffingByDay({ id: 'S', staffing: { weekday: { '6-14': 1, '14-22': 1 } } })).T2).toBeUndefined();
    // Cần 2 người cùng lúc: 2 ca nối nhau chỉ là 1 người mỗi giờ → còn thiếu 1.
    const gaps = hourlyCoverageGaps(emps, wk, 'S', buildStaffingByDay({ id: 'S', staffing: { weekday: { '6-14': 2, '14-22': 1 } } })).T2;
    expect(gaps.map(g => `${g.label} ${g.actual}/${g.required}`)).toEqual(['6h–14h 1/2']);
  });
});
