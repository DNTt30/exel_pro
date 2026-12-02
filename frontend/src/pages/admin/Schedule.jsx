import { SHIFTS } from '../../data/initialData';
import Button from '../../components/ui/Button';
import React, { useState, useMemo, useCallback, useEffect, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../../store/useStore';
import { useGroupedEmployees } from '../../hooks/useGroupedEmployees';

import { WEEK_DAYS, getPayrollCycleDates, getPayrollCycleFromWeek, buildStaffingByDay } from '../../data/constants';
import {
  Download, Printer, Copy, Upload, Sparkles, Bot, Users, Clock,
  UserPlus, ArrowRightLeft, RefreshCw, ShieldAlert, ShieldCheck,
  AlertTriangle, ZoomIn, ZoomOut, Maximize2, AlertCircle,
  CheckCircle2, FileText, ChevronUp, ChevronDown
} from 'lucide-react';
import Toolbar from '../../components/Toolbar';
import ConfirmModal from '../../components/modals/ConfirmModal';
import { exportScheduleToExcel } from '../../utils/excelExport';
import { exportScheduleToPDF } from '../../utils/pdfExport';
import { normalizeShift, getShiftHours } from '../../utils/shiftHelper';
import { hourlyCoverageGaps } from '../../utils/hourlyCoverage';
import StaffingQuickEdit from '../../components/schedule/StaffingQuickEdit';
import { isOpsManager, canPickStore } from '../../lib/authSession';
import { visibleDeptIds } from '../../utils/dataScope';
import { belongsToStore } from '../../utils/employeeSupport';
import WeekFlowBar from '../../components/WeekFlowBar';
import StoreHoursBudget from '../../components/schedule/StoreHoursBudget';
import { storeHoursLimit } from '../../utils/storeHours';
import { weekRecordKey, isWeekLocked } from '../../utils/scheduleWeek';
import { analyzeWeek } from '../../utils/scheduleConflicts';
import ConflictPanel from '../../components/schedule/ConflictPanel';
import { analyzeScheduleVulnerabilities } from '../../utils/vulnerabilityRadarHelper';

const AddEmployeeModal = React.lazy(() => import('../../components/modals/AddEmployeeModal'));
import AddStoreModal from '../../components/modals/AddStoreModal';
const TransferModal = React.lazy(() => import('../../components/modals/TransferModal'));
const PTOvertimeModal = React.lazy(() => import('../../components/modals/PTOvertimeModal'));
const ImportScheduleModal = React.lazy(() => import('../../components/modals/ImportScheduleModal'));
const ShiftSwapListModal = React.lazy(() => import('../../components/modals/ShiftSwapListModal'));
const AISchedulerModal = React.lazy(() => import('../../components/modals/AISchedulerModal'));
const VulnerabilityRadarModal = React.lazy(() => import('../../components/modals/VulnerabilityRadarModal'));
import RegistrationDeadlineModal from '../../components/modals/RegistrationDeadlineModal';
import AICopilotDrawer from '../../components/ai/AICopilotDrawer';
import ScheduleQualityPanel from '../../components/ScheduleQualityPanel';
import ShiftAnalyticsBoard from '../../components/ShiftAnalyticsBoard';
import StaffingGapTable from '../../components/StaffingGapTable';
import EmployeeRow from '../../components/EmployeeRow';
import * as api from '../../services/api';
import { useShallow } from 'zustand/react/shallow';
import { toast } from '../../components/ui/toastStore';

// Ô lịch / mảng trống dùng chung — giữ tham chiếu ổn định cho useMemo & React.memo
const EMPTY_SCHED = {};

export default function Schedule() {
  const { employees, stores, schedule, updateShift, currentWeek, user, shiftSwaps, ensureWeeksLoaded, scheduleWeeks, syncStatus } = useStore(useShallow((s) => ({ employees: s.employees, stores: s.stores, schedule: s.schedule, updateShift: s.updateShift, currentWeek: s.currentWeek, user: s.user, shiftSwaps: s.shiftSwaps, ensureWeeksLoaded: s.ensureWeeksLoaded, scheduleWeeks: s.scheduleWeeks, syncStatus: s.syncStatus })));
  const weekSchedule = schedule[currentWeek] || EMPTY_SCHED;

  const [searchParams, setSearchParams] = useSearchParams();

  const isManager = isOpsManager(user);
  const pickStore = canPickStore(user);

  const [search, setSearch] = useState('');
  const [filterDept, setFilterDept] = useState(pickStore ? 'ALL' : user?.dept);
  // SM da-CH: nhan CH dang chon neu no nam trong pham vi sm_id
  const allowedFlow = new Set(visibleDeptIds(user, stores));
  const flowStore = pickStore ? filterDept : ((filterDept && allowedFlow.has(filterDept)) ? filterDept : (user?.dept || ''));
  const weekLocked = isWeekLocked((scheduleWeeks || {})[weekRecordKey(flowStore === 'ALL' ? '' : flowStore, currentWeek)]?.status);
  const canEditGrid = isManager && !weekLocked;
  const [filterRole, setFilterRole] = useState('ALL');
  const [compactTopPanels, setCompactTopPanels] = useState(true);

  const [showAddEmp, setShowAddEmp] = useState(false);
  const [showAddStore, setShowAddStore] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showPTOvertime, setShowPTOvertime] = useState(false);
  const [showImportSchedule, setShowImportSchedule] = useState(false);
  const [showSwapList, setShowSwapList] = useState(false);
  const [showAIScheduler, setShowAIScheduler] = useState(false);
  const [showAICopilot, setShowAICopilot] = useState(false);
  const [showRadarModal, setShowRadarModal] = useState(false);
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [copyPlan, setCopyPlan] = useState(null);



  // Quản lý phóng to / thu nhỏ bảng lịch (Table Zoom & Fit to Screen)
  const [tableZoom, setTableZoom] = useState(() => {
    try {
      const saved = localStorage.getItem('ofc-schedule-zoom');
      const parsed = saved ? parseFloat(saved) : 1;
      return (parsed >= 0.5 && parsed <= 1.5) ? parsed : 1;
    } catch {
      return 1;
    }
  });

  const handleZoomIn = useCallback(() => {
    setTableZoom((prev) => {
      const next = Math.min(1.4, Math.round((prev + 0.1) * 10) / 10);
      try { localStorage.setItem('ofc-schedule-zoom', String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setTableZoom((prev) => {
      const next = Math.max(0.6, Math.round((prev - 0.1) * 10) / 10);
      try { localStorage.setItem('ofc-schedule-zoom', String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const handleZoomReset = useCallback(() => {
    setTableZoom(1);
    try { localStorage.setItem('ofc-schedule-zoom', '1'); } catch { /* ignore */ }
    toast.info('Đã đặt lại kích thước bảng 100%');
  }, []);

  const handleZoomFit = useCallback(() => {
    let fitZoom = 1;
    if (typeof window !== 'undefined') {
      const w = window.innerWidth;
      if (w < 420) fitZoom = 0.6;
      else if (w < 640) fitZoom = 0.65;
      else if (w < 768) fitZoom = 0.75;
      else if (w < 1024) fitZoom = 0.85;
      else fitZoom = 1;
    }
    setTableZoom(fitZoom);
    try { localStorage.setItem('ofc-schedule-zoom', String(fitZoom)); } catch { /* ignore */ }
    toast.info(`Đã căn vừa màn hình (${Math.round(fitZoom * 100)}%)`);
  }, []);

  // Tính toán lỗ hổng ca trực & định biên thời gian thực (Vulnerability Radar)
  const currentStoreInfo = useMemo(() => {
    if (!filterDept || filterDept === 'ALL') {
      return stores.find(s => s.id === user?.dept) || stores[0] || {};
    }
    return stores.find(s => s.id === filterDept) || {};
  }, [stores, filterDept, user?.dept]);

  const radarResults = useMemo(() => {
    return analyzeScheduleVulnerabilities({
      weekSchedule,
      employees,
      storeInfo: currentStoreInfo,
      weekDate: currentWeek
    });
  }, [weekSchedule, employees, currentStoreInfo, currentWeek]);

  // Tự động mở modal đơn đổi ca nếu có URL param ?openSwaps=true
  useEffect(() => {
    if (searchParams.get('openSwaps') === 'true') {
      setShowSwapList(true);
      searchParams.delete('openSwaps');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const pendingManagerSwapsCount = useMemo(() => {
    return (shiftSwaps || []).filter(s => s.status === 'pending_manager' && (pickStore || s.store === user?.dept)).length;
  }, [shiftSwaps, pickStore, user?.dept]);

  // Nhóm nhân viên theo cửa hàng + xử lý mượn nhân sự
  const groupedEmps = useGroupedEmployees(search, filterDept, filterRole, weekSchedule);
  const allVisibleEmployees = useMemo(() => Object.values(groupedEmps).flat(), [groupedEmps]);

  // Xử lý thay đổi ca làm việc (Lưu dạng Object nếu là ca chi viện)
  const [viewMode, setViewMode] = useState('week');

  const payrollCycle = useMemo(() => getPayrollCycleFromWeek(currentWeek), [currentWeek]);
  const cycleDates = useMemo(
    () => getPayrollCycleDates(payrollCycle.year, payrollCycle.month),
    [payrollCycle]
  );

  useEffect(() => {
    if (viewMode !== 'month') return;
    ensureWeeksLoaded(cycleDates.map(d => d.weekKey)).catch(console.error);
  }, [viewMode, cycleDates, ensureWeeksLoaded]);

  const handleShiftChange = useCallback((emp, day, value) => {
    let saveVal = value;
    // Bao gồm cả 'off': khi NV chi viện nghỉ vẫn cần tracking covering_store
    // để useGroupedEmployees hiển thị đúng tại cửa hàng đích
    if (emp.isBorrowedTo && value !== '') {
      saveVal = {
        shift: value,
        covering_store: emp.isBorrowedTo
      };
    }
    if (viewMode === 'month') {
      const cell = cycleDates.find(d => d.key === day);
      if (cell) {
        updateShift(cell.weekKey, emp.id, cell.dayKey, saveVal).catch(() => {});
        return;
      }
    }
    updateShift(currentWeek, emp.id, day, saveVal).catch(() => {});
  }, [currentWeek, updateShift, viewMode, cycleDates]);

  // Memo giữ tham chiếu ổn định để EmployeeRow (memo) không re-render hàng loạt
  const activeDays = useMemo(
    () => (viewMode === 'week' ? WEEK_DAYS : cycleDates.map(d => d.key)),
    [viewMode, cycleDates]
  );

  // Xuất file Excel (.xls) có đầy đủ định dạng
  const handleExportExcel = () => {
    exportScheduleToExcel({
      currentWeek,
      deptName: (pickStore ? filterDept : user?.dept) === 'ALL' ? 'Toan_Bo_Cua_Hang' : (pickStore ? filterDept : user?.dept),
      groupedEmps,
      weekSchedule,
      userName: user?.name
    });
  };

  const handlePrint = () => {
    window.print();
  };

  // Sao chép nhanh lịch làm việc từ tuần trước sang tuần này
  const handleCopyPreviousWeek = () => {
    const parts = currentWeek.split('-').map(Number);
    const prevMon = new Date(parts[0], parts[1] - 1, parts[2]);
    prevMon.setDate(prevMon.getDate() - 7);
    const prevWeekKey = `${prevMon.getFullYear()}-${String(prevMon.getMonth() + 1).padStart(2, '0')}-${String(prevMon.getDate()).padStart(2, '0')}`;

    const prevSun = new Date(prevMon);
    prevSun.setDate(prevMon.getDate() + 6);
    const prevRange = `${String(prevMon.getDate()).padStart(2, '0')}/${String(prevMon.getMonth() + 1).padStart(2, '0')} → ${String(prevSun.getDate()).padStart(2, '0')}/${String(prevSun.getMonth() + 1).padStart(2, '0')}`;

    const curSun = new Date(parts[0], parts[1] - 1, parts[2]);
    curSun.setDate(curSun.getDate() + 6);
    const curRange = `${String(parts[2]).padStart(2, '0')}/${String(parts[1]).padStart(2, '0')} → ${String(curSun.getDate()).padStart(2, '0')}/${String(curSun.getMonth() + 1).padStart(2, '0')}`;

    if (weekLocked) return toast.error('Lịch tuần đã chốt — bấm "Mở lại để sửa" trước khi chép tuần.');

    setCopyPlan({
      prevWeekKey,
      prevRange,
      curRange
    });
  };

  const executeCopyPreviousWeek = async () => {
    if (!copyPlan) return;
    const { prevWeekKey, prevRange, curRange } = copyPlan;
    setCopyPlan(null);

    setIsCopying(true);
    try {
      let sourceSched = schedule[prevWeekKey];
      if (!sourceSched || Object.keys(sourceSched).length === 0) {
        sourceSched = await api.getSchedulesByWeek(prevWeekKey);
      }

      if (!sourceSched || Object.keys(sourceSched).length === 0) {
        return toast.error(`Tuần trước (${prevRange}) chưa có lịch làm việc nào để sao chép!`);
      }

      let targetEmps = employees.filter(e => e.isActive !== false && e.is_active !== false);
      if (filterDept && filterDept !== 'ALL') {
        targetEmps = targetEmps.filter(e => belongsToStore(e.dept, filterDept));
      }

      const destSched = { ...(schedule[currentWeek] || {}) };
      let copiedCount = 0;

      const bulkUpdates = {};
      for (const emp of targetEmps) {
        const srcRow = sourceSched[emp.id];
        if (!srcRow) continue;
        const prevDest = destSched[emp.id] || {};
        const nextRow = { ...prevDest };
        let hasCopiedCell = false;

        for (const dayKey of WEEK_DAYS) {
          const parsedSrc = normalizeShift(srcRow[dayKey]);
          // Không sao chép ca đăng ký chưa duyệt (confirmed=false) hoặc ca đi chi viện cửa hàng khác của tuần cũ
          if (!parsedSrc.shift || parsedSrc.confirmed === false || parsedSrc.covering_store) continue;
          // Nếu tuần mới đã có ca đăng ký của nhân viên mà tuần cũ ngày đó là OFF, ưu tiên giữ đăng ký mới của nhân viên
          const parsedDest = normalizeShift(prevDest[dayKey]);
          if (parsedSrc.shift === 'off' && parsedDest.shift && parsedDest.shift !== 'off') continue;
          nextRow[dayKey] = parsedSrc.shift;
          hasCopiedCell = true;
        }

        if (hasCopiedCell) {
          destSched[emp.id] = nextRow;
          bulkUpdates[emp.id] = nextRow;
          copiedCount++;
        }
      }

      // Lưu hàng loạt lên Supabase thay vì N+1 request
      if (copiedCount > 0) {
        await useStore.getState().applyBulkSchedule(currentWeek, bulkUpdates);
        useStore.getState().appendAdminLog('COPY_SHIFT_WEEK', currentWeek, `${copiedCount} nhân sự`, {
          resourceType: 'shift',
          resourceId: currentWeek,
          storeId: user?.dept || '',
          description: `Sao chép lịch tuần ${currentWeek} · ${copiedCount} NV`
        });
      }

      toast.success(`✅ Đã sao chép lịch làm việc của ${copiedCount} nhân sự sang tuần này (${curRange})!`);
    } catch (err) {
      console.error('Lỗi sao chép lịch:', err);
      toast.error('Không thể sao chép lịch: ' + (err.message || 'Lỗi kết nối'));
    } finally {
      setIsCopying(false);
    }
  };

  // Phase 4: Conflict engine — quét lịch tuần hiện tại của các NV trong phạm vi
  const conflictFindings = useMemo(() => {
    try {
      const weekSched = schedule[currentWeek] || {};
      const ids = new Set(employees.map(e => e.id));
      const scoped = {};
      for (const [id, sh] of Object.entries(weekSched)) {
        if (ids.has(id)) scoped[id] = sh;
      }
      return analyzeWeek(employees, scoped);
    } catch {
      return [];
    }
  }, [employees, schedule, currentWeek]);

  // Phase 4.5: Cảnh báo GIỜ NÀO còn thiếu người (02/12/2026) — tính theo giờ phủ của mọi ca đã xếp so với định biên.
  // Chỉ tính khi xem 1 cửa hàng; "Tất cả cửa hàng" với nhiều cửa hàng thì không gộp (dễ hiểu sai).
  const coverageStoreId = useMemo(() => {
    if (filterDept && filterDept !== 'ALL') return filterDept;
    const ids = visibleDeptIds(user, stores);
    return ids.length === 1 ? ids[0] : null;
  }, [filterDept, user, stores]);
  const dailyStaffingDeficits = useMemo(() => {
    if (viewMode !== 'week' || !coverageStoreId) return {};
    const store = stores.find(s => s.id === coverageStoreId) || { id: coverageStoreId, staffing: null };
    return hourlyCoverageGaps(employees, weekSchedule, coverageStoreId, buildStaffingByDay(store));
  }, [viewMode, coverageStoreId, stores, employees, weekSchedule]);

  // Tổng hợp chỉ số KPI (chỉ tính ca đã chốt tương đồng với Quỹ giờ tuần & cột Tổng giờ)
  const summaryMetrics = useMemo(() => {
    let totalEmps = 0;
    let totalHours = 0;
    let pendingRegHours = 0;
    let totalFT = 0;
    let totalPT = 0;
    let ptOver91Count = 0;

    Object.values(groupedEmps).forEach(emps => {
      emps.forEach(emp => {
        totalEmps++;
        const isPartTime = emp.type === 'STPT' || emp.type === 'PARTTIME' || (emp.role && emp.role.includes('PT'));
        if (isPartTime) totalPT++;
        else totalFT++;

        let empHours = 0;
        const cells = viewMode === 'month'
          ? cycleDates.map(d => schedule[d.weekKey]?.[emp.id]?.[d.dayKey])
          : activeDays.map(d => (weekSchedule[emp.id] || {})[d]);

        cells.forEach(rawVal => {
          if (!rawVal) return;
          const { shift, covering_store, confirmed } = normalizeShift(rawVal);
          if (!shift || shift === 'off') return;

          if (emp.isBorrowedTo && covering_store !== emp.isBorrowedTo) return;
          if (!emp.isBorrowedTo && covering_store) return;

          const h = getShiftHours(shift);
          if (confirmed === false) {
            pendingRegHours += h;
            return;
          }

          empHours += h;
        });

        totalHours += empHours;
        if (isPartTime && (viewMode === 'month' ? empHours > 91 : empHours > 23)) {
          ptOver91Count++;
        }
      });
    });

    return { totalEmps, totalHours, pendingRegHours, totalFT, totalPT, ptOver91Count };
  }, [groupedEmps, weekSchedule, activeDays, viewMode, cycleDates, schedule]);

  const scrollToGrid = useCallback(() => {
    document.getElementById('schedule-grid-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  return (
    <div className="space-y-3 w-full max-w-full">
      {/* 1. Modal Components */}
      <Suspense fallback={null}>
        <AddEmployeeModal isOpen={showAddEmp} onClose={() => setShowAddEmp(false)} />
        {React.createElement(AddStoreModal, { isOpen: showAddStore, onClose: () => setShowAddStore(false) })}
        <TransferModal isOpen={showTransfer} onClose={() => setShowTransfer(false)} />
        <PTOvertimeModal isOpen={showPTOvertime} onClose={() => setShowPTOvertime(false)} />
        <ImportScheduleModal
          isOpen={showImportSchedule}
          onClose={() => setShowImportSchedule(false)}
          currentWeek={currentWeek}
        />
        <ShiftSwapListModal
          isOpen={showSwapList}
          onClose={() => setShowSwapList(false)}
          currentWeek={currentWeek}
        />
        <AISchedulerModal
          isOpen={showAIScheduler}
          onClose={() => setShowAIScheduler(false)}
          currentWeek={currentWeek}
          storeId={filterDept}
        />
        <VulnerabilityRadarModal
          isOpen={showRadarModal}
          onClose={() => setShowRadarModal(false)}
          radarResults={radarResults}
          storeName={currentStoreInfo?.name || filterDept}
          currentWeek={currentWeek}
        />
        <RegistrationDeadlineModal
          isOpen={showDeadlineModal}
          onClose={() => setShowDeadlineModal(false)}
          storeId={flowStore === 'ALL' ? (user?.dept || stores[0]?.id) : flowStore}
          weekDate={currentWeek}
        />
      </Suspense>
      <AICopilotDrawer
        isOpen={showAICopilot}
        onClose={() => setShowAICopilot(false)}
        currentWeek={currentWeek}
        storeId={filterDept}
      />

      {/* 2. Sticky Top Toolbar — luôn ghim trên cùng khi cuộn xuống bảng lịch */}
      <div className="sticky top-0 z-30 print:hidden">
        <Toolbar
          search={search}
          setSearch={setSearch}
          filterDept={filterDept}
          setFilterDept={setFilterDept}
          filterRole={filterRole}
          setFilterRole={setFilterRole}
          disableDeptFilter={false}
          onOpenAddEmp={() => setShowAddEmp(true)}
          onOpenAddStore={() => setShowAddStore(true)}
          onOpenTransfer={() => setShowTransfer(true)}
          onOpenPTOvertime={() => setShowPTOvertime(true)}
          viewMode={viewMode}
          setViewMode={setViewMode}
          rightActions={
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCompactTopPanels(v => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                title={compactTopPanels ? 'Hiện lại các bảng phân tích phía trên' : 'Thu gọn các bảng phân tích để đưa Bảng lịch lên cao'}
              >
                {compactTopPanels ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                <span className="hidden sm:inline">{compactTopPanels ? 'Hiện phân tích' : 'Thu gọn trên'}</span>
              </button>
              <button
                type="button"
                onClick={scrollToGrid}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                title="Cuộn thẳng tới Bảng xếp lịch"
              >
                <span>Bảng lịch ↓</span>
              </button>
            </div>
          }
        />
      </div>

      <div className="print:hidden px-2 pt-1 space-y-2">
        <WeekFlowBar storeId={flowStore} weekDate={currentWeek} />
        {viewMode === 'week' && coverageStoreId && <StaffingQuickEdit store={stores.find(st => st.id === coverageStoreId) || { id: coverageStoreId, staffing: null }} />}
        <StoreHoursBudget stores={stores.filter(s => allowedFlow.has(s.id) && (flowStore === 'ALL' || s.id === flowStore))} employees={employees} schedule={weekSchedule} week={currentWeek} />
        <ConflictPanel findings={conflictFindings} />
      </div>

      {/* 3. Tinh gọn: Thanh trạng thái nhanh (Quick KPI Strip) & Thanh thao tác (Quick Action Bar) */}
      <div className="print:hidden px-2 space-y-2">
        {/* KPI Strip: Hiển thị súc tích số liệu cốt lõi, loại bỏ các chữ giải thích dài dòng */}
        <div className="bg-white p-2.5 rounded-xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            {/* Nhân sự */}
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-md bg-blue-50 text-blue-600"><Users size={15} /></span>
              <span className="text-slate-500 font-medium">Nhân sự:</span>
              <span className="font-mono font-black text-slate-800 text-sm">{summaryMetrics.totalEmps}</span>
              <span className="text-[11px] text-slate-400 font-semibold">({summaryMetrics.totalFT} FT · {summaryMetrics.totalPT} PT)</span>
            </div>

            <div className="hidden sm:block h-3.5 w-px bg-slate-200" />

            {/* Tổng giờ */}
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-md bg-emerald-50 text-emerald-600"><Clock size={15} /></span>
              <span className="text-slate-500 font-medium">Phân ca:</span>
              <span className="font-mono font-black text-emerald-700 text-sm">{summaryMetrics.totalHours}h</span>
              {summaryMetrics.pendingRegHours > 0 && (
                <span
                  className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md"
                  title="Giờ nhân viên đăng ký chờ chốt"
                >
                  +{summaryMetrics.pendingRegHours}h chờ duyệt
                </span>
              )}
            </div>

            <div className="hidden sm:block h-3.5 w-px bg-slate-200" />

            {/* Radar an ninh ca trực */}
            <button
              type="button"
              onClick={() => setShowRadarModal(true)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold text-[11px] transition-all cursor-pointer ${
                radarResults.hasCritical
                  ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  : radarResults.warningCount > 0
                    ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
              title="Bấm để kiểm tra radar an ninh & định biên ca"
            >
              {radarResults.hasCritical ? (
                <ShieldAlert size={14} className="text-rose-600 animate-pulse" />
              ) : radarResults.warningCount > 0 ? (
                <AlertTriangle size={14} className="text-amber-600" />
              ) : (
                <ShieldCheck size={14} className="text-emerald-600" />
              )}
              <span>
                {radarResults.hasCritical
                  ? `${radarResults.criticalCount} ca đêm rủi ro`
                  : radarResults.warningCount > 0
                    ? `${radarResults.warningCount} ca cần lưu ý`
                    : 'Ca trực an toàn'}
              </span>
              <span className="text-slate-400 font-normal">↗</span>
            </button>
          </div>

          {/* Toggle mở phân tích chi tiết nếu SM cần xem sâu */}
          <button
            type="button"
            onClick={() => setCompactTopPanels(v => !v)}
            className="text-[11px] font-bold text-slate-500 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {compactTopPanels ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            <span>{compactTopPanels ? 'Hiện phân tích sâu' : 'Thu gọn phân tích'}</span>
          </button>
        </div>

        {/* Action Bar: Thanh công cụ ngang tinh gọn, gom toàn bộ thao tác vào 1 dòng trực quan */}
        <div className="bg-white p-2 rounded-xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2">
          {/* Nhóm Xếp ca cốt lõi */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="primary"
              onClick={() => setShowAIScheduler(true)}
              className="text-xs py-1.5 px-3 font-bold"
              title="Chọn ca nhân viên đã đăng ký và kiểm tra khung giờ thiếu người"
              data-testid="open-scheduler"
            >
              <Sparkles size={13} className="shrink-0" />
              <span>Gợi ý xếp lịch</span>
            </Button>

            <button
              type="button"
              onClick={() => setShowSwapList(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Xem và duyệt các yêu cầu đổi ca"
            >
              <RefreshCw size={13} className="text-slate-500 shrink-0" />
              <span>Đổi ca</span>
              {pendingManagerSwapsCount > 0 && (
                <span className="px-1.5 py-0.2 bg-rose-500 text-white rounded-full text-[10px] font-black">
                  {pendingManagerSwapsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyPreviousWeek}
              disabled={isCopying || weekLocked}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs disabled:opacity-40 cursor-pointer active:scale-95"
              title="Sao chép toàn bộ ca từ tuần trước sang tuần này"
            >
              <Copy size={13} className="text-slate-500 shrink-0" />
              <span>{isCopying ? 'Đang chép...' : 'Chép tuần trước'}</span>
            </button>

            <div className="hidden sm:block h-4 w-px bg-slate-200 mx-0.5" />

            {/* Nhóm Điều phối */}
            <button
              type="button"
              onClick={() => setShowTransfer(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-orange-50 text-slate-700 hover:text-orange-700 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Điều chuyển / Mượn nhân sự giữa các cửa hàng"
            >
              <ArrowRightLeft size={13} className="text-orange-600 shrink-0" />
              <span>Chi viện</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddEmp(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Thêm nhân viên mới"
            >
              <UserPlus size={13} className="text-blue-600 shrink-0" />
              <span>Thêm NV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowDeadlineModal(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Thiết lập hạn nộp lịch tuần cho nhân viên"
            >
              <Clock size={13} className="text-indigo-600 shrink-0" />
              <span>Hạn nộp</span>
            </button>
          </div>

          {/* Nhóm Xuất file & Tiện ích */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAICopilot(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Mở trợ lý AI"
            >
              <Bot size={13} className="shrink-0" />
              <span>Trợ lý AI</span>
            </button>

            <button
              type="button"
              onClick={() => setShowImportSchedule(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-amber-50 text-amber-800 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Nhập lịch từ file Excel"
            >
              <Upload size={13} className="text-amber-600 shrink-0" />
              <span>Nhập Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Xuất file Excel"
            >
              <Download size={13} className="shrink-0" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={() => exportScheduleToPDF(currentWeek, allVisibleEmployees, schedule[currentWeek] || {}, filterDept)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="Xuất file PDF"
            >
              <FileText size={13} className="shrink-0" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
              title="In bảng lịch"
            >
              <Printer size={13} className="text-slate-600 shrink-0" />
              <span>In</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3.5 Bảng phân tích chi tiết (chỉ bung ra khi SM bấm 'Hiện phân tích sâu') */}
      {!compactTopPanels && (
        <div className="space-y-2.5 px-2 print:hidden animate-in fade-in duration-200">
          <ScheduleQualityPanel employees={employees} week={currentWeek} storeId={filterDept} />
          {isManager && <ShiftAnalyticsBoard employees={employees} stores={stores} user={user} storeId={filterDept} currentWeek={currentWeek} />}
          <StaffingGapTable
            employees={employees}
            weekSchedule={weekSchedule}
            filterDept={filterDept}
          />
        </div>
      )}

      {/* 4. Main Schedule Grid Table */}
      <div id="schedule-grid-section" className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:border-none print:shadow-none mx-2">

        {/* Shift Color Legend & Inline Week Navigator + Table Controls Bar */}
        <div className="bg-slate-50/95 px-3 sm:px-4 py-2.5 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 text-xs print:hidden">

          {/* Shift Color Legend: Chú thích màu tinh gọn dạng dot nhỏ */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 max-w-full pb-0.5 text-[11px] text-slate-600 font-medium">
            <span className="font-bold text-slate-700 flex items-center gap-1">🎨 Ca:</span>
            {/* Màu lấy trực tiếp từ SHIFTS để chú thích luôn khớp màu ô ca */}
            {[['6-14', 'Sáng (6-14)'], ['14-22', 'Chiều (14-22)'], ['22-6', 'Đêm (22-6)'], ['HC', 'HC (8-17)'], ['6-10', '4h'], ['off', 'OFF']].map(([code, text]) => (
              <span key={code} className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2.5 h-2.5 rounded-full border border-slate-300 shadow-2xs" style={{ backgroundColor: SHIFTS[code]?.bg }}></span> {text}</span>
            ))}
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-2xs"></span> Chi viện</span>
          </div>

          {/* Inline Week Switcher + View Mode Toggle + Table Zoom Controls */}
          <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">

            {/* Sync Status Indicator */}
            <div className="flex items-center gap-1 text-[11px] font-bold">
              {syncStatus === 'saving' && (
                <span className="text-amber-600 flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  <RefreshCw size={12} className="animate-spin" /> Đang lưu...
                </span>
              )}
              {syncStatus === 'saved' && (
                <span className="text-emerald-600 flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  <CheckCircle2 size={12} /> Đã lưu
                </span>
              )}
              {syncStatus === 'error' && (
                <span className="text-red-600 flex items-center gap-1 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                  <AlertCircle size={12} /> Lưu thất bại
                </span>
              )}
            </div>

            {/* View Mode: Tuần vs Tháng */}
            <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg border border-slate-300/70">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === 'week' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tuần
              </button>
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                  viewMode === 'month' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tháng
              </button>
            </div>

            {/* Table Zoom Controller */}
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={tableZoom <= 0.6}
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer transition-colors"
                title="Thu nhỏ bảng (Zoom out)"
                aria-label="Thu nhỏ bảng lịch"
              >
                <ZoomOut size={14} />
              </button>

              <button
                type="button"
                onClick={handleZoomReset}
                className="px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                title="Bấm để đặt lại kích thước 100%"
              >
                {Math.round(tableZoom * 100)}%
              </button>

              <button
                type="button"
                onClick={handleZoomIn}
                disabled={tableZoom >= 1.4}
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 cursor-pointer transition-colors"
                title="Phóng to bảng (Zoom in)"
                aria-label="Phóng to bảng lịch"
              >
                <ZoomIn size={14} />
              </button>

              <div className="w-[1px] h-3.5 bg-slate-200 mx-0.5" />

              <button
                type="button"
                onClick={handleZoomFit}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-bold transition-colors cursor-pointer"
                title="Tự động thu phóng bảng để vừa khít màn hình"
              >
                <Maximize2 size={12} />
                <span>Vừa màn hình</span>
              </button>
            </div>

          </div>
        </div>

        {/* Print Header */}
        <div className="hidden print:block p-4 border-b border-slate-300 text-center">
          <h1 className="text-xl font-bold uppercase tracking-wider text-black">
            BẢNG PHÂN CÔNG LỊCH LÀM VIỆC - {viewMode === 'week' ? `TUẦN ${currentWeek}` : 'THEO THÁNG'}
          </h1>
          <p className="text-xs text-slate-600 mt-1">Hệ thống Quản lý Phân ca & Chấm công OFC</p>
        </div>

        <div className="overflow-x-auto excel-table-container touch-auto">
          <table
            data-testid="current-schedule" aria-label={`Lịch ca tuần ${currentWeek}`}
            className="w-full text-left border-collapse origin-top-left transition-[zoom] duration-150"
            style={{ zoom: tableZoom }}
          >
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 text-slate-700 h-9">
                <th className="hidden sm:table-cell min-w-[48px] w-[48px] max-w-[48px] text-center font-bold text-slate-600 text-xs sticky left-0 z-20 bg-slate-100 border-r border-slate-300">STT</th>
                <th className="hidden lg:table-cell min-w-[96px] w-[96px] max-w-[96px] text-center font-bold text-slate-600 text-xs sticky left-[48px] z-20 bg-slate-100 border-r border-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]">Mã NV</th>
                <th className="min-w-[125px] sm:min-w-[150px] md:min-w-[192px] w-[125px] sm:w-[150px] md:w-[192px] max-w-[125px] sm:max-w-[150px] md:max-w-[192px] text-left font-bold text-slate-800 text-xs sticky left-0 sm:left-[48px] lg:left-[144px] z-20 bg-slate-100 border-r border-slate-300 shadow-[3px_0_6px_-2px_rgba(0,0,0,0.12)] pl-2">Họ và Tên</th>
                <th className="hidden lg:table-cell min-w-[96px] w-[96px] max-w-[96px] text-center font-bold text-slate-600 text-xs sticky z-20 bg-slate-100 border-r border-slate-300 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]" style={{ left: '336px' }}>Vị trí</th>

                {/* Dynamic Day Headers */}
                {activeDays.map((day, idx) => {
                  let isToday = false;
                  let dateStr = '';
                  let cell = null;
                  if (viewMode === 'month') {
                    cell = cycleDates[idx];
                    dateStr = cell?.display || '';
                    const now = new Date();
                    isToday = cell && cell.dateObj.toDateString() === now.toDateString();
                  } else if (currentWeek) {
                    const parts = currentWeek.split('-');
                    const y = parseInt(parts[0], 10);
                    const m = parseInt(parts[1], 10);
                    const d = parseInt(parts[2], 10);
                    const curr = new Date(y, m - 1, d);
                    curr.setDate(curr.getDate() + idx);

                    const now = new Date();
                    isToday = curr.getDate() === now.getDate() && curr.getMonth() === now.getMonth() && curr.getFullYear() === now.getFullYear();
                    dateStr = `${curr.getDate().toString().padStart(2, '0')}/${(curr.getMonth() + 1).toString().padStart(2, '0')}`;
                  }

                  const dayLabel = viewMode === 'month' ? (cell?.dayKey || day) : day;
                  const isSunday = dayLabel === 'CN';
                  const dayDeficits = viewMode === 'week' ? dailyStaffingDeficits[day] : null;
                  const hasDeficit = dayDeficits && dayDeficits.length > 0;

                  return (
                    <th
                      key={day}
                      className={`min-w-[72px] max-w-[85px] text-center font-bold border-r border-slate-300 py-1 px-0.5 transition-colors ${
                        isToday
                          ? 'bg-blue-200/90 text-blue-950 font-black ring-1 ring-blue-500'
                          : (isSunday ? 'bg-orange-50/80 text-orange-950' : 'bg-slate-200 text-slate-700')
                      }`}
                      title={`${dayLabel} ngày ${dateStr}${hasDeficit ? ` · Thiếu người: ${dayDeficits.map(d => (d.actual === 0 ? `${d.label} chưa có ai` : `${d.label} cần ${d.required}, có ${d.actual}`)).join('; ')}` : ''}`}
                    >
                      <div className="flex flex-col items-center justify-center leading-tight">
                        <span className={`text-xs font-black ${isSunday ? 'text-rose-600' : ''}`}>
                          {dayLabel}
                        </span>
                        {dateStr && <span className="text-[10px] font-mono font-bold opacity-80 mt-0.5">{dateStr}</span>}
                        {isToday && (
                          <span className="text-[10px] uppercase tracking-tighter bg-blue-600 text-white px-1 rounded font-black mt-0.5 shadow-2xs">
                            Hôm nay
                          </span>
                        )}
                        {hasDeficit && (
                          <span data-testid={`hour-gaps-${day}`}
                            className="mt-1 w-full rounded-md bg-rose-100 text-rose-800 border border-rose-300 px-0.5 py-0.5 text-[9.5px] font-bold leading-tight"
                            aria-label={`Thiếu người ${dayLabel}: ${dayDeficits.map(d => (d.actual === 0 ? `${d.label} chưa có ai` : `${d.label} có ${d.actual}/cần ${d.required}`)).join(', ')}`}
                          >
                            <span className="flex items-center justify-center gap-0.5"><AlertTriangle size={9} className="shrink-0" aria-hidden="true" />{dayDeficits.every(d => d.actual === 0) ? 'Chưa có người' : 'Thiếu người'}</span>
                            {dayDeficits.slice(0, 3).map(d => (
                              <span key={d.start} className="block whitespace-nowrap tabular-nums font-semibold">{d.label}<span className="block font-medium">{d.actual === 0 ? 'chưa có ai' : `có ${d.actual}/cần ${d.required}`}</span></span>
                            ))}
                            {dayDeficits.length > 3 && <span className="block font-semibold">+{dayDeficits.length - 3} khung</span>}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
                <th className="min-w-[80px] w-[80px] max-w-[80px] text-center font-bold text-slate-800 text-xs">Tổng giờ</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(groupedEmps).length === 0 ? (
                <tr>
                  <td colSpan={5 + activeDays.length} className="p-8 text-center text-slate-400">
                    Không tìm thấy nhân viên nào phù hợp bộ lọc
                  </td>
                </tr>
              ) : (
                (() => {
                  let absoluteRowIdx = 0;
                  return Object.entries(groupedEmps).map(([dept, emps]) => (
                    <React.Fragment key={dept}>
                      {/* Department Header Row */}
                      <tr className="bg-slate-100/90 border-y border-slate-300">
                        <td colSpan={5 + activeDays.length} className="sticky left-0 z-10 border-r-0 py-1.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-blue-700 text-white shadow-xs">
                              🏪 Cửa hàng: {dept}
                            </span>
                            <span className="text-xs text-slate-600 font-semibold">
                              ({emps.length} nhân sự)
                            </span>
                          </div>
                        </td>
                      </tr>

                      {/* Employees Rows */}
                      {emps.map((emp, idx) => {
                        const empSched = viewMode === 'month'
                          ? Object.fromEntries(cycleDates.map(d => [d.key, schedule[d.weekKey]?.[emp.id]?.[d.dayKey] || '']))
                          : (weekSchedule[emp.id] || {});

                        let isDraftRow = false;
                        if (viewMode === 'week') {
                          const wKey = weekRecordKey(flowStore === 'ALL' ? '' : flowStore, currentWeek);
                          const currentWeekStatus = (scheduleWeeks || {})[wKey]?.status || 'draft';
                          isDraftRow = currentWeekStatus !== 'approved';
                        }

                        const currentRow = absoluteRowIdx++;
                        return (
                          <EmployeeRow
                            key={emp.id + (emp.isBorrowedTo ? `_borrowed_${emp.isBorrowedTo}` : '')}
                            emp={emp}
                            empSched={empSched}
                            idx={idx}
                            absoluteRowIdx={currentRow}
                            handleShiftChange={handleShiftChange}
                            isAdmin={canEditGrid}
                            canEdit={canEditGrid}
                            days={activeDays}
                            isDraft={isDraftRow}
                          />
                        );
                      })}
                    </React.Fragment>
                  ));
                })()
              )}
            </tbody>

            {/* Real-time Tracker Bar: Tinh gọn, chỉ hiện số giờ và badge màu, bỏ chữ rườm rà */}
            <tfoot className="sticky bottom-0 z-30 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] print:hidden">
              <tr className="bg-slate-800 text-white border-t-2 border-slate-900">
                <td colSpan={4} className="py-2 px-3 text-right font-bold text-xs sticky left-0 z-40 bg-slate-800 border-r border-slate-700">
                  <div className="flex items-center justify-end gap-1.5 text-slate-300">
                    <Sparkles size={13} className="text-amber-400" />
                    <span>Quỹ giờ ngày:</span>
                  </div>
                </td>
                {activeDays.map((day, idx) => {
                  let dailyTotal = 0;
                  let dailyPendingReg = 0;
                  Object.values(groupedEmps).forEach(emps => {
                    emps.forEach(emp => {
                      let shiftVal = '';
                      if (viewMode === 'month') {
                        const d = cycleDates[idx];
                        shiftVal = schedule[d.weekKey]?.[emp.id]?.[d.dayKey] || '';
                      } else {
                        shiftVal = (weekSchedule[emp.id] || {})[day];
                      }
                      if (!shiftVal) return;
                      const { shift, covering_store, confirmed } = normalizeShift(shiftVal);
                      if (!shift || shift === 'off') return;
                      if (emp.isBorrowedTo && covering_store !== emp.isBorrowedTo) return;
                      if (!emp.isBorrowedTo && covering_store) return;

                      const h = getShiftHours(shift);
                      if (confirmed === false) {
                        dailyPendingReg += h;
                        return;
                      }
                      dailyTotal += h;
                    });
                  });

                  const configuredWeeklyLimit = storeHoursLimit(currentStoreInfo);
                  const dailyStandardLimit = Math.max(48, configuredWeeklyLimit ? Math.round(configuredWeeklyLimit / 7) : 48);

                  let badgeClass = "bg-slate-700 text-slate-400 border border-slate-600";
                  let statusTitle = "Chưa có ca";
                  if (dailyTotal > 0) {
                    if (dailyTotal <= 40) {
                      badgeClass = "bg-emerald-500 text-white ring-1 ring-emerald-400";
                      statusTitle = "Tối ưu";
                    } else if (dailyTotal <= dailyStandardLimit) {
                      badgeClass = "bg-blue-500 text-white ring-1 ring-blue-400";
                      statusTitle = "Đạt chuẩn";
                    } else {
                      badgeClass = "bg-rose-500 text-white ring-1 ring-rose-400";
                      statusTitle = "Vượt quỹ";
                    }
                  }

                  return (
                    <td key={day} className="text-center p-1.5 border-r border-slate-700 bg-slate-800/95 backdrop-blur">
                      <div className="flex flex-col items-center justify-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-black tracking-wide ${badgeClass}`}
                          title={`${statusTitle}: ${dailyTotal}h (chuẩn ${dailyStandardLimit}h)`}
                        >
                          {dailyTotal}h
                        </span>
                        {dailyPendingReg > 0 && (
                          <span
                            className="text-[10px] font-semibold text-amber-300 leading-none mt-1"
                            title={`${dailyPendingReg}h nhân viên đăng ký chờ chốt`}
                          >
                            +{dailyPendingReg}h ĐK
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
                <td className="bg-slate-900 border-l border-slate-700 px-1.5 py-1.5 text-center">
                  <div className="flex flex-col items-center justify-center leading-tight">
                    <span
                      className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-black font-mono"
                      title="Tổng giờ đã phân ca chính thức"
                    >
                      {summaryMetrics.totalHours}h
                    </span>
                    {summaryMetrics.pendingRegHours > 0 ? (
                      <span
                        className="text-[10px] font-bold text-amber-300 mt-1"
                        title="Tổng giờ nhân viên đăng ký chờ chốt"
                      >
                        +{summaryMetrics.pendingRegHours}h ĐK
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold mt-0.5">
                        Tổng
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal xác nhận sao chép lịch tuần */}
      <ConfirmModal
        isOpen={!!copyPlan}
        onClose={() => setCopyPlan(null)}
        title="Sao chép lịch tuần trước"
        message={`Sao chép toàn bộ ca làm việc từ tuần trước (${copyPlan?.prevRange}) sang tuần này (${copyPlan?.curRange})?\n\n💡 Các ca làm việc hiện tại của tuần này sẽ được cập nhật đồng bộ.`}
        variant="info"
        confirmText="Sao chép ngay"
        onConfirm={executeCopyPreviousWeek}
      />
    </div>
  );
}
