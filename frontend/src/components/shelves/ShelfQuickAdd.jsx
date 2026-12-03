import { useMemo, useRef, useState } from 'react';
import { emptyShelfItemRow } from '../../utils/shelfExpiry';
import { addDaysIso, addOrMerge, codeKey, findByCode, parsePastedItems, parseQuickDate } from '../../utils/quickShelfEntry';

// Thanh nhập nhanh bảng date (03/12/2026). Quyết định người dùng: MÃ SP là chính, phân biệt bằng 6 SỐ CUỐI.
// Mỗi SP: gõ 6 số cuối → (tự hiện tên nếu đã từng nhập) → SL → Enter. HSD giữ lại cho SP sau.
// 1 mã nhiều date: mỗi hạn 1 dòng riêng (đặt cạnh nhau). Trùng cả mã lẫn HSD → cộng SL.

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
  const quick = [['Hôm nay', 0], ['Mai', 1], ['+3 ngày', 3], ['+7 ngày', 7]];
  const input = 'mt-1 min-h-11 w-full rounded-xl border bg-white px-2 text-base font-bold';

  return (
    <div className="mb-3 space-y-2 rounded-2xl border border-blue-200 bg-blue-50/60 p-3" data-testid="shelf-quick-add">
      <p className="text-sm font-black text-slate-800">⚡ Nhập nhanh: gõ <u>6 số cuối mã</u> → số lượng → <kbd className="rounded border bg-white px-1">Enter</kbd> <span className="font-normal text-slate-600">(hạn dùng giữ lại cho sản phẩm sau)</span></p>
      <form onSubmit={add} className="grid grid-cols-2 gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_6rem_8rem_auto] sm:items-end">
        <label className="text-xs font-bold text-slate-700">Mã SP (6 số cuối)
          <input ref={codeRef} value={code} onChange={e => onCode(e.target.value)} inputMode="numeric" autoComplete="off" enterKeyHint="next" placeholder="vd 123456"
            aria-label="Mã sản phẩm nhập nhanh" className={`${input} text-center tracking-widest ${code && key.length < 6 ? 'border-amber-400' : 'border-slate-300'}`} />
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
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold text-slate-600">HSD nhanh:</span>
        {quick.map(([label, n]) => {
          const value = addDaysIso(n);
          return <button key={label} type="button" onClick={() => setDateText(ddmmyyyy(value))} className={`min-h-9 rounded-lg border px-2.5 font-bold ${expiry === value ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{label}</button>;
        })}
        {expiry && <span className="font-semibold text-emerald-700">→ {ddmmyyyy(expiry)}</span>}
      </div>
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
    </div>
  );
}
