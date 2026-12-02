import { useState } from 'react';
import { X, Plus } from 'lucide-react';
import { SHIFTS } from '../../data/initialData';
import { normalizeShift } from '../../utils/shiftHelper';
import { validShiftCode } from '../../schemas/operationalSchemas';

// Đăng ký rảnh NHIỀU ca trong 1 ngày (02/12/2026): NV chạm chọn 1 hoặc nhiều ca (hoặc tự nhập giờ),
// SM xem và chốt 1 ca. Ca chọn trước là ca ưu tiên.

const MAIN = [
  { code: '6-14', label: 'Sáng', cls: 'border-emerald-300 bg-emerald-50 text-emerald-900', on: 'border-emerald-700 bg-emerald-700 text-white' },
  { code: '14-22', label: 'Chiều', cls: 'border-blue-300 bg-blue-50 text-blue-900', on: 'border-blue-600 bg-blue-600 text-white' },
  { code: '22-6', label: 'Đêm', cls: 'border-rose-300 bg-rose-50 text-rose-900', on: 'border-rose-700 bg-rose-700 text-white' },
];
const OTHER = Object.keys(SHIFTS).filter(code => code !== 'off' && code !== 'HC' && !MAIN.some(m => m.code === code));

/** value: ô lịch hiện tại. onSave(codes[] | 'off' | ''). */
export default function AvailabilityPicker({ value, onSave, dayLabel = '' }) {
  const cell = normalizeShift(value);
  const isOff = cell.shift === 'off';
  const picked = isOff || !cell.shift ? [] : (cell.options.length ? cell.options : [cell.shift]);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');

  const toggle = code => onSave(picked.includes(code) ? picked.filter(c => c !== code) : [...picked, code]);
  const addCustom = raw => {
    const code = String(raw || '').trim().replace(/\s+/g, '').replace(/h/gi, '');
    if (!code) return;
    if (!validShiftCode(code) || !/^\d{1,2}-\d{1,2}$/.test(code)) { setError('Nhập dạng giờ bắt đầu-giờ kết thúc, ví dụ 8-16'); return; }
    setError(''); setCustom('');
    if (!picked.includes(code)) onSave([...picked, code]);
  };
  const extras = picked.filter(c => !MAIN.some(m => m.code === c));

  return (
    <div className="space-y-2" data-testid={`availability-${dayLabel}`}>
      <p className="text-xs font-semibold text-slate-700">Bạn rảnh ca nào? <span className="font-normal text-slate-500">Chọn 1 hoặc nhiều ca, SM sẽ xếp 1 ca.</span></p>
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={`Ca rảnh ${dayLabel}`}>
        {MAIN.map(m => {
          const on = picked.includes(m.code);
          return (
            <button key={m.code} type="button" aria-pressed={on} onClick={() => toggle(m.code)}
              className={`min-h-11 rounded-lg border-2 px-1 text-xs font-bold leading-tight cursor-pointer ${on ? m.on : m.cls}`}>
              <span className="block">{on ? '✓ ' : ''}{m.label}</span>
              <span className="block font-semibold tabular-nums">{m.code}</span>
            </button>
          );
        })}
      </div>

      {extras.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {extras.map(code => (
            <span key={code} className="inline-flex min-h-9 items-center gap-1 rounded-lg border-2 border-slate-700 bg-slate-700 pl-2 text-xs font-bold text-white">
              ✓ {code}
              <button type="button" aria-label={`Bỏ ca ${code}`} onClick={() => toggle(code)} className="flex min-h-9 min-w-9 items-center justify-center cursor-pointer"><X size={14} /></button>
            </span>
          ))}
        </div>
      )}

      <details className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
        <summary className="min-h-9 flex items-center text-xs font-semibold text-slate-700 cursor-pointer">Ca khác / tự nhập giờ</summary>
        <div className="flex flex-wrap gap-1.5 py-1.5">
          {OTHER.map(code => (
            <button key={code} type="button" aria-pressed={picked.includes(code)} onClick={() => toggle(code)}
              className={`min-h-9 rounded-lg border px-2 text-xs font-semibold tabular-nums cursor-pointer ${picked.includes(code) ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
              {code}
            </button>
          ))}
        </div>
        <form className="flex gap-1.5 pb-1.5" onSubmit={e => { e.preventDefault(); addCustom(custom); }}>
          <input value={custom} onChange={e => { setCustom(e.target.value); setError(''); }} inputMode="numeric" placeholder="Ví dụ 8-16"
            aria-label={`Tự nhập giờ rảnh ${dayLabel}`} className="min-h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-sm" />
          <button type="submit" className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white cursor-pointer"><Plus size={14} />Thêm</button>
        </form>
        {error && <p role="alert" className="pb-1 text-xs text-rose-700">{error}</p>}
      </details>

      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" aria-pressed={isOff} onClick={() => onSave(isOff ? '' : 'off')}
          className={`min-h-10 rounded-lg border text-xs font-bold cursor-pointer ${isOff ? 'border-slate-600 bg-slate-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
          {isOff ? '✓ ' : ''}Nghỉ (OFF)
        </button>
        <button type="button" onClick={() => onSave('')} disabled={!cell.shift}
          className="min-h-10 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 cursor-pointer disabled:opacity-40 disabled:cursor-default">
          Xóa ngày này
        </button>
      </div>
    </div>
  );
}
