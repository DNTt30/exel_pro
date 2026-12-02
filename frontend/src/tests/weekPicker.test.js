import { describe, expect, it } from 'vitest';
import { monthWeeks, weekLabel } from '../components/schedule/WeekPicker';

const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('WeekPicker', () => {
  it('lịch tháng 10/2026: các tuần bắt đầu thứ Hai, phủ đủ cả tháng', () => {
    const weeks = monthWeeks(2026, 9).map(key);
    expect(weeks[0]).toBe('2026-09-28'); // 01/10/2026 là thứ Năm
    expect(weeks.at(-1)).toBe('2026-10-26'); // tuần chứa 31/10
    expect(weeks).toHaveLength(5);
    expect(monthWeeks(2026, 9).every(d => d.getDay() === 1)).toBe(true);
  });
  it('tháng bắt đầu đúng thứ Hai không thêm tuần thừa ở đầu (06/2026)', () => {
    expect(key(monthWeeks(2026, 5)[0])).toBe('2026-06-01');
  });
  it('nhãn: Tuần này / Tuần sau / Tuần trước / khoảng ngày', () => {
    const today = new Date(2026, 9, 22);
    expect(weekLabel('2026-10-19', today)).toEqual({ tag: 'Tuần này', range: '19/10 – 25/10' });
    expect(weekLabel('2026-10-26', today).tag).toBe('Tuần sau');
    expect(weekLabel('2026-10-12', today).tag).toBe('Tuần trước');
    expect(weekLabel('2026-11-09', today)).toEqual({ tag: undefined, range: '09/11 – 15/11' });
  });
});
