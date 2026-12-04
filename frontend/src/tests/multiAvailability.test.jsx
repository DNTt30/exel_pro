import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { generateAISchedule } from '../utils/aiSchedulerEngine';
import { normalizeShift, registrationCell } from '../utils/shiftHelper';
import { weekShiftsSchema } from '../schemas/operationalSchemas';
import AvailabilityPicker from '../components/employee/AvailabilityPicker';

// 02/12/2026: NV đăng ký rảnh nhiều ca trong 1 ngày, SM (hoặc bộ xếp lịch) chốt đúng 1 ca.
const emp = (id, extra = {}) => ({ id, name: id, dept: 'A', type: 'STPT', ...extra });
const opts = (existingSchedule, matrix) => ({ currentWeek: '2026-10-12', requiredMatrix: {}, requiredMatrixByDay: { T2: matrix }, existingSchedule, previousWeekSchedule: {}, nextWeekSchedule: {} });

describe('đăng ký rảnh nhiều ca', () => {
  it('registrationCell: 1 ca giữ dạng cũ, nhiều ca thêm options; normalizeShift đọc lại được', () => {
    expect(registrationCell(['6-14'])).toEqual({ shift: '6-14', confirmed: false, registered: true });
    const cell = registrationCell(['14-22', '6-14', '14-22']);
    expect(cell).toEqual({ shift: '14-22', options: ['14-22', '6-14'], confirmed: false, registered: true });
    expect(normalizeShift(cell).options).toEqual(['14-22', '6-14']);
    expect(normalizeShift('6-14').options).toEqual([]); // ca đã chốt không có lựa chọn
    expect(registrationCell([])).toBe('');
    expect(() => weekShiftsSchema.parse({ T2: cell })).not.toThrow();
    expect(() => weekShiftsSchema.parse({ T2: { ...cell, options: ['abc'] } })).toThrow();
  });

  it('bộ xếp lịch chốt đúng 1 ca trong các ca NV rảnh, theo chỗ đang thiếu', () => {
    const source = { a: { T2: registrationCell(['6-14', '14-22']) }, b: { T2: registrationCell(['6-14']) } };
    const result = generateAISchedule([emp('a'), emp('b')], 'A', opts(source, { '6-14': 1, '14-22': 1 }));
    expect(result.schedule.b.T2).toBe('6-14');
    expect(result.schedule.a.T2).toBe('14-22'); // a rảnh cả 2 ca → được xếp vào ca chiều đang thiếu
    expect(result.shortages).toHaveLength(0);
  });

  it('không bao giờ chốt 2 ca cùng ngày cho 1 người dù còn thiếu', () => {
    const source = { a: { T2: registrationCell(['6-14', '14-22', '22-6']) } };
    const result = generateAISchedule([emp('a')], 'A', opts(source, { '6-14': 1, '14-22': 1, '22-6': 1 }));
    expect(typeof result.schedule.a.T2).toBe('string');
    expect(['6-14', '14-22', '22-6']).toContain(result.schedule.a.T2);
    expect(result.shortages).toHaveLength(2);
  });

  it('AvailabilityPicker hiện ca đã chọn (cả ca tự nhập) và nút OFF', () => {
    const html = renderToStaticMarkup(<AvailabilityPicker value={registrationCell(['6-14', '8-16'])} onSave={() => {}} dayLabel="T2" />);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2); // Sáng + 8-16 trong "Ca khác"
    expect(html).toContain('Bỏ ca 8-16');
    expect(html).toContain('Nghỉ (OFF)');
    const off = renderToStaticMarkup(<AvailabilityPicker value="off" onSave={() => {}} dayLabel="T2" />);
    expect(off).toMatch(/aria-pressed="true"[^>]*>✓ Nghỉ/);
  });
});

it('ô trống / null vẫn có options rỗng (không làm hỏng ô lịch)', () => {
  for (const v of ['', null, undefined]) expect(normalizeShift(v).options).toEqual([]);
});
