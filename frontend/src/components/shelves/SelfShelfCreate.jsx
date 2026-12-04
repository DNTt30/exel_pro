import { useState } from 'react';
import { Plus } from 'lucide-react';

// NV tự tạo bảng kiểm date cho chính mình (03/12/2026): SM bận chỉ dặn miệng → NV tự tạo rồi ghi luôn.
// Máy chủ chỉ cho tạo ở cửa hàng NV thuộc, giao cho chính NV đó (RPC create_self_shelf).

const pad = n => String(n).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const defaultName = () => { const d = new Date(); return `Kiểm date ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };

export default function SelfShelfCreate({ storeIds = [], storeLabel = id => id, onCreate, open: openProp = false, onOpenChange, hint = '' }) {
  const [openState, setOpenState] = useState(openProp);
  const open = onOpenChange ? openProp : openState;
  const setOpen = v => (onOpenChange ? onOpenChange(v) : setOpenState(v));
  const [name, setName] = useState(defaultName);
  const [dueDate, setDueDate] = useState(todayIso);
  const [storeId, setStoreId] = useState(storeIds[0] || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!storeIds.length) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} data-testid="self-shelf-open"
        className="flex min-h-11 items-center gap-1.5 rounded-xl border-2 border-dashed border-blue-300 bg-white px-3 text-sm font-bold text-blue-700 hover:bg-blue-50">
        <Plus size={18} aria-hidden="true" /> Tự tạo bảng kiểm date
      </button>
    );
  }

  const submit = async e => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await onCreate({ storeId: storeId || storeIds[0], name: name.trim(), dueDate });
      setName(defaultName());
      setOpen(false);
    } catch (err) {
      setError(err?.message || 'Không tạo được bảng, thử lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50/60 p-3" data-testid="self-shelf-form">
      <p className="text-sm font-black text-slate-800">Tự tạo bảng kiểm date <span className="font-normal text-slate-600">(khi SM dặn miệng, bảng giao cho chính bạn)</span></p>
      {hint && <p className="text-xs font-semibold text-blue-800">{hint}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto] sm:items-end">
        <label className="text-xs font-bold text-slate-700">Tên bảng / kệ
          <input value={name} onChange={e => setName(e.target.value.slice(0, 80))} aria-label="Tên bảng kiểm date" placeholder="vd Kiểm date kệ mát"
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base" />
        </label>
        <label className="text-xs font-bold text-slate-700">Hạn nộp
          <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} aria-label="Hạn nộp bảng tự tạo"
            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-base" />
        </label>
        {storeIds.length > 1 && (
          <label className="text-xs font-bold text-slate-700 sm:col-span-3">Cửa hàng
            <select value={storeId} onChange={e => setStoreId(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 text-base">
              {storeIds.map(id => <option key={id} value={id}>{storeLabel(id)}</option>)}
            </select>
          </label>
        )}
        <div className="flex gap-2 sm:col-span-1">
          <button type="button" onClick={() => { setOpen(false); setError(''); }} className="min-h-11 rounded-xl px-3 text-sm font-bold text-slate-600 hover:bg-white">Hủy</button>
          <button type="submit" disabled={busy} data-testid="self-shelf-create" className="min-h-11 flex-1 rounded-xl bg-blue-600 px-4 text-sm font-black text-white disabled:opacity-50">
            {busy ? 'Đang tạo…' : 'Tạo & mở bảng'}
          </button>
        </div>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
    </form>
  );
}
