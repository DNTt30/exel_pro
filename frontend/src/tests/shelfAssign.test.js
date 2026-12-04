import { describe, it, expect } from 'vitest';
import { parseShelfNames, pickBalanced, randomAssign } from '../utils/shelfAssign';

describe('giao nhanh nhiều kệ', () => {
  it('tách danh sách kệ, bỏ dòng trống và trùng', () => {
    expect(parseShelfNames('Kệ mát trái\n\n kệ mát  trái ,Quầy bánh; Kệ A')).toEqual(['Kệ mát trái', 'Quầy bánh', 'Kệ A']);
  });

  it('chia ngẫu nhiên luôn đều (chênh nhau tối đa 1 kệ) và đủ mọi kệ', () => {
    const shelves = Array.from({ length: 11 }, (_, i) => `K${i}`);
    for (let seed = 1; seed < 30; seed += 1) {
      let x = seed;
      const rng = () => ((x = (x * 16807) % 2147483647) / 2147483647);
      const plan = randomAssign(shelves, ['a', 'b', 'c'], rng);
      expect(plan.map(r => r.name)).toEqual(shelves);
      const counts = ['a', 'b', 'c'].map(id => plan.filter(r => r.empId === id).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    }
  });

  it('vòng quay chỉ chọn trong số người đang ít kệ nhất', () => {
    expect(pickBalanced(['a', 'b', 'c'], { a: 2, b: 1, c: 2 }, () => 0.99)).toBe('b');
    expect(pickBalanced([], {})).toBeNull();
  });
});
