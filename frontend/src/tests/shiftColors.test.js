import { describe, expect, it } from 'vitest';
import { shiftColors } from '../utils/shiftColors';

describe('màu ca dùng chung SM / NV', () => {
  it('ca chuẩn theo bảng màu, ca tự nhập theo giờ bắt đầu, OFF/trống không màu', () => {
    expect(shiftColors('6-14')).toEqual({ bg: '#047857', text: '#ffffff' });
    expect(shiftColors('14-22')).toEqual({ bg: '#2563eb', text: '#ffffff' });
    expect(shiftColors('22-6')).toEqual({ bg: '#be123c', text: '#ffffff' });
    expect(shiftColors('7-15').bg).toBe('#047857');
    expect(shiftColors('13-21').bg).toBe('#2563eb');
    expect(shiftColors('20-4').bg).toBe('#be123c');
    expect(shiftColors('off')).toBeNull();
    expect(shiftColors('')).toBeNull();
  });
});
