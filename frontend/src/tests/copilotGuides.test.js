import { describe, it, expect } from 'vitest';
import { answerAppGuide, matchAppGuide, copilotRoleOf, guideTopics } from '../utils/copilotGuides';
import { routePersonalQuery, answerPersonalQuery } from '../utils/decisionRouting';

const now = new Date('2026-12-03T03:00:00Z'); // Thứ 5, 03/12/2026 (giờ VN)

describe('trợ lý: hướng dẫn dùng app tại máy', () => {
  it.each([
    ['Cách đăng ký ca?', 'register'], ['làm sao để bù công', 'compensation'], ['bù công', 'compensation'],
    ['quên chấm công thì làm thế nào', 'compensation'], ['nhập date ở đâu', 'shelf-date'], ['đổi mật khẩu', 'password'],
    ['cài app vào điện thoại kiểu gì cho nhanh vậy', null], ['Cách cài app', 'install'], ['góp ý app ở đâu', 'feedback'],
  ])('%s → %s', (q, id) => expect(matchAppGuide(q, 'staff')?.id ?? null).toBe(id));
  it('không chặn câu hỏi dữ liệu / nghiệp vụ', () => {
    expect(matchAppGuide('ai chưa bù công tuần này vậy', 'manager')).toBeNull();
    expect(matchAppGuide('Khi nào hủy sandwich & cơm nắm?', 'staff')).toBeNull();
    expect(matchAppGuide('Cách kiểm tra hạn sử dụng?', 'staff')).toBeNull();
    expect(matchAppGuide('kiểm date kệ mát thế nào', 'staff')).toBeNull();
    expect(matchAppGuide('Hôm nay tôi làm ca mấy giờ?', 'staff')).toBeNull();
  });
  it('hướng dẫn theo vai trò', () => {
    expect(answerAppGuide('cách giao kệ', 'staff')).toBeNull();
    expect(answerAppGuide('cách giao kệ', 'manager')).toContain('Vòng quay');
    expect(answerAppGuide('cách sửa định biên', 'manager')).toBeNull();
    expect(answerAppGuide('cách sửa định biên', 'admin')).toContain('Sửa định biên');
    expect(copilotRoleOf({ role: 'SM' }, true)).toBe('manager');
    expect(copilotRoleOf({ role: 'OFC' }, true)).toBe('admin');
    expect(copilotRoleOf({ role: 'NV' }, false)).toBe('staff');
    expect(guideTopics('staff')).not.toContain('Định biên');
  });
  it('mọi gợi ý "Cách …" khi AI lỗi đều trả lời được tại máy', () => {
    ['staff', 'manager', 'admin'].forEach(role => guideTopics(role).forEach(t => {
      expect(answerAppGuide(`Cách ${t.charAt(0).toLowerCase()}${t.slice(1)}`, role), `${role}: ${t}`).toBeTruthy();
    }));
  });
});

describe('trợ lý: hỏi lịch cá nhân nhiều cách', () => {
  it.each([
    ['Mai em có ca không?', { intent: 'FETCH_USER_SCHEDULE', date: '2026-12-04' }],
    ['hôm nay mình đi làm không', { intent: 'FETCH_USER_SCHEDULE', date: '2026-12-03' }],
    ['Thứ 7 tôi làm ca gì', { intent: 'FETCH_USER_SCHEDULE', date: '2026-12-05' }],
    ['chủ nhật tuần sau em làm ca mấy', { intent: 'FETCH_USER_SCHEDULE', date: '2026-12-13' }],
    ['ngày kia em nghỉ không', { intent: 'FETCH_USER_SCHEDULE', date: '2026-12-05' }],
    ['Lịch tuần này của tôi', { intent: 'FETCH_USER_WEEK', week: '2026-11-30' }],
    ['lịch tuần tới của em', { intent: 'FETCH_USER_WEEK', week: '2026-12-07' }],
    ['Tuần sau em làm bao nhiêu giờ?', { intent: 'FETCH_USER_HOURS', week: '2026-12-07' }],
  ])('%s', (q, expected) => expect(routePersonalQuery(q, now)).toMatchObject(expected));
  it.each(['lịch tuần tới', 'Thứ 5 Hùng làm ca gì?', 'mai em làm ca mấy, ai làm cùng?', 'tôi muốn đổi ca'])('không nhận: %s', q => expect(routePersonalQuery(q, now)).toBeNull());
  it('trả lời lịch cả tuần', () => {
    const text = answerPersonalQuery({ intent: 'FETCH_USER_WEEK', week: '2026-11-30' }, { user: { id: 'u1' }, schedule: { '2026-11-30': { u1: { T2: '6-14', T3: 'OFF' } } } });
    expect(text).toContain('T2 30/11');
    expect(text).toContain('nghỉ (OFF)');
    expect(text).toContain('chưa được xếp ca');
  });
});
