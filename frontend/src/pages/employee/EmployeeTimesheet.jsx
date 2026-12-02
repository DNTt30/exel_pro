import React, { useState, useMemo } from 'react';
import { useStore } from '../../store/useStore';
import { 
  Download, 
  Printer, 
  Search, 
  FileText, 
  AlertCircle, 
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import TimesheetTable from '../../components/timesheet/TimesheetTable';
import { useGroupedEmployees } from '../../hooks/useGroupedEmployees';
import { exportTimesheetToExcel } from '../../utils/excelExport';
import { useTimesheetValues } from '../../hooks/useTimesheetValues';
import { movePayrollCycle, timesheetHours } from '../../utils/timesheetValues';
import { SCHEDULE_RULES } from '../../data/constants';
import { getPayrollCycleDates, getPayrollCycleFromWeek } from '../../utils/dateHelper';
import PersonalTimesheetModal from '../../components/modals/PersonalTimesheetModal';
import { useShallow } from 'zustand/react/shallow';
import { isOpsManager, isManagerFromEmp } from '../../lib/authSession';
import PayrollPreviewCard from '../../components/payroll/PayrollPreviewCard';
import MonthConfirmCard from '../../components/employee/MonthConfirmCard';

export default function EmployeeTimesheet() {
  const { user, schedule, currentWeek } = useStore(useShallow((s) => ({ user: s.user, schedule: s.schedule, currentWeek: s.currentWeek })));
  const canViewAll = useMemo(() => isOpsManager(user) || isManagerFromEmp(user), [user]);
  const weekSchedule = schedule[currentWeek] || {};
  const myDept = user?.dept || '';

  const handlePrevMonth = () => setPayrollCycle(cycle => movePayrollCycle(cycle, -1));
  const handleNextMonth = () => setPayrollCycle(cycle => movePayrollCycle(cycle, 1));

  const [search, setSearch] = useState('');
  const [filterOnlyMe, setFilterOnlyMe] = useState(true);
  const [showPersonalSlip, setShowPersonalSlip] = useState(false);

  const [payrollCycle, setPayrollCycle] = useState(() => getPayrollCycleFromWeek(currentWeek));
  const cycleDates = useMemo(
    () => getPayrollCycleDates(payrollCycle.year, payrollCycle.month),
    [payrollCycle]
  );
  const activeDays = useMemo(() => cycleDates.map(d => d.key), [cycleDates]);

  const { getDayValue, getActualValue, getEffectiveValue } = useTimesheetValues(cycleDates);

  const effectiveFilterOnlyMe = canViewAll ? filterOnlyMe : true;
  const rawGroupedEmps = useGroupedEmployees(search, myDept, 'ALL', weekSchedule, cycleDates);

  // Lọc chỉ xem của tôi hoặc toàn bộ cửa hàng (chỉ Quản lý / SM / AM mới xem được toàn bộ)
  const groupedEmps = useMemo(() => {
    if (!effectiveFilterOnlyMe) return rawGroupedEmps;
    const result = {};
    Object.entries(rawGroupedEmps).forEach(([dept, emps]) => {
      const mine = emps.filter(e => e.id === user?.id);
      if (mine.length) result[dept] = mine;
    });
    return result;
  }, [rawGroupedEmps, effectiveFilterOnlyMe, user?.id]);

  const myTotalHours = useMemo(() => Math.round(activeDays.reduce((total, day) =>
    total + timesheetHours(getEffectiveValue(user?.id, day)), 0) * 100) / 100,
  [activeDays, getEffectiveValue, user?.id]);

  const isPT = user?.type === 'PARTTIME' || user?.type === 'STPT' || (user?.role && user?.role.includes('PT'));
  const isOver91 = isPT && myTotalHours > SCHEDULE_RULES.STPT_MAX_HOURS_PER_MONTH;

  const handleExportExcel = () => {
    exportTimesheetToExcel({
      currentWeek,
      deptName: myDept,
      groupedEmps,
      getDayValue: getEffectiveValue,
      activeDays,
      filterOnlyMe: effectiveFilterOnlyMe,
      currentUserId: user?.id,
      cycleDates
    });
  };

  return (
    <div className="flex flex-col shrink-0 md:shrink min-h-full w-full max-w-full bg-slate-50 relative print:bg-white print:block">
      {/* Modal Phiếu Chấm Công Cá Nhân */}
      <PersonalTimesheetModal
        isOpen={showPersonalSlip}
        onClose={() => setShowPersonalSlip(false)}
        user={user}
        activeDays={activeDays}
        cycleDates={cycleDates}
        getDayValue={getEffectiveValue}
        weekSchedule={weekSchedule}
      />
      
      {/* Top Toolbar (Ghim cố định khi cuộn) */}
      <div className="md:sticky md:top-0 md:z-30 bg-white/95 md:backdrop-blur-md shadow-xs print:hidden">
        <div className="border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          
          {/* Left: Search & Filters */}
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Bảng công cá nhân chỉ có 1 người: không cần ô tìm kiếm */}
            {canViewAll && <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
              <input
                type="text"
                aria-label="Tìm nhân viên trong cửa hàng"
                placeholder="Tìm nhân viên trong CH..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none w-44 sm:w-56"
              />
              {search && (
                <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setSearch('')} className="absolute right-1 top-1/2 -translate-y-1/2 min-h-9 min-w-9 flex items-center justify-center text-slate-400 hover:text-slate-600">
                  <X size={12} />
                </button>
              )}
            </div>}

            {/* Toggle Only Me (Staff always restricted to personal timesheet) */}
            {canViewAll ? (
              <button
                type="button"
                onClick={() => setFilterOnlyMe(!filterOnlyMe)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                  effectiveFilterOnlyMe 
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs' 
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {effectiveFilterOnlyMe ? '✓ Đang xem công của tôi' : '👁️ Xem toàn bộ cửa hàng'}
              </button>
            ) : (
              <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1.5 shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                Bảng công cá nhân
              </span>
            )}
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Điều hướng Tháng */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80 shadow-2xs">
              <button 
                type="button"
                onClick={handlePrevMonth}
                aria-label="Tháng trước"
                className="flex items-center justify-center min-h-11 min-w-11 md:min-h-0 md:min-w-0 p-1.5 text-slate-600 hover:text-slate-800 hover:bg-white rounded-lg transition-colors cursor-pointer"
                title="Tháng trước"
              >
                <ChevronLeft size={16} />
              </button>
              <div className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg min-w-[100px] text-center shadow-xs mx-1">
                <span className="text-xs font-black text-slate-800">
                  Tháng {payrollCycle.month}/{payrollCycle.year}
                </span>
              </div>
              <button 
                type="button"
                onClick={handleNextMonth}
                aria-label="Tháng sau"
                className="flex items-center justify-center min-h-11 min-w-11 md:min-h-0 md:min-w-0 p-1.5 text-slate-600 hover:text-slate-800 hover:bg-white rounded-lg transition-colors cursor-pointer"
                title="Tháng sau"
              >
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold">
              <AlertCircle size={14} className="text-amber-600" />
              <span>Chốt C&B: <strong>17h30 Ngày 10</strong></span>
            </div>

            {/* Nút Xem Phiếu Công Cá Nhân */}
            <button
              type="button"
              onClick={() => setShowPersonalSlip(true)}
              className="btn bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs py-1.5 px-3 rounded-xl font-bold shadow-2xs flex items-center gap-1.5 cursor-pointer"
            >
              <FileText size={13} className="text-indigo-600" />
              <span>Phiếu công cá nhân</span>
            </button>

            <Link
              to="/employee/feedback"
              className="btn bg-blue-600 hover:bg-blue-700 text-white text-xs py-1.5 px-3 rounded-xl font-bold shadow-xs flex items-center gap-1.5"
            >
              <FileText size={13} /> Báo Bù Công
            </Link>

            <button className="btn btn-outline text-xs py-1.5 px-3 rounded-xl font-semibold hover:text-emerald-700 hover:border-emerald-300 flex items-center gap-1 cursor-pointer" onClick={handleExportExcel} title="Xuất file Excel có đầy đủ kẻ bảng và màu sắc">
              <Download size={13} className="text-emerald-600" /> <span className="hidden md:inline">Xuất Excel</span>
            </button>
            <button className="btn btn-outline text-xs py-1.5 px-3 rounded-xl font-semibold hover:text-blue-700 flex items-center gap-1 cursor-pointer" onClick={() => window.print()} title="In bảng công">
              <Printer size={13} /> <span className="hidden md:inline">In PDF</span>
            </button>
          </div>
        </div>

        {/* Quick KPI Stats Summary Bar */}
        <div className="bg-slate-100/90 px-4 py-1.5 border-b border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
            <span className="font-semibold text-slate-700">
              👤 Nhân viên: <strong className="text-slate-900">{user?.name}</strong> ({user?.id})
            </span>
            <span className="text-slate-300">|</span>
            <span>
              📅 Chu kỳ lương: <strong>26 tháng trước → 25 tháng này</strong> (31 ngày)
            </span>
            <span className="text-slate-300">|</span>
            <span>
              ⏱️ Tổng giờ làm của tôi: <strong className="text-blue-700 font-bold">{myTotalHours}h</strong>
            </span>

            {isPT && (
              <>
                <span className="text-slate-300">|</span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] ${
                  isOver91 
                    ? 'bg-red-100 text-red-700 border border-red-300 animate-pulse'
                    : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                }`}>
                  {isOver91 
                    ? `⚠️ Vượt hạn mức 91h/tháng (${myTotalHours}h / 91h)`
                    : `✓ Định mức PT an toàn (${myTotalHours}h / 91h)`}
                </span>
              </>
            )}
          </div>

          <div className="text-[11px] text-slate-500 flex items-center gap-2">
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded bg-red-500"></span> Vượt 91h PT</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded bg-blue-600"></span> Đủ công</span>
            <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded bg-slate-300"></span> Nghỉ (OFF)</span>
          </div>
        </div>
      </div>

      {/* Mobile-First Personal Quick Card */}
      <div className="md:hidden p-3.5 bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl mx-3 my-2 shadow-md">
        <div className="flex items-center justify-between mb-2">
          <div>
            <span className="text-[11px] text-blue-200 uppercase font-bold tracking-wider block">Phiếu công cá nhân</span>
            <span className="text-base font-black">{user?.name}</span>
          </div>
          <button
            onClick={() => setShowPersonalSlip(true)}
            className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-xl text-xs font-bold border border-white/30 cursor-pointer flex items-center gap-1 transition-all"
          >
            <FileText size={13} /> Chi tiết 31 ngày
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/20 text-xs">
          <div className="bg-white/10 p-2 rounded-xl">
            <span className="text-[11px] text-blue-200 block">Tổng giờ thực tế</span>
            <span className="text-lg font-black">{myTotalHours}h</span>
          </div>
          <div className="bg-white/10 p-2 rounded-xl">
            <span className="text-[11px] text-blue-200 block">Định mức ({isPT ? 'Part-Time' : 'Full-Time'})</span>
            <span className="text-xs font-bold mt-1 block">
              {isPT ? (isOver91 ? `⚠️ Vượt 91h (${myTotalHours}h)` : `✓ ${myTotalHours}/91h`) : `${(myTotalHours / 8).toFixed(1)} công`}
            </span>
          </div>
        </div>
      </div>

      {/* Xác nhận công tháng chu kỳ 26-25 + Payroll Preview Card */}
      {effectiveFilterOnlyMe && (
        <div className="px-4 pt-3 print:hidden">
          <MonthConfirmCard />
        </div>
      )}
      {/* Payroll Preview Card — hiện khi đang xem công cá nhân */}
      {effectiveFilterOnlyMe && (
        <PayrollPreviewCard
          user={user}
          cycleDates={cycleDates}
          getEffectiveValue={getEffectiveValue}
        />
      )}

      {/* Print Header */}
      <div className="hidden print:block text-center mb-4 pb-2 border-b border-slate-300">
        <h1 className="text-xl font-black uppercase text-slate-900 tracking-wide">
          BẢNG CHẤM CÔNG THÁNG (CHU KỲ 26 - 25)
        </h1>
        <div className="flex justify-between items-center text-xs text-slate-600 mt-1 px-2">
          <span>Cửa hàng: {myDept} | Nhân viên: {user?.name} ({user?.id})</span>
          <span>Ngày in: {new Date().toLocaleDateString('vi-VN')}</span>
          <span>Bảng công nhân viên</span>
        </div>
      </div>

      {/* Shared Timesheet Table */}
      <TimesheetTable
        getActualValue={getActualValue}
        groupedEmps={groupedEmps}
        cycleDates={cycleDates}
        activeDays={activeDays}
        getDayValue={getDayValue}
        payrollCycle={payrollCycle}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
      />
    </div>
  );
}
