import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, ChevronDown, Copy, FileSpreadsheet, Link2, Minus, Plus, Rows3, Search, Share2, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../store/useStore';
import { isOpsManager } from '../../lib/authSession';
import { setPendingShelfCodes, shelfCodesFrom } from '../../utils/scanToShelf';
import { toast } from '../../components/ui/toastStore';
import { acceptAnyScan, primeScanSound } from '../../utils/barcodeScan';
import {
  activeList, addScan, createList, filterItems, fullTime, listToScannerCsv, listToText, scannerCsvName,
  loadHistory, saveHistory, searchLinks, updateItem,
} from '../../utils/scanHistory';

// Trang "Quét mã vạch" kiểu app Scanner, TỐI GIẢN (người dùng 03/12/2026): 1 nút quét, 1 lịch sử quét
// (không chia danh sách, không hỏi quét để làm gì). Lưu trên máy, không gửi máy chủ.
// Chạm 1 mã → Copy / Tìm web / Chia sẻ / ghi chú / số lần. Tích ô đầu dòng để CHỌN (vd quét 10 lấy 8):
// thanh Copy / Chia sẻ / Xuất file (CSV như app Barcode Scanners) / Vào bảng date / Xóa chỉ hiện khi đã chọn ≥1 mã và chỉ áp dụng cho mã đã chọn.

const BarcodeScanner = lazy(() => import('../../components/shelves/BarcodeScanner'));

async function copyText(text, okMsg = 'Đã copy') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand?.('copy');
    ta.remove();
    if (ok) toast.success(okMsg); else toast.error('Máy không cho copy. Giữ tay lên mã để chọn và copy.');
  }
}

async function shareText(title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return; } catch (err) { if (err?.name === 'AbortError') return; }
  }
  await copyText(text, 'Máy không hỗ trợ chia sẻ, đã copy để bạn dán vào Zalo');
}

// Bản trước có nhiều danh sách → gộp hết vào 1 lịch sử (mã trùng cộng số lần).
function singleHistory(h) {
  if (h.lists.length <= 1) return h;
  const merged = new Map();
  h.lists.flatMap(l => l.items).sort((a, b) => b.lastAt - a.lastAt).forEach(i => {
    const old = merged.get(i.code);
    merged.set(i.code, old ? { ...old, count: old.count + i.count, note: old.note || i.note, firstAt: Math.min(old.firstAt, i.firstAt) } : i);
  });
  const base = h.lists[0];
  return { lists: [{ ...base, name: 'Lịch sử quét', items: [...merged.values()] }], activeId: base.id };
}

