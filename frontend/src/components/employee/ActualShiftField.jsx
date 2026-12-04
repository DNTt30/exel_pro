import { useState } from 'react';
import { parseShiftTimeRange } from '../../utils/shiftHelper';
import { validShiftCode } from '../../schemas/operationalSchemas';

// Ca làm THỰC TẾ trong yêu cầu Bù công (03/12/2026, yêu cầu người dùng): NV tự ghi ca đã làm
// để SM chỉ cần đối chiếu và bấm duyệt, không phải tự điền ca.

const MAIN = [['6-14', 'Sáng'], ['14-22', 'Chiều'], ['22-6', 'Đêm']];

/** Số giờ của ca (22-6 → 8). 0 nếu không đọc được. */
export const shiftHours = code => {
  const r = parseShiftTimeRange(code);
  return r ? r.end - r.start : 0;
};

/** Kiểm tra mã ca do NV nhập: dạng "giờ vào-giờ ra", không trùng giờ. */
export const isValidActualShift = code => /^\d{1,2}-\d{1,2}$/.test(code) && validShiftCode(code) && shiftHours(code) > 0;

export default function ActualShiftField({ value, onChange, scheduledShift = '' }) {
  const isPreset = code => code === scheduledShift || MAIN.some(([c]) => c === code);
  const [custom, setCustom] = useState(() => Boolean(value) && !isPreset(value));
  const [from, to] = custom && value ? value.split('-') : ['', ''];
  const setCustomPart = (part, v) => {
    const clean = v.replace(/\D/g, '').slice(0, 2);
    const next = part === 'from' ? `${clean}-${to || ''}` : `${from || ''}-${clean}`;
    onChange(next);
  };
  const chip = (code, label) => {
    const on = !custom && value === code;
    return (
      <button key={code} type="button" aria-pressed={on} onClick={() => { setCustom(false); onChange(code); }}
        className={`min-h-11 rounded-lg border-2 px-2 text-xs font-bold leading-tight ${on ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-800'}`}>
        <span className="block">{on ? '✓ ' : ''}{label}</span>
        <span className="block tabular-nums">{code}</span>
      </button>
    );
  };
  const hours = value && isValidActualShift(value) ? shiftHours(value) : 0;

  return (
    <fieldset className="space-y-2" data-testid="actual-shift">
      <legend className="font-bold text-slate-700">Ca làm thực tế *</legend>
      <p className="text-[11px] text-slate-500">
        {scheduledShift ? <>Ca trên lịch ngày này: <b className="text-slate-800">{scheduledShift}</b>. Chọn ca bạn đã làm thật.</> : 'Chọn ca bạn đã làm thật trong ngày.'}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5" role="group" aria-label="Ca làm thực tế">
        {scheduledShift && !MAIN.some(([c]) => c === scheduledShift) && chip(scheduledShift, 'Đúng ca lịch')}
        {MAIN.map(([code, label]) => chip(code, code === scheduledShift ? `${label} (lịch)` : label))}
        <button type="button" aria-pressed={custom} onClick={() => { setCustom(true); onChange(''); }}
          className={`min-h-11 rounded-lg border-2 px-2 text-xs font-bold ${custom ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-800'}`}>Giờ khác</button>
      </div>
      {custom && (
        <div className="flex items-center gap-2 text-sm">
          <label className="flex items-center gap-1">Vào lúc
            <input aria-label="Giờ vào thực tế" inputMode="numeric" value={from} onChange={e => setCustomPart('from', e.target.value)} placeholder="8" className="min-h-11 w-16 rounded-lg border border-slate-300 px-2 text-center" />h
          </label>
          <label className="flex items-center gap-1">Ra lúc
            <input aria-label="Giờ ra thực tế" inputMode="numeric" value={to} onChange={e => setCustomPart('to', e.target.value)} placeholder="16" className="min-h-11 w-16 rounded-lg border border-slate-300 px-2 text-center" />h
          </label>
        </div>
      )}
      {hours > 0 && <p className="text-xs font-semibold text-emerald-700">Ca {value} · {hours} giờ</p>}
      {value && !hours && (from || to) && <p role="alert" className="text-xs text-rose-700">Nhập giờ vào và giờ ra, ví dụ vào 8h ra 16h.</p>}
    </fieldset>
  );
}
