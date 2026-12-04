import { useMemo, useRef, useState } from 'react';
import { FileUp, ListChecks } from 'lucide-react';
import { parseCheckList, readCheckListFile } from '../../utils/checkList';

// Mục 4 của form giao việc (SM): danh sách SP cần kiểm date — dán hoặc tải file (Excel/CSV, cả CSV app Barcode Scanners).
// Không bắt buộc. Giao xong, danh sách được lưu sẵn vào bảng, NV chỉ điền hạn dùng.
export default function CheckListField({ value, onChange }) {
  const fileRef = useRef(null);
  const [fileError, setFileError] = useState('');
  const [fileName, setFileName] = useState('');
  const parsed = useMemo(() => parseCheckList(value), [value]);

  const onFile = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError('');
    try {
      const text = await readCheckListFile(file);
      onChange(text);
      setFileName(file.name);
    } catch (err) {
      setFileError(err?.message || 'Không đọc được file này.');
    }
  };

  return (
    <details className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2" open={Boolean(value)} data-testid="check-list">
      <summary className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold text-slate-700">
        <ListChecks size={18} className="text-blue-600" aria-hidden="true" />
        4. Danh sách sản phẩm cần kiểm <span className="font-normal text-slate-500">(không bắt buộc)</span>
        {parsed.items.length > 0 && <span className="ml-auto rounded-full bg-blue-600 px-2 py-0.5 text-xs text-white">{parsed.items.length} SP</span>}
      </summary>
      <p className="mt-1 text-xs text-slate-600">Dán từ Excel / Zalo (mỗi dòng 1 SP: <b>mã</b>, tên và số lượng nếu có) hoặc tải file. Giao xong NV mở bảng là thấy sẵn, chỉ cần điền hạn dùng.</p>
      <textarea value={value} onChange={e => { onChange(e.target.value); setFileName(''); }} rows={4} aria-label="Danh sách sản phẩm cần kiểm"
        placeholder={'8934673222228\tBánh Kinh Đô\n8934673123456\n031146215690, Kẹo, 2'}
        className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-2 font-mono text-sm" />
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" onChange={onFile} className="hidden" aria-label="Chọn file danh sách" data-testid="check-list-file" />
        <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-700">
          <FileUp size={16} aria-hidden="true" /> Tải file Excel / CSV
        </button>
        {fileName && <span className="text-xs text-slate-500">Đã đọc: {fileName}</span>}
        {value && <button type="button" onClick={() => { onChange(''); setFileName(''); }} className="min-h-10 rounded-lg px-2 text-sm font-bold text-slate-500">Xóa danh sách</button>}
      </div>
      {parsed.items.length > 0 && (
        <p className="mt-1 text-sm font-semibold text-emerald-700" data-testid="check-list-count">
          ✓ {parsed.items.length} sản phẩm{parsed.items.slice(0, 3).map(i => ` · …${String(i.sku).slice(-6)}${i.productName ? ` ${i.productName}` : ''}`).join('')}{parsed.items.length > 3 ? ' …' : ''}
        </p>
      )}
      {(parsed.errors.length > 0 || fileError) && <p className="mt-1 text-xs font-semibold text-amber-700">{[fileError, ...parsed.errors.slice(0, 3)].filter(Boolean).join('; ')}</p>}
    </details>
  );
}
