import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { useAnchoredPopover } from './WeekPicker';

// Chọn tháng / kỳ công bằng lưới 12 tháng (02/12/2026): thay danh sách tháng thả xuống,
// cùng kiểu với WeekPicker (‹ nút giữa ›, chạm nút giữa để mở lưới).

const pad = n => String(n).padStart(2, '0');
const parse = key => key.split('-').map(Number); // 'YYYY-MM' → [y, m(1-12)]
const keyOf = (y, m) => { const d = new Date(y, m - 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

/** Khoảng ngày của kỳ công tháng M: 26/(M-1) → 25/M. */
export function cycleRange(key) {
  const [y, m] = parse(key);
  const prev = new Date(y, m - 2, 1);
  return `26/${pad(prev.getMonth() + 1)} – 25/${pad(m)}`;
}

/** value/currentKey: 'YYYY-MM'. cycle = true → hiện thêm khoảng ngày kỳ công 26→25. */
export default function MonthPicker({ value, onChange, currentKey, cycle = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const [vy, vm] = parse(value);
  const [year, setYear] = useState(vy);
  const box = useRef(null);
  const pop = useRef(null);
  const pos = useAnchoredPopover(open, setOpen, box, pop, 300);
  const now = currentKey || keyOf(new Date().getFullYear(), new Date().getMonth() + 1);
  const tag = value === now ? 'Tháng này' : null;
  const label = `Tháng ${pad(vm)}/${vy}`;
  const pick = key => { onChange(key); setOpen(false); };
  const toggle = () => { setYear(vy); setOpen(o => !o); };

  return (
    <div ref={box} className={`relative flex w-full sm:w-auto max-w-full min-w-0 items-center gap-1 ${className}`}>
      <button type="button" aria-label="Tháng trước" title="Tháng trước" onClick={() => onChange(keyOf(vy, vm - 1))}
        className="shrink-0 flex items-center justify-center min-h-11 min-w-11 md:min-h-9 md:min-w-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer">
        <ChevronLeft size={16} />
      </button>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Chọn tháng, đang xem ${label}${cycle ? ` (${cycleRange(value)})` : ''}`}
        onClick={toggle} data-testid="month-picker"
        className="flex min-w-0 flex-1 sm:flex-initial items-center justify-center gap-2 min-h-11 md:min-h-9 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer">
        <CalendarDays size={16} className="shrink-0" aria-hidden="true" />
        <span className="truncate">
          {tag ? `${tag} · ` : ''}{label}
          {cycle && <span className="font-normal text-blue-700"> · {cycleRange(value)}</span>}
        </span>
      </button>
      <button type="button" aria-label="Tháng sau" title="Tháng sau" onClick={() => onChange(keyOf(vy, vm + 1))}
        className="shrink-0 flex items-center justify-center min-h-11 min-w-11 md:min-h-9 md:min-w-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer">
        <ChevronRight size={16} />
      </button>

      {open && pos && createPortal(
        <div ref={pop} role="dialog" aria-label="Chọn tháng" data-testid="month-picker-grid" style={pos}
          className="fixed z-[60] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="flex items-center justify-between gap-2 pb-1">
            <button type="button" aria-label="Năm trước" onClick={() => setYear(y => y - 1)} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"><ChevronLeft size={18} /></button>
            <span className="text-sm font-semibold text-slate-800">Năm {year}</span>
            <button type="button" aria-label="Năm sau" onClick={() => setYear(y => y + 1)} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => {
              const key = keyOf(year, i + 1);
              const isSel = key === value, isNow = key === now;
              return (
                <button key={key} type="button" onClick={() => pick(key)} aria-pressed={isSel}
                  aria-label={`Tháng ${i + 1}/${year}${cycle ? ` (${cycleRange(key)})` : ''}${isNow ? ' (tháng này)' : ''}`}
                  className={`min-h-11 rounded-lg text-sm cursor-pointer ${isSel ? 'bg-blue-600 text-white font-semibold' : isNow ? 'bg-blue-50 ring-1 ring-blue-300 font-semibold text-blue-800' : 'text-slate-700 hover:bg-slate-100'}`}>
                  Th {i + 1}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => pick(now)} className="mt-2 w-full min-h-11 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            Về tháng này
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}
