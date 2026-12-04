import { useState } from 'react';
import { useStore } from '../store/useStore';
import { isOpsManager } from '../lib/authSession';
import { weekRecordKey, weekStatusMeta, isWeekLocked } from '../utils/scheduleWeek';
import { telegramConfigured } from '../utils/telegram';
import { toast } from '../components/ui/toastStore';
import { Clock, Settings } from 'lucide-react';
import { useRegistrationDeadline } from '../hooks/useRegistrationDeadline';
import RegistrationDeadlineModal from './modals/RegistrationDeadlineModal';
import StatusBadge from './ui/StatusBadge';
import ConfirmModal from './modals/ConfirmModal';

export default function WeekFlowBar({ storeId, weekDate }) {
  const user = useStore(s => s.user);
  const scheduleWeeks = useStore(s => s.scheduleWeeks) || {};
  const saveWeekStatus = useStore(s => s.saveWeekStatus);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const { info: deadlineInfo } = useRegistrationDeadline(storeId, weekDate);

  if (!storeId || storeId === 'ALL' || !weekDate) {
    return (
      <div className="text-[11px] text-slate-500 px-1">Chọn 1 cửa hàng để chốt lịch tuần.</div>
    );
  }

  const rec = scheduleWeeks[weekRecordKey(storeId, weekDate)];
  const status = rec?.status || 'draft';
  const meta = weekStatusMeta(status);
  // 01/12/2026: SM tự chốt lịch (không còn bước gửi OFC duyệt). Lịch đã chốt muốn sửa thì "Mở lại để sửa" kèm lý do.
  const canFinalize = isOpsManager(user) && ['draft', 'rejected', 'pending'].includes(status);
  const canReopen = isOpsManager(user) && status === 'approved';
  const locked = isWeekLocked(status);

  const run = async (next, reviewNote = '') => {
    setBusy(true);
    try {
      await saveWeekStatus({ storeId, weekDate, status: next, reviewNote });
      setNote(''); setReopenOpen(false); setConfirmFinalize(false);
      toast.success(next === 'approved' ? 'Đã chốt lịch. Nhân viên sẽ nhận thông báo.' : 'Đã mở lại lịch để sửa. Sửa xong nhớ bấm "Chốt lịch".');
    } catch (e) {
      toast.error(/REOPEN_REASON_REQUIRED/.test(e.message || '') ? 'Hãy ghi lý do mở lại lịch.' : (e.message || 'Không cập nhật được trạng thái tuần. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
        <StatusBadge status={status} customText={meta.label} />
        <span className="text-[11px] opacity-80">{storeId} · {weekDate}{locked ? ' · khóa sửa ô' : ''}</span>
        {rec?.reviewNote && status !== 'approved' && (
          <span className="text-[11px] text-slate-600">{status === 'rejected' ? 'Lý do cần sửa' : 'Lý do mở lại'}: {rec.reviewNote}</span>
        )}

        {/* Badge Hạn đăng ký lịch */}
        {deadlineInfo?.enabled && (
          <div className="flex items-center gap-1.5 ml-1">
            <span className={`px-2 py-0.5 rounded-lg border font-bold text-[10px] flex items-center gap-1 shadow-2xs ${
              deadlineInfo.isExpired
                ? 'bg-rose-100 text-rose-800 border-rose-200'
                : deadlineInfo.isNearDeadline
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-white text-blue-700 border-blue-200'
            }`}>
              <Clock size={11} className={deadlineInfo.isExpired ? 'text-rose-600' : 'text-blue-600'} />
              <span>
                {deadlineInfo.status === 'unavailable' ? deadlineInfo.formattedDeadline : deadlineInfo.isExpired ? 'Đã hết hạn nộp' : `Hạn: ${deadlineInfo.formattedDeadline}`}
              </span>
              {deadlineInfo.remainingText && <span className="opacity-70 font-normal">({deadlineInfo.remainingText})</span>}
            </span>
          </div>
        )}

        {/* Nút thiết lập hạn chót dành cho SM / Quản lý */}
        {isOpsManager(user) && (
          <button
            type="button"
            onClick={() => setShowDeadlineModal(true)}
            className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/90 hover:bg-white text-slate-700 hover:text-blue-700 border border-slate-300 font-bold text-[10px] transition-all shadow-2xs cursor-pointer active:scale-95"
            title="Thiết lập hoặc gia hạn thời hạn đăng ký lịch tuần cho nhân viên"
          >
            <Settings size={11} />
            <span>Hạn nộp lịch</span>
          </button>
        )}

        {canFinalize && (
          <button type="button" disabled={busy} onClick={() => setConfirmFinalize(true)} className="ml-auto min-h-11 md:min-h-0 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold disabled:opacity-50 cursor-pointer">
            Chốt lịch
          </button>
        )}
        {canReopen && !reopenOpen && (
          <button type="button" disabled={busy} onClick={() => setReopenOpen(true)} className="ml-auto min-h-11 md:min-h-0 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold disabled:opacity-50 cursor-pointer">
            Mở lại để sửa
          </button>
        )}
        {canReopen && reopenOpen && (
          <div className="basis-full flex flex-wrap items-center gap-2 pt-1">
            <input
              aria-label="Lý do mở lại lịch"
              autoFocus
              className="flex-1 min-w-0 min-h-11 md:min-h-0 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
              placeholder="Lý do mở lại (ví dụ: đổi ca T3 cho bạn An ốm)"
              value={note}
              onChange={e => setNote(e.target.value)}
            />
            <button type="button" disabled={busy || note.trim().length < 3} onClick={() => run('draft', note.trim())} className="min-h-11 md:min-h-0 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-sm font-semibold disabled:opacity-50 cursor-pointer">
              Xác nhận mở lại
            </button>
            <button type="button" disabled={busy} onClick={() => { setReopenOpen(false); setNote(''); }} className="min-h-11 md:min-h-0 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm cursor-pointer">
              Hủy
            </button>
            <p className="basis-full text-xs text-slate-600">Nhân viên sẽ được báo lịch đang được sửa, kèm lý do. Sửa xong bấm "Chốt lịch" lại.</p>
          </div>
        )}
        {telegramConfigured() && <span className="text-[10px] opacity-70">Telegram bật</span>}
      </div>

      <ConfirmModal
        isOpen={confirmFinalize}
        onClose={() => setConfirmFinalize(false)}
        onConfirm={() => run('approved')}
        loading={busy}
        variant="success"
        title="Chốt lịch tuần này?"
        message={`Cửa hàng ${storeId} · tuần ${weekDate}.
Sau khi chốt: nhân viên nhận thông báo và lịch bị khóa sửa.
Cần sửa sau này thì bấm "Mở lại để sửa" và ghi lý do.`}
        confirmText="Chốt lịch"
        cancelText="Để sau"
      />

      {/* Modal thiết lập hạn nộp */}
      {showDeadlineModal && (
        <RegistrationDeadlineModal
          isOpen={showDeadlineModal}
          onClose={() => setShowDeadlineModal(false)}
          storeId={storeId}
          weekDate={weekDate}
        />
      )}
    </>
  );
}
