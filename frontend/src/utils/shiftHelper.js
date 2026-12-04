import { SHIFTS } from '../data/initialData.js';
import { SCHEDULE_RULES, DEFAULT_STAFFING_MATRIX, DECISION_RULES, WEEK_DAYS } from '../data/constants.js';

/**
 * Chuẩn hóa giá trị ca làm việc thành object thống nhất:
 * {
 *   shift: string, // '6-14', 'off', '14-22', ''
 *   covering_store: string | null // 'VN0485' hoặc null
 * }
 */
export function normalizeShift(val) {
  if (!val) return { shift: '', covering_store: null, confirmed: false, isConfirmed: false, registered: false, isRegistered: false, options: [] };
  
  let shiftStr = '';
  let covering_store = null;
  let confirmed = true;
  let isRegistered = false;
  
  if (typeof val === 'object') {
    shiftStr = val.shift || '';
    covering_store = val.covering_store || null;
    if (val.confirmed !== undefined) {
      confirmed = Boolean(val.confirmed);
    } else if (val.isConfirmed !== undefined) {
      confirmed = Boolean(val.isConfirmed);
    } else if (val.registered || val.isRegistered || val.status === 'registered') {
      confirmed = false;
    } else {
      confirmed = true;
    }
    isRegistered = Boolean(val.registered ?? val.isRegistered ?? !confirmed);
  } else if (typeof val === 'string') {
    shiftStr = val;
    if (shiftStr.includes('_')) {
      const parts = shiftStr.split('_');
      covering_store = parts.pop();
      shiftStr = parts.join('_');
    }
    if (shiftStr.endsWith(':reg') || shiftStr.endsWith(':draft') || shiftStr.startsWith('?')) {
      shiftStr = shiftStr.replace(/:reg$|:draft$/, '').replace(/^\?/, '');
      confirmed = false;
      isRegistered = true;
    }
  }

  // Chuẩn hóa viết tắt (Từ hình Excel thực tế)
  shiftStr = shiftStr.trim();
  if (shiftStr === '1') shiftStr = '6-14';
  if (shiftStr === '2') shiftStr = '14-22';
  if (shiftStr === '3') shiftStr = '22-6';
  if (shiftStr.toUpperCase() === 'HC') shiftStr = '8-17';
  if (shiftStr === '0') shiftStr = 'off';
  if (shiftStr.toLowerCase() === 'off') shiftStr = 'off';

  return { 
    shift: shiftStr, 
    covering_store,
    confirmed,
    isConfirmed: confirmed,
    registered: isRegistered,
    isRegistered,
    // Đăng ký rảnh nhiều ca trong ngày (02/12/2026): NV chọn ≥1 ca, SM chốt 1 ca. Ca chính = options[0].
    options: !confirmed && shiftStr && shiftStr !== 'off' ? shiftOptionsOf(val, shiftStr) : [],
  };
}

const ALIAS_CODE = { '1': '6-14', '2': '14-22', '3': '22-6', HC: '8-17' };
function shiftOptionsOf(val, shiftStr) {
  const raw = val && typeof val === 'object' && Array.isArray(val.options) ? val.options : [];
  const list = [shiftStr, ...raw.map(o => String(o || '').trim()).map(o => ALIAS_CODE[o.toUpperCase()] || o)]
    .filter(o => o && o.toLowerCase() !== 'off');
  return [...new Set(list)];
}

/** Ô đăng ký rảnh (chưa chốt) cho các ca `codes` (ca đầu là ca ưu tiên). Một ca thì giữ dạng cũ (không có options). */
export function registrationCell(codes) {
  const list = [...new Set((codes || []).filter(c => c && c !== 'off'))];
  if (!list.length) return '';
  return list.length === 1
    ? { shift: list[0], confirmed: false, registered: true }
    : { shift: list[0], options: list, confirmed: false, registered: true };
}

/**
 * Lấy mã ca làm việc (không chứa hậu tố store)
 */
export function getShiftCode(val) {
  return normalizeShift(val).shift;
}

/**
 * Lấy mã cửa hàng mượn/chi viện (nếu có)
 */
export function getCoveringStore(val) {
  return normalizeShift(val).covering_store;
}

