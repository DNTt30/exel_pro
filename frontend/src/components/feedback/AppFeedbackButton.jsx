import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { MessageSquareHeart } from 'lucide-react';
import { useStore } from '../../store/useStore';
import * as api from '../../services/api';
import { APP_FEEDBACK_TAGS, RATING_FACES } from '../../utils/appFeedback';

// Nút "Đánh giá & góp ý app" (03/12/2026): chọn mặt cười → (thẻ nhanh, ghi chú tùy chọn) → Gửi. Ít thao tác.
export function AppFeedbackDialog({ onClose }) {
  const user = useStore(s => s.user);
  const { pathname } = useLocation();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const toggle = t => setTags(v => (v.includes(t) ? v.filter(x => x !== t) : [...v, t]));
  const send = async () => {
    if (!rating) { setError('Chọn 1 mặt cười trước nhé'); return; }
    setBusy(true); setError('');
    try {
      await api.sendAppFeedback({ rating, tags, message, page: pathname, storeId: String(user?.dept || '').split(',')[0].trim() });
      setDone(true);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Đánh giá và góp ý app" data-testid="app-feedback-dialog" onClick={e => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] shadow-xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-black text-slate-800">Bạn thấy app thế nào?</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="min-h-11 min-w-11 rounded-xl text-xl text-slate-500">✕</button>
        </div>
        {done ? (
          <div className="py-6 text-center" data-testid="app-feedback-done">
            <p className="text-5xl">🙏</p>
            <p className="mt-2 text-base font-black text-slate-800">Cảm ơn bạn đã góp ý!</p>
            <p className="text-sm text-slate-600">Ý kiến của bạn giúp app dễ dùng hơn.</p>
            <button type="button" onClick={onClose} className="mt-4 min-h-12 w-full rounded-2xl bg-blue-600 font-black text-white">Xong</button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-5 gap-1.5">
              {RATING_FACES.map(f => (
                <button key={f.value} type="button" aria-pressed={rating === f.value} aria-label={f.label} onClick={() => { setRating(f.value); setError(''); }}
                  className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 ${rating === f.value ? 'border-blue-600 bg-blue-50' : 'border-slate-200 bg-white'}`}>
                  <span className={`text-3xl ${rating && rating !== f.value ? 'opacity-40' : ''}`}>{f.face}</span>
                  <span className="text-[11px] font-bold text-slate-600">{f.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {APP_FEEDBACK_TAGS.map(t => (
                <button key={t} type="button" aria-pressed={tags.includes(t)} onClick={() => toggle(t)}
                  className={`min-h-10 rounded-full border px-3 text-sm font-bold ${tags.includes(t) ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{t}</button>
              ))}
            </div>
            <textarea aria-label="Góp ý thêm" rows={3} maxLength={1000} value={message} onChange={e => setMessage(e.target.value)} placeholder="Góp ý thêm (không bắt buộc): chỗ nào khó, muốn thêm gì..."
              className="mt-3 w-full rounded-2xl border border-slate-300 p-3 text-base" />
            {error && <p role="alert" className="mt-1 text-sm font-semibold text-rose-700">{error}</p>}
            <button type="button" data-testid="app-feedback-send" disabled={busy} onClick={send} className="mt-3 min-h-12 w-full rounded-2xl bg-blue-600 text-base font-black text-white disabled:opacity-50">
              {busy ? 'Đang gửi…' : 'Gửi góp ý'}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

export default function AppFeedbackButton({ variant = 'icon', onOpen }) {
  const [open, setOpen] = useState(false);
  const show = () => { onOpen?.(); setOpen(true); };
  return (
    <>
      {variant === 'menu' ? (
        <button type="button" onClick={show} data-testid="app-feedback-open-menu"
          className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors text-sm font-semibold cursor-pointer">
          <MessageSquareHeart size={14} className="text-pink-300" /> Đánh giá & góp ý app
        </button>
      ) : (
        <button type="button" onClick={show} aria-label="Đánh giá và góp ý app" title="Đánh giá & góp ý app" data-testid="app-feedback-open"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-pink-600 hover:bg-pink-50 sm:min-h-0 sm:min-w-0 sm:p-2">
          <MessageSquareHeart size={18} />
        </button>
      )}
      {open && <AppFeedbackDialog onClose={() => setOpen(false)} />}
    </>
  );
}
