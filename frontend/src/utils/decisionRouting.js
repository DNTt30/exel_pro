import { addDays, mondayOf, vietnamToday, scheduleTotals } from './aiDecisionEngine.js';
import { normalizeShift } from './shiftHelper.js';
import { WEEK_DAYS } from '../data/constants.js';

// Câu hỏi lịch cá nhân trả lời tại máy, không gọi AI (ổn định, nhanh). Nâng cấp 03/12/2026:
// nhận nhiều cách hỏi tự nhiên ("mai em có ca không", "thứ 5 tôi làm ca gì", "lịch tuần sau của em", "tuần sau em làm bao nhiêu giờ").
// Chỉ nhận khi MỌI từ đều thuộc bộ từ về lịch của chính mình → câu có tên người khác hoặc hỏi lẫn việc khác vẫn chuyển cho AI.
const SELF = new Set(['em', 'toi', 'minh']);
const ALLOWED = new Set([...SELF, 'hom', 'nay', 'ngay', 'mai', 'kia', 'mot', 'thu', 'hai', 'ba', 'tu', 'nam', 'sau', 'bay', 'chu', 'nhat', 'cn',
  '2', '3', '4', '5', '6', '7', 'tuan', 'toi', 'lam', 'di', 'co', 'ca', 'may', 'gio', 'gi', 'khong', 'ko', 'k', 'nghi', 'off', 'lich', 'cua',
  'bao', 'nhieu', 'tieng', 'xep', 'duoc', 'vay', 'nhi', 'a', 'the', 'la', 'nao', 'xem', 'cho', 'oi', 'shift', 'sang', 'chieu', 'dem']);