/**
 * Định dạng hiển thị giờ ca (VD: 14-22 -> 14:00 - 22:00)
 */
export function formatShiftTime(val) {
  if (!val || val === 'off') return val;
  const match = val.match(/^(\d+)[hH]?(?:\s*-\s*|\s+)(\d+)[hH]?$/);
  if (match) {
    const start = match[1].padStart(2, '0') + ':00';
    const end = match[2].padStart(2, '0') + ':00';
    return `${start} - ${end}`;
  }
  return val;
}

/**
 * Tính toán số giờ của 1 mã ca
 */
export function getShiftHours(shiftCode) {
  if (!shiftCode || shiftCode === 'off') return 0;
  if (SHIFTS[shiftCode]) return SHIFTS[shiftCode].hours;

  // Xử lý ca đúp (VD: 14-22/22-6)
  if (shiftCode.includes('/')) {
    const subShifts = shiftCode.split('/');
    let total = 0;
    subShifts.forEach(sub => {
      total += getShiftHours(sub.trim());
    });
    return total;
  }

  const match = shiftCode.match(/^(\d+)[hH]?(?:\s*-\s*|\s+)(\d+)[hH]?$/);
  if (match) {
    let start = parseInt(match[1], 10);
    let end = parseInt(match[2], 10);
    if (end < start) end += 24;
    return end - start;
  }
  return 0;
}

/**
 * Phân tích ca để hiển thị cho từng ô tính (Cell) trên bảng lịch
 */
export function parseShiftForCell(emp, val) {
  if (!val) return { display: '', isBorrowedSlot: false, colorClass: '' };
  
  const { shift, covering_store } = normalizeShift(val);
  
  if (covering_store) {
    if (emp.isBorrowedTo) {
      // Đang render ở bảng cửa hàng mượn
      if (covering_store === emp.isBorrowedTo) {
        return { 
          display: shift === 'off' ? '' : shift, 
          isBorrowedSlot: true, 
          colorClass: 'bg-orange-50 text-orange-700' 
        };
      } else {
        // Ngày này mượn ở chỗ khác
        return { display: '', isBorrowedSlot: false, colorClass: 'bg-slate-100' };
      }
    } else {
      // Đang render ở bảng cửa hàng gốc (nhân viên đi chi viện nơi khác)
      return { 
        display: shift === 'off' ? `off ${covering_store}` : `${shift} ${covering_store}`, 
        isBorrowedSlot: true, 
        colorClass: 'bg-slate-100 text-slate-500 italic text-[10px]' 
      };
    }
  } else {
    // Ca bình thường không đi chi viện
    if (emp.isBorrowedTo) {
      return { display: '', isBorrowedSlot: false, colorClass: 'bg-slate-100' };
    }
    return { display: shift, isBorrowedSlot: false, colorClass: '' };
  }
}

/**
 * Tính tổng giờ và số ca của một nhân viên trong tuần / chu kỳ tháng
 */
export function calculateEmployeeWeeklyHours(emp, empSched, days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], options = {}) {
  let totalHours = 0;
  let totalShifts = 0;
  let homeHours = 0;
  let coveringHours = 0;
  let allHours = 0;
  let allShifts = 0;

  days.forEach(day => {
    const rawVal = empSched?.[day];
    if (!rawVal) return;
    const { shift, covering_store, confirmed } = normalizeShift(rawVal);
    if (!shift || shift === 'off') return;

    const h = getShiftHours(shift);
    allShifts++;
    allHours += h;

    // Bỏ qua ca đăng ký chưa chốt (chỉ tính ca đã chốt vào giờ làm chính thức)
    if (options.includeUnconfirmed !== true && confirmed === false) {
      return;
    }

    if (covering_store && covering_store !== emp.dept) {
      coveringHours += h;
    } else {
      homeHours += h;
    }

    // Lọc theo ngữ cảnh chi viện
    if (emp.isBorrowedTo && covering_store !== emp.isBorrowedTo) return;
    if (!emp.isBorrowedTo && covering_store && options.includeCovering !== true) return;

    totalShifts++;
    totalHours += h;
  });

  return { totalHours, totalShifts, homeHours, coveringHours, allHours, allShifts };
}

