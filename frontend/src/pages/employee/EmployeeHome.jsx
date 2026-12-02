import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../../store/useStore';
import { WEEK_DAYS, SCHEDULE_RULES } from '../../data/constants';
import { normalizeShift, employeeWeekProgress } from '../../utils/shiftHelper';
import { weekRecordKey } from '../../utils/scheduleWeek';
import { homeWeek, closestAssignedShift, shiftCompanions } from '../../utils/employeeHome';
import { getStoreLabel } from '../../utils/scheduleAnnotations';
import { collectExpiryAlerts } from '../../utils/shelfExpiry';
import { useRegistrationDeadline } from '../../hooks/useRegistrationDeadline';
import MonthConfirmCard from '../../components/employee/MonthConfirmCard';
import RecipeQuickModal from '../../components/modals/RecipeQuickModal';
import {
  Clock,
  CalendarDays,
  CalendarCheck2,
  CheckCircle2,
  AlertTriangle,
  ArrowRightLeft,
  Rows3,
  FileText,
  BookOpen,
  MapPin,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

const EMPTY = {};

export default function EmployeeHome() {
  const { user, schedule, stores, shiftSwaps, shelves, shelfItems, ensureWeeksLoaded, setCurrentWeek, scheduleWeeks } = useStore(
    useShallow(s => ({
      user: s.user,
      schedule: s.schedule,
      stores: s.stores,
      shiftSwaps: s.shiftSwaps,
      shelves: s.shelves,
      shelfItems: s.shelfItems,
      ensureWeeksLoaded: s.ensureWeeksLoaded,
      setCurrentWeek: s.setCurrentWeek,
      scheduleWeeks: s.scheduleWeeks
    }))
  );
  const navigate = useNavigate();
  const employees = useStore(s => s.employees);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const thisWeek = homeWeek(now);
  const nextWeek = homeWeek(now, 1);
  const [offset, setOffset] = useState(0);
  const week = offset ? nextWeek : thisWeek;
  const [loadState, setLoadState] = useState({ key: '', error: '' });
  const [retry, setRetry] = useState(0);
  const [opening, setOpening] = useState(false);
  const [actionError, setActionError] = useState('');
  const [recipeOpen, setRecipeOpen] = useState(false);
  const key = `${user?.id}:${week}`;

  useEffect(() => {
    let live = true;
    setLoadState({ key: '', error: '' });
    ensureWeeksLoaded([homeWeek(new Date(`${week}T12:00:00`), -1), week, homeWeek(new Date(`${week}T12:00:00`), 1)])
      .then(() => { if (live) setLoadState({ key, error: '' }); })
      .catch(() => { if (live) setLoadState({ key, error: 'Chưa tải được lịch. Hãy thử lại.' }); });
    return () => { live = false; };
  }, [key, week, ensureWeeksLoaded, retry]);

  const ready = loadState.key === key && !loadState.error;
  const shifts = schedule[week]?.[user?.id] || EMPTY;
  const progress = employeeWeekProgress(shifts);
  const closest = closestAssignedShift(shifts, week, now);
  const dept = user?.dept?.split(',')[0]?.trim() || '';
  const companions = useMemo(() => shiftCompanions({ schedule, employees, employeeId: user?.id, store: closest?.covering_store || dept, shift: closest }), [schedule, employees, user?.id, dept, closest?.start?.getTime(), closest?.end?.getTime(), closest?.covering_store]);
  const deadline = useRegistrationDeadline(dept, nextWeek);
  const nextWeekApproved = scheduleWeeks?.[weekRecordKey(dept, nextWeek)]?.status === 'approved';
  const pending = (shiftSwaps || []).filter(s => s.toEmpId === user?.id && s.status === 'pending_partner').length;
  const expiry = useMemo(
    () => collectExpiryAlerts((shelves || []).filter(s => s.assigneeId?.split(',').map(id => id.trim()).includes(user?.id)), shelfItems || []),
    [shelves, shelfItems, user?.id]
  );

  const pt = ['STPT', 'PARTTIME'].includes(user?.type) || String(user?.role || '').includes('PT');
  const target = pt ? SCHEDULE_RULES.STPT_MAX_HOURS_PER_WEEK : SCHEDULE_RULES.STFT_MIN_HOURS_PER_WEEK;
  const planned = progress.registeredHours + progress.assignedHours;

  const openSchedule = async (targetWeek, mine = false) => {
    setOpening(true);
    setActionError('');
    try {
      await setCurrentWeek(targetWeek);
      if (useStore.getState().currentWeek !== targetWeek) throw new Error('Không mở được tuần đã chọn. Vui lòng thử lại.');
      navigate(`/employee/schedule?view=${mine ? 'mine' : 'store'}&week=${targetWeek}`);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setOpening(false);
    }
  };

  const cards = [
    ['Giờ đăng ký chờ xếp', progress.registeredHours, 'giờ', 'registered-hours', Clock, 'text-amber-600 bg-amber-50 border-amber-100'],
    ['Ngày đăng ký chờ xếp', progress.registeredDays, 'ngày', 'registered-days', CalendarCheck2, 'text-indigo-600 bg-indigo-50 border-indigo-100'],
    ['Giờ đã xếp', progress.assignedHours, `giờ · ${progress.assignedDays} ngày`, 'assigned-hours', CheckCircle2, 'text-emerald-600 bg-emerald-50 border-emerald-100'],
    ['Ngày còn trống', progress.blankDays, `ngày · ${progress.offDays} ngày OFF`, 'blank-days', CalendarDays, 'text-slate-600 bg-slate-100 border-slate-200'],
  ];

  const assignedPct = Math.min(100, Math.round((progress.assignedHours / Math.max(1, target)) * 100));
  const registeredPct = Math.min(100 - assignedPct, Math.round((progress.registeredHours / Math.max(1, target)) * 100));

  return (
    <div className="w-full min-w-0 max-w-full p-3 sm:p-4 space-y-3" data-testid="employee-home">
      {/* ── Đầu trang: tên, cửa hàng, chọn tuần ── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <header className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white font-bold text-base flex items-center justify-center shrink-0" aria-hidden="true">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'NV'}
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate leading-tight">
                Xin chào, {user?.name}
              </h1>
              <p className="text-sm text-slate-600 flex items-center gap-1 mt-0.5 truncate">
                <MapPin size={14} className="text-indigo-600 shrink-0" aria-hidden="true" />
                <span className="truncate">{getStoreLabel(stores, dept) || dept || 'Chưa phân cửa hàng'}</span>
              </p>
            </div>
          </header>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 shrink-0" role="group" aria-label="Tuần theo dõi">
            {['Tuần này', 'Tuần sau'].map((label, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={offset === i}
                onClick={() => setOffset(i)}
                className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors cursor-pointer ${
                  offset === i ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
          Tuần bắt đầu <strong className="text-slate-700 tabular-nums">{week}</strong> · Số liệu theo lịch, không phải công thực tế.
        </p>
      </div>

      {/* ── Việc cần làm (chỉ hiện khi có việc) ── */}
      <div className="space-y-2 empty:hidden" aria-label="Việc cần làm">
        {!nextWeekApproved && deadline.ready && deadline.info.isNearDeadline && !deadline.info.isExpired && (
          <button
            type="button"
            disabled={opening}
            onClick={() => openSchedule(nextWeek, true)}
            className="w-full min-h-12 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-sm text-amber-900 font-medium text-left cursor-pointer disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-600 shrink-0" aria-hidden="true" />
              <span>Sắp hết hạn đăng ký ca tuần sau: <strong>{deadline.info.formattedDeadline}</strong> ({deadline.info.remainingText}). Bấm để đăng ký.</span>
            </span>
            <ChevronRight size={18} className="text-amber-700 shrink-0" aria-hidden="true" />
          </button>
        )}
        {pending > 0 && (
          <Link
            className="min-h-12 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 text-sm font-semibold text-indigo-900"
            to="/employee/schedule?openSwaps=true"
          >
            <span className="flex items-center gap-2">
              <ArrowRightLeft size={18} className="text-indigo-600 shrink-0" aria-hidden="true" />
              <span>{pending} đơn đổi ca chờ bạn trả lời</span>
            </span>
            <ChevronRight size={18} className="text-indigo-500 shrink-0" aria-hidden="true" />
          </Link>
        )}
        {expiry.length > 0 && (
          <Link
            className="min-h-12 flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900"
            to="/employee/shelves"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-600 shrink-0" aria-hidden="true" />
              <span>{expiry.length} cảnh báo hạn dùng trên kệ của bạn</span>
            </span>
            <ChevronRight size={18} className="text-amber-700 shrink-0" aria-hidden="true" />
          </Link>
        )}
        <MonthConfirmCard onlyPending />
      </div>

      {loadState.key !== key ? (
        <div role="status" className="rounded-2xl border border-slate-200 bg-white p-4 text-center text-sm text-slate-600 flex items-center justify-center gap-2">
          <RefreshCw size={16} className="animate-spin motion-reduce:animate-none text-indigo-600" aria-hidden="true" />
          <span>Đang tải lịch tuần…</span>
        </div>
      ) : loadState.error ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 flex items-center justify-between gap-3">
          <span>{loadState.error}</span>
          <button
            type="button"
            className="min-h-11 px-4 rounded-lg bg-white border border-rose-300 text-sm font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            onClick={() => setRetry(n => n + 1)}
          >
            Thử lại
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        <div className="lg:col-span-7 space-y-3">
          {/* ── Ca tiếp theo: thông tin quan trọng nhất ── */}
          {ready && (
            <section className="rounded-2xl border-2 border-indigo-200 bg-white p-3 sm:p-4" aria-label="Ca tiếp theo">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-indigo-800 flex items-center gap-1.5">
                  <Clock size={16} className="text-indigo-600" aria-hidden="true" />
                  <span>Ca tiếp theo của bạn</span>
                </h2>
                {closest && closest.start <= now && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                    Đang trong ca
                  </span>
                )}
              </div>
              {closest ? (
                <div className="mt-2">
                  <p className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                    {closest.day} · {closest.date}
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-indigo-700 tabular-nums">{closest.shift}</p>
                  <p className="text-sm text-slate-700 mt-1">
                    {getStoreLabel(stores, closest.covering_store || dept)}
                    {' · '}
                    {scheduleWeeks?.[weekRecordKey(closest.covering_store || dept, week)]?.status === 'approved'
                      ? <span className="text-emerald-700 font-semibold">✓ Lịch đã chốt</span>
                      : <span className="text-amber-800">Lịch chưa chốt, có thể thay đổi</span>}
                  </p>
                  <details className="mt-1 text-sm">
                    <summary className="min-h-11 flex items-center cursor-pointer font-semibold text-indigo-800">Ai làm cùng và ai vào ca sau?</summary>
                    <p className="mt-1 text-sm text-slate-700">Cùng giờ: {companions.overlapping.length ? companions.overlapping.map(item => `${item.name} (${item.code})`).join(', ') : 'Chưa thấy ca trùng giờ trong dữ liệu được tải.'}</p>
                    <p className="mt-1 text-sm text-slate-700">Vào ca sau bạn: {companions.next.length ? companions.next.map(item => `${item.name} (${item.start.toLocaleDateString('vi-VN')}, ${item.code})`).join(', ') : 'Chưa thấy ca tiếp theo trong các tuần được tải.'}</p>
                    <p className="mt-1 text-xs text-slate-500">Chỉ tính ca đã xếp tại đúng cửa hàng; lịch chưa chốt có thể thay đổi.</p>
                  </details>
                </div>
              ) : (
                <p className="text-sm text-slate-700 mt-2">Không còn ca đã xếp sắp tới trong tuần đang xem.</p>
              )}
            </section>
          )}

          {/* ── 2 nút chính ── */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={opening}
              onClick={() => openSchedule(nextWeek, true)}
              className="min-h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-3 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <CalendarCheck2 size={18} aria-hidden="true" />
              <span>Đăng ký tuần sau</span>
            </button>
            <button
              type="button"
              disabled={opening}
              onClick={() => openSchedule(week)}
              className="min-h-12 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold px-3 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <CalendarDays size={18} className="text-indigo-600" aria-hidden="true" />
              <span>Xem lịch cửa hàng</span>
            </button>
          </div>

          {opening && <p role="status" className="text-sm text-slate-600 text-center">Đang mở lịch…</p>}
          {actionError && <p role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">{actionError}</p>}

          {/* ── Tóm tắt giờ trong tuần (gộp 4 ô số thành 1 thẻ) ── */}
          {ready && (
            <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 space-y-3" aria-label="Giờ trong tuần">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-800">Giờ trong tuần</h2>
                <span className="text-sm font-semibold text-indigo-700 tabular-nums">{progress.assignedHours}/{target} giờ</span>
              </div>

              <progress
                className="sr-only"
                aria-label="Giờ đã xếp so với định mức"
                max={target}
                value={Math.min(target, progress.assignedHours)}
              />
              <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden flex" aria-hidden="true">
                <div className="h-full bg-indigo-600" style={{ width: `${assignedPct}%` }} />
                {registeredPct > 0 && <div className="h-full bg-amber-400" style={{ width: `${registeredPct}%` }} />}
              </div>

              <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                {cards.map(([label, value, unit, id, Icon, badgeCls]) => (
                  <div key={id} data-testid={id} className="flex items-start gap-2 min-w-0">
                    <span className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${badgeCls}`} aria-hidden="true">
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-xs text-slate-600 leading-tight">{label}</dt>
                      <dd className="text-base font-bold text-slate-900 tabular-nums">
                        {value} <span className="text-xs font-medium text-slate-600">{unit}</span>
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>

              <p className="text-xs text-slate-600">
                {pt
                  ? `Định mức PT: ${SCHEDULE_RULES.STPT_MIN_HOURS_PER_WEEK}–${target} giờ/tuần.`
                  : `Định mức: tối thiểu ${target} giờ và ${SCHEDULE_RULES.STFT_MIN_SHIFTS_PER_WEEK} ca/tuần.`}{' '}
                Đã xếp + chờ chọn: <strong className="text-slate-800">{planned} giờ</strong>. OFF không tính là ngày còn trống.
              </p>

              {pt && progress.assignedHours > target && (
                <p className="text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                  ⚠️ Đã xếp vượt {progress.assignedHours - target} giờ so với mức tối đa PT.
                </p>
              )}
            </section>
          )}

          {/* ── Lối tắt ── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Lối tắt">
            {[
              ['/employee/timesheet', Clock, 'Chấm công'],
              ['/employee/feedback', FileText, 'Bù công C&B'],
              ['/employee/shelves', Rows3, 'Kệ của tôi'],
            ].map(([to, Icon, label]) => (
              <Link
                key={to}
                to={to}
                className="min-h-12 flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50 text-sm font-semibold text-slate-800 transition-colors"
              >
                <Icon size={18} className="text-indigo-600 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Link>
            ))}
            <button
              type="button"
              onClick={() => setRecipeOpen(true)}
              className="min-h-12 flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50 text-sm font-semibold text-slate-800 transition-colors cursor-pointer text-left"
            >
              <BookOpen size={18} className="text-indigo-600 shrink-0" aria-hidden="true" />
              <span className="truncate">Công thức nhanh</span>
            </button>
          </div>
        </div>

        {/* ── Lịch 7 ngày ── */}
        {ready && (
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4" aria-label="Lịch 7 ngày">
            <h2 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
              <CalendarDays size={16} className="text-indigo-600" aria-hidden="true" />
              <span>Lịch 7 ngày trong tuần</span>
            </h2>
            <ul className="mt-2 divide-y divide-slate-100">
              {WEEK_DAYS.map(day => {
                const cell = normalizeShift(shifts[day]);
                const isOff = cell.shift === 'off';
                const hasShift = Boolean(cell.shift && !isOff);
                return (
                  <li key={day} className="min-h-11 py-1.5 text-sm flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 w-10">{day}</span>
                    <span className="flex-1 text-right">
                      {isOff ? (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">Nghỉ (OFF)</span>
                      ) : hasShift ? (
                        <span className="inline-flex flex-wrap items-center justify-end gap-1">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold tabular-nums">
                            {cell.shift}
                          </span>
                          {!cell.confirmed && (
                            <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md">Đăng ký chờ chọn</span>
                          )}
                          {cell.covering_store && (
                            <span className="text-xs text-purple-800 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded-md">Hỗ trợ {cell.covering_store}</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-slate-500">Chưa xếp</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <RecipeQuickModal isOpen={recipeOpen} onClose={() => setRecipeOpen(false)} />
    </div>
  );
}