const THU = { 2: 0, hai: 0, 3: 1, ba: 1, 4: 2, tu: 2, 5: 3, nam: 3, 6: 4, sau: 4, 7: 5, bay: 5 };
const normalizeQ = query => String(query || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
  .replace(/(\d)/g, ' $1 ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

export function routePersonalQuery(query, now = new Date()) {
  const q = normalizeQ(query);
  const words = q.split(' ').filter(Boolean);
  if (!words.length || words.length > 14 || !words.some(w => SELF.has(w)) || !words.every(w => ALLOWED.has(w))) return null;
  // "toi" vừa là "tôi" vừa là "tới" (tuần tới): cần thêm 1 đại từ khác hoặc "toi" đứng ngoài cụm "tuan toi".
  if (!words.some((w, i) => SELF.has(w) && !(w === 'toi' && words[i - 1] === 'tuan'))) return null;
  const today = vietnamToday(now);
  const thisWeek = mondayOf(today);
  const nextWeek = / tuan (sau|toi)( |$)/.test(` ${q} `);
  const week = nextWeek ? addDays(thisWeek, 7) : thisWeek;
  const hours = /bao nhieu (tieng|gio)/.test(q);
  const work = /( |^)(ca|lam|di lam|nghi|off|lich)( |$)/.test(q);
  if (!work && !hours) return null;
  let date = null;
  if (/hom nay/.test(q)) date = today;
  else if (/ngay kia|( |^)mot( |$)/.test(q)) date = addDays(today, 2);
  else if (/( |^)mai( |$)/.test(q)) date = addDays(today, 1);
  else if (/chu nhat|( |^)cn( |$)/.test(q)) date = addDays(week, 6);
  else {
    const m = q.match(/( |^)thu (2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)( |$)/);
    if (m) date = addDays(week, THU[m[2]]);
  }
  if (hours && !date) return { intent: 'FETCH_USER_HOURS', week };
  if (date) return { intent: 'FETCH_USER_SCHEDULE', date, week: mondayOf(date) };
  if (/( |^)tuan( |$)/.test(q) || /( |^)lich( |$)/.test(q)) return { intent: 'FETCH_USER_WEEK', week };
  return null;
}

const shiftLabel = n => (n.shift === 'off' ? 'nghỉ (OFF)' : !n.shift ? 'chưa được xếp ca'
  : `${n.confirmed ? 'làm ca' : 'đăng ký ca, chưa xác nhận'} ${n.shift}${n.covering_store ? ` tại ${n.covering_store}` : ''}`);
const ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function answerPersonalQuery(route, { user, schedule }) {
  if (!user?.id || user.id === 'admin') return 'Tài khoản này chưa gắn với mã nhân viên để tra lịch cá nhân.';
  if (!Object.hasOwn(schedule, route.week)) return 'Chưa tải được lịch tuần cần tra. Vui lòng thử lại.';
  const days = schedule[route.week]?.[user.id] || {};
  if (route.intent === 'FETCH_USER_HOURS') {
    const total = scheduleTotals(days);
    return `Tuần ${route.week}, bạn được xếp **${total.hours} giờ** (${total.shifts} ca đã xác nhận). Đây là giờ lịch, chưa phải giờ chấm công.`;
  }
  if (route.intent === 'FETCH_USER_WEEK') {
    const total = scheduleTotals(days);
    const lines = WEEK_DAYS.map((d, i) => `- ${d} ${ddmm(addDays(route.week, i))}: ${shiftLabel(normalizeShift(days[d]))}`);
    return [`📅 Lịch của bạn tuần ${ddmm(route.week)}–${ddmm(addDays(route.week, 6))}:`, ...lines,
      `Tổng: **${total.hours} giờ** (${total.shifts} ca đã xác nhận). Xem chi tiết ở mục **Lịch ca**.`].join('\n');
  }
  const index = Math.round((Date.parse(route.date) - Date.parse(route.week)) / 86400000);
  return `Ngày ${route.date} (${WEEK_DAYS[index]}), bạn **${shiftLabel(normalizeShift(days[WEEK_DAYS[index]]))}**.`;
}

export function triageShelfItem(item, now = new Date()) {
  if ([item.expiryDate, item.expiryDate2].some(date => /^\d{4}-\d{2}-\d{2}$/.test(date || '') && date < vietnamToday(now))) return { action: 'DISCARD', priority: 100, hoursLeft: null, reason: 'Ngày hạn sử dụng đã qua; tách lô quá hạn và xác nhận xử lý' };
  const timestamps = [];
  let missingTime = false;
  for (const [date, time] of [[item.expiryDate, item.expiryTime], [item.expiryDate2, item.expiryTime2]]) {
    if (!date) continue;
    if (!time || !/^\d{2}:\d{2}(:\d{2})?$/.test(time)) { missingTime = true; continue; }
    const stamp = Date.parse(`${date}T${time}+07:00`);
    if (Number.isFinite(stamp)) timestamps.push(stamp); else missingTime = true;
  }
  const expiry = timestamps.length ? Math.min(...timestamps) : null;
  const hoursLeft = expiry === null ? null : (expiry - new Date(now).getTime()) / 3600000;
  if (hoursLeft !== null && hoursLeft <= 0) return { action: 'DISCARD', priority: 100, hoursLeft, reason: 'Đã hết hạn theo giờ ghi nhận; tách hàng và xác nhận xử lý' };
  if (missingTime || hoursLeft === null) return { action: 'MONITOR', priority: 70, hoursLeft: null, reason: 'Cần bổ sung giờ hết hạn của từng lô trước khi đề xuất' };
  if (new Set(timestamps).size > 1) return { action: 'MONITOR', priority: 65, hoursLeft, reason: 'Có nhiều lô HSD; cần kiểm tra số lượng riêng của lô gần hạn trước khi dự báo tồn' };
  const policy = item.triagePolicy || {};
  const velocity = Number(item.averageSalesPerHour), qty = Number(item.qty);
  const hasForecast = item.averageSalesPerHour !== '' && item.averageSalesPerHour != null && item.qty !== '' && item.qty != null && Number.isFinite(velocity) && velocity >= 0 && Number.isFinite(qty) && qty >= 0;
  const surplus = hasForecast && qty > velocity * hoursLeft;
  if (surplus && policy.canReturn === true && Number(policy.returnWindowHours) > 0 && hoursLeft <= Number(policy.returnWindowHours)) return { action: 'RETURN_SUPPLIER', priority: 85, hoursLeft, reason: 'Dự kiến dư hàng trong cửa sổ trả NCC đã nhập' };
  if (surplus && policy.canDiscount === true && Number(policy.discountWindowHours) > 0 && hoursLeft <= Number(policy.discountWindowHours)) return { action: 'DISCOUNT_NOW', priority: 80, hoursLeft, reason: 'Dự kiến không bán hết trước hạn; trong cửa sổ giảm giá đã nhập' };
  return { action: 'MONITOR', priority: Math.min(60, Math.round(60 / Math.max(1, hoursLeft))), hoursLeft, reason: hasForecast ? 'Theo dõi theo tốc độ bán và chính sách đã nhập' : 'Chưa có đủ số lượng/tốc độ bán để dự báo tồn' };
}