export default function ScanTool() {
  const navigate = useNavigate();
  const user = useStore(st => st.user);
  const [history, setHistory] = useState(() => singleHistory(loadHistory()));
  const historyRef = useRef(history);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [undo, setUndo] = useState(null); // { items: danh sách trước khi xóa, n }
  const warnedRef = useRef(false);

  const list = activeList(history);
  const items = useMemo(() => list?.items || [], [list]);
  const shown = useMemo(() => filterItems(items, query), [items, query]);
  const picked = useMemo(() => items.filter(i => selected.has(i.id)), [items, selected]);
  const allShownPicked = shown.length > 0 && shown.every(i => selected.has(i.id));

  const commit = next => { historyRef.current = next; setHistory(next); };
  useEffect(() => {
    if (!saveHistory(history) && !warnedRef.current) {
      warnedRef.current = true;
      toast.error('Bộ nhớ máy đầy, không lưu được. Hãy xuất file rồi xóa bớt.');
    }
  }, [history]);

  const add = (code, format) => {
    let cur = activeList(historyRef.current);
    if (!cur) { const r = createList(historyRef.current, 'Lịch sử quét'); commit(r.history); cur = r.list; }
    const res = addScan(historyRef.current, cur.id, { code, format });
    commit(res.history);
    return res;
  };

  // Nút ngay trên màn camera cho mã vừa quét (camera dừng chờ bấm "Xong, quét tiếp").
  const scanActions = entry => {
    const links = searchLinks(entry.code);
    const b = 'min-h-11 flex-1 rounded-lg bg-slate-100 px-2 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5';
    return (
      <>
        <button type="button" className={b} onClick={() => copyText(entry.code)}><Copy size={16} aria-hidden="true" />Copy</button>
        <a className={b} href={links.url || links.google} target="_blank" rel="noopener noreferrer">
          {links.url ? <><Link2 size={16} aria-hidden="true" />Mở link</> : <><Search size={16} aria-hidden="true" />Tìm web</>}
        </a>
        <button type="button" className={b} onClick={() => shareText('Mã vạch', entry.code)}><Share2 size={16} aria-hidden="true" />Chia sẻ</button>
      </>
    );
  };
  const onScanned = (code, { format }) => {
    const res = add(code, format);
    return res.repeat ? `Đã quét trước đó · lần ${res.item.count}` : 'Đã lưu';
  };
  const addManual = e => {
    e.preventDefault();
    const code = acceptAnyScan(manual); // gõ toàn số 8–14 chữ số → vẫn kiểm tra số kiểm tra
    if (!code) { toast.error('Mã chưa đúng, kiểm tra lại các số.'); return; }
    const res = add(code, 'manual');
    toast.success(res.repeat ? `Mã đã có, lần ${res.item.count}` : 'Đã thêm mã');
    setManual('');
  };

  // ── Chọn ──
  const toggle = id => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSelected(prev => {
    const n = new Set(prev);
    if (allShownPicked) shown.forEach(i => n.delete(i.id)); else shown.forEach(i => n.add(i.id));
    return n;
  });
  const clearPick = () => setSelected(new Set());
  const pickedList = () => ({ ...list, items: picked });

  const setItems = nextItems => commit({ ...historyRef.current, lists: historyRef.current.lists.map(l => (l.id === list.id ? { ...l, items: nextItems } : l)) });
  const deletePicked = () => {
    const ids = new Set(picked.map(i => i.id));
    setUndo({ items: items, n: ids.size });
    setItems(items.filter(i => !ids.has(i.id)));
    clearPick(); setOpenId(null);
  };
  const undoDelete = () => { if (undo) { setItems(undo.items); setUndo(null); } };
  useEffect(() => { if (!undo) return undefined; const t = setTimeout(() => setUndo(null), 8000); return () => clearTimeout(t); }, [undo]);

  // Xuất CSV đúng định dạng app "Barcode Scanners" (người dùng gửi file mẫu).
  const exportCsv = () => {
    const blob = new Blob([listToScannerCsv(pickedList())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = scannerCsvName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`Đã xuất file ${picked.length} mã`);
  };

  // Đưa mã đã chọn sang bảng date (không quét lại). Số lần quét = số lượng.
  const sendToShelf = () => {
    const { codes, skipped } = shelfCodesFrom(picked);
    if (!codes.length) { toast.error('Không có mã hàng hóa nào (chỉ mã số từ 6 chữ số trở lên mới đưa vào bảng date được).'); return; }
    if (!setPendingShelfCodes(codes)) { toast.error('Máy không lưu tạm được, thử lại.'); return; }
    toast.success(`Đã chuẩn bị ${codes.length} mã${skipped ? ` (bỏ ${skipped} mã không phải mã hàng)` : ''}. Mở bảng kệ cần nhập.`);
    clearPick();
    navigate(isOpsManager(user) ? '/admin/shelves' : '/employee/shelves');
  };

  const bar = 'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-bold';
  const act = 'min-h-11 flex-1 rounded-lg bg-slate-100 px-2 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5';

  return (
    <div className="mx-auto w-full max-w-2xl space-y-3 p-3 sm:p-5" data-testid="scan-tool">
      <button type="button" onClick={() => { primeScanSound(); setScanning(true); }} data-testid="scan-start"
        className="flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 text-lg font-black text-white shadow-sm active:bg-blue-700">
        <Camera size={24} aria-hidden="true" /> QUÉT MÃ VẠCH
      </button>
      <form onSubmit={addManual} className="flex gap-2">
        <input value={manual} onChange={e => setManual(e.target.value)} placeholder="Hoặc gõ mã" aria-label="Gõ mã vạch" autoComplete="off"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base" />
        {manual.trim() && <button type="submit" className="flex min-h-11 items-center gap-1 rounded-xl bg-slate-800 px-4 font-bold text-white"><Plus size={18} aria-hidden="true" />Thêm</button>}
      </form>

      {items.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5">
            <h2 className="mr-auto text-sm font-black text-slate-900">Đã quét · {items.length}</h2>
            <button type="button" onClick={toggleAll} data-testid="scan-select-all"
              className="flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-bold text-blue-700 hover:bg-blue-50">
              <span className={`flex h-5 w-5 items-center justify-center rounded border-2 ${allShownPicked ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-400'}`}>{allShownPicked && <Check size={14} strokeWidth={3} />}</span>
              {allShownPicked ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
          </div>
          {items.length > 8 && (
            <div className="relative m-2">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã…" aria-label="Tìm trong danh sách"
                className="min-h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm" />
            </div>
          )}
          <ul className="divide-y divide-slate-100" data-testid="scan-items">
            {shown.map(item => {
              const open = openId === item.id;
              const on = selected.has(item.id);
              const links = searchLinks(item.code);
              return (
                <li key={item.id} data-testid="scan-item" className={on ? 'bg-blue-50/70' : ''}>
                  <div className="flex items-center">
                    <label className="relative flex min-h-12 shrink-0 cursor-pointer items-center pl-3 pr-1">
                      <input type="checkbox" checked={on} onChange={() => toggle(item.id)} aria-label={`Chọn mã ${item.code}`}
                        className="h-6 w-6 cursor-pointer appearance-none rounded-md border-2 border-slate-300 bg-white checked:border-blue-600 checked:bg-blue-600 focus-visible:ring-2 focus-visible:ring-blue-400" />
                      {on && <Check size={16} strokeWidth={3} className="pointer-events-none absolute left-[0.95rem] text-white" aria-hidden="true" />}
                    </label>
                    <button type="button" onClick={() => setOpenId(open ? null : item.id)} aria-expanded={open}
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-2 pl-2 pr-3 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block break-all font-mono text-base font-bold text-slate-900">{item.code}</span>
                        <span className="block text-xs text-slate-500">{fullTime(item.lastAt)}{item.note ? ` · ${item.note}` : ''}</span>
                      </span>
                      {item.count > 1 && <span className="shrink-0 rounded-full bg-slate-100 px-2 text-sm font-black text-slate-700" data-testid="scan-item-count">×{item.count}</span>}
                      <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                  </div>
                  {open && (
                    <div className="space-y-2 px-3 pb-3">
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => copyText(item.code)} className={act}><Copy size={16} aria-hidden="true" />Copy</button>
                        <a href={links.url || links.google} target="_blank" rel="noopener noreferrer" className={act} data-testid="scan-item-search">
                          {links.url ? <><Link2 size={16} aria-hidden="true" />Mở link</> : <><Search size={16} aria-hidden="true" />Tìm web</>}
                        </a>
                        <button type="button" onClick={() => shareText('Mã vạch', `${item.code}${item.note ? ` · ${item.note}` : ''}`)} className={act}><Share2 size={16} aria-hidden="true" />Chia sẻ</button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input value={item.note} onChange={e => commit(updateItem(historyRef.current, list.id, item.id, { note: e.target.value.slice(0, 200) }))}
                          placeholder="Ghi chú" aria-label={`Ghi chú mã ${item.code}`} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-200 px-2 text-sm" />
                        <button type="button" aria-label={`Bớt 1 mã ${item.code}`} disabled={item.count <= 1} onClick={() => commit(updateItem(historyRef.current, list.id, item.id, { count: item.count - 1 }))}
                          className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 disabled:opacity-30"><Minus size={18} /></button>
                        <span className="min-w-7 text-center font-black">{item.count}</span>
                        <button type="button" aria-label={`Thêm 1 mã ${item.code}`} onClick={() => commit(updateItem(historyRef.current, list.id, item.id, { count: item.count + 1 }))}
                          className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100"><Plus size={18} /></button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {query && !shown.length && <p className="p-3 text-center text-sm text-slate-600">Không có mã khớp “{query}”.</p>}
        </section>
      )}

      {undo && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-slate-900 px-3 py-2 text-sm text-white">
          <span>Đã xóa {undo.n} mã</span>
          <button type="button" onClick={undoDelete} className="min-h-10 rounded-lg bg-white/15 px-3 font-bold">Hoàn tác</button>
        </div>
      )}

      {items.length > 0 && !picked.length && <p className="text-center text-xs text-slate-500">Tích ô đầu dòng để chọn mã cần copy, chia sẻ, xuất file hoặc xóa.</p>}
      {!items.length && <p className="text-center text-xs text-slate-500">Lưu trên máy này. Xuất file nếu cần giữ lâu.</p>}

      {/* Thanh thao tác: chỉ hiện khi đã chọn ≥1 mã */}
      {picked.length > 0 && (
        <div className="sticky bottom-2 z-20 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg" data-testid="scan-pick-bar">
          <div className="mb-1 flex items-center justify-between px-1">
            <p className="text-sm font-black text-slate-900" data-testid="scan-pick-count">Đã chọn {picked.length} mã</p>
            <button type="button" onClick={clearPick} aria-label="Bỏ chọn" className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-bold text-slate-600"><X size={16} aria-hidden="true" />Bỏ chọn</button>
          </div>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => copyText(picked.map(i => i.code).join('\n'), `Đã copy ${picked.length} mã`)} className={`${bar} bg-slate-100 text-slate-800`} data-testid="scan-copy-all"><Copy size={20} aria-hidden="true" />Copy</button>
            <button type="button" onClick={() => shareText('Mã đã quét', listToText(pickedList()))} className={`${bar} bg-slate-100 text-slate-800`}><Share2 size={20} aria-hidden="true" />Chia sẻ</button>
            <button type="button" onClick={exportCsv} className={`${bar} bg-emerald-50 text-emerald-800`} data-testid="scan-export-csv"><FileSpreadsheet size={20} aria-hidden="true" />Xuất file</button>
            <button type="button" onClick={sendToShelf} className={`${bar} bg-blue-50 text-blue-800`} data-testid="scan-to-shelf"><Rows3 size={20} aria-hidden="true" />Vào bảng date</button>
            <button type="button" onClick={deletePicked} className={`${bar} bg-rose-50 text-rose-700`} data-testid="scan-delete-picked"><Trash2 size={20} aria-hidden="true" />Xóa</button>
          </div>
        </div>
      )}

      {scanning && (
        <Suspense fallback={<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black font-bold text-white">Đang mở camera…</div>}>
          <BarcodeScanner onDetected={onScanned} onClose={() => setScanning(false)} accept={acceptAnyScan} closeOnScan={false} renderActions={scanActions} />
        </Suspense>
      )}
    </div>
  );
}
