import { describe, it, expect } from 'vitest';
import { hourlyCoverageGaps } from '../utils/hourlyCoverage';

const M = { '6-14': 2, '14-22': 2, '22-6': 1 };
const byDay = Object.fromEntries(['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => [d, M]));
const emps = [
  { id: 'a', dept: 'S1' }, { id: 'b', dept: 'S1' }, { id: 'c', dept: 'S1,S2' }, { id: 'd', dept: 'S2' },
];
const gapsT2 = sched => hourlyCoverageGaps(emps, sched, 'S1', byDay).T2;

describe('hourlyCoverageGaps — giờ nào còn thiếu người', () => {
  it('2 ca chính 1 người: báo đúng giờ thiếu và số người thiếu', () => {
    const g = gapsT2({ a: { T2: '6-14' }, b: { T2: '14-22' } });
    expect(g.map(x => [x.label, x.required, x.actual, x.missing])).toEqual([
      ['6h–14h', 2, 1, 1], ['14h–22h', 2, 1, 1], ['22h–6h', 1, 0, 1],
    ]);
  });

  it('ca ngắn/ca lệch được tính theo giờ phủ', () => {
    const g = gapsT2({ a: { T2: '6-14' }, b: { T2: '6-10' }, c: { T2: '10-18' } });
    // 6-14 đủ 2 người (b 6-10, c 10-14); 14-18 có c → thiếu 1; 18-22 không ai → thiếu 2
    expect(g.map(x => [x.label, x.actual, x.missing])).toEqual([
      ['14h–18h', 1, 1], ['18h–22h', 0, 2], ['22h–6h', 0, 1],
    ]);
  });

  it('nhân viên nhiều cửa hàng và người chi viện được đếm; ca đăng ký chưa chốt thì không', () => {
    const g = gapsT2({
      a: { T2: '6-14' }, c: { T2: '6-14' }, // c thuộc "S1,S2"
      b: { T2: { shift: '14-22', registered: true, confirmed: false } },
      d: { T2: { shift: '14-22', covering_store: 'S1' } }, // chi viện từ S2
    });
    expect(g.map(x => [x.label, x.actual])).toEqual([['14h–22h', 1], ['22h–6h', 0]]);
  });

  it('đủ người thì không có cảnh báo cho ngày đó', () => {
    const res = hourlyCoverageGaps(emps, { a: { T2: '6-14' }, c: { T2: '6-14' }, b: { T2: '14-22/22-6' }, d: { T2: { shift: '14-22', covering_store: 'S1' } } }, 'S1', byDay);
    expect(res.T2).toBeUndefined();
  });

  it('HC được hiểu là 8-17', () => {
    const g = gapsT2({ a: { T2: 'HC' } });
    expect(g[0]).toMatchObject({ label: '6h–8h', actual: 0 });
    expect(g[1]).toMatchObject({ label: '8h–14h', actual: 1 });
    expect(g[2]).toMatchObject({ label: '14h–17h', actual: 1 });
  });
});
