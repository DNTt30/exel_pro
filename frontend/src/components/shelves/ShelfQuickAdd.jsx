import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { primeScanSound } from '../../utils/barcodeScan';
import { emptyShelfItemRow } from '../../utils/shelfExpiry';
import { addOrMerge, codeKey, findByCode, parsePastedItems, parseQuickDate } from '../../utils/quickShelfEntry';

// Thanh nhập nhanh bảng date (03/12/2026). Quyết định người dùng: MÃ SP là chính, phân biệt bằng 6 SỐ CUỐI.
// Mỗi SP: gõ 6 số cuối → (tự hiện tên nếu đã từng nhập) → SL → Enter. HSD giữ lại cho SP sau.
// 1 mã nhiều date: mỗi hạn 1 dòng riêng (đặt cạnh nhau). Trùng cả mã lẫn HSD → cộng SL.

// Màn quét camera tải riêng khi bấm nút (không làm nặng trang bảng date).
const BarcodeScanner = lazy(() => import('./BarcodeScanner'));

const ddmmyyyy = isoDate => (isoDate ? `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}` : '');

export default function ShelfQuickAdd({ rows, onChange, catalog = [] }) {
  const codeRef = useRef(null);
  const qtyRef = useRef(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [dateText, setDateText] = useState('');
  const [last, setLast] = useState('');
  const [error, setError] = useState('');
  const [paste, setPaste] = useState('');
  const [scanning, setScanning] = useState(false);
  const expiry = parseQuickDate(dateText);
  const pasted = useMemo(() => parsePastedItems(paste), [paste]);
  const key = codeKey(code);
  // Tìm trong danh mục SP cũ và cả các dòng đang có trong bảng.
  const known = useMemo(() => findByCode([...rows.map(r => ({ key: codeKey(r.sku), sku: r.sku, name: r.productName })), ...catalog].filter(c => c.key), code), [rows, catalog, code]);
  const added = rows.filter(r => String(r.productName || '').trim()).length;

  const onCode = v => {
    const clean = v.replace(/\s/g, '').slice(0, 14);
    setCode(clean); setError('');
    if (codeKey(clean).length === 6 && findByCode(catalog, clean) && clean.length === 6) qtyRef.current?.focus(); // mã quen → nhảy sang SL
  };
  const add = e => {
    e?.preventDefault();
    if (key.length < 6) { setError('Nhập 6 số cuối của mã sản phẩm'); codeRef.current?.focus(); return; }
    if (dateText && !expiry) { setError('Hạn sử dụng chưa đúng, gõ ví dụ 1512 hoặc 15/12'); return; }
    const productName = name.trim() || known?.name || `SP ${key}`;
    const sku = known?.sku && codeKey(known.sku) === key && known.sku.length > code.length ? known.sku : code;
    const res = addOrMerge(rows, { ...emptyShelfItemRow(), productName, sku, qty: qty || '1', expiryDate: expiry || '' });
    onChange(res.rows);
    const how = res.merged === 'qty' ? 'Trùng mã và hạn → cộng số lượng: ' : res.merged === 'newDate' ? `Mã này giờ có ${res.dates} hạn, thêm dòng hạn mới: ` : '';
    setLast(`${how}…${key} ${productName} · SL ${qty || 1}${expiry ? ` · HSD ${ddmmyyyy(expiry)}` : ''}`);
    setCode(''); setName(''); setQty('1'); setError('');
    codeRef.current?.focus(); // HSD giữ nguyên cho SP tiếp theo
  };
  // Quét camera: quét được là điền mã → nhảy sang Số lượng (tên tự hiện nếu mã đã có).
  const onScanned = scanned => {
    setCode(scanned.slice(0, 14)); setError('');
    setTimeout(() => qtyRef.current?.focus(), 50);
    return '';
  };
  const addPasted = () => {
    if (!pasted.items.length) return;
    let next = rows;
    pasted.items.forEach(it => {
      const k = codeKey(it.sku);
      const hit = it.sku ? findByCode(catalog, it.sku) : null;
      const productName = it.productName || hit?.name || (k ? `SP ${k}` : '');
      next = addOrMerge(next, { ...emptyShelfItemRow(), ...it, productName, qty: it.qty || '1' }).rows;
    });
    onChange(next);
    setLast(`${pasted.items.length} sản phẩm từ danh sách dán`);
    setPaste('');
  };
  const input = 'mt-1 min-h-11 w-full rounded-xl border bg-white px-2 text-base font-bold';

  return (
    <div className="mb-3 space-y-2 rounded-2xl border border-blue-200 bg-blue-50/60 p-3" data-testid="shelf-quick-add">
      <p className="text-sm font-black text-slate-800">⚡ Nhập nhanh: gõ <u>6 số cuối mã</u> hoặc bấm 📷 quét → số lượng → <kbd className="rounded border bg-white px-1">Enter</kbd> <span className="font-normal text-slate-600">(hạn dùng giữ lại cho sản phẩm sau)</span></p>
      <form onSubmit={add} className="grid grid-cols-2 gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_6rem_8rem_auto] sm:items-end">
        <label className="text-xs font-bold text-slate-700">Mã SP (6 số cuối)
          <span className="mt-1 flex gap-1">
            <input ref={codeRef} value={code} onChange={e => onCode(e.target.value)} inputMode="numeric" autoComplete="off" enterKeyHint="next" placeholder="vd 123456"
              aria-label="Mã sản phẩm nhập nhanh" className={`${input.replace('mt-1 ', '')} min-w-0 text-center tracking-widest ${code && key.length < 6 ? 'border-amber-400' : 'border-slate-300'}`} />
            <button type="button" onClick={() => { primeScanSound(); setScanning(true); }} data-testid="scan-open" aria-label="Quét mã vạch bằng camera" title="Quét mã vạch"
              className="min-h-11 shrink-0 rounded-xl bg-slate-900 px-2.5 text-lg text-white">📷</button>
          </span>
        </label>
        <label className="text-xs font-bold text-slate-700">Tên sản phẩm
          <input value={name} onChange={e => setName(e.target.value)} autoComplete="off" placeholder={known ? known.name : key.length === 6 ? 'Mã mới: gõ tên (không bắt buộc)' : 'Tự hiện khi mã đã có'}
            aria-label="Tên sản phẩm nhập nhanh" className={`${input} font-semibold border-slate-300 ${known && !name ? 'placeholder:text-emerald-700 placeholder:font-bold' : ''}`} />
        </label>
        <label className="text-xs font-bold text-slate-700">Số lượng
          <input ref={qtyRef} value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" enterKeyHint="done" onFocus={e => e.target.select()}
            aria-label="Số lượng nhập nhanh" className={`${input} text-center border-slate-300`} />
        </label>
        <label className="text-xs font-bold text-slate-700">Hạn sử dụng
          <input value={dateText} onChange={e => { setDateText(e.target.value); setError(''); }} inputMode="numeric" placeholder="vd 1512" enterKeyHint="done"
            aria-label="Hạn sử dụng nhập nhanh" className={`${input} text-center ${dateText && !expiry ? 'border-rose-400' : 'border-slate-300'}`} />
        </label>
        <button type="submit" data-testid="quick-add" className="col-span-2 sm:col-span-1 min-h-11 rounded-xl bg-blue-600 px-5 font-black text-white">+ Thêm</button>
      </form>
      {key.length === 6 && (
        <p className="text-xs font-semibold" data-testid="quick-add-match">
          {known ? <span className="text-emerald-700">✓ …{key}: {known.name}{(() => {
            const same = rows.filter(x => codeKey(x.sku) === key);
            if (!same.length) return '';
            const dates = same.map(x => x.expiryDate).filter(Boolean).map(ddmmyyyy).join(', ');
            if (same.some(x => (x.expiryDate || '') === (expiry || ''))) return ` (trùng mã và hạn đã có → sẽ cộng số lượng)`;
            return ` (bảng đã có hạn ${dates || 'trống'} → hạn này thành dòng mới)`;
          })()}</span> : <span className="text-slate-600">Mã …{key} chưa có trong danh sách: gõ tên nếu muốn, để trống sẽ ghi "SP {key}".</span>}
        </p>
      )}
      {scanning && (
        <Suspense fallback={<div className="fixed inset-0 z-[80] flex items-center justify-center bg-black font-bold text-white">Đang mở camera…</div>}>
          <BarcodeScanner onDetected={onScanned} onClose={() => setScanning(false)} hint="Quét xong tự điền mã, bạn chỉ cần nhập số lượng." />
        </Suspense>
      )}
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      {last && <p aria-live="polite" className="text-xs text-slate-700" data-testid="quick-add-last">✓ {last} · bảng có {added} sản phẩm, nhớ bấm <b>Lưu bảng</b>.</p>}

      <details className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm">
        <summary className="min-h-9 cursor-pointer font-bold text-slate-700 flex items-center">📋 Dán cả danh sách (từ Zalo / Excel)</summary>
        <p className="mt-1 text-xs text-slate-500">Mỗi dòng 1 sản phẩm: <b>Mã, số lượng, hạn dùng</b> (tên không bắt buộc). Ví dụ: <code>123456, 12, 15/12</code></p>
        <textarea aria-label="Dán danh sách sản phẩm" rows={4} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'123456, 12, 15/12\n654321, Bánh mì Kinh Đô, 5, 16/12'}
          className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-sm" />
        {pasted.errors.length > 0 && <p className="text-xs text-amber-700">{pasted.errors.slice(0, 3).join('; ')}</p>}
        <button type="button" data-testid="quick-paste-add" disabled={!pasted.items.length} onClick={addPasted} className="my-1 min-h-11 w-full rounded-xl bg-slate-800 font-bold text-white disabled:opacity-40">
          {pasted.items.length ? `Thêm ${pasted.items.length} sản phẩm` : 'Dán danh sách vào ô trên'}
        </button>
      </details>
      <p className="text-xs text-slate-600">Quét hàng loạt (hàng mới, thay tem giá, kiểm kho)? <Link to="/scan" className="font-bold text-blue-700 underline">Mở trang Quét mã vạch</Link></p>
    </div>
  );
}
