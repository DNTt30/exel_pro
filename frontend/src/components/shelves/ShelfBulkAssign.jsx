import { useEffect, useMemo, useRef, useState } from 'react';
import { parseShelfNames, pickBalanced, randomAssign } from '../../utils/shelfAssign';
import { toast } from '../ui/toastStore';

// Vòng quay giao kệ (02/12/2026, yêu cầu người dùng: "đơn giản, có nhạc khi quay hồi hộp, ít thao tác").
// Mở ra đã có sẵn toàn bộ kệ của cửa hàng + tất cả NV + hạn nộp hôm nay → bấm QUAY (tự quay lần lượt từng kệ)
// → bấm GIAO. Luôn chia đều (chênh ≤ 1 kệ). Âm thanh tạo bằng Web Audio, không cần file nhạc.

const COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#db2777', '#7c3aed', '#0891b2', '#dc2626', '#65a30d', '#ea580c', '#4f46e5'];
const shortName = name => String(name || '').trim().split(/\s+/).at(-1) || '?';
const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ddmm = iso => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const easeOut = t => 1 - (1 - t) ** 4;

/** Âm thanh: tiếng "tách" mỗi khi kim qua 1 ô (chậm dần = hồi hộp) và đoạn nhạc ngắn khi trúng. */
function useSounds(enabled) {
  const ctxRef = useRef(null);
  const ctx = () => {
    if (!enabled) return null;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    if (!ctxRef.current) ctxRef.current = new AC();
    if (ctxRef.current.state === 'suspended') ctxRef.current.resume();
    return ctxRef.current;
  };
  const note = (freq, at, dur, type = 'triangle', vol = 0.12) => {
    const c = ctx();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, c.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + at);
    o.stop(c.currentTime + at + dur + 0.02);
  };
  useEffect(() => () => { ctxRef.current?.close?.(); }, []);
  return {
    unlock: () => ctx(),
    tick: () => note(1400, 0, 0.035, 'square', 0.05),
    win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, i === 3 ? 0.45 : 0.16)),
    done: () => [784, 988, 1175, 1568].forEach((f, i) => note(f, i * 0.12, 0.3, 'triangle', 0.1)),
  };
}

function Wheel({ people, svgRef }) {
  const n = people.length;
  const r = 100;
  const slice = (2 * Math.PI) / Math.max(1, n);
  const point = a => [r + r * Math.sin(a), r - r * Math.cos(a)];
  return (
    <div className="relative mx-auto w-full max-w-[300px] aspect-square">
      <div aria-hidden className="absolute left-1/2 -top-2 z-10 -translate-x-1/2 h-0 w-0 border-x-[14px] border-t-[24px] border-x-transparent border-t-slate-900 drop-shadow" />
      <svg ref={svgRef} viewBox="0 0 200 200" className="h-full w-full drop-shadow-lg" role="img" aria-label={`Vòng quay ${n} nhân viên`}>
        {people.map((p, i) => {
          const [x1, y1] = point(i * slice);
          const [x2, y2] = point((i + 1) * slice);
          const mid = (i + 0.5) * slice;
          const [tx, ty] = [r + r * 0.62 * Math.sin(mid), r - r * 0.62 * Math.cos(mid)];
          return (
            <g key={p.id}>
              {n === 1 ? <circle cx={r} cy={r} r={r} fill={COLORS[0]} />
                : <path d={`M${r},${r} L${x1},${y1} A${r},${r} 0 ${slice > Math.PI ? 1 : 0} 1 ${x2},${y2} Z`} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="1" />}
              <text x={tx} y={ty} fill="#fff" fontSize={n > 12 ? 8 : 12} fontWeight="800" textAnchor="middle" dominantBaseline="middle"
                transform={`rotate(${(mid * 180) / Math.PI} ${tx} ${ty})`}>{shortName(p.name)}</text>
            </g>
          );
        })}
        <circle cx={r} cy={r} r="15" fill="#fff" stroke="#0f172a" strokeWidth="2" />
      </svg>
    </div>
  );
}