/**
 * Kiểm tra các quy chuẩn cảnh báo:
 * - STPT: ≥16h/tuần, ≤23h/tuần (~91h/tháng)
 * - STFT: ≥48h/tuần VÀ ≥6 ca/tuần
 */
export function countConfirmedShifts(shifts = {}) {
  return WEEK_DAYS.filter(day => normalizeShift(shifts[day]).confirmed && getShiftHours(shifts[day]) > 0).length;
}

export function validateEmployeeSchedule(emp, totalHours, totalShifts, isMonthView = false) {
  const empType = (emp.type || '').toUpperCase();
  const empRole = (emp.role || '').toUpperCase();
  const isPT = empType === 'STPT' || empType === 'PARTTIME' || empRole.includes('PT');
  // Whitelist rõ ràng — không dùng !isPT để tránh áp rule FT cho SM/OFC/type rỗng
  const KNOWN_FT_TYPES = new Set(['STFT', 'FULLTIME', 'CSR_NEW']);
  const isFT = KNOWN_FT_TYPES.has(empType);

  const warnings = [];

  if (isPT) {
    if (isMonthView) {
      if (totalHours > SCHEDULE_RULES.STPT_MAX_HOURS_PER_MONTH) {
        warnings.push({
          type: 'error',
          badge: '⚠️ > 91h',
          message: `Vượt quá giới hạn ${SCHEDULE_RULES.STPT_MAX_HOURS_PER_MONTH}h/tháng cho Part-time (${totalHours}h / ${SCHEDULE_RULES.STPT_MAX_HOURS_PER_MONTH}h)`
        });
      }
    } else {
      if (totalHours > SCHEDULE_RULES.STPT_MAX_HOURS_PER_WEEK) {
        warnings.push({
          type: 'error',
          badge: '⚠️ > 23h',
          message: `Vượt ngưỡng tuần tương đương 91h/tháng (${totalHours}h / ~${SCHEDULE_RULES.STPT_MAX_HOURS_PER_WEEK}h)`
        });
      }
      if (totalHours < SCHEDULE_RULES.STPT_MIN_HOURS_PER_WEEK) {
        warnings.push({
          type: 'warning',
          badge: '⚠️ < 16h',
          message: `Chưa đạt tối thiểu ${SCHEDULE_RULES.STPT_MIN_HOURS_PER_WEEK}h/tuần cho Part-time (${totalHours}h / ${SCHEDULE_RULES.STPT_MIN_HOURS_PER_WEEK}h)`
        });
      }
    }
  } else if (isFT) {
    if (!isMonthView) {
      if (totalHours < SCHEDULE_RULES.STFT_MIN_HOURS_PER_WEEK) {
        warnings.push({
          type: 'warning',
          badge: '⚠️ < 48h',
          message: `Full-time chưa đủ ${SCHEDULE_RULES.STFT_MIN_HOURS_PER_WEEK}h/tuần (${totalHours}h / ${SCHEDULE_RULES.STFT_MIN_HOURS_PER_WEEK}h)`
        });
      }
      if (totalShifts < SCHEDULE_RULES.STFT_MIN_SHIFTS_PER_WEEK) {
        warnings.push({
          type: 'warning',
          badge: '⚠️ < 6 ca',
          message: `Full-time chưa đủ ${SCHEDULE_RULES.STFT_MIN_SHIFTS_PER_WEEK} ca/tuần (${totalShifts} ca / ${SCHEDULE_RULES.STFT_MIN_SHIFTS_PER_WEEK} ca)`
        });
      }
    }
  }

  return {
    isPT,
    isFT,
    totalHours,
    totalShifts,
    hasErrors: warnings.some(w => w.type === 'error'),
    hasWarnings: warnings.some(w => w.type === 'warning'),
    warnings
  };
}

/**
 * Phân tích khoảng thời gian bắt đầu và kết thúc của một ca làm việc
 * Hỗ trợ cả ca đêm (ví dụ: 22-6 => 22:00 đến 30:00)
 */
