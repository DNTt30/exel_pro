import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../../store/useStore';
import { CheckCircle2, XCircle } from 'lucide-react';
import Toolbar from '../../components/Toolbar';
import StatusBadge from '../../components/ui/StatusBadge';
import { SHIFTS } from '../../data/initialData';
import { getRoleBadgeInfo, WEEK_DAYS, formatISODate } from '../../data/constants';
import { canPickStore, isBuiltinStoreManager, isAreaManagerFromEmp } from '../../lib/authSession';
import { visibleDeptIds } from '../../utils/dataScope';
import { parseDateDetails } from '../../utils/dateHelper';
import { normalizeShift } from '../../utils/shiftHelper';
import EvidenceLink from '../../components/ui/EvidenceLink';
import { belongsToStore } from '../../utils/employeeSupport';
import { useShallow } from 'zustand/react/shallow';

const isCycleOrOvertimeFeedback = (fb) => {
  if (!fb) return false;
  if (fb.shift === 'XAC_NHAN_CONG') return true;
  if (fb.shift === 'SAI_LUONG') return true; // Báo sai lương sau chốt công: không sửa lịch/bảng công đã khóa
  if (/^\d{4}-\d{2}$/.test(String(fb.date || '').trim())) return true;
  if (fb.isPTOvertime) return true;
  if (String(fb.note || '').startsWith('[VƯỢT 91H PT]')) return true;
  if (String(fb.issue || '').includes('91h')) return true;
  return false;
};

