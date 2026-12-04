import { normalizeShift, getShiftHours } from './shiftHelper';

export function scheduledAttendanceValue(raw) {
  const { shift, confirmed } = normalizeShift(raw);
  if (!shift || !confirmed) return '';
  if (shift === 'off') return 'OFF';
  const hours = getShiftHours(shift);
  return hours > 0 ? String(hours) : shift;
}

export function actualAttendanceValue(record) {
  if (!record) return '';
  if (record.note?.trim()) return record.note.trim().toUpperCase();
  return record.actualHours != null && Number.isFinite(Number(record.actualHours)) ? String(record.actualHours) : '';
}

export function timesheetHours(value) {
  const code = String(value ?? '').trim().toUpperCase();
  if (code === 'AL' || code === 'PL') return 8;
  if (code === 'AL_H' || code === 'PL_H') return 4;
  const numeric = Number(code.replace(',', '.'));
  return Number.isFinite(numeric) ? numeric : 0;
}

export function movePayrollCycle(cycle, offset) {
  const date = new Date(cycle.year, cycle.month - 1 + offset, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

/**
 * Tính tổng giờ đã xác nhận trong một chu kỳ công 26->25 (ưu tiên attendance, không fallback về currentWeek).
 */
export function calculateCycleConfirmedHours({ empId, cycleDates = [], schedule = {}, attendance = {} }) {
  if (!empId || !Array.isArray(cycleDates)) return 0;
  let total = 0;
  for (const d of cycleDates) {
    const dateKey = d.key || d.dateStr;
    const att = dateKey ? attendance?.[`${empId}|${dateKey}`] : null;
    const rawShift = d.weekKey && d.dayKey ? schedule?.[d.weekKey]?.[empId]?.[d.dayKey] : '';
    const effective = actualAttendanceValue(att) || scheduledAttendanceValue(rawShift);
    if (effective) total += timesheetHours(effective);
  }
  return Math.round(total * 100) / 100;
}