export function parseShiftTimeRange(shiftCode) {
  const raw = typeof shiftCode === 'object' && shiftCode !== null
    ? (shiftCode.shift ?? '')
    : shiftCode;
  if (!raw || raw === 'off' || raw === '-') return null;
  const codeStr = String(raw).trim();
  if (!codeStr || codeStr.toLowerCase() === 'off' || codeStr === '-') return null;
  if (codeStr.includes('/')) {
    const ranges = codeStr
      .split('/')
      .map(s => parseShiftTimeRange(s.trim()))
      .filter(Boolean);
    if (ranges.length === 0) return null;
    return {
      start: Math.min(...ranges.map(r => r.start)),
      end: Math.max(...ranges.map(r => r.end))
    };
  }
  const match = codeStr.match(/^(\d+)[hH]?(?:\s*-\s*|\s+)(\d+)[hH]?$/);
  if (!match) return null;
  let start = parseInt(match[1], 10);
  let end = parseInt(match[2], 10);
  if (end <= start) end += 24; // Ca đêm 22-6 => start: 22, end: 30
  return { start, end };
}

/**
 * Kiểm tra xem 2 ca làm việc có bị TRÙNG / XUNG ĐỘT khung giờ hay không
 * Hai khoảng [startA, endA] và [startB, endB] xung đột khi:
 * Math.max(startA, startB) < Math.min(endA, endB)
 */
export function isShiftsOverlapping(shiftCodeA, shiftCodeB) {
  const rangeA = parseShiftTimeRange(shiftCodeA);
  const rangeB = parseShiftTimeRange(shiftCodeB);
  if (!rangeA || !rangeB) return false;

  return Math.max(rangeA.start, rangeB.start) < Math.min(rangeA.end, rangeB.end);
}

/**
 * Tính số giờ nghỉ ngơi giữa 2 ca liền kề (ca hôm trước và ca hôm sau).
 * Ví dụ: 14-22 hôm trước -> 6-14 hôm sau:
 * 14-22 kết thúc lúc 22h. 6-14 hôm sau bắt đầu lúc 6h (tương đương 30h).
 * Khoảng nghỉ = 30 - 22 = 8 tiếng.
 */
export function calculateShiftRestGap(shiftPrev, shiftNext) {
  const rangePrev = parseShiftTimeRange(shiftPrev);
  const rangeNext = parseShiftTimeRange(shiftNext);
  if (!rangePrev || !rangeNext) return 24; // Nếu 1 trong 2 ngày nghỉ thì coi như đủ nghỉ ngơi

  const endPrev = rangePrev.end;
  const startNext = 24 + rangeNext.start;
  const gap = startNext - endPrev;
  return Math.max(0, gap);
}

/**
 * Kiểm tra xem khi một nhân viên nhận ca mới vào ngày `targetDay`
 * thì có bị cảnh báo nghỉ ngơi (< 11h) với ngày liền trước hoặc liền sau không.
 */
export function checkEmployeeShiftRestGap(weekSched = {}, empId, targetDay, targetShift) {
  const days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const idx = days.indexOf(targetDay);
  if (idx === -1 || !targetShift || targetShift === 'off') {
    return { hasRestWarning: false, restHours: 24, issues: [] };
  }

  const empSched = weekSched[empId] || {};
  const issues = [];
  let minGap = 24;

  // Kiểm tra ngày liền trước
  if (idx > 0) {
    const prevDay = days[idx - 1];
    const prevRaw = empSched[prevDay];
    const { shift: prevShift } = normalizeShift(prevRaw);
    if (prevShift && prevShift !== 'off') {
      const gap = calculateShiftRestGap(prevShift, targetShift);
      if (gap < DECISION_RULES.MIN_REST_HOURS) {
        if (gap < minGap) minGap = gap;
        issues.push({
          type: 'prev',
          adjacentDay: prevDay,
          adjacentShift: prevShift,
          gap,
          message: `Nghỉ ${gap}h sau ca ${prevShift} (${prevDay})`
        });
      }
    }
  }

  // Kiểm tra ngày liền sau
  if (idx < days.length - 1) {
    const nextDay = days[idx + 1];
    const nextRaw = empSched[nextDay];
    const { shift: nextShift } = normalizeShift(nextRaw);
    if (nextShift && nextShift !== 'off') {
      const gap = calculateShiftRestGap(targetShift, nextShift);
      if (gap < DECISION_RULES.MIN_REST_HOURS) {
        if (gap < minGap) minGap = gap;
        issues.push({
          type: 'next',
          adjacentDay: nextDay,
          adjacentShift: nextShift,
          gap,
          message: `Nghỉ ${gap}h trước ca ${nextShift} (${nextDay})`
        });
      }
    }
  }

  return {
    hasRestWarning: issues.length > 0,
    restHours: issues.length > 0 ? minGap : 24,
    issues
  };
}