export default function ShelfBulkAssign({ storeId, storeLabel, employees, existingShelves, saveShelf, defaultNotifyDays }) {
  const existingNames = useMemo(() => parseShelfNames(existingShelves.map(s => s.name).join('\n')), [existingShelves]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState([]);
  const [dueDate, setDueDate] = useState(todayIso);
  const [plan, setPlan] = useState([]); // [{ name, empId }]
  const [current, setCurrent] = useState(null); // kệ đang quay
  const [winner, setWinner] = useState(null);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sound, setSound] = useState(true);
  const sfx = useSounds(sound);
  const svgRef = useRef(null);
  const rot = useRef(0);
  const skip = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; skip.current = true; }; }, []);

  const names = useMemo(() => parseShelfNames(text), [text]);
  const people = useMemo(() => employees.filter(e => picked.includes(e.id)), [employees, picked]);
  const nameOf = id => employees.find(e => e.id === id)?.name || '';
  const assigned = plan.filter(r => r.empId).length;
  const finished = plan.length > 0 && assigned === plan.length;

  const start = () => {
    setOpen(true);
    if (!text) setText(existingNames.join('\n'));
    if (!picked.length) setPicked(employees.map(e => e.id));
    setEditing(!existingNames.length); // chưa có kệ nào thì mở sẵn ô nhập
  };
  const resetPlan = () => { setPlan([]); setWinner(null); setCurrent(null); };

  const setAngle = deg => {
    rot.current = deg;
    if (svgRef.current) svgRef.current.style.transform = `rotate(${deg}deg)`;
  };
  // Quay tới người thắng bằng requestAnimationFrame để tiếng "tách" khớp đúng lúc kim qua từng ô.
  const spinTo = (index, count, duration) => new Promise(resolve => {
    const sliceDeg = 360 / count;
    const from = rot.current;
    const center = (index + 0.5) * sliceDeg;
    const to = from - (from % 360) + 360 * (duration > 1000 ? 6 : 1) + ((360 - center) % 360) + (Math.random() - 0.5) * sliceDeg * 0.6;
    const t0 = performance.now();
    let lastSlice = null;
    const frame = now => {
      const t = skip.current ? 1 : Math.min(1, (now - t0) / duration);
      const deg = from + (to - from) * easeOut(t);
      setAngle(deg);
      const under = Math.floor((((360 - (deg % 360)) % 360) / sliceDeg));
      if (lastSlice !== null && under !== lastSlice && !skip.current) sfx.tick();
      lastSlice = under;
      if (t < 1) requestAnimationFrame(frame); else resolve();
    };
    requestAnimationFrame(frame);
  });

  const runAll = async () => {
    if (!names.length || !people.length) { setEditing(true); return toast.error('Cần ít nhất 1 kệ và 1 nhân viên'); }
    sfx.unlock();
    skip.current = false;
    setEditing(false);
    setRunning(true);
    const ids = people.map(p => p.id);
    const rows = plan.length === names.length && plan.every((r, i) => r.name === names[i]) ? [...plan] : names.map(name => ({ name, empId: null }));
    const counts = {};
    rows.forEach(r => { if (r.empId) counts[r.empId] = (counts[r.empId] || 0) + 1; });
    setPlan(rows);
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i].empId) continue;
      if (!alive.current) return;
      const win = pickBalanced(ids, counts);
      counts[win] = (counts[win] || 0) + 1;
      rows[i] = { ...rows[i], empId: win };
      if (!skip.current) {
        setCurrent(rows[i].name);
        setWinner(null);
        await spinTo(ids.indexOf(win), ids.length, reduceMotion() ? 200 : (i === 0 ? 3600 : 2400));
        if (!alive.current) return;
        setWinner({ shelf: rows[i].name, empId: win });
        if (!skip.current) sfx.win();
        setPlan([...rows]);
        if (!skip.current) await sleep(reduceMotion() ? 50 : 900);
      }
    }
    if (!alive.current) return;
    setPlan([...rows]);
    setCurrent(null);
    setWinner(null);
    setRunning(false);
    sfx.done();
  };

  const assignAll = async () => {
    if (!dueDate) { setEditing(true); return toast.error('Chọn hạn nộp'); }
    setSaving(true);
    let ok = 0;
    const failed = [];
    for (const row of plan.filter(r => r.empId)) {
      const existing = existingShelves.find(s => String(s.name || '').trim().toLowerCase() === row.name.toLowerCase());
      const slug = row.name.replace(/\s+/g, '-').slice(0, 16) || 'KE';
      try {
        await saveShelf({
          id: existing?.id || null,
          storeId,
          code: existing?.code || `${slug}-${String(Date.now()).slice(-4)}${ok}`.toUpperCase(),
          name: row.name,
          assigneeId: row.empId,
          dueDate,
          notifyDays: existing?.notifyDays ?? defaultNotifyDays,
        });
        ok += 1;
      } catch (e) {
        failed.push(`${row.name}: ${e.message || 'lỗi'}`);
      }
    }
    setSaving(false);
    if (failed.length) return toast.error(`Giao được ${ok}/${ok + failed.length} kệ. Lỗi: ${failed.slice(0, 3).join('; ')}`);
    toast.success(`Đã giao ${ok} kệ`);
    resetPlan();
    setOpen(false);
  };

  if (!open) {
    return (
      <button type="button" data-testid="bulk-assign-open" onClick={start}
        className="w-full min-h-14 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-blue-600 px-4 text-lg font-black text-white shadow-md">
        🎡 Vòng quay giao kệ
      </button>
    );
  }

  return (
    <section data-testid="bulk-assign" className="rounded-2xl border border-fuchsia-200 bg-white p-4 shadow-sm space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-lg font-black text-slate-900">🎡 Vòng quay giao kệ</h2>
        <button type="button" aria-pressed={sound} aria-label={sound ? 'Tắt tiếng' : 'Bật tiếng'} onClick={() => setSound(v => !v)} className="min-h-11 min-w-11 rounded-xl border border-slate-200 text-xl">{sound ? '🔊' : '🔇'}</button>
        <button type="button" disabled={running} onClick={() => { setOpen(false); resetPlan(); }} className="min-h-11 rounded-xl px-3 font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40">Đóng</button>
      </div>

      {/* Tóm tắt 1 dòng; muốn đổi mới bấm Sửa */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
        <span data-testid="bulk-summary" className="flex-1 font-semibold text-slate-800">{names.length} kệ · {people.length} người · hạn nộp {ddmm(dueDate) || '—'} · {storeLabel}</span>
        <button type="button" data-testid="bulk-edit" disabled={running} onClick={() => setEditing(v => !v)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 font-bold text-slate-700 disabled:opacity-40">{editing ? 'Xong' : 'Sửa'}</button>
      </div>

      {editing && (
        <div className="grid gap-3 md:grid-cols-3 text-sm">
          <label className="block font-bold text-slate-700">Kệ (mỗi dòng 1 kệ)
            <textarea data-testid="bulk-shelves" rows={6} value={text} onChange={e => { setText(e.target.value); resetPlan(); }}
              placeholder={'Kệ mát trái\nKệ mát phải\nQuầy bánh'} className="mt-1 w-full rounded-xl border border-slate-300 p-2 font-normal" />
          </label>
          <fieldset>
            <legend className="font-bold text-slate-700">Người được quay ({people.length}/{employees.length})</legend>
            <button type="button" data-testid="bulk-select-all" onClick={() => { setPicked(picked.length === employees.length ? [] : employees.map(e => e.id)); resetPlan(); }}
              className="mt-1 min-h-10 w-full rounded-lg bg-slate-800 px-2 font-bold text-white">{picked.length === employees.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</button>
            <div className="mt-1 max-h-40 overflow-y-auto rounded-xl border border-slate-200 p-1">
              {employees.map(e => (
                <label key={e.id} className="flex min-h-10 items-center gap-2 rounded-lg px-2 hover:bg-slate-50">
                  <input type="checkbox" className="h-5 w-5" checked={picked.includes(e.id)} onChange={ev => { setPicked(ev.target.checked ? [...picked, e.id] : picked.filter(id => id !== e.id)); resetPlan(); }} />
                  {e.name}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block font-bold text-slate-700">Hạn nộp
            <input type="date" data-testid="bulk-due" value={dueDate} onChange={e => setDueDate(e.target.value)} className="mt-1 w-full min-h-11 rounded-xl border border-slate-300 px-2 font-normal" />
          </label>
        </div>
      )}

      {people.length > 0 && (
        <div className="space-y-3 text-center">
          <p aria-live="polite" data-testid="bulk-wheel-result" className="min-h-8 text-lg font-black text-slate-900">
            {winner ? <>🎉 {winner.shelf} → <span className="text-fuchsia-700">{nameOf(winner.empId)}</span></> : current ? <>Đang quay: <span className="text-blue-700">{current}</span>…</> : finished ? '✅ Đã chia xong!' : 'Bấm QUAY để chia kệ'}
          </p>
          <Wheel people={people} svgRef={svgRef} />
          {!finished && (running
            ? <button type="button" data-testid="bulk-skip" onClick={() => { skip.current = true; }} className="min-h-12 rounded-xl border border-slate-300 bg-white px-6 font-bold text-slate-700">⏩ Bỏ qua, chia nhanh</button>
            : <button type="button" data-testid="bulk-spin" onClick={runAll} className="min-h-16 w-full max-w-xs rounded-2xl bg-fuchsia-600 text-2xl font-black tracking-wide text-white shadow-lg active:scale-95">QUAY</button>)}
        </div>
      )}

      {assigned > 0 && (
        <div className="space-y-2">
          <ul data-testid="bulk-plan" className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {plan.map((row, i) => (
              <li key={row.name} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-sm">
                <span className="flex-1 min-w-[7rem] font-semibold text-slate-800">{row.name}</span>
                {row.empId ? (
                  <select aria-label={`Người nhận ${row.name}`} disabled={running} value={row.empId} onChange={e => setPlan(list => list.map((r, k) => (k === i ? { ...r, empId: e.target.value } : r)))}
                    className="min-h-10 rounded-lg border border-slate-200 bg-white px-2">
                    {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                ) : <span className="text-slate-400">chờ quay…</span>}
              </li>
            ))}
          </ul>
          {finished && (
            <div className="flex gap-2">
              <button type="button" onClick={() => { setPlan(randomAssign(names, people.map(p => p.id))); setWinner(null); }} className="min-h-14 flex-1 rounded-2xl border border-slate-300 font-bold text-slate-700">Chia lại</button>
              <button type="button" data-testid="bulk-save" onClick={assignAll} disabled={saving} className="min-h-14 flex-[2] rounded-2xl bg-emerald-600 text-lg font-black text-white disabled:opacity-60">
                {saving ? 'Đang giao…' : `GIAO ${assigned} KỆ`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
