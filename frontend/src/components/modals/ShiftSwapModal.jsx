import React, { useState, useMemo, useEffect } from 'react';
import Modal from './Modal';
import { useStore } from '../../store/useStore';
import { RefreshCw, ArrowRightLeft, AlertTriangle, Sparkles, CheckCircle2 } from 'lucide-react';
import { WEEK_DAYS, DAY_FULL_NAMES, DECISION_RULES } from '../../data/constants';
import { getUserDepts } from '../../lib/authSession';
import {
  normalizeShift,
  getShiftHours,
  checkEmployeeShiftRestGap,
  buildSwappedSchedules,
  isSwappableShiftCell,
  validateCrossDaySwap
} from '../../utils/shiftHelper';
import { rankSwapPartners } from '../../utils/shiftSuggestionHelper';
import { useShallow } from 'zustand/react/shallow';
import { toast } from '../../components/ui/toastStore';
import { shiftSwapSchema } from '../../schemas/validationSchemas';

// Ô lịch / mảng trống dùng chung — giữ tham chiếu ổn định cho useMemo & React.memo
const EMPTY_SCHED = {};

const splitDepts = (deptStr) =>
  String(deptStr || '')
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);

export default function ShiftSwapModal({ isOpen, onClose, currentWeek }) {
  const { user, employees, schedule, addShiftSwap } = useStore(
    useShallow((s) => ({
      user: s.user,
      employees: s.employees,
      schedule: s.schedule,
      addShiftSwap: s.addShiftSwap
    }))
  );
  const weekSched = schedule[currentWeek] || EMPTY_SCHED;
  const mySched = weekSched[user?.id] || EMPTY_SCHED;

  // 1. Chỉ lấy những ngày BẢN THÂN CÓ CA LÀM VIỆC CHÍNH THỨC (đã duyệt, không phải OFF, không phải ca đi chi viện)
  const myShiftsList = useMemo(() => {
    const parts = currentWeek.split('-').map(Number);
    const weekStartDate = new Date(parts[0], parts[1] - 1, parts[2]);

    return WEEK_DAYS.map((dayKey, idx) => {
      const dateObj = new Date(weekStartDate);
      dateObj.setDate(weekStartDate.getDate() + idx);
      const dateStr = `${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}`;

      const raw = mySched[dayKey] || '';
      const swappable = isSwappableShiftCell(raw);
      const { shift } = normalizeShift(raw);

      return {
        dayKey,
        dayLabel: `${DAY_FULL_NAMES[dayKey]} (${dateStr})`,
        shift: swappable ? shift : 'off',
        hours: swappable ? getShiftHours(shift) : 0,
        isOff: !swappable,
        display: `${DAY_FULL_NAMES[dayKey]} (${dateStr}) - Ca ${shift}`
      };
    }).filter((s) => !s.isOff);
  }, [currentWeek, mySched]);

  // 2. Chỉ lấy những đồng nghiệp cùng cửa hàng (hỗ trợ multi-store "VN0485, VN0497") CÓ ÍT NHẤT 1 CA ĐỦ ĐIỀU KIỆN ĐỔI
  const colleaguesWithShifts = useMemo(() => {
    const myDepts = getUserDepts(user);
    return employees.filter((e) => {
      if (e.id === user?.id || e.isActive === false || e.is_active === false) return false;
      if (myDepts.length > 0) {
        const empDepts = splitDepts(e.dept);
        if (!empDepts.some((d) => myDepts.includes(d))) return false;
      }
      const empSched = weekSched[e.id] || {};
      return WEEK_DAYS.some((d) => isSwappableShiftCell(empSched[d] || ''));
    });
  }, [employees, user, weekSched]);

  const [fromDay, setFromDay] = useState('');
  const [toEmpId, setToEmpId] = useState('');
  const [toDay, setToDay] = useState('');
  const [reason, setReason] = useState('');

  // 2b. Lấy ca đang chọn của bản thân và xếp hạng đồng nghiệp
  const activeMyShift = useMemo(() => {
    return myShiftsList.find((s) => s.dayKey === fromDay);
  }, [myShiftsList, fromDay]);

  const rankedColleagues = useMemo(() => {
    return rankSwapPartners({
      myDayKey: fromDay || 'T2',
      myShiftHours: activeMyShift?.hours || 8,
      colleagues: colleaguesWithShifts,
      weekSched
    });
  }, [fromDay, activeMyShift, colleaguesWithShifts, weekSched]);

  useEffect(() => {
    if (myShiftsList.length > 0 && (!fromDay || !myShiftsList.some((s) => s.dayKey === fromDay))) {
      setFromDay(myShiftsList[0].dayKey);
    }
  }, [myShiftsList, fromDay]);

  useEffect(() => {
    if (rankedColleagues.length > 0 && (!toEmpId || !rankedColleagues.some((c) => c.id === toEmpId))) {
      setToEmpId(rankedColleagues[0].id);
    }
  }, [rankedColleagues, toEmpId]);

  // 3. Ca của đồng nghiệp được chọn (Chỉ lấy ca chính thức đã duyệt, không lấy ca đăng ký chờ xếp hoặc ca chi viện)
  const partnerSched = useMemo(() => {
    return weekSched[toEmpId] || EMPTY_SCHED;
  }, [weekSched, toEmpId]);

  const partnerShiftsList = useMemo(() => {
    if (!toEmpId) return [];
    const parts = currentWeek.split('-').map(Number);
    const weekStartDate = new Date(parts[0], parts[1] - 1, parts[2]);

    return WEEK_DAYS.map((dayKey, idx) => {
      const dateObj = new Date(weekStartDate);
      dateObj.setDate(weekStartDate.getDate() + idx);
      const dateStr = `${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}`;

      const raw = partnerSched[dayKey] || '';
      const swappable = isSwappableShiftCell(raw);
      const { shift } = normalizeShift(raw);

      return {
        dayKey,
        dayLabel: `${DAY_FULL_NAMES[dayKey]} (${dateStr})`,
        shift: swappable ? shift : 'off',
        hours: swappable ? getShiftHours(shift) : 0,
        isOff: !swappable,
        display: `${DAY_FULL_NAMES[dayKey]} (${dateStr}) - Ca ${shift}`
      };
    }).filter((s) => !s.isOff);
  }, [currentWeek, partnerSched, toEmpId]);

  useEffect(() => {
    if (partnerShiftsList.length > 0) {
      if (!toDay || !partnerShiftsList.some((s) => s.dayKey === toDay)) {
        // Ưu tiên chọn ngày hợp lệ không xung đột chéo ngày nếu có
        const safeOption = partnerShiftsList.find(
          (s) => validateCrossDaySwap(mySched, partnerSched, fromDay, s.dayKey).valid
        );
        setToDay((safeOption || partnerShiftsList[0]).dayKey);
      }
    } else {
      setToDay('');
    }
  }, [partnerShiftsList, toDay, mySched, partnerSched, fromDay]);

  const selectedMyShift = myShiftsList.find((s) => s.dayKey === fromDay) || myShiftsList[0];
  const selectedPartnerShift = partnerShiftsList.find((s) => s.dayKey === toDay) || partnerShiftsList[0];
  const selectedPartnerObj = colleaguesWithShifts.find((c) => c.id === toEmpId);

  const crossDayCheck = useMemo(() => {
    if (!selectedMyShift || !selectedPartnerShift) return { valid: true, message: '' };
    return validateCrossDaySwap(mySched, partnerSched, selectedMyShift.dayKey, selectedPartnerShift.dayKey);
  }, [mySched, partnerSched, selectedMyShift, selectedPartnerShift]);

  const [acknowledgedRestWarning, setAcknowledgedRestWarning] = useState(false);

  const restWarningInfo = useMemo(() => {
    if (!selectedMyShift || !selectedPartnerShift || !user?.id || !toEmpId || !crossDayCheck.valid) return null;
    const effFromDay = selectedMyShift.dayKey;
    const effToDay = selectedPartnerShift.dayKey;
    const simulated = buildSwappedSchedules(mySched, partnerSched, {
      fromDay: effFromDay,
      toDay: effToDay,
      fromEmpId: user.id,
      toEmpId
    });
    const pseudoWeekSched = {
      [user.id]: simulated[user.id],
      [toEmpId]: simulated[toEmpId]
    };
    const myGap = checkEmployeeShiftRestGap(pseudoWeekSched, user.id, effToDay, selectedPartnerShift.shift);
    const partnerGap = checkEmployeeShiftRestGap(pseudoWeekSched, toEmpId, effFromDay, selectedMyShift.shift);

    const combinedIssues = [
      ...myGap.issues.map((iss) => ({ ...iss, message: `Bạn: ${iss.message}` })),
      ...partnerGap.issues.map((iss) => ({
        ...iss,
        message: `${selectedPartnerObj?.name || 'Đồng nghiệp'}: ${iss.message}`
      }))
    ];
    const minRest = Math.min(
      myGap.hasRestWarning ? myGap.restHours : 24,
      partnerGap.hasRestWarning ? partnerGap.restHours : 24
    );
    return {
      hasRestWarning: combinedIssues.length > 0,
      restHours: combinedIssues.length > 0 ? minRest : 24,
      issues: combinedIssues
    };
  }, [selectedMyShift, selectedPartnerShift, mySched, partnerSched, user, toEmpId, selectedPartnerObj, crossDayCheck.valid]);

  useEffect(() => {
    setAcknowledgedRestWarning(false);
  }, [fromDay, toDay, toEmpId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedMyShift) return toast.error('Bạn không có ca làm việc chính thức nào để đổi ca.');
    if (!toEmpId) return toast.error('Vui lòng chọn đồng nghiệp muốn đổi ca.');
    if (!selectedPartnerShift) return toast.error('Đồng nghiệp được chọn không có ca làm việc chính thức nào để đổi sang.');
    if (!crossDayCheck.valid) {
      return toast.error(crossDayCheck.message);
    }
    if (restWarningInfo?.hasRestWarning && !acknowledgedRestWarning) {
      return toast.error('Bạn phải xác nhận đã đọc cảnh báo nghỉ ngơi trước khi gửi yêu cầu.');
    }

    const myDepts = getUserDepts(user);
    const partnerDepts = splitDepts(selectedPartnerObj?.dept);
    const sharedStore = myDepts.find((d) => partnerDepts.includes(d)) || myDepts[0] || splitDepts(user?.dept)[0] || '';

    const payload = {
      week: currentWeek,
      store: sharedStore,
      fromEmpId: user?.id,
      fromEmpName: user?.name,
      fromDay: selectedMyShift.dayKey,
      fromDayLabel: selectedMyShift.dayLabel,
      fromShift: selectedMyShift.shift,
      toEmpId,
      toEmpName: selectedPartnerObj?.name || toEmpId,
      toDay: selectedPartnerShift.dayKey,
      toDayLabel: selectedPartnerShift.dayLabel,
      toShift: selectedPartnerShift.shift,
      reason: reason.trim(),
      hasRestWarning: restWarningInfo?.hasRestWarning || false,
      restGapHours: restWarningInfo?.restHours || 24,
      acknowledgedRestWarning: acknowledgedRestWarning
    };

    const validation = shiftSwapSchema.safeParse(payload);
    if (!validation.success) {
      return toast.error(validation.error.issues[0].message);
    }

    try {
      await addShiftSwap(payload);
      toast.success('Đã gửi yêu cầu đổi ca. Đang chờ đồng nghiệp xác nhận.');
      setReason('');
      setAcknowledgedRestWarning(false);
      onClose();
    } catch (err) {
      toast.error('Không thể gửi đơn đổi ca: ' + (err.message || 'Lỗi kết nối'));
    }
  };

  const hasNoMyShifts = myShiftsList.length === 0;
  const hasNoColleagues = colleaguesWithShifts.length === 0;

  return (
    <Modal title="Yêu Cầu Đổi Ca Làm Việc" isOpen={isOpen} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Banner */}
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-center gap-2">
          <ArrowRightLeft size={16} className="text-blue-600 flex-shrink-0" />
          <span>Chỉ áp dụng cho <strong>ca chính thức đã xếp</strong> (không áp dụng cho ca đăng ký chờ duyệt hoặc ca chi viện).</span>
        </div>

        {/* Cảnh báo nếu bản thân chưa có ca làm */}
        {hasNoMyShifts && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong>Bạn chưa có ca làm việc chính thức nào trong tuần này!</strong>
              <p className="text-[11px] text-amber-700 mt-0.5">Ca đăng ký chờ duyệt chưa thể đổi ca — vui lòng chờ quản lý xếp ca chính thức.</p>
            </div>
          </div>
        )}

        {/* Ca của bạn (Tôi) */}
        {!hasNoMyShifts && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">1. Chọn ca của bạn muốn đổi:</label>
            <select
              className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-blue-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              value={fromDay}
              onChange={(e) => setFromDay(e.target.value)}
            >
              {myShiftsList.map((s) => (
                <option key={s.dayKey} value={s.dayKey}>{s.display}</option>
              ))}
            </select>
          </div>
        )}

        {/* Cảnh báo nếu không có đồng nghiệp có ca */}
        {!hasNoMyShifts && hasNoColleagues && (
          <div className="p-3 bg-slate-100 border border-slate-300 rounded-xl text-xs text-slate-600 text-center">
            Chưa có đồng nghiệp nào trong cửa hàng <strong>{user?.dept}</strong> có ca chính thức tuần này để đổi.
          </div>
        )}

        {/* Đồng nghiệp & Ca muốn đổi sang */}
        {!hasNoMyShifts && !hasNoColleagues && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">2. Chọn đồng nghiệp đổi cùng:</label>
                <span className="text-[10px] font-bold text-blue-600 flex items-center gap-1">
                  <Sparkles size={11} className="text-amber-500" /> Tự động xếp theo mức độ phù hợp
                </span>
              </div>
              <select
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                value={toEmpId}
                onChange={(e) => setToEmpId(e.target.value)}
              >
                {rankedColleagues.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.swapScore === 100 ? '⭐ ' : ''}{c.name} ({c.id}) — {c.swapBadge}
                  </option>
                ))}
              </select>

              {(() => {
                const partnerRanked = rankedColleagues.find((c) => c.id === toEmpId);
                if (!partnerRanked) return null;
                return (
                  <div className={`mt-2 p-2 rounded-lg text-xs font-semibold flex items-center justify-between border ${
                    partnerRanked.badgeType === 'recommended'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : partnerRanked.badgeType === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      {partnerRanked.badgeType === 'recommended'
                        ? <CheckCircle2 size={13} className="text-emerald-600" />
                        : <AlertTriangle size={13} className="text-amber-600" />}
                      <span>{partnerRanked.swapBadge}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">
                      Hiện có {partnerRanked.currentHours}h
                    </span>
                  </div>
                );
              })()}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">3. Chọn ca của đồng nghiệp muốn đổi sang:</label>
              {partnerShiftsList.length === 0 ? (
                <div className="p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-400 italic">
                  Đồng nghiệp này không có ca chính thức nào trong tuần.
                </div>
              ) : (
                <select
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-emerald-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  value={toDay}
                  onChange={(e) => setToDay(e.target.value)}
                >
                  {partnerShiftsList.map((s) => (
                    <option key={s.dayKey} value={s.dayKey}>{s.display}</option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}

        {/* Cảnh báo xung đột đổi chéo ngày */}
        {!crossDayCheck.valid && (
          <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-xs text-red-800 flex items-start gap-2">
            <AlertTriangle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong className="block">Không thể đổi ca chéo ngày cho cặp ca này</strong>
              <span>{crossDayCheck.message}</span>
            </div>
          </div>
        )}

        {/* Lý do */}
        {!hasNoMyShifts && !hasNoColleagues && (
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Lý do đổi ca (Tùy chọn):</label>
            <input
              type="text"
              placeholder="Ví dụ: Bận việc gia đình, đổi ca với bạn..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full p-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Summary Card Preview */}
        {!hasNoMyShifts && !hasNoColleagues && selectedMyShift && selectedPartnerShift && (
          <div className="p-3 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl flex items-center justify-between text-xs font-bold text-slate-800">
            <div className="text-center flex-1">
              <span className="text-[10px] text-slate-500 block uppercase">Bạn nhường lại ca</span>
              <span className="text-blue-700">{selectedMyShift.dayKey}: {selectedMyShift.shift}</span>
            </div>
            <ArrowRightLeft size={16} className="text-blue-600 mx-2 flex-shrink-0" />
            <div className="text-center flex-1">
              <span className="text-[10px] text-slate-500 block uppercase">Bạn nhận ca của {selectedPartnerObj?.name}</span>
              <span className="text-emerald-700">{selectedPartnerShift.dayKey}: {selectedPartnerShift.shift}</span>
            </div>
          </div>
        )}

        {/* Rest Gap Warning */}
        {restWarningInfo?.hasRestWarning && (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
            <div className="flex items-start gap-2 text-amber-900 text-xs">
              <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <strong className="block mb-1">⚠️ Cảnh báo: Cần nghỉ ngơi đủ {DECISION_RULES.MIN_REST_HOURS} tiếng giữa 2 ca!</strong>
                <ul className="list-disc pl-4 space-y-0.5 text-amber-800">
                  {restWarningInfo.issues.map((iss, i) => (
                    <li key={i}>{iss.message}</li>
                  ))}
                </ul>
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer mt-2 pt-2 border-t border-amber-200">
              <input
                type="checkbox"
                checked={acknowledgedRestWarning}
                onChange={(e) => setAcknowledgedRestWarning(e.target.checked)}
                className="w-4 h-4 text-amber-600 rounded focus:ring-amber-500 cursor-pointer"
              />
              <span className="text-[11px] font-semibold text-amber-900">
                Tôi tự nguyện đồng ý đổi ca dù chưa đủ thời gian nghỉ ngơi.
              </span>
            </label>
          </div>
        )}

        {/* Actions */}
        <div className="pt-2 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-center sm:justify-end gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline text-xs px-4 py-2.5 cursor-pointer w-full sm:w-auto"
          >
            Đóng
          </button>
          <button
            type="submit"
            disabled={hasNoMyShifts || hasNoColleagues || !selectedMyShift || !selectedPartnerShift || !crossDayCheck.valid}
            className="btn btn-primary text-xs px-4 py-2.5 flex items-center justify-center gap-1.5 font-bold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto"
          >
            <RefreshCw size={13} />
            <span>Gửi yêu cầu đổi ca</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