/**
 * Kiểm tra ô lịch có phải ca làm việc chính thức đủ điều kiện đổi ca hay không
 * (loại bỏ ô trống, OFF, ca đăng ký chờ duyệt confirmed=false, và ca đi chi viện covering_store).
 */
export function isSwappableShiftCell(val) {
  const { shift, confirmed, covering_store } = normalizeShift(val);
  return Boolean(shift && shift !== 'off' && confirmed !== false && !covering_store);
}

/**
 * Kiểm tra đổi ca chéo ngày có an toàn không: khi fromDay !== toDay,
 * người xin đổi phải đang trống/OFF ở toDay và đối tác phải đang trống/OFF ở fromDay
 * để không ghi đè/chuyển nhầm ca thứ 3 sang cho người kia.
 */
export function validateCrossDaySwap(fromSched = {}, toSched = {}, fromDay, toDay) {
  if (!fromDay || !toDay || fromDay === toDay) {
    return { valid: true, conflictSide: null, message: '' };
  }
  const fromOnTarget = normalizeShift(fromSched?.[toDay]);
  if (fromOnTarget.confirmed !== false && fromOnTarget.shift && fromOnTarget.shift !== 'off') {
    return {
      valid: false,
      conflictSide: 'from',
      message: `Bạn đã có ca ${fromOnTarget.shift} vào ${toDay}, không thể nhận thêm ca chéo ngày.`
    };
  }
  const toOnSource = normalizeShift(toSched?.[fromDay]);
  if (toOnSource.confirmed !== false && toOnSource.shift && toOnSource.shift !== 'off') {
    return {
      valid: false,
      conflictSide: 'to',
      message: `Đồng nghiệp đã có ca ${toOnSource.shift} vào ${fromDay}, không thể nhận ca chéo ngày.`
    };
  }
  return { valid: true, conflictSide: null, message: '' };
}

/**
 * Hoán 2 ca đổi ca: giữ nguyên object covering_store.
 * Cùng ngày: đổi ô đó. Khác ngày: mỗi người nhận ca của đối tác ở ngày tương ứng,
 * ô ngày mình nhường lấy giá trị hiện có của đối tác (thường là off), không sao chép ca đăng ký chưa duyệt.
 */
export function buildSwappedSchedules(fromSched = {}, toSched = {}, swap, options = {}) {
  if (!swap.fromEmpId || !swap.toEmpId) {
    throw new Error('[buildSwappedSchedules] Thiếu fromEmpId hoặc toEmpId');
  }
  if (swap.fromEmpId === swap.toEmpId) {
    throw new Error('[buildSwappedSchedules] Không thể đổi ca với chính mình (fromEmpId === toEmpId)');
  }

  const fromDay = swap.fromDay;
  const toDay = swap.toDay;
  if (options.strictCrossDay && fromDay !== toDay) {
    const check = validateCrossDaySwap(fromSched, toSched, fromDay, toDay);
    if (!check.valid) {
      throw new Error(`[buildSwappedSchedules] ${check.message}`);
    }
  }

  const sanitizeOppositeCell = (raw) => {
    if (raw === undefined || raw === null || raw === '') return '';
    const parsed = normalizeShift(raw);
    if (parsed.confirmed === false) return '';
    return raw;
  };

  const aFromRaw = fromSched[fromDay] ?? '';
  const bToRaw = toSched[toDay] ?? '';
  const aToRaw = sanitizeOppositeCell(fromSched[toDay]);
  const bFromRaw = sanitizeOppositeCell(toSched[fromDay]);

  const aNew = { ...fromSched };
  const bNew = { ...toSched };

  if (fromDay === toDay) {
    aNew[fromDay] = bToRaw;
    bNew[toDay] = aFromRaw;
  } else {
    aNew[fromDay] = bFromRaw;
    aNew[toDay] = bToRaw;
    bNew[toDay] = aToRaw;
    bNew[fromDay] = aFromRaw;
  }

  return {
    [swap.fromEmpId]: aNew,
    [swap.toEmpId]: bNew
  };
}

