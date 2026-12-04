import { describe, it, expect } from 'vitest';
import { isValidActualShift, shiftHours } from '../components/employee/ActualShiftField';

describe('ca làm thực tế trong Bù công', () => {
  it('tính số giờ, kể cả ca qua đêm', () => {
    expect(shiftHours('6-14')).toBe(8);
    expect(shiftHours('22-6')).toBe(8);
    expect(shiftHours('8-16')).toBe(8);
  });
  it('chỉ nhận dạng "giờ vào-giờ ra"', () => {
    expect(isValidActualShift('8-16')).toBe(true);
    expect(isValidActualShift('8-')).toBe(false);
    expect(isValidActualShift('')).toBe(false);
    expect(isValidActualShift('abc')).toBe(false);
  });
});