const FeedbackRow = ({ fb, idx, resolveFeedback, employees, currentWeek, user, schedule }) => {
  const emp = useMemo(() => employees.find(e => e.id === fb.empId), [employees, fb.empId]);
  const empName = fb.empName || fb.name || emp?.name || 'Chưa cập nhật';
  const dept = fb.dept || emp?.dept || '-';
  const badgeInfo = getRoleBadgeInfo(fb.empRole || fb.empType || emp?.role || emp?.type);

  const nonShiftRequest = useMemo(() => isCycleOrOvertimeFeedback(fb), [fb]);
  const isCycleConfirm = fb?.shift === 'XAC_NHAN_CONG' || /^\d{4}-\d{2}$/.test(String(fb?.date || '').trim());
  const dateDetails = useMemo(() => parseDateDetails(fb.date), [fb.date]);

  const [targetDay, setTargetDay] = useState(dateDetails.dayKey);
  // Ca thực tế NV khai khi tạo yêu cầu (03/12/2026): điền sẵn để SM chỉ đối chiếu và duyệt.
  const isSalaryReport = fb.shift === 'SAI_LUONG';
  const reportedShift = fb.shift && !['XAC_NHAN_CONG', 'SAI_LUONG'].includes(fb.shift) ? fb.shift : '';
  const [newShift, setNewShift] = useState(reportedShift || '6-14');
  const shiftOptions = useMemo(() => [...new Set([...(reportedShift ? [reportedShift] : []), ...Object.keys(SHIFTS)])], [reportedShift]);
  const scheduledCell = normalizeShift(dateDetails.weekMonday ? schedule?.[dateDetails.weekMonday]?.[fb.empId]?.[dateDetails.dayKey] : '');
  const scheduledShift = scheduledCell.confirmed && scheduledCell.shift ? scheduledCell.shift : '';
  const [resolutionNote, setResolutionNote] = useState('');

  useEffect(() => {
    if (dateDetails.dayKey) {
      setTargetDay(dateDetails.dayKey);
    }
  }, [dateDetails.dayKey]);

  const handleResolve = (action) => {
    if (fb.empId && user?.id && fb.empId === user.id) {
      alert('Bạn không thể tự duyệt yêu cầu của chính mình. Hãy nhờ quản lý cấp trên xử lý.');
      return;
    }
    let shiftData = null;
    if (action === 'approved' && !nonShiftRequest && newShift && dateDetails.weekMonday) {
      shiftData = {
        week: dateDetails.weekMonday || fb.week || currentWeek,
        empId: fb.empId,
        day: targetDay,
        shiftCode: newShift
      };
    }
    void resolveFeedback(fb.id, action, resolutionNote, shiftData).catch(() => {});
  };

  return (
    <tr className="hover:bg-blue-50/50 border-b border-slate-200 transition-colors">
      <td className="text-center text-slate-400 font-mono text-xs p-2">{idx + 1}</td>
      <td className="text-center font-bold text-blue-700 text-xs p-2">{dept}</td>
      <td className="text-center font-mono text-xs font-bold text-slate-700 p-2">{fb.empId}</td>

      {/* Họ và Tên Nhân Viên */}
      <td className="p-2">
        <div className="font-bold text-slate-800 text-xs leading-snug">{empName}</div>
      </td>

      {/* Vị trí / Chức vụ */}
      <td className="text-center p-2">
        <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold border ${badgeInfo.badgeCls}`}>
          {badgeInfo.id}
        </span>
      </td>

      {/* Ngày bị lỗi hoặc Chu kỳ đối chiếu */}
      <td className="text-center p-2 whitespace-nowrap">
        {isSalaryReport ? (
          <span className="inline-flex items-center gap-1 bg-purple-50 border border-purple-200 text-purple-800 px-2 py-1 rounded-md text-xs font-bold">
            Kỳ lương {String(fb.date || '').slice(5, 7)}/{String(fb.date || '').slice(0, 4)}
          </span>
        ) : isCycleConfirm ? (
          <span className="inline-flex items-center gap-1 bg-indigo-50 border border-indigo-200 text-indigo-800 px-2 py-1 rounded-md text-xs font-bold">
            Chu kỳ {fb.date}
          </span>
        ) : (
          <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 px-2 py-1 rounded-md" title={`${dateDetails.dayLabel}, ngày ${dateDetails.formattedDate}`}>
            <span className="font-extrabold text-blue-700 bg-blue-100/80 px-1 rounded text-[11px]">{dateDetails.dayKey}</span>
            <span className="font-mono text-xs font-semibold text-slate-700">{dateDetails.formattedDate}</span>
          </div>
        )}
      </td>

      {/* Vấn đề / Lý do */}
      <td className="text-xs p-2">
        {isSalaryReport ? (
          <span className="inline-flex items-center gap-1 text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full text-[11px] font-black" data-testid={`fb-salary-${fb.id}`}>
            💰 {fb.issue || fb.reason || 'Báo sai lương'}{fb.hours ? ` · chênh ${fb.hours}h` : ''}
          </span>
        ) : (fb.isPTOvertime || (fb.issue && fb.issue.includes('91h')) || String(fb.note || '').startsWith('[VƯỢT 91H PT]')) ? (
          <span className="inline-flex items-center gap-1 text-red-700 bg-red-100 px-2 py-0.5 rounded-full text-[11px] font-black">
            <span>⚠️</span> {fb.issue || 'Giải trình vượt 91h PT'}
          </span>
        ) : isCycleConfirm ? (
          <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full text-[11px] font-bold">
            {fb.status === 'confirmed' ? 'Xác nhận đủ công chu kỳ' : (fb.reason || 'Báo chênh lệch công chu kỳ')}
          </span>
        ) : (
          <span className="font-semibold text-slate-800">{fb.issue || fb.reason || 'Báo bù / Đổi ca'}</span>
        )}
        {!nonShiftRequest && (reportedShift || scheduledShift) && (
          <div className="mt-1 flex flex-wrap gap-1 text-[11px]" data-testid={`fb-shift-compare-${fb.id}`}>
            <span className="whitespace-nowrap rounded bg-blue-100 px-1.5 py-0.5 font-bold text-blue-800">Làm thực tế: {reportedShift || '—'}{fb.hours ? ` (${fb.hours}h)` : ''}</span>
            <span className={`whitespace-nowrap rounded px-1.5 py-0.5 font-bold ${scheduledShift && reportedShift && scheduledShift !== reportedShift ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>Lịch: {scheduledShift === 'off' ? 'OFF' : scheduledShift || 'chưa có'}</span>
          </div>
        )}
      </td>

      {/* Ghi chú của NV */}
      <td className="text-xs text-slate-600 p-2 max-w-[220px]" title={fb.note}>
        <div className="truncate">{fb.note || '-'}</div>
      </td>

      {/* Minh chứng */}
      <td className="text-center p-2">
        {fb.imageUrl ? (
          <EvidenceLink url={fb.imageUrl} />
        ) : (
          <span className="text-xs text-slate-400">-</span>
        )}
      </td>

      {/* Trạng thái */}
      <td className="text-center p-2">
        <StatusBadge status={fb.status} />
      </td>

      {/* Xử lý duyệt ca & Cập nhật tự động */}
      <td className="p-2 align-middle min-w-[280px]">
        {fb.status === 'pending' ? (
          <div className="flex gap-1.5 items-center bg-white p-1.5 rounded-lg border border-slate-200 shadow-2xs">
            {nonShiftRequest ? (
              <span className="text-[11px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-1 rounded whitespace-nowrap">
                {isSalaryReport ? 'Xác nhận đúng → chuyển C&B điều chỉnh (không sửa công đã chốt)' : 'Chỉ duyệt xác nhận (không ghi đè ca)'}
              </span>
            ) : (
              <>
                <div className="relative" title={`Tự động xác định: ${dateDetails.dayLabel}`}>
                  <select
                    className="bg-blue-50 border border-blue-300 rounded text-xs px-1.5 py-1 outline-none font-bold text-blue-800 focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    value={targetDay}
                    onChange={e => setTargetDay(e.target.value)}
                  >
                    {WEEK_DAYS.map(d => (
                      <option key={d} value={d}>
                        {d} {d === dateDetails.dayKey ? '📍' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  className="bg-slate-50 border border-slate-300 rounded text-xs px-1.5 py-1 outline-none font-semibold text-slate-700 focus:border-blue-500 cursor-pointer min-w-20"
                  value={newShift}
                  onChange={e => setNewShift(e.target.value)}
                >
                  {shiftOptions.map(s => (
                    <option key={s} value={s}>{s}{s === reportedShift ? ' (NV khai)' : ''}</option>
                  ))}
                </select>
              </>
            )}

            <input
              type="text"
              placeholder="Ghi chú..."
              className="bg-slate-50 border border-slate-300 rounded text-xs px-2 py-1 outline-none flex-1 focus:border-blue-500 min-w-[80px]"
              value={resolutionNote}
              onChange={e => setResolutionNote(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleResolve('approved')}
            />

            <button
              onClick={() => handleResolve('approved')}
              title={nonShiftRequest ? 'Xác nhận đã xử lý yêu cầu này' : `Duyệt ca ${newShift} vào ${targetDay} (Tuần ${dateDetails.weekMonday || currentWeek})`}
              className="flex items-center justify-center bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white p-1 rounded transition-colors cursor-pointer"
            >
              <CheckCircle2 size={16} strokeWidth={2.5} />
            </button>
            <button
              onClick={() => handleResolve('rejected')}
              title="Từ chối phản hồi"
              className="flex items-center justify-center bg-red-50 text-red-600 hover:bg-red-600 hover:text-white p-1 rounded transition-colors cursor-pointer"
            >
              <XCircle size={16} strokeWidth={2.5} />
            </button>
          </div>
        ) : (
          <div className="text-xs text-slate-600 px-2 flex items-center h-full">
            <span className="font-semibold mr-1">
              {fb.status === 'confirmed' ? 'Trạng thái:' : fb.status === 'approved' ? 'Phản hồi:' : 'Lý do từ chối:'}
            </span>{' '}
            {fb.status === 'confirmed' ? 'Nhân viên đã xác nhận công' : (fb.resolutionNote || 'Đã xử lý')}
          </div>
        )}
      </td>
    </tr>
  );
};

export default function FeedbackCB() {
  const { feedbacks, resolveFeedback, user, stores, employees, currentWeek, schedule, ensureWeeksLoaded } = useStore(useShallow((s) => ({ feedbacks: s.feedbacks, resolveFeedback: s.resolveFeedback, user: s.user, stores: s.stores, employees: s.employees, currentWeek: s.currentWeek, schedule: s.schedule, ensureWeeksLoaded: s.ensureWeeksLoaded })));
  const pickStore = canPickStore(user);
  const restrictStores = !isBuiltinStoreManager(user) && !isAreaManagerFromEmp(user);

  const [filterDept, setFilterDept] = useState(pickStore ? 'ALL' : user?.dept);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');

  // Tải lịch các tuần có yêu cầu đang chờ để so "ca thực tế NV khai" với "ca trên lịch".
  const pendingWeeks = useMemo(() => [...new Set((feedbacks || []).filter(fb => fb.status === 'pending').map(fb => parseDateDetails(fb.date).weekMonday).filter(Boolean))].sort().join(','), [feedbacks]);
  useEffect(() => {
    if (pendingWeeks) ensureWeeksLoaded?.(pendingWeeks.split(','))?.catch?.(() => {});
  }, [pendingWeeks, ensureWeeksLoaded]);

  const allowedDepts = useMemo(() => new Set(visibleDeptIds(user, stores)), [user, stores]);
  const effectiveFilterDept = pickStore
    ? (filterDept === 'ALL' || allowedDepts.has(filterDept) ? filterDept : 'ALL')
    : (allowedDepts.has(filterDept) ? filterDept : [...allowedDepts][0] || '');

  const ownPendingCount = feedbacks.filter(fb => fb.empId === user?.id && fb.status === 'pending').length;
  const filteredFeedbacks = feedbacks.filter(fb => {
    const emp = employees.find(e => e.id === fb.empId);
    const dept = fb.dept || emp?.dept || '';
    const deptTokens = String(dept).split(',').map(d => d.trim()).filter(Boolean);
    if (fb.empId === user?.id && fb.status === 'pending') return false;
    if (restrictStores && !deptTokens.some(d => allowedDepts.has(d))) return false;
    if (effectiveFilterDept !== 'ALL' && !belongsToStore(dept, effectiveFilterDept)) return false;
    if (filterStatus !== 'ALL' && fb.status !== filterStatus) return false;
    if (fromDate || toDate) {
      const date = parseDateDetails(fb.date).dateObj;
      if (!date) return false;
      const dateKey = formatISODate(date);
      if (fromDate && dateKey < fromDate) return false;
      if (toDate && dateKey > toDate) return false;
    }
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      const name = fb.empName || fb.name || emp?.name || '';
      if (!name.toLowerCase().includes(s) && !String(fb.empId || '').toLowerCase().includes(s)) return false;
    }
    return true;
  });

  return (
    <div className="flex flex-col min-h-full md:h-full shrink-0 md:shrink bg-slate-50 relative">
      {ownPendingCount > 0 && (
        <div className="mx-3 mt-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-700 font-semibold">
          Bạn đang có {ownPendingCount} yêu cầu của chính mình — hệ thống ẩn khỏi hàng đợi này, chờ ADMIN/quản lý cấp trên xử lý.
        </div>
      )}
      <Toolbar
        search={search} setSearch={setSearch}
        filterDept={effectiveFilterDept} setFilterDept={setFilterDept}
        showWeekPicker={false}
        disableDeptFilter={false}
        rightActions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Trạng thái:</span>
            <select
              aria-label="Trạng thái bù công"
              className="border border-slate-300 rounded px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-blue-500 bg-white cursor-pointer"
              value={filterStatus}
              onChange={e => setFilterStatus(e.target.value)}
            >
              <option value="ALL">Tất cả</option>
              <option value="pending">Chờ duyệt</option>
              <option value="approved">Đã duyệt</option>
              <option value="confirmed">Đã xác nhận công</option>
              <option value="rejected">Từ chối</option>
            </select>
          </div>
        }
      />

      <div className="flex flex-wrap items-end gap-3 px-3 py-3 bg-white border-b border-slate-200">
        <label className="text-xs text-slate-600 font-semibold">
          Từ ngày
          <input type="date" lang="vi" aria-label="Bù công từ ngày" value={fromDate} max={toDate || undefined}
            onChange={e => setFromDate(e.target.value)} className="block mt-1 border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
        </label>
        <label className="text-xs text-slate-600 font-semibold">
          Đến ngày
          <input type="date" lang="vi" aria-label="Bù công đến ngày" value={toDate} min={fromDate || undefined}
            onChange={e => setToDate(e.target.value)} className="block mt-1 border border-slate-300 rounded-lg px-2 py-1.5 bg-white" />
        </label>
        {(fromDate || toDate) && (
          <button type="button" onClick={() => { setFromDate(''); setToDate(''); }}
            className="text-xs font-semibold text-blue-700 px-2 py-2 hover:bg-blue-50 rounded-lg">Bỏ lọc ngày</button>
        )}
        <span className="text-xs text-slate-500 py-2" aria-live="polite">
          {filteredFeedbacks.length} đơn · {fromDate || toDate
            ? `Ngày cần bù công: ${fromDate ? parseDateDetails(fromDate).formattedDate : 'Trước đây'} → ${toDate ? parseDateDetails(toDate).formattedDate : 'Về sau'}`
            : 'Tất cả ngày cần bù công'}
        </span>
        {fromDate && toDate && fromDate > toDate && <span role="alert" className="text-xs text-red-600">Ngày kết thúc phải từ ngày bắt đầu trở đi.</span>}
      </div>

      <div className="bg-red-50 text-red-700 p-2 text-xs text-center border-b border-red-200 shadow-xs flex flex-col items-center justify-center">
        <span className="font-bold flex items-center gap-1"><XCircle size={14} /> CHÚ Ý QUAN TRỌNG:</span>
        <span>C&B chốt dữ liệu Feedback lương vào 17h30 ngày 10 hằng tháng. Vui lòng kiểm tra và xử lý toàn bộ báo cáo trước thời hạn này.</span>
      </div>

      <div className="flex-1 min-h-[18rem] md:min-h-0 overflow-auto bg-slate-100 p-2">
        <p className="lg:hidden pb-1.5 text-xs text-slate-500">Kéo ngang để xem đủ cột →</p>
        <div className="bg-white shadow border border-slate-300 inline-block min-w-full rounded-lg">
          <table aria-label="Danh sách báo bù công" className="excel-table min-w-[820px]">
            <thead className="sticky top-0 z-20 bg-slate-200 shadow-2xs">
              <tr className="bg-slate-200 border-b border-slate-300 font-bold text-slate-700 text-xs">
                <th className="w-12 text-center">STT</th>
                <th className="w-24 text-center">Cửa hàng</th>
                <th className="w-24 text-center">Mã NV</th>
                <th className="w-48 text-left px-2">Họ và Tên</th>
                <th className="w-24 text-center">Vị trí</th>
                <th className="w-36 text-center">Ngày bị lỗi</th>
                <th className="w-48 text-left px-2">Vấn đề / Lý do</th>
                <th className="w-56 text-left px-2">Ghi chú của NV</th>
                <th className="w-24 text-center">Minh chứng</th>
                <th className="w-24 text-center">Trạng thái</th>
                <th className="w-72 text-left px-2">Xử lý (Cập nhật lịch)</th>
              </tr>
            </thead>
            <tbody>
              {filteredFeedbacks.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center p-8 text-slate-600">
                    <div className="sticky left-4 w-[calc(100vw-4rem)] md:static md:w-auto flex flex-col items-center justify-center gap-1">
                      <span className="text-2xl">📋</span>
                      <span className="font-medium text-sm">Không có dữ liệu báo cáo nào phù hợp</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredFeedbacks.map((fb, idx) => (
                  <FeedbackRow
                    key={fb.id}
                    fb={fb}
                    idx={idx}
                    resolveFeedback={resolveFeedback}
                    employees={employees}
                    currentWeek={currentWeek}
                    user={user}
                    schedule={schedule}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
