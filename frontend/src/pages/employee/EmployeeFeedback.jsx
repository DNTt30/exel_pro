import React, { useState, useMemo, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../../store/useStore';
import { Send, Image as ImageIcon, Clock, XCircle, AlertTriangle, FileText, History, Sparkles, Search, Upload } from 'lucide-react';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatISODate } from '../../data/constants';
import { calculateCycleConfirmedHours } from '../../utils/timesheetValues';
import { getPayrollCycleDates, getPayrollCycleFromWeek, parseDateDetails } from '../../utils/dateHelper';
import { usePayrollRules } from '../../hooks/usePayrollRules';
import { compensationMinDate, formatCloseAt, isCycleClosed, salaryReportCycles } from '../../utils/payrollRules';
import ActualShiftField, { isValidActualShift, shiftHours } from '../../components/employee/ActualShiftField';
import { normalizeShift } from '../../utils/shiftHelper';
import { compressImage } from '../../utils/compressImage';
import EvidenceLink from '../../components/ui/EvidenceLink';
import { useShallow } from 'zustand/react/shallow';
import { toast } from '../../components/ui/toastStore';

export default function EmployeeFeedback() {
  const { user, addFeedback, feedbacks, currentWeek, schedule, attendance, ensureWeeksLoaded, loadAttendanceRange } = useStore(useShallow((s) => ({ user: s.user, addFeedback: s.addFeedback, feedbacks: s.feedbacks, currentWeek: s.currentWeek, schedule: s.schedule, attendance: s.attendance, ensureWeeksLoaded: s.ensureWeeksLoaded, loadAttendanceRange: s.loadAttendanceRange })));
  const myFeedbacks = feedbacks.filter(fb => fb.empId === user?.id);

  const isPT = user?.type === 'PARTTIME' || user?.type === 'STPT' || (user?.role && user?.role.includes('PT'));

  // 1. Tính tổng giờ tháng chu kỳ 26-25 của nhân viên
  const payrollCycle = useMemo(() => getPayrollCycleFromWeek(currentWeek), [currentWeek]);
  const cycleDates = useMemo(
    () => getPayrollCycleDates(payrollCycle.year, payrollCycle.month),
    [payrollCycle]
  );

  useEffect(() => {
    const uniqueWeeks = [...new Set(cycleDates.map(d => d.weekKey))];
    ensureWeeksLoaded?.(uniqueWeeks)?.catch?.(() => {});
    const fromKey = cycleDates[0]?.key;
    const toKey = cycleDates[cycleDates.length - 1]?.key;
    if (fromKey && toKey) loadAttendanceRange?.(fromKey, toKey)?.catch?.(() => {});
  }, [cycleDates, ensureWeeksLoaded, loadAttendanceRange]);
  const monthTotalHours = useMemo(() => calculateCycleConfirmedHours({ empId: user?.id, cycleDates, schedule, attendance }), [schedule, attendance, cycleDates, user?.id]);

  const isOver91 = isPT && monthTotalHours > 91;

  // Form State
  const [sending, setSending] = useState(false);
  const [reportType, setReportType] = useState('STANDARD'); // 'STANDARD' | 'PT_OVERTIME' | 'SALARY' (báo sai lương sau chốt công)
  // Quy định chốt công do Admin cài (03/12/2026); chưa tải được thì dùng mặc định 17:30 ngày 10.
  const payrollRules = usePayrollRules();
  const salaryCycles = useMemo(() => salaryReportCycles(payrollRules, new Date()), [payrollRules]);
  const [salaryCycleKey, setSalaryCycleKey] = useState('');
  const [salaryKind, setSalaryKind] = useState('Thiếu công / thiếu giờ');
  const [salaryHours, setSalaryHours] = useState('');
  const [salaryAmount, setSalaryAmount] = useState('');
  const salaryCycle = salaryCycles.find(c => c.key === salaryCycleKey) || salaryCycles[0] || null;
  const [date, setDate] = useState('');
  const [issue, setIssue] = useState('Quên chấm công (In/Out)');
  const [note, setNote] = useState('');
  const [actualShift, setActualShift] = useState('');
  const needsShift = reportType === 'STANDARD' && issue !== 'Khác';
  const [imageUrl, setImageUrl] = useState('');
  const [imagePreview, setImagePreview] = useState('');

  const location = useLocation();
  const prefill = location.state?.prefill;

  useEffect(() => {
    if (prefill) {
      if (prefill.date) {
        let d = prefill.date;
        if (d.includes('/')) {
          const parts = d.split('/');
          if (parts.length === 3) {
            d = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
          }
        }
        setDate(d);
      }
      if (prefill.shift) {
        setIssue('Sai ca / Lệch giờ thực tế');
        setNote(`Báo lỗi ca ${prefill.shift} ngày ${prefill.date || ''}. Giờ thực tế làm việc: `);
      }
      toast.info(`Đã tự động nạp thông tin ca ${prefill.shift || ''} ngày ${prefill.date || ''}!`);
    }
  }, [prefill]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      toast.error('Chỉ gửi được file ảnh (chụp màn hình, ảnh chụp).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error('Ảnh quá lớn (tối đa 15MB)!');
      return;
    }
    try {
      // Thu nhỏ trước khi gửi để SM mở xem nhanh (03/12/2026).
      const dataUrl = await compressImage(file);
      setImagePreview(dataUrl);
      setImageUrl(dataUrl);
    } catch {
      toast.error('Không đọc được ảnh, thử chọn ảnh khác.');
    }
  };

  const handleRemoveImage = () => {
    setImagePreview('');
    setImageUrl('');
  };

  // Fields dành riêng cho Part-time vượt 91h
  const [overtimeHours, setOvertimeHours] = useState(monthTotalHours > 91 ? `${monthTotalHours}` : '92');
  const [overtimeReason, setOvertimeReason] = useState('Hỗ trợ cửa hàng khác đi chi viện');
  const [overtimeStore, setOvertimeStore] = useState(user?.dept || '');

  // Search in History
  const [historySearch, setHistorySearch] = useState('');

  // QW-1: Tính ngày max cho datepicker — khóa ngày quá hạn chốt công (mùng 10)
  const dateInputMax = useMemo(() => {
    const today = new Date();
    const todayStr = formatISODate(today);
    // Nếu hôm nay > 10: chỉ cho chọn từ ngày 1 tháng này trở đi (không cho chọn tháng trước)
    if (today.getDate() > 10) {
      return todayStr; // max = hôm nay, min sẽ là ngày 1 tháng này
    }
    return todayStr; // max luôn = hôm nay
  }, []);

  const dateInputMin = useMemo(() => compensationMinDate(payrollRules, new Date()), [payrollRules]);
  const filteredFeedbacks = useMemo(() => {
    if (!historySearch) return myFeedbacks;
    const s = historySearch.toLowerCase();
    return myFeedbacks.filter(fb => 
      (fb.issue && fb.issue.toLowerCase().includes(s)) ||
      (fb.date && fb.date.toLowerCase().includes(s)) ||
      (fb.note && fb.note.toLowerCase().includes(s))
    );
  }, [myFeedbacks, historySearch]);

  const handleQuickPTOvertimeFill = () => {
    setReportType('PT_OVERTIME');
    setIssue('Giải trình / Báo bù vượt hạn mức 91h (Part-Time)');
    setDate(formatISODate(new Date()));
    setOvertimeHours(`${monthTotalHours > 0 ? monthTotalHours : 92}`);
    setNote(`Em làm Part-time có tổng giờ làm trong chu kỳ lương là ${monthTotalHours}h (vượt định mức 91h). Kính gửi C&B và SM duyệt công cho em.`);
  };

  // Ca trên lịch của ngày được chọn, để NV đối chiếu khi ghi ca thực tế.
  const dateInfo = useMemo(() => (date ? parseDateDetails(date) : null), [date]);
  useEffect(() => {
    if (dateInfo?.weekMonday) ensureWeeksLoaded?.([dateInfo.weekMonday])?.catch?.(() => {});
  }, [dateInfo?.weekMonday, ensureWeeksLoaded]);
  const scheduledShift = useMemo(() => {
    const cell = normalizeShift(dateInfo?.weekMonday ? schedule?.[dateInfo.weekMonday]?.[user?.id]?.[dateInfo.dayKey] : '');
    return cell.confirmed && cell.shift && cell.shift !== 'off' ? cell.shift : '';
  }, [dateInfo, schedule, user?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!date && reportType === 'STANDARD') return toast.error('Vui lòng chọn ngày phát sinh lỗi');
    if (reportType === 'SALARY') {
      if (!salaryCycle) return toast.error('Không còn kỳ lương nào trong thời gian được báo sai lương.');
      if (!note.trim()) return toast.error('Vui lòng ghi rõ sai chỗ nào (ngày nào, thiếu bao nhiêu)');
    }

    // Kiểm tra hạn chốt công (Admin cài trong Cài đặt đơn vị)
    if (reportType === 'STANDARD' && date && isCycleClosed(date, payrollRules, new Date())) {
      return toast.error(`Kỳ công này đã chốt (${payrollRules.closeTime} ngày ${payrollRules.closeDay} tháng sau). ${payrollRules.salaryReportEnabled ? 'Nếu lương bị sai, chọn "Báo sai lương".' : 'Vui lòng liên hệ SM.'}`);
    }

    if (needsShift && !isValidActualShift(actualShift)) {
      return toast.error('Vui lòng chọn ca làm thực tế (giờ vào – giờ ra) để SM đối chiếu');
    }

    let finalIssue = issue;
    let finalNote = note;

    let reportDate = date || formatISODate(new Date());
    let extra = needsShift ? { shift: actualShift, hours: shiftHours(actualShift) } : {};
    if (reportType === 'SALARY') {
      // Kỳ đã khóa: ghi ngày cuối kỳ để SM/C&B biết kỳ nào; shift 'SAI_LUONG' → duyệt không sửa lịch.
      finalIssue = `Báo sai lương kỳ ${salaryCycle.label}: ${salaryKind}`;
      const diff = [salaryHours && `${salaryHours} giờ`, salaryAmount && `${Number(salaryAmount).toLocaleString('vi-VN')} đ`].filter(Boolean).join(', ');
      finalNote = `[SAI LƯƠNG kỳ ${salaryCycle.label}] ${salaryKind}${diff ? `. Chênh: ${diff}` : ''}. ${note.trim()}`;
      reportDate = salaryCycle.end;
      extra = { shift: 'SAI_LUONG', ...(Number(salaryHours) > 0 ? { hours: Number(salaryHours) } : {}) };
    }
    if (reportType === 'PT_OVERTIME') {
      finalIssue = 'Giải trình / Báo bù vượt hạn mức 91h (Part-Time)';
      finalNote = `[VƯỢT 91H PT] Tổng giờ: ${overtimeHours}h | Lý do: ${overtimeReason} | Cửa hàng: ${overtimeStore}. ${note ? `Ghi chú thêm: ${note}` : ''}`;
    }
    
    // Chỉ báo thành công + xóa form khi máy chủ đã nhận (02/12/2026): trước đây không chờ kết quả
    // nên lỗi mạng vẫn hiện "thành công" và mất nội dung đã gõ.
    setSending(true);
    try {
    await addFeedback({
      empId: user.id,
      empName: user.name,
      dept: user.dept,
      empRole: user.role,
      empType: user.type,
      week: currentWeek,
      date: reportDate,
      issue: finalIssue,
      note: finalNote,
      imageUrl,
      ...extra,
      isPTOvertime: reportType === 'PT_OVERTIME',
      overtimeHours: reportType === 'PT_OVERTIME' ? parseFloat(overtimeHours) || 0 : undefined
    });
    } catch {
      return; // addFeedback đã báo lỗi; giữ nguyên nội dung để gửi lại
    } finally {
      setSending(false);
    }

    setDate('');
    setNote('');
    setActualShift('');
    setSalaryHours('');
    setSalaryAmount('');
    setImageUrl('');
    toast.success('Đã gửi báo cáo thành công! Vui lòng chờ Quản lý và phòng C&B duyệt.');
  };

  return (
    <div className="flex flex-col shrink-0 md:shrink md:h-full bg-slate-50 relative md:overflow-y-auto p-4 sm:p-6 space-y-6 w-full animate-in fade-in duration-200">
      
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-blue-50 text-blue-600 font-bold">
              <FileText size={20} />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
                Báo Bù Công & Feedback C&B
              </h1>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Gửi yêu cầu điều chỉnh công, quên chấm công, hoặc giải trình làm vượt 91h Part-Time
              </p>
            </div>
          </div>
        </div>

        {/* Deadline Notice Pill */}
        <div className="flex items-center gap-2 px-3.5 py-2 bg-red-50 text-red-800 border border-red-200 rounded-xl text-xs">
          <XCircle size={16} className="text-red-600 flex-shrink-0" />
          <span>
            Hạn chót chốt công: <strong>{payrollRules.closeTime} ngày {payrollRules.closeDay} tháng sau</strong>
            {payrollRules.salaryReportEnabled && <> · Đã chốt mà lương sai: chọn <strong>Báo sai lương</strong> (trong {payrollRules.salaryReportDays} ngày)</>}
          </span>
        </div>
      </div>

      {/* Part-Time Overtime Status Banner (If Part-Time) */}
      {isPT && (
        <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isOver91 
            ? 'bg-gradient-to-r from-red-50 via-rose-50 to-amber-50 border-red-200 shadow-xs' 
            : 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200'
        }`}>
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${isOver91 ? 'bg-red-600 text-white animate-pulse' : 'bg-blue-600 text-white'}`}>
              {isOver91 ? <AlertTriangle size={20} /> : <Clock size={20} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm text-slate-800">
                  Theo dõi hạn mức Part-Time tháng này:
                </span>
                <span className={`px-2 py-0.5 rounded text-xs font-black ${
                  isOver91 ? 'bg-red-600 text-white' : 'bg-blue-100 text-blue-800'
                }`}>
                  {monthTotalHours}h / 91h
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {isOver91 
                  ? '⚠️ Bạn đã làm vượt quá hạn mức 91h/tháng theo quy định OFC. Vui lòng gửi phiếu xác nhận để C&B tính đủ lương.'
                  : `✓ Bạn còn ${91 - monthTotalHours} giờ trước khi chạm hạn mức 91h/tháng.`}
              </p>
            </div>
          </div>

          {isOver91 && (
            <button
              onClick={handleQuickPTOvertimeFill}
              className="btn bg-red-600 hover:bg-red-700 text-white text-xs py-2 px-3.5 rounded-xl font-bold shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles size={14} /> Tạo Báo Cáo Vượt 91H
            </button>
          )}
        </div>
      )}

      {/* Main Content Grid: Full-Width 12 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Form Gửi Báo Cáo (5 Cols) */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-4">
          
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-extrabold text-base text-slate-800 flex items-center gap-2">
              <Send size={18} className="text-blue-600" />
              <span>Tạo Yêu Cầu Mới</span>
            </h3>
            
            {/* Switch Category */}
            {(isPT || salaryCycles.length > 0) && (
              <div className="flex flex-wrap items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px]">
                <button
                  type="button"
                  onClick={() => setReportType('STANDARD')}
                  className={`px-2.5 py-1 rounded font-bold transition-all ${
                    reportType === 'STANDARD' ? 'bg-white shadow-2xs text-blue-700' : 'text-slate-600'
                  }`}
                >
                  Bù công ca
                </button>
                {isPT && <button
                  type="button"
                  onClick={() => {
                    setReportType('PT_OVERTIME');
                    setIssue('Giải trình / Báo bù vượt hạn mức 91h (Part-Time)');
                  }}
                  className={`px-2.5 py-1 rounded font-bold transition-all ${
                    reportType === 'PT_OVERTIME' ? 'bg-red-600 shadow-2xs text-white' : 'text-slate-600'
                  }`}
                >
                  Vượt 91h PT
                </button>}
                {salaryCycles.length > 0 && <button type="button" data-testid="report-type-salary" onClick={() => setReportType('SALARY')}
                  className={`min-h-9 px-2.5 py-1 rounded font-bold transition-all ${reportType === 'SALARY' ? 'bg-purple-600 shadow-2xs text-white' : 'text-slate-600'}`}>
                  💰 Báo sai lương
                </button>}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            
            {/* Trường hợp 0: Báo sai lương sau khi đã chốt công */}
            {reportType === 'SALARY' && salaryCycle ? (
              <div className="space-y-3 bg-purple-50/60 p-3.5 rounded-xl border border-purple-200" data-testid="salary-report-form">
                <p className="text-xs font-bold text-purple-900">💰 Báo sai lương (kỳ công đã chốt). {payrollRules.salaryReportNote}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block font-bold text-slate-700">Kỳ lương bị sai *
                    <select aria-label="Kỳ lương bị sai" value={salaryCycle.key} onChange={e => setSalaryCycleKey(e.target.value)}
                      className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold bg-white">
                      {salaryCycles.map(c => <option key={c.key} value={c.key}>Kỳ {c.label} ({c.start.slice(8)}/{c.start.slice(5, 7)} – {c.end.slice(8)}/{c.end.slice(5, 7)})</option>)}
                    </select>
                  </label>
                  <label className="block font-bold text-slate-700">Sai chỗ nào *
                    <select aria-label="Kiểu sai lương" value={salaryKind} onChange={e => setSalaryKind(e.target.value)}
                      className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold bg-white">
                      <option>Thiếu công / thiếu giờ</option>
                      <option>Sai giờ đêm / tăng ca</option>
                      <option>Thiếu phụ cấp / thưởng</option>
                      <option>Trừ sai</option>
                      <option>Khác</option>
                    </select>
                  </label>
                  <label className="block font-bold text-slate-700">Số giờ chênh (nếu có)
                    <input aria-label="Số giờ chênh" type="number" min="0" step="0.5" value={salaryHours} onChange={e => setSalaryHours(e.target.value)} placeholder="VD: 8"
                      className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white" />
                  </label>
                  <label className="block font-bold text-slate-700">Số tiền chênh (nếu biết)
                    <input aria-label="Số tiền chênh" type="number" min="0" step="1000" value={salaryAmount} onChange={e => setSalaryAmount(e.target.value)} placeholder="VD: 200000"
                      className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs bg-white" />
                  </label>
                </div>
                <p className="text-[11px] text-purple-800">Hạn báo kỳ {salaryCycle.label}: đến {formatCloseAt(salaryCycle.reportUntil)}. Nên đính kèm ảnh phiếu lương bên dưới.</p>
              </div>
            ) : reportType === 'PT_OVERTIME' ? (
              <div className="space-y-3 bg-red-50/50 p-3.5 rounded-xl border border-red-200">
                <div className="flex items-center gap-1.5 text-red-800 font-bold text-xs">
                  <AlertTriangle size={15} />
                  <span>Giải trình & Xác nhận Part-Time làm vượt 91 giờ</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tổng giờ thực tế *</label>
                    <div className="relative">
                      <input aria-label="Tổng giờ thực tế" 
                        type="number" 
                        step="0.5"
                        required
                        className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-red-700 focus:ring-2 focus:ring-red-500 outline-none bg-white"
                        value={overtimeHours}
                        onChange={e => setOvertimeHours(e.target.value)}
                        placeholder="VD: 98"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">giờ</span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Cửa hàng làm tăng ca</label>
                    <input aria-label="Cửa hàng làm tăng ca" 
                      type="text" 
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold text-blue-700 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                      value={overtimeStore}
                      onChange={e => setOvertimeStore(e.target.value)}
                      placeholder="VD: VN0485"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Lý do làm vượt 91h *</label>
                  <select aria-label="Lý do làm vượt 91h" 
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white focus:ring-2 focus:ring-red-500 outline-none"
                    value={overtimeReason}
                    onChange={e => setOvertimeReason(e.target.value)}
                  >
                    <option>Hỗ trợ cửa hàng khác đi chi viện</option>
                    <option>Tăng ca ca cao điểm / Ngày Lễ</option>
                    <option>Thay ca cho nhân viên nghỉ ốm/phép</option>
                    <option>Cửa hàng trưởng yêu cầu tăng ca (OT)</option>
                    <option>Khác (Ghi rõ bên dưới)</option>
                  </select>
                </div>
              </div>
            ) : (
              /* Trường hợp 2: Báo bù công tiêu chuẩn */
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ngày bị lỗi / thiếu công *</label>
                    <input aria-label="Ngày bị lỗi / thiếu công" 
                      type="date" 
                      required 
                      min={dateInputMin}
                      max={dateInputMax}
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                      value={date}
                      onChange={e => setDate(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Loại vấn đề *</label>
                    <select aria-label="Loại vấn đề" 
                      className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white font-semibold text-slate-700"
                      value={issue}
                      onChange={e => setIssue(e.target.value)}
                    >
                      <option>Quên chấm công (In/Out)</option>
                      <option>Sai ca làm việc</option>
                      <option>Thiếu giờ làm / Đi trễ</option>
                      <option>Được yêu cầu tăng ca (OT)</option>
                      {isPT && <option>Giải trình / Báo bù vượt hạn mức 91h (Part-Time)</option>}
                      <option>Khác</option>
                    </select>
                  </div>
                </div>
                {needsShift && <ActualShiftField key={date} value={actualShift} onChange={setActualShift} scheduledShift={scheduledShift} />}
              </>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">Ghi chú chi tiết</label>
              <textarea aria-label="Ghi chú chi tiết" 
                rows="3"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                placeholder={reportType === 'SALARY' ? 'Ví dụ: Ngày 14/10 em làm ca 6-14 nhưng phiếu lương không tính, thiếu 8 giờ...' : 'Ví dụ: Em có làm ca 6-14 ngày 12/8 nhưng máy chấm công lỗi, SM có xác nhận...'}
                value={note}
                onChange={e => setNote(e.target.value)}
              ></textarea>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <ImageIcon size={14} className="text-slate-500" />
                  <span>Ảnh minh chứng (Chọn ảnh hoặc dán link)</span>
                </span>
                {imagePreview && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="text-[11px] text-red-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <XCircle size={12} /> Xóa ảnh
                  </button>
                )}
              </label>

              {/* Direct file upload from phone or computer */}
              <div className="flex gap-2 items-center mb-2">
                <label className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 border border-dashed border-blue-300 hover:border-blue-500 rounded-xl bg-blue-50/50 hover:bg-blue-50 cursor-pointer text-blue-700 font-bold text-xs transition-colors">
                  <Upload size={14} />
                  <span>{imagePreview ? 'Đổi ảnh khác' : 'Chọn ảnh từ điện thoại / máy tính'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>

              {/* Image Preview Thumbnail */}
              {imagePreview ? (
                <div className="relative mb-2 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-40 flex items-center justify-center">
                  <img src={imagePreview} alt="Minh chứng" className="max-h-40 w-auto object-contain rounded-lg" />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-1.5 right-1.5 p-1 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors cursor-pointer"
                    title="Xóa ảnh"
                  >
                    <XCircle size={14} />
                  </button>
                </div>
              ) : (
                <input aria-label="Link ảnh minh chứng (Google Drive / Zalo)" 
                  type="url" 
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                  placeholder="Hoặc dán link Google Drive / Zalo: https://..."
                  value={imageUrl}
                  onChange={e => setImageUrl(e.target.value)}
                />
              )}
              <p className="text-[11px] text-slate-400 mt-0.5">Ảnh chụp màn hình máy chấm công, phiếu phân ca hoặc tin nhắn xác nhận của SM.</p>
            </div>

            <button 
              type="submit" 
              disabled={sending}
              className={`w-full min-h-11 disabled:opacity-60 disabled:cursor-wait py-2.5 rounded-xl font-bold text-xs text-white shadow-xs flex items-center justify-center gap-2 cursor-pointer transition-all ${
                reportType === 'PT_OVERTIME' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <Send size={15} /> 
              <span>{sending ? 'Đang gửi…' : reportType === 'PT_OVERTIME' ? 'Gửi Yêu Cầu Xác Nhận Vượt 91H' : 'Gửi Báo Cáo Bù Công'}</span>
            </button>

          </form>
        </div>

        {/* Right Column: Lịch Sử Yêu Cầu Của Tôi (7 Cols - Full Width Excel Table) */}
        <div className="lg:col-span-7 bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden flex flex-col">
          
          {/* Table Header */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History size={18} className="text-slate-600" />
              <h3 className="font-extrabold text-sm text-slate-800">
                Lịch Sử Phản Hồi & Kết Quả Phê Duyệt ({myFeedbacks.length})
              </h3>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={13} />
              <input aria-label="Tìm phản hồi"
                type="text"
                placeholder="Tìm phản hồi..."
                value={historySearch}
                onChange={e => setHistorySearch(e.target.value)}
                className="pl-7 pr-3 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none w-36 sm:w-44"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto md:max-h-[460px]">
            <table className="excel-table whitespace-nowrap text-xs w-full">
              <thead>
                <tr className="bg-slate-200 border-b border-slate-300 font-bold text-slate-700">
                  <th className="p-2 border-r border-slate-300 w-10 text-center sticky left-0 z-10 bg-slate-200">STT</th>
                  <th className="p-2 border-r border-slate-300 text-center w-24">Ngày lỗi</th>
                  <th className="p-2 border-r border-slate-300 text-left min-w-[150px]">Vấn đề</th>
                  <th className="p-2 border-r border-slate-300 text-left min-w-[200px]">Nội dung ghi chú</th>
                  <th className="p-2 border-r border-slate-300 text-center w-20">Minh chứng</th>
                  <th className="p-2 border-r border-slate-300 text-center w-24">Trạng thái</th>
                  <th className="p-2 text-left min-w-[150px] bg-slate-200">Phản hồi của QL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredFeedbacks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-600">
                      {/* Giữ thông báo trống trong khung nhìn khi bảng rộng hơn màn hình điện thoại */}
                      <div className="sticky left-4 w-[calc(100vw-4rem)] md:static md:w-auto flex flex-col items-center justify-center gap-1.5">
                        <span className="text-2xl">📋</span>
                        <span className="font-bold text-slate-600 text-xs">
                          {historySearch ? 'Không tìm thấy kết quả phù hợp' : 'Bạn chưa có yêu cầu báo bù công nào.'}
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredFeedbacks.map((fb, idx) => {
                    const isPTOver = fb.isPTOvertime || (fb.issue && fb.issue.includes('91h'));

                    return (
                      <tr key={fb.id} className={`hover:bg-slate-50 ${isPTOver ? 'bg-red-50/40' : ''}`}>
                        <td className="p-2 text-center font-mono text-slate-400 sticky left-0 z-10 bg-white border-r border-slate-300">{idx + 1}</td>
                        <td className="p-2 text-center font-mono font-semibold text-slate-700 border-r border-slate-300 whitespace-nowrap">
                          {(() => {
                            if (!fb.date) return '-';
                            let d;
                            if (fb.date.includes('/')) {
                              const parts = fb.date.split('/').map(Number);
                              d = new Date(parts[2], parts[1] - 1, parts[0]);
                            } else if (fb.date.includes('-')) {
                              const parts = fb.date.split('-').map(Number);
                              d = parts[0] > 1000 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(parts[2], parts[1] - 1, parts[0]);
                            }
                            if (!d || isNaN(d.getTime())) return fb.date;
                            const map = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
                            const dayKey = map[d.getDay()];
                            const formatted = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
                            return (
                              <span className="inline-flex items-center gap-1 bg-slate-100 px-1.5 py-0.5 rounded text-xs">
                                <span className="font-bold text-blue-700">{dayKey}</span>
                                <span className="text-slate-600">{formatted}</span>
                              </span>
                            );
                          })()}
                        </td>
                        <td className="p-2 font-bold text-slate-800 border-r border-slate-300">
                          {isPTOver ? (
                            <span className="inline-flex items-center gap-1 text-red-700 font-bold">
                              <span>⚠️</span> {fb.issue}
                            </span>
                          ) : (
                            fb.issue
                          )}
                        </td>
                        <td className="p-2 text-slate-600 border-r border-slate-300 max-w-[220px] truncate" title={fb.note}>
                          {fb.note}
                        </td>
                        <td className="p-2 text-center border-r border-slate-300">
                          {fb.imageUrl ? (
                            <EvidenceLink url={fb.imageUrl} label="Xem" />
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="p-2 text-center border-r border-slate-300">
                          <StatusBadge status={fb.status} />
                        </td>
                        <td className="p-2 text-slate-700 font-medium italic">
                          {fb.resolutionNote || '-'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
            * Sau khi Quản lý phê duyệt, công sẽ được tự động đồng bộ vào Bảng chấm công chu kỳ của bạn.
          </div>
        </div>

      </div>

    </div>
  );
}