/** Giữ ca chi viện đi cửa hàng khác khi áp lịch AI của cửa hàng hiện tại. */
export function mergeAiSchedule(existingWeek = {}, aiSchedule = {}, storeId) {
  const merged = { ...existingWeek };
  Object.entries(aiSchedule).forEach(([empId, days]) => {
    const prev = existingWeek[empId] || {};
    const next = { ...prev };
    Object.entries(days).forEach(([day, code]) => {
      const covering = getCoveringStore(prev[day]);
      if (covering && covering !== storeId) return;
      next[day] = covering ? { ...normalizeShift(code), covering_store: covering } : code;
    });
    merged[empId] = next;
  });
  return merged;
}

/**
 * Tính toán Staffing Gap (Định biên nhân sự) theo từng ca cho cửa hàng
 * @param {Array} employees Danh sách nhân sự
 * @param {Object} weekSched Lịch tuần
 * @param {string} dayKey 'T2' | 'T3' ...
 * @param {string} storeId 'VN0485'
 * @param {Object} requiredMatrix Định biên yêu cầu { '6-14': 2, '14-22': 2, '22-6': 1 }
 */
export function calculateStaffingGap(employees, weekSched, dayKey, storeId, requiredMatrix = DEFAULT_STAFFING_MATRIX.weekday) {
  const result = {};

  Object.entries(requiredMatrix).forEach(([shiftCode, requiredCount]) => {
    let actualCount = 0;   // Nhân sự cơ hữu tại cửa hàng
    let supportCount = 0;  // Nhân sự chi viện từ nơi khác tới

    employees.forEach(emp => {
      const raw = weekSched[emp.id]?.[dayKey];
      if (!raw) return;
      const { shift, covering_store, confirmed } = normalizeShift(raw);
      if (confirmed === false) return;
      if (shift !== shiftCode) return;

      // dept có thể là nhiều cửa hàng "A,B" (nhân viên làm nhiều cửa hàng).
      if (!covering_store && String(emp.dept || '').split(',').map(d => d.trim()).includes(storeId)) {
        actualCount++;
      } else if (covering_store === storeId) {
        supportCount++;
      }
    });

    const totalAvailable = actualCount + supportCount;
    const gap = totalAvailable - requiredCount; // Âm là thiếu, 0 là đủ, Dương là dư

    result[shiftCode] = {
      required: requiredCount,
      actual: actualCount,
      support: supportCount,
      total: totalAvailable,
      gap,
      status: gap < 0 ? 'deficit' : gap === 0 ? 'balanced' : 'surplus'
    };
  });

  return result;
}


// Giờ ca đã xếp tính tại cửa hàng thực tế, không trừ quỹ cho đăng ký đang chờ.
export function storeWeeklyHours(employees, schedule, storeId) {
  return employees.reduce((sum, emp) => sum + WEEK_DAYS.reduce((hours, day) => {
    const cell = normalizeShift(schedule?.[emp.id]?.[day]);
    return hours + (cell.confirmed && (cell.covering_store || emp.dept) === storeId ? getShiftHours(cell.shift) : 0);
  }, 0), 0);
}

export function employeeWeekProgress(shifts = {}) {
  const result = { registeredHours: 0, registeredDays: 0, assignedHours: 0, assignedDays: 0, blankDays: 0, offDays: 0 };
  WEEK_DAYS.forEach(day => {
    const cell = normalizeShift(shifts[day]);
    if (!cell.shift) { result.blankDays++; return; }
    if (cell.shift === 'off') { result.offDays++; return; }
    const hours = getShiftHours(cell.shift);
    if (hours <= 0) return;
    if (cell.confirmed) { result.assignedHours += hours; result.assignedDays++; }
    else if (cell.registered) { result.registeredHours += hours; result.registeredDays++; }
  });
  return result;
}


/** Nhân viên có thuộc cửa hàng này không (dept có thể là nhiều cửa hàng: "VN0497,VN0500"). */
export const deptIncludes = (dept, storeId) => String(dept || '').split(',').map(s => s.trim()).includes(storeId);
