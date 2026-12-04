import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { getCurrentMondayWeek } from '../../data/constants';

// Chọn tuần bằng lịch tháng (02/12/2026): thay danh sách tuần dài bằng lịch cả tháng,
// mỗi hàng là 1 tuần (T2 → CN), chạm vào hàng để chọn tuần đó.

const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const ddmm = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
const DAY_HEAD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Nhãn tuần ngắn gọn: "Tuần này", "Tuần sau", "Tuần trước" hoặc khoảng ngày. */
export function weekLabel(weekKey, today = new Date()) {
  const thisWeek = getCurrentMondayWeek(today);
  const diff = Math.round((parse(weekKey) - parse(thisWeek)) / (7 * 86400000));
  const start = parse(weekKey);
  const range = `${ddmm(start)} – ${ddmm(addDays(start, 6))}`;
  const tag = { 0: 'Tuần này', 1: 'Tuần sau', [-1]: 'Tuần trước' }[diff];
  return { tag, range };
}

/** Các tuần (thứ Hai) hiển thị trong lịch của tháng (year, month 0-11). */
export function monthWeeks(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const weeks = [];
  for (let monday = addDays(first, -((first.getDay() + 6) % 7)); monday <= last; monday = addDays(monday, 7)) weeks.push(monday);
  return weeks;
}

/**
 * Popover gắn vào <body> (position: fixed) để không bị thẻ/bảng có backdrop-blur, sticky hay overflow che hoặc cắt.
 * Đóng khi chạm ra ngoài hoặc bấm Escape. Trả về style vị trí (null khi đóng).
 */
export function useAnchoredPopover(open, setOpen, box, pop, height = 400) {
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!open) return;
    const close = e => { if (!box.current?.contains(e.target) && !pop.current?.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [open, setOpen, box, pop]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const vw = window.innerWidth, vh = window.innerHeight;
      const width = vw < 640 ? Math.min(r.width, vw - 16) : 320;
      const left = Math.max(8, Math.min(r.left, vw - width - 8));
      const up = r.bottom + 4 + height > vh && r.top - 4 - height > 0;
      setPos(up ? { left, width, bottom: vh - r.top + 4 } : { left, width, top: r.bottom + 4 });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open, box, height]);
  return open ? pos : null;
}

export default function WeekPicker({ value, onChange, className = '' }) {
  const [open, setOpen] = useState(false);
  const selected = parse(value);
  const [view, setView] = useState(() => ({ y: selected.getFullYear(), m: addDays(selected, 3).getMonth() }));
  const box = useRef(null);
  const pop = useRef(null);
  const today = new Date();
  const thisWeek = getCurrentMondayWeek(today);
  const { tag, range } = weekLabel(value, today);

  useEffect(() => {
    if (!open) return;
    const mid = addDays(parse(value), 3); // tháng chứa phần lớn tuần đang chọn
    setView({ y: mid.getFullYear(), m: mid.getMonth() });
  }, [open, value]);
  const pos = useAnchoredPopover(open, setOpen, box, pop);

  const step = n => onChange(keyOf(addDays(parse(value), 7 * n)));
  const pick = key => { onChange(key); setOpen(false); };
  const moveMonth = n => setView(v => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  return (
    <div ref={box} className={`relative flex w-full sm:w-auto max-w-full min-w-0 items-center gap-1 ${className}`}>
      <button type="button" aria-label="Tuần trước" title="Tuần trước" onClick={() => step(-1)}
        className="shrink-0 flex items-center justify-center min-h-11 min-w-11 md:min-h-9 md:min-w-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer">
        <ChevronLeft size={16} />
      </button>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={`Chọn tuần, đang xem ${tag ? `${tag} ` : ''}${range}`}
        onClick={() => setOpen(o => !o)} data-testid="week-picker"
        className="flex min-w-0 flex-1 sm:flex-initial items-center justify-center gap-2 min-h-11 md:min-h-9 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer">
        <CalendarDays size={16} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{tag ? <><span>{tag}</span><span className="font-normal text-blue-700"> · {range}</span></> : range}</span>
      </button>
      <button type="button" aria-label="Tuần sau" title="Tuần sau" onClick={() => step(1)}
        className="shrink-0 flex items-center justify-center min-h-11 min-w-11 md:min-h-9 md:min-w-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer">
        <ChevronRight size={16} />
      </button>

      {open && pos && createPortal(
        <div ref={pop} role="dialog" aria-label="Chọn tuần theo lịch tháng" data-testid="week-picker-calendar" style={pos}
          className="fixed z-[60] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="flex items-center justify-between gap-2 pb-1">
            <button type="button" aria-label="Tháng trước" onClick={() => moveMonth(-1)} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"><ChevronLeft size={18} /></button>
            <span className="text-sm font-semibold text-slate-800">Tháng {view.m + 1}/{view.y}</span>
            <button type="button" aria-label="Tháng sau" onClick={() => moveMonth(1)} className="min-h-11 min-w-11 flex items-center justify-center rounded-lg hover:bg-slate-100 cursor-pointer"><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 px-1 pb-1 text-center text-xs font-semibold text-slate-500" aria-hidden="true">
            {DAY_HEAD.map(d => <span key={d} className={d === 'CN' ? 'text-rose-600' : ''}>{d}</span>)}
          </div>
          <div className="space-y-1">
            {monthWeeks(view.y, view.m).map(monday => {
              const key = keyOf(monday);
              const isSel = key === value, isThis = key === thisWeek;
              return (
                <button key={key} type="button" onClick={() => pick(key)} aria-pressed={isSel}
                  aria-label={`Tuần ${ddmm(monday)} – ${ddmm(addDays(monday, 6))}${isThis ? ' (tuần này)' : ''}`}
                  className={`grid w-full grid-cols-7 min-h-11 items-center rounded-lg px-1 text-center text-sm cursor-pointer ${isSel ? 'bg-blue-600 text-white' : isThis ? 'bg-blue-50 ring-1 ring-blue-300' : 'hover:bg-slate-100'}`}>
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = addDays(monday, i);
                    const out = d.getMonth() !== view.m;
                    const isToday = d.toDateString() === today.toDateString();
                    return <span key={i} className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full tabular-nums ${out && !isSel ? 'text-slate-400' : ''} ${isToday ? (isSel ? 'ring-2 ring-white font-bold' : 'ring-2 ring-blue-500 font-bold') : ''}`}>{d.getDate()}</span>;
                  })}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => pick(thisWeek)} className="mt-2 w-full min-h-11 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            Về tuần này
          </button>
        </div>,
        document.body,
      )}
    </div>
  );
}
