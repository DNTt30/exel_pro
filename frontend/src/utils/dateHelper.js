// ==============================================================================
// GS25 DATE & PAYROLL CYCLE HELPERS (SSOT aligned with constants.js)
// ==============================================================================

import {
  WEEK_DAYS,
  DAY_FULL_NAMES,
  getPayrollCycleDates,
  getPayrollCycleFromWeek
} from '../data/constants';

// Re-export constants for backward compatibility
export { WEEK_DAYS, DAY_FULL_NAMES, getPayrollCycleDates, getPayrollCycleFromWeek };

const DAY_KEY_MAP = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/**
 * Phân tích chuỗi ngày (DD/MM/YYYY hoặc YYYY-MM-DD)
 * Trả về: dayKey, dayLabel, weekMonday (ngày T2 của tuần đó), formattedDate
 */
export function parseDateDetails(dateStr) {
  if (!dateStr) return { dayKey: 'T2', dayLabel: 'Thứ Hai', weekMonday: null, formattedDate: '-' };

  let d = null;
  const cleanStr = String(dateStr).trim();

  if (cleanStr.includes('/')) {
    const parts = cleanStr.split('/').map(Number);
    if (parts.length === 3) {
      const day = parts[0];
      const month = parts[1];
      const year = parts[2] < 100 ? 2000 + parts[2] : parts[2];
      d = new Date(year, month - 1, day);
    }
  } else if (cleanStr.includes('-')) {
    const parts = cleanStr.split('-').map(Number);
    if (parts.length === 3) {
      if (parts[0] > 1000) {
        d = new Date(parts[0], parts[1] - 1, parts[2]);
      } else {
        d = new Date(parts[2], parts[1] - 1, parts[0]);
      }
    }
  }

  if (!d || isNaN(d.getTime())) {
    return { dayKey: 'T2', dayLabel: 'Thứ Hai', weekMonday: null, formattedDate: cleanStr };
  }

  const dayOfWeek = d.getDay(); // 0 = CN, 1 = T2...
  const dayKey = DAY_KEY_MAP[dayOfWeek];
  const dayLabel = DAY_FULL_NAMES[dayKey] || dayKey;

  // Tính ngày Thứ Hai của tuần đó
  const diff = d.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
  const monday = new Date(d);
  monday.setDate(diff);
  const weekMonday = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
  const formattedDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

  return { dayKey, dayLabel, weekMonday, formattedDate, dateObj: d };
}

/**
 * Xác định hạn chót C&B (17:30 ngày 10 tháng kế tiếp sau tháng đóng chu kỳ 26->25)
 * của một ngày phát sinh công cụ thể.
 * Ví dụ:
 *   - 25/09/2026 thuộc chu kỳ 09/2026 (26/08-25/09) -> hạn chót 10/10/2026 17:30.
 *   - 26/09/2026 thuộc chu kỳ 10/2026 (26/09-25/10) -> hạn chót 10/11/2026 17:30.
 */
export function getFeedbackCycleDeadline(dateStr) {
  const parsed = parseDateDetails(dateStr);
  if (!parsed.dateObj) return null;
  const d = parsed.dateObj;
  let cycleYear = d.getFullYear();
  let cycleMonth0 = d.getMonth();
  if (d.getDate() >= 26) {
    cycleMonth0 += 1;
    if (cycleMonth0 > 11) {
      cycleMonth0 = 0;
      cycleYear += 1;
    }
  }
  return new Date(cycleYear, cycleMonth0 + 1, 10, 17, 30, 0, 0);
}

export function isFeedbackDateExpired(dateStr, now = new Date()) {
  const deadline = getFeedbackCycleDeadline(dateStr);
  if (!deadline) return false;
  return now.getTime() > deadline.getTime();
}

export function getFeedbackMinDate(now = new Date()) {
  let currYear = now.getFullYear();
  let currMonth0 = now.getMonth();
  if (now.getDate() >= 26) {
    currMonth0 += 1;
    if (currMonth0 > 11) {
      currMonth0 = 0;
      currYear += 1;
    }
  }
  const prevCycleDate = new Date(currYear, currMonth0 - 1, 1);
  const prevYear = prevCycleDate.getFullYear();
  const prevMonth0 = prevCycleDate.getMonth();
  const prevDeadline = new Date(prevYear, prevMonth0 + 1, 10, 17, 30, 0, 0);

  const openCycleStart = now.getTime() <= prevDeadline.getTime()
    ? new Date(prevYear, prevMonth0 - 1, 26)
    : new Date(currYear, currMonth0 - 1, 26);

  return `${openCycleStart.getFullYear()}-${String(openCycleStart.getMonth() + 1).padStart(2, '0')}-${String(openCycleStart.getDate()).padStart(2, '0')}`;
}
