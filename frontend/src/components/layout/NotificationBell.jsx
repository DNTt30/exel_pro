import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useStore } from '../../store/useStore';
import { useNavigate } from 'react-router-dom';
import { 
  Bell, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertTriangle, 
  CalendarDays, 
  Sparkles, 
  ChevronRight, 
  CheckCheck,
  ArrowRightLeft
} from 'lucide-react';
import { normalizeShift, getShiftHours, calculateStaffingGap } from '../../utils/shiftHelper';
import { WEEK_DAYS, getStaffingMatrix } from '../../data/constants';
import { collectExpiryAlerts } from '../../utils/shelfExpiry';
import { canPickStore, isOpsManager } from '../../lib/authSession';
import { useShallow } from 'zustand/react/shallow';

import { BellOff } from 'lucide-react';
import { getEmployeeNotifications, getReadNotificationIds, markNotificationsRead } from '../../services/api';
import { toast } from '../ui/toastStore';

export default function NotificationBell(props) {
  const user = useStore(s => s.user);
  return <NotificationBellContent key={`${user?.id}:${user?.role}:${user?.dept}`} {...props} />;
}
function NotificationBellContent({ pushStatus, onPushSubscribe, onPushUnsubscribe }) {
  const { user, feedbacks, schedule, currentWeek, employees, shiftSwaps, shelves, shelfItems, stores } = useStore(useShallow((s) => ({ user: s.user, feedbacks: s.feedbacks, schedule: s.schedule, currentWeek: s.currentWeek, employees: s.employees, shiftSwaps: s.shiftSwaps, shelves: s.shelves, shelfItems: s.shelfItems, stores: s.stores })));
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [serverNotifications, setServerNotifications] = useState([]);
  const [readIds, setReadIds] = useState([]);
  const [inboxError, setInboxError] = useState('');
  const [inboxLoading, setInboxLoading] = useState(true);
  const [marking, setMarking] = useState(false);
  const identity = useRef(user?.id);
  identity.current = user?.id;
  useEffect(() => {
    let active = true;
    setReadIds([]); setServerNotifications([]); setInboxError(''); setInboxLoading(true);
    const load = async () => {
      if (!user?.id) { setInboxLoading(false); return; }
      try {
        const [rows, ids] = await Promise.all([getEmployeeNotifications(), getReadNotificationIds()]);
        if (active) { setServerNotifications(rows); setReadIds(ids); setInboxError(''); }
      } catch { if (active) setInboxError('Chưa đồng bộ được thông báo. Kiểm tra kết nối và mở lại bảng này.'); }
      finally { if (active) setInboxLoading(false); }
    };
    load(); window.addEventListener('focus', load);
    return () => { active = false; window.removeEventListener('focus', load); };
  }, [user?.id, isOpen]);

  const dropdownRef = useRef(null);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const isAdmin = isOpsManager(user);
  const isManager = isAdmin;
  const pickStore = canPickStore(user);

  // Tính toán danh sách thông báo thông minh
  const notifications = useMemo(() => {
    const list = serverNotifications.map(n => ({ ...n, type: 'schedule_update', icon: <CalendarDays size={16} className="text-blue-600" />, bgColor: 'bg-blue-50 border-blue-200', link: isManager ? '/admin/schedule' : `/employee/schedule${n.week ? `?week=${n.week}` : ''}`, time: n.week }));
    if (!user) return list;

    if (isAdmin || isManager) {
      // 1. Thông báo cho Admin / Manager: Feedbacks chờ duyệt
      const pendingFbs = feedbacks.filter(f => f.status === 'pending' && (pickStore || f.dept === user?.dept));
      pendingFbs.forEach(fb => {
        list.push({
          id: `pending_fb_${fb.id}`,
          type: 'feedback_pending',
          title: `Báo bù công: ${fb.empName || fb.name || fb.empId} 📋`,
          desc: `Ngày ${fb.date} (${fb.shift || 'Ca làm'}): "${fb.reason || fb.issue || 'Báo bù công'}" - Cần xác nhận.`,
          icon: <Clock size={16} className="text-amber-600" />,
          bgColor: 'bg-amber-50 border-amber-200',
          link: '/admin/feedback',
          time: 'Cần duyệt'
        });
      });

      // 2. Thông báo đơn đổi ca chờ Quản lý phê duyệt
      const pendingSwaps = (shiftSwaps || []).filter(s => s.status === 'pending_manager' && (pickStore || s.store === user?.dept));
      pendingSwaps.forEach(swap => {
        list.push({
          id: `pending_swap_${swap.id}`,
          type: 'swap_pending_mgr',
          title: `Đơn đổi ca: ${swap.fromEmpName} ⇄ ${swap.toEmpName} 🔄`,
          desc: `Đổi ca ${swap.fromDay} (${swap.fromShift}) lấy ca ${swap.toDay} (${swap.toShift}) tại CH ${swap.store}.`,
          icon: <ArrowRightLeft size={16} className="text-indigo-600" />,
          bgColor: 'bg-indigo-50 border-indigo-200',
          link: '/admin/schedule?openSwaps=true',
          time: 'Cần duyệt'
        });
      });

      // 3. Thông báo nhân sự PT vượt ngưỡng
      const weekSched = schedule[currentWeek] || {};
      let ptOverCount = 0;
      employees.forEach(emp => {
        if (!pickStore && user?.dept && emp.dept !== user.dept) return;
        const isPT = emp.type === 'STPT' || emp.type === 'PARTTIME' || (emp.role && emp.role.includes('PT'));
        if (isPT) {
          const empSched = weekSched[emp.id] || {};
          let totalH = 0;
          WEEK_DAYS.forEach(d => {
            const raw = empSched[d];
            if (raw) {
              const { shift } = normalizeShift(raw);
              if (shift && shift !== 'off') totalH += getShiftHours(shift);
            }
          });
          if (totalH > 23) ptOverCount++;
        }
      });

      if (ptOverCount > 0) {
        list.push({
          id: `pt_over_${ptOverCount}_${currentWeek}`,
          type: 'pt_warning',
          title: `Có ${ptOverCount} nhân viên Part-Time vượt định mức 23h`,
          desc: `Tuần ${currentWeek} có nhân viên Part-time vượt quá 23h/tuần.`,
          icon: <AlertTriangle size={16} className="text-red-600" />,
          bgColor: 'bg-red-50 border-red-200',
          link: '/admin/schedule',
          time: 'Cảnh báo'
        });
      }

      // 3.5. Cảnh báo ca thiếu nhân sự so với định biên (Staffing Deficits)
      const targetStoreId = pickStore ? (user?.dept || 'VN0485') : user?.dept;
      if (targetStoreId) {
        let deficitShiftsCount = 0;
        const deficitDays = [];
        const storeObj = (stores || []).find(s => s.id === targetStoreId) || { id: targetStoreId, staffing: null };
        WEEK_DAYS.forEach(dayKey => {
          const matrix = getStaffingMatrix(storeObj, dayKey);
          const gap = calculateStaffingGap(employees, weekSched, dayKey, targetStoreId, matrix);
          const missing = Object.entries(gap).filter(([_, d]) => d.gap < 0);
          if (missing.length > 0) {
            deficitShiftsCount += missing.length;
            deficitDays.push(dayKey);
          }
        });

        if (deficitShiftsCount > 0) {
          list.push({
            id: `deficit_staffing_${targetStoreId}_${currentWeek}`,
            type: 'staffing_deficit',
            title: `Cảnh báo: ${deficitShiftsCount} ca thiếu người tại ${targetStoreId} ⚠️`,
            desc: `Tuần ${currentWeek} đang hụt định biên vào các ngày (${deficitDays.join(', ')}). Bấm để gán hỗ trợ.`,
            icon: <AlertTriangle size={16} className="text-rose-600" />,
            bgColor: 'bg-rose-50 border-rose-200',
            link: '/admin/schedule',
            time: 'Cần bổ sung'
          });
        }
      }
    }

    const visibleShelves = (shelves || []).filter(s =>
      (isAdmin || isManager)
        ? (pickStore || !user.dept || s.storeId === user.dept)
        : s.assigneeId === user.id
    );
    collectExpiryAlerts(visibleShelves, shelfItems).forEach(({ shelf, item, st }) => {
      list.push({
        id: `exp_${item.id}`,
        type: 'expiry',
        title: `${item.productName} · kệ ${shelf.code}`,
        desc: `${st.label}. Giao ${isAdmin || isManager ? (shelf.assigneeId || 'chưa giao') : 'bạn'}. Báo trước ${shelf.notifyDays} ngày.`,
        icon: <AlertTriangle size={16} className="text-amber-600" />,
        bgColor: st.key === 'ok' ? 'bg-amber-50 border-amber-200' : 'bg-red-50 border-red-200',
        link: isAdmin || isManager ? '/admin/shelves' : '/employee/shelves',
        time: st.label
      });
    });

    if (!isAdmin && !isManager) {
      // 4. Thông báo cho Nhân viên: Có đồng nghiệp gửi yêu cầu đổi ca cho bạn
      const pendingPartnerSwaps = (shiftSwaps || []).filter(s => s.toEmpId === user.id && s.status === 'pending_partner');
      pendingPartnerSwaps.forEach(swap => {
        list.push({
          id: `swap_partner_${swap.id}`,
          type: 'swap_partner_req',
          title: `Yêu cầu đổi ca từ ${swap.fromEmpName} 🔄`,
          desc: `${swap.fromEmpName} muốn đổi ca ${swap.fromDay} (${swap.fromShift}) lấy ca ${swap.toDay} (${swap.toShift}) của bạn.`,
          icon: <ArrowRightLeft size={16} className="text-indigo-600" />,
          bgColor: 'bg-indigo-50 border-indigo-200',
          link: '/employee/schedule',
          time: 'Cần xác nhận'
        });
      });

      // 5. Thông báo cho Nhân viên: Kết quả đổi ca
      const myApprovedSwaps = (shiftSwaps || []).filter(s => (s.fromEmpId === user.id || s.toEmpId === user.id) && s.status === 'approved');
      myApprovedSwaps.forEach(swap => {
        list.push({
          id: `swap_approved_${swap.id}`,
          type: 'swap_approved',
          title: `Đơn đổi ca của bạn đã được DUYỆT ✅`,
          desc: `Ca làm việc giữa bạn và ${swap.fromEmpId === user.id ? swap.toEmpName : swap.fromEmpName} đã được cập nhật.`,
          icon: <CheckCircle2 size={16} className="text-emerald-600" />,
          bgColor: 'bg-emerald-50 border-emerald-200',
          link: '/employee/schedule',
          time: 'Đã đổi ca'
        });
      });

      // 6. Thông báo cho Nhân viên: Kết quả phê duyệt Feedback của tôi
      const myFbs = feedbacks.filter(f => f.empId === user.id);
      myFbs.forEach(fb => {
        if (fb.status === 'approved') {
          list.push({
            id: `fb_approved_${fb.id}`,
            type: 'feedback_approved',
            title: `Báo bù công ngày ${fb.date} đã được DUYỆT ✅`,
            desc: fb.resolutionNote ? `Quản lý: "${fb.resolutionNote}"` : 'Yêu cầu của bạn đã được cập nhật vào lịch làm việc.',
            icon: <CheckCircle2 size={16} className="text-emerald-600" />,
            bgColor: 'bg-emerald-50 border-emerald-200',
            link: '/employee/feedback',
            time: 'Đã duyệt'
          });
        } else if (fb.status === 'rejected') {
          list.push({
            id: `fb_rejected_${fb.id}`,
            type: 'feedback_rejected',
            title: `Báo bù công ngày ${fb.date} bị TỪ CHỐI ❌`,
            desc: fb.resolutionNote ? `Lý do: "${fb.resolutionNote}"` : 'Vui lòng kiểm tra lại thông tin giải trình.',
            icon: <XCircle size={16} className="text-red-600" />,
            bgColor: 'bg-red-50 border-red-200',
            link: '/employee/feedback',
            time: 'Từ chối'
          });
        }
      });

      // 7. Thông báo lịch làm việc tuần này
      const myWeekSched = schedule[currentWeek]?.[user.id];
      if (myWeekSched && Object.keys(myWeekSched).length > 0) {
        list.push({
          id: `sched_update_${currentWeek}`,
          type: 'schedule_notice',
          title: `Lịch làm việc tuần ${currentWeek} đã sẵn sàng`,
          desc: 'Xem chi tiết các ca phân công của bạn trong tuần.',
          icon: <CalendarDays size={16} className="text-blue-600" />,
          bgColor: 'bg-blue-50 border-blue-200',
          link: '/employee/schedule',
          time: 'Lịch tuần'
        });
      }
    }

    return list;
  }, [user, isAdmin, isManager, pickStore, feedbacks, schedule, currentWeek, employees, shiftSwaps, shelves, shelfItems, serverNotifications]);

  const unreadCount = useMemo(() => {
    return notifications.filter(n => !readIds.includes(n.id)).length;
  }, [notifications, readIds]);

  const markRead = async ids => {
    if (marking || inboxLoading) return;
    const actor = user?.id;
    setMarking(true);
    try {
      await markNotificationsRead(ids);
      if (identity.current === actor) setReadIds(previous => [...new Set([...previous, ...ids])]);
    } catch { toast.error('Chưa lưu được trạng thái đã đọc. Vui lòng thử lại.'); }
    finally { if (identity.current === actor) setMarking(false); }
  };
  const handleMarkAllRead = () => markRead(notifications.map(n => n.id));
  const handleItemClick = async notif => {
    const actor = user?.id;
    if (!readIds.includes(notif.id)) await markRead([notif.id]);
    if (identity.current !== actor) return;
    setIsOpen(false);
    if (notif.link) {
      if (notif.week) void useStore.getState().setCurrentWeek(notif.week);
      navigate(notif.link);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
        aria-expanded={isOpen}
        className={`relative flex items-center justify-center min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 p-1.5 sm:p-2 rounded-xl transition-all cursor-pointer border ${
          isOpen
            ? 'bg-blue-50 text-blue-700 border-blue-200 ring-2 ring-blue-500/20'
            : 'text-slate-600 hover:text-blue-700 hover:bg-blue-50 border-transparent hover:border-blue-100'
        }`}
        title="Thông báo hệ thống"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 w-4 pointer-events-none">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
            <span className="relative inline-flex items-center justify-center rounded-full h-4 w-4 bg-red-600 text-white font-mono font-black text-[10px]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          </span>
        )}
      </button>

      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/20 backdrop-blur-2xs z-40 sm:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Floating Dropdown */}
      {isOpen && (
        <div className="fixed inset-x-3 top-14 max-w-sm mx-auto sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:mx-0 sm:w-96 sm:max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl sm:shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <Bell size={15} />
              </div>
              <div>
                <h3 className="font-extrabold text-xs text-slate-800">Thông Báo Hệ Thống</h3>
                <p className="text-[10px] text-slate-500">Cập nhật lịch, Feedback & Cảnh báo</p>
              </div>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={marking || inboxLoading || !!inboxError}
                className="flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:bg-blue-50 px-2 py-1 rounded-md transition-colors cursor-pointer"
              >
                <CheckCheck size={13} />
                <span>Đọc tất cả</span>
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {inboxError ? <p role="alert" className="p-4 text-sm text-red-700">{inboxError}</p> : inboxLoading ? <p role="status" className="p-4 text-sm">Đang đồng bộ thông báo…</p> : notifications.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                <Sparkles size={24} className="mx-auto mb-2 text-slate-300" />
                <div className="text-xs font-bold text-slate-600">Bạn đã cập nhật mọi thông tin!</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Không có thông báo mới nào cần xử lý.</div>
              </div>
            ) : (
              notifications.map((notif) => {
                const isRead = readIds.includes(notif.id);

                return (
                  <div
                    key={notif.id}
                    onClick={() => handleItemClick(notif)}
                    className={`p-3 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-3 relative ${
                      !isRead ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    {!isRead && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 absolute top-3.5 left-1.5"></span>
                    )}

                    <div className={`p-2 rounded-xl border flex-shrink-0 mt-0.5 ${notif.bgColor}`}>
                      {notif.icon}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className={`text-xs ${!isRead ? 'font-black text-slate-900' : 'font-bold text-slate-700'} truncate`}>
                          {notif.title}
                        </h4>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 flex-shrink-0">
                          {notif.time}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                        {notif.desc}
                      </p>
                    </div>

                    <ChevronRight size={14} className="text-slate-300 self-center flex-shrink-0" />
                  </div>
                );
              })
            )}
          </div>
          {/* Push Notification Toggle Footer */}
          {pushStatus && pushStatus !== 'unsupported' && (
            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                {pushStatus === 'subscribed'
                  ? <Bell size={13} className="text-blue-600 fill-blue-600 flex-shrink-0" />
                  : <BellOff size={13} className="text-slate-400 flex-shrink-0" />}
                <span>
                  {pushStatus === 'subscribed' ? 'Thông báo push đang bật' :
                   pushStatus === 'denied' ? 'Push bị chặn — bật trong trình duyệt' :
                   pushStatus === 'loading' ? 'Đang xử lý...' : 'Thông báo push chưa bật'}
                </span>
              </div>
              {pushStatus !== 'denied' && (
                <button
                  type="button"
                  onClick={pushStatus === 'subscribed' ? onPushUnsubscribe : onPushSubscribe}
                  disabled={pushStatus === 'loading'}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex-shrink-0 ${
                    pushStatus === 'subscribed'
                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {pushStatus === 'subscribed' ? 'Tắt' : 'Bật'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
