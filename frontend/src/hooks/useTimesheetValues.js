import { useCallback, useEffect, useMemo } from 'react';
import { useStore } from '../store/useStore';
import { scheduledAttendanceValue, actualAttendanceValue } from '../utils/timesheetValues';
import { getCoveringStore } from '../utils/shiftHelper';
import { toast } from '../utils/toast';

function resolveEmpTarget(empOrId) {
  if (typeof empOrId === 'object' && empOrId !== null) {
    return { empId: empOrId.id, isBorrowedTo: empOrId.isBorrowedTo || null };
  }
  return { empId: empOrId, isBorrowedTo: null };
}

export function useTimesheetValues(cycleDates) {
  const schedule = useStore(s => s.schedule);
  const attendance = useStore(s => s.attendance);
  const ensureWeeksLoaded = useStore(s => s.ensureWeeksLoaded);
  const loadAttendanceRange = useStore(s => s.loadAttendanceRange);
  const cells = useMemo(() => new Map(cycleDates.map(cell => [cell.key, cell])), [cycleDates]);

  useEffect(() => {
    ensureWeeksLoaded(cycleDates.map(cell => cell.weekKey)).catch(() => {
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        toast.error('Không tải được lịch chấm công. Vui lòng thử lại.');
      }
    });
    if (cycleDates.length) loadAttendanceRange(cycleDates[0].fullDateStr, cycleDates.at(-1).fullDateStr);
  }, [cycleDates, ensureWeeksLoaded, loadAttendanceRange]);

  const getRawShift = useCallback((empOrId, day) => {
    const cell = cells.get(day);
    if (!cell) return '';
    const { empId, isBorrowedTo } = resolveEmpTarget(empOrId);
    const raw = schedule[cell.weekKey]?.[empId]?.[cell.dayKey];
    if (isBorrowedTo && getCoveringStore(raw) !== isBorrowedTo) return '';
    return raw || '';
  }, [cells, schedule]);

  const getDayValue = useCallback((empOrId, day) => {
    const cell = cells.get(day);
    if (!cell) return '';
    const { empId, isBorrowedTo } = resolveEmpTarget(empOrId);
    const raw = schedule[cell.weekKey]?.[empId]?.[cell.dayKey];
    if (isBorrowedTo && getCoveringStore(raw) !== isBorrowedTo) return '';
    return scheduledAttendanceValue(raw);
  }, [cells, schedule]);

  const getActualValue = useCallback((empOrId, day) => {
    const cell = cells.get(day);
    if (!cell) return '';
    const { empId, isBorrowedTo } = resolveEmpTarget(empOrId);
    if (isBorrowedTo) {
      const raw = schedule[cell.weekKey]?.[empId]?.[cell.dayKey];
      if (getCoveringStore(raw) !== isBorrowedTo) return '';
    }
    return actualAttendanceValue(attendance[`${empId}|${cell.fullDateStr}`]);
  }, [cells, attendance, schedule]);

  const getEffectiveValue = useCallback((empOrId, day) => {
    const actual = getActualValue(empOrId, day);
    return actual === '' ? getDayValue(empOrId, day) : actual;
  }, [getDayValue, getActualValue]);

  return { getDayValue, getActualValue, getEffectiveValue, getRawShift };
}
