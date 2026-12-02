import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { WEEK_DAYS } from '../../data/constants';
import { coverageGrid, scheduleProgress, staffOverview } from '../../utils/dashboardOverview';

// Hình trực quan cho tab Tổng quan (02/12/2026). Màu trạng thái chỉ có 3 nghĩa:
// xanh = ổn, vàng = cần chú ý, đỏ = phải xử lý. Màu loại nhân viên dùng các sắc xanh dương để không lẫn với trạng thái.

const KIND = [
  { key: 'SM', label: 'SM', bar: 'bg-indigo-700', dot: 'bg-indigo-700' },
  { key: 'FT', label: 'Full-time', bar: 'bg-blue-500', dot: 'bg-blue-500' },
  { key: 'PT', label: 'Part-time', bar: 'bg-sky-300', dot: 'bg-sky-300' },
];
const weekLabel = iso => {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso || '';
  const end = new Date(d); end.setDate(d.getDate() + 6);
  const f = x => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;
  return `${f(d)}–${f(end)}`;
};
const SHIFT_NAME = { '6-14': 'Sáng', '14-22': 'Chiều', '22-6': 'Đêm' };
const STATUS = {
  approved: { text: 'Đã chốt', cls: 'bg-emerald-100 text-emerald-800' },
  pending: { text: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-800' },
  rejected: { text: 'Bị trả lại', cls: 'bg-rose-100 text-rose-800' },
  draft: { text: 'Chưa chốt', cls: 'bg-slate-100 text-slate-700' },
};

const Card = ({ title, summary, tone = 'ok', children, testId }) => (
  <section data-testid={testId} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-xs">
    <h2 className="font-extrabold text-slate-900">{title}</h2>
    {summary && <p className={`text-sm font-bold ${tone === 'danger' ? 'text-rose-700' : tone === 'warn' ? 'text-amber-700' : 'text-emerald-700'}`}>{summary}</p>}
    {children}
  </section>
);

function StaffCard({ data, singleStore }) {
  const { totals, stores, shared, warnings } = data;
  const max = Math.max(1, ...stores.map(s => s.staff));
  const danger = warnings.some(w => w.level === 'danger');
  const summary = warnings.length ? `${warnings.length} điểm cần chú ý về nhân sự` : 'Nhân sự các cửa hàng ổn';
  return (
    <Card testId="overview-staff" title="Nhân sự" summary={summary} tone={danger ? 'danger' : warnings.length ? 'warn' : 'ok'}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[{ label: 'Tổng nhân viên CH', value: totals.staff, cls: 'text-slate-900' }, ...KIND.map(k => ({ label: k.label, value: totals[k.key], dot: k.dot }))].map(tile => (
          <Link key={tile.label} to="/admin/employees" className="rounded-xl border border-slate-200 bg-slate-50 p-3 hover:border-blue-400">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-600">{tile.dot && <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${tile.dot}`} />}{tile.label}</span>
            <span className="block text-3xl font-black text-slate-900">{tile.value}</span>
          </Link>
        ))}
      </div>
      <p className="text-xs text-slate-600">Admin (OFC): {totals.ADMIN} người, không tính vào tổng nhân viên cửa hàng.</p>
      {!singleStore && stores.length > 0 && (
        <ul className="space-y-2" aria-label="Nhân sự từng cửa hàng">
          {stores.map(s => (
            <li key={s.id} className="text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-bold text-slate-800">{s.name}</span>
                <span className="text-slate-600"><b className="text-slate-900">{s.staff} người</b> · {s.SM} SM · {s.FT} FT · {s.PT} PT</span>
              </div>
              <div className="mt-1 h-3 rounded-full bg-slate-100 overflow-hidden" style={{ width: `${Math.max(8, (s.staff / max) * 100)}%` }} aria-hidden>
                <div className="flex h-full">{KIND.map(k => s[k.key] > 0 && <span key={k.key} className={k.bar} style={{ width: `${(s[k.key] / Math.max(1, s.staff)) * 100}%` }} />)}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="space-y-1 text-sm" aria-label="Cảnh báo nhân sự">
          {warnings.map(w => <li key={w.text} className={`rounded-lg px-3 py-2 font-semibold ${w.level === 'danger' ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-800'}`}>{w.level === 'danger' ? '⚠ ' : ''}{w.text}</li>)}
        </ul>
      )}
      {shared.length > 0 && <p className="text-sm text-slate-700"><b>{shared.length} người làm chung nhiều cửa hàng:</b> {shared.map(e => `${e.name} (${e.dept})`).join(', ')}</p>}
    </Card>
  );
}

// Đỏ = chưa có ai trong ca; vàng = có người nhưng chưa đủ định biên (quyết định 02/12/2026).
const cellTone = c => !c ? 'bg-white text-slate-300' : c.gap >= 0 ? 'bg-emerald-100 text-emerald-900' : c.total === 0 ? 'bg-rose-500 text-white' : 'bg-amber-200 text-amber-950';

function CoverageCard({ grid, week }) {
  const short = grid.reduce((s, g) => s + g.short, 0);
  const storesShort = grid.filter(g => g.short > 0).length;
  const summary = short ? `Thiếu ${short} lượt người · ${storesShort}/${grid.length} cửa hàng` : 'Đủ người ở mọi ca';
  return (
    <Card testId="overview-coverage" title={`Tuần ${weekLabel(week)}: còn thiếu người ở đâu`} summary={summary} tone={short ? 'danger' : 'ok'}>
      <p className="flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="flex items-center gap-1"><span aria-hidden className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" />Đủ</span>
        <span className="flex items-center gap-1"><span aria-hidden className="h-3 w-3 rounded bg-amber-200" />Có người, chưa đủ</span>
        <span className="flex items-center gap-1"><span aria-hidden className="h-3 w-3 rounded bg-rose-500" />Chưa có ai</span>
        <span>Số trong ô: có / cần (chỉ ca đã xếp)</span>
      </p>
      <div className="space-y-4">
        {grid.map(store => (
          <div key={store.id} className="overflow-x-auto">
            <table className="w-full min-w-[320px] table-fixed border-separate border-spacing-1 text-center text-sm">
              <caption className="text-left font-bold text-slate-800">{store.name}{store.short ? <span className="ml-2 text-rose-700">thiếu {store.short}</span> : <span className="ml-2 text-emerald-700">đủ</span>}</caption>
              <thead><tr><th scope="col" className="w-14 text-xs text-slate-500"><span className="sr-only">Ca</span></th>{WEEK_DAYS.map(d => <th scope="col" key={d} className="text-xs font-bold text-slate-600">{d}</th>)}</tr></thead>
              <tbody>
                {store.shifts.map(code => (
                  <tr key={code}>
                    <th scope="row" className="text-left text-xs font-bold text-slate-600">{SHIFT_NAME[code] || code}</th>
                    {WEEK_DAYS.map(day => {
                      const c = store.cells[day]?.[code];
                      return <td key={day} className={`rounded-md py-1.5 font-bold tabular-nums ${cellTone(c)}`} title={c ? (c.total === 0 && c.gap < 0 ? `${day} ${code}: chưa có ai` : `${day} ${code}: có ${c.total}/${c.required}`) : `${day}: không cần ca ${code}`}>{c ? (c.total === 0 && c.gap < 0 ? 'Trống' : `${c.total}/${c.required}`) : '·'}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <Link to="/admin/schedule" className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 font-bold text-white">Mở Lịch ca để xếp thêm người</Link>
    </Card>
  );
}

function ProgressCard({ rows, week }) {
  const notDone = rows.filter(r => r.status !== 'approved').length;
  const summary = notDone ? `${notDone}/${rows.length} cửa hàng chưa chốt lịch tuần ${weekLabel(week)}` : `Tất cả cửa hàng đã chốt lịch tuần ${weekLabel(week)}`;
  return (
    <Card testId="overview-progress" title="Tiến độ lịch tuần" summary={summary} tone={notDone ? 'warn' : 'ok'}>
      <ul className="space-y-3">
        {rows.map(r => {
          const st = STATUS[r.status] || STATUS.draft;
          const tone = r.pct >= 90 ? 'bg-emerald-500' : r.pct >= 50 ? 'bg-amber-400' : 'bg-rose-500';
          return (
            <li key={r.id} className="text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">{r.name}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${st.cls}`}>{st.text}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-3 flex-1 rounded-full bg-slate-100 overflow-hidden" role="img" aria-label={`${r.withData}/${r.staff} nhân viên đã có lịch`}>
                  <div className={`h-full ${tone}`} style={{ width: `${r.pct}%` }} />
                </div>
                <span className="shrink-0 whitespace-nowrap text-right text-slate-700"><b>{r.withData}/{r.staff}</b> người có lịch</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-slate-600">"Có lịch" = đã đăng ký, đã được xếp ca hoặc đã báo nghỉ trong tuần.</p>
    </Card>
  );
}

export default function OverviewVisuals({ employees, stores, weekSchedule, scheduleWeeks, week, filterDept = 'ALL' }) {
  const scoped = useMemo(() => (filterDept === 'ALL' ? stores : stores.filter(s => s.id === filterDept)), [stores, filterDept]);
  const staff = useMemo(() => staffOverview(employees, scoped), [employees, scoped]);
  const grid = useMemo(() => coverageGrid(employees, weekSchedule, scoped), [employees, weekSchedule, scoped]);
  const progress = useMemo(() => scheduleProgress(employees, weekSchedule, scoped, scheduleWeeks, week), [employees, weekSchedule, scoped, scheduleWeeks, week]);
  if (!scoped.length) return null;
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4" data-testid="overview-visuals">
      <StaffCard data={staff} singleStore={scoped.length === 1} />
      <ProgressCard rows={progress} week={week} />
      <div className="xl:col-span-2"><CoverageCard grid={grid} week={week} /></div>
    </div>
  );
}
