import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseShiftTimeRange,
  isSwappableShiftCell,
  validateCrossDaySwap,
  buildSwappedSchedules,
  getCoveringStore
} from '../utils/shiftHelper';
import { assessShiftSwap } from '../utils/aiDecisionEngine';
import {
  calculateCycleConfirmedHours
} from '../utils/timesheetValues';
import {
  getFeedbackCycleDeadline,
  isFeedbackDateExpired,
  getFeedbackMinDate,
  getPayrollCycleDates
} from '../utils/dateHelper';
import { buildCopilotRequest } from '../utils/copilotContext';
import { buildPayrollAOA } from '../utils/exportPayroll';

describe('Logic Flow Remediation Roadmap (Đợt 1 -> Đợt 2 -> Đợt 3)', () => {
  describe('Đợt 1: Critical Business Flow Fixes', () => {
    it('D-M1: parseShiftTimeRange unwraps object shift payloads accurately', () => {
      expect(parseShiftTimeRange({ shift: '6-14', confirmed: true })).toEqual({ start: 6, end: 14 });
      expect(parseShiftTimeRange({ shift: '22-6', covering_store: 'VN0497' })).toEqual({ start: 22, end: 30 });
      expect(parseShiftTimeRange({ shift: 'off', confirmed: true })).toBeNull();
    });

    it('B-H2 & B-C1: isSwappableShiftCell, validateCrossDaySwap, and assessShiftSwap reject unconfirmed/borrowed/conflicting swaps', () => {
      expect(isSwappableShiftCell('6-14')).toBe(true);
      expect(isSwappableShiftCell('6-14:reg')).toBe(false);
      expect(isSwappableShiftCell({ shift: '6-14', confirmed: false })).toBe(false);
      expect(isSwappableShiftCell({ shift: '6-14', covering_store: 'VN0497' })).toBe(false);
      expect(isSwappableShiftCell('off')).toBe(false);

      const conflictFrom = validateCrossDaySwap(
        { T2: '6-14', T4: '14-22' },
        { T2: 'off', T4: '6-14' },
        'T2',
        'T4'
      );
      expect(conflictFrom.valid).toBe(false);
      expect(conflictFrom.conflictSide).toBe('from');

      const conflictTo = validateCrossDaySwap(
        { T2: '6-14', T4: 'off' },
        { T2: '14-22', T4: '6-14' },
        'T2',
        'T4'
      );
      expect(conflictTo.valid).toBe(false);
      expect(conflictTo.conflictSide).toBe('to');

      // Unconfirmed registration on opposite day does NOT block swap and is not copied over
      const okWithReg = validateCrossDaySwap(
        { T2: '6-14', T4: '14-22:reg' },
        { T2: 'off', T4: '14-22' },
        'T2',
        'T4'
      );
      expect(okWithReg.valid).toBe(true);

      const swapped = buildSwappedSchedules(
        { T2: '6-14', T4: '14-22:reg' },
        { T2: 'off', T4: '14-22' },
        { fromEmpId: 'E1', toEmpId: 'E2', fromDay: 'T2', toDay: 'T4' },
        { strictCrossDay: true }
      );
      expect(swapped.E1.T4).toBe('14-22');
      expect(swapped.E2.T4).toBe('');

      const aiVerdict = assessShiftSwap({
        swap: {
          week: '2026-10-19',
          store: 'VN0485',
          status: 'pending_manager',
          fromEmpId: 'E1',
          toEmpId: 'E2',
          fromDay: 'T2',
          toDay: 'T4',
          fromShift: '6-14',
          toShift: '6-14'
        },
        schedule: {
          '2026-10-19': {
            E1: { T2: '6-14', T4: '14-22' },
            E2: { T2: 'off', T4: '6-14' }
          }
        },
        employees: [
          { id: 'E1', type: 'STFT', dept: 'VN0485' },
          { id: 'E2', type: 'STFT', dept: 'VN0485' }
        ],
        now: new Date('2026-10-15T09:00:00Z')
      });
      expect(aiVerdict.eligible).toBe(false);
      expect(aiVerdict.risk_level).toBe(100);
      expect(aiVerdict.issues[0].code).toBe('INVALID_SWAP');
    });

    it('C-C1 & C-C2: calculateCycleConfirmedHours sums exact cycle weeks without currentWeek duplication and counts AL/PL & 0h properly', () => {
      const cycleDates = [
        { key: '2026-09-28', dateStr: '2026-09-28', weekKey: '2026-09-28', dayKey: 'T2' },
        { key: '2026-09-29', dateStr: '2026-09-29', weekKey: '2026-09-28', dayKey: 'T3' },
        { key: '2026-09-30', dateStr: '2026-09-30', weekKey: '2026-09-28', dayKey: 'T4' },
        { key: '2026-10-05', dateStr: '2026-10-05', weekKey: '2026-10-05', dayKey: 'T2' }
      ];
      const schedule = {
        '2026-09-28': {
          E1: { T2: '6-14', T3: '6-14', T4: '14-22:reg' }
        }
        // Note: week '2026-10-05' is empty; must NOT fallback to '2026-09-28'
      };
      const attendance = {
        'E1|2026-09-29': { actualHours: 0, note: '' }, // Explicit 0h absence overrides 8h scheduled shift
        'E1|2026-10-05': { actualHours: null, note: 'AL' } // Paid leave = 8h
      };

      const hours = calculateCycleConfirmedHours({
        empId: 'E1',
        cycleDates,
        schedule,
        attendance
      });
      // 2026-09-28 = 8h, 2026-09-29 = 0h, 2026-09-30 = 0h (:reg), 2026-10-05 = 8h (AL) => 16h
      expect(hours).toBe(16);
    });

    it('C-C3: GS25 26->25 payroll cycle deadline keeps 26/09 open until 10/11 17:30 while closing 25/09 after 10/10 17:30', () => {
      const oct15 = new Date(2026, 9, 15, 12, 0, 0); // 15/10/2026
      // 26/09/2026 belongs to Cycle T10 (26/09 -> 25/10), deadline is 10/11/2026 17:30
      expect(getFeedbackCycleDeadline('2026-09-26')?.getMonth()).toBe(10); // November (0-indexed 10)
      expect(isFeedbackDateExpired('2026-09-26', oct15)).toBe(false);
      // 25/09/2026 belongs to Cycle T9 (26/08 -> 25/09), deadline was 10/10/2026 17:30
      expect(isFeedbackDateExpired('2026-09-25', oct15)).toBe(true);
      expect(getFeedbackMinDate(oct15)).toBe('2026-09-26');
    });

    it('D-C5: buildCopilotRequest excludes unconfirmed (:reg) shifts from totalHours and labels them as pending', () => {
      const payload = buildCopilotRequest(
        'Kiểm tra giờ công lịch tuần này của nhân sự',
        {
          user: { id: 'admin', role: 'admin', isManager: true },
          storeId: 'VN0485',
          stores: [{ id: 'VN0485', name: 'GS25 Test' }],
          currentWeek: '2026-10-19',
          employees: [{ id: 'E1', name: 'Test PT', dept: 'VN0485', type: 'STPT', role: 'STPT' }],
          weekSchedule: {
            E1: { T2: '6-14', T3: '14-22:reg', T4: { shift: '6-10', confirmed: false } }
          }
        },
        []
      );
      expect(payload.systemPrompt).toContain('"totalHours":8');
      expect(payload.systemPrompt).toContain('14-22 (đăng ký chờ duyệt)');
    });

    it('B-C2, C-C2, A-H2: SQL migration 20261101000000_logic_flow_fixes.sql enforces DB-layer guards', () => {
      const sqlPath = path.resolve(process.cwd(), '../supabase/migrations/20261101000000_logic_flow_fixes.sql');
      const sql = fs.readFileSync(sqlPath, 'utf8');
      expect(sql).toContain('app.approved_swap_write');
      expect(sql).toContain('is_confirmed_work_shift_cell');
      expect(sql).toContain('XAC_NHAN_CONG');
      expect(sql).toContain('admin_reset_employee_password_flag');
    });
  });

  describe('Đợt 2 & Đợt 3: Payroll Export Alignment, Night Shift Count & Borrowed Store Scoping', () => {
    it('buildPayrollAOA produces exact W = 7 + N + 24 columns for data rows and counts 22-6 night shifts via getRawShift', () => {
      const cycleDates = getPayrollCycleDates(2026, 10);
      const firstCell = cycleDates[0];
      const { aoa } = buildPayrollAOA({
        cycleDates,
        groupedEmps: {
          VN0485: [
            { id: 'FT01', name: 'Nguyễn Ca Đêm', role: 'STFT', type: 'STFT', dept: 'VN0485' },
            { id: 'BR01', name: 'NV Chi Viện', role: 'STPT', type: 'STPT', dept: 'VN0497', isBorrowedTo: 'VN0485' }
          ]
        },
        getDayValue: (empId, key) => (empId === 'FT01' && key === firstCell.key ? '8' : 'OFF'),
        getActualValue: () => '',
        getRawShift: (empId, key) => (empId === 'FT01' && key === firstCell.key ? '22-6' : 'off')
      });

      const expectedWidth = 7 + cycleDates.length + 24;
      expect(aoa[2].length).toBe(expectedWidth);
      expect(aoa[3].length).toBe(expectedWidth);

      // Borrowed employee copy is excluded from home-store C&B export to prevent double-counting
      expect(aoa.find(r => r[2] === 'BR01')).toBeUndefined();

      const ftRow = aoa.find(r => r[2] === 'FT01');
      expect(ftRow).toBeTruthy();
      expect(ftRow.length).toBe(expectedWidth);

      const summaryStart = 7 + cycleDates.length;
      // Night shift count is at summaryStart + 9
      expect(ftRow[summaryStart + 9]).toBe(1);
    });

    it('B-H1: getCoveringStore distinguishes borrowed shifts from home-store shifts accurately', () => {
      expect(getCoveringStore({ shift: '6-14', covering_store: 'VN0497' })).toBe('VN0497');
      expect(getCoveringStore('6-14_VN0497')).toBe('VN0497');
      expect(getCoveringStore('6-14')).toBeNull();
    });
  });
});
