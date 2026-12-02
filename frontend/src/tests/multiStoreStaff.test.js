import { describe, expect, it } from 'vitest';
import { generateAISchedule } from '../utils/aiSchedulerEngine';
import { deptIncludes, registrationCell } from '../utils/shiftHelper';
import { reviewScheduleDraft } from '../utils/scheduleDraft';

// 02/12/2026: NV làm chung 2 cửa hàng ("VN0497,VN0500") phải được gợi ý xếp lịch của cả 2 cửa hàng tính tới.
const opts = (existingSchedule, matrix) => ({ currentWeek: '2026-10-12', requiredMatrix: {}, requiredMatrixByDay: { T2: matrix }, existingSchedule, previousWeekSchedule: {}, nextWeekSchedule: {} });

describe('nhân viên làm chung nhiều cửa hàng', () => {
  it('deptIncludes đọc được danh sách cửa hàng có khoảng trắng', () => {
    expect(deptIncludes('VN0497, VN0500', 'VN0500')).toBe(true);
    expect(deptIncludes('VN0497', 'VN0500')).toBe(false);
    expect(deptIncludes('', 'VN0500')).toBe(false);
  });

  it('bộ xếp lịch của VN0500 tính cả NV làm chung, không bỏ sót', () => {
    const employees = [{ id: 'chung', name: 'Oanh', dept: 'VN0497,VN0500', type: 'STPT' }, { id: 'rieng', name: 'An', dept: 'VN0500', type: 'STPT' }];
    const source = { chung: { T2: registrationCell(['14-22']) }, rieng: { T2: registrationCell(['6-14']) } };
    const options = opts(source, { '6-14': 1, '14-22': 1 });
    const result = generateAISchedule(employees, 'VN0500', options);
    expect(result.schedule.chung.T2).toBe('14-22');
    expect(result.shortages).toHaveLength(0);
    const reviewed = reviewScheduleDraft(employees, 'VN0500', { ...result, sourceSchedule: source }, options);
    expect(Object.keys(reviewed.schedule)).toContain('chung');
  });
});
