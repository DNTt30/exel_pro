import { WEEK_DAYS } from '../../data/constants';
import { SHIFTS } from '../../data/initialData';
import { normalizeShift } from '../../utils/shiftHelper';

// Bảng lịch CẢ TUẦN của cửa hàng cho nhân viên (điện thoại): tên + 7 ngày, tối giản, chỉ xem.
// Thay cho bảng xem từng ngày (quyết định 02/12/2026): nhân viên cần nhìn cả tuần để dễ theo dõi.

const isoDay = (week, idx) => {
  const d = new Date(`${week}T12:00:00`);
  d.setDate(d.getDate() + idx);
  return d;
};

/** Màu chữ theo ca: dùng màu nền của ca nếu đủ đậm (ca chữ trắng), ngược lại dùng màu chữ tối của ca. */
function shiftTextColor(code) {
  const meta = SHIFTS[code];
  if (!meta) return undefined;
  return meta.text === '#ffffff' ? meta.bg : meta.text;
}

function Cell({ cell, store }) {
  if (!cell.shift) return <span className="text-slate-400">–</span>;
  if (cell.shift === 'off') return <span className="text-slate-500">OFF</span>;
  const elsewhere = cell.covering_store && cell.covering_store !== store;
  return (
    <span
      className={`inline-block font-semibold tabular-nums leading-tight ${cell.confirmed ? '' : 'rounded border border-dashed border-slate-400 px-0.5 opacity-80'}`}
      style={{ color: shiftTextColor(cell.shift) }}
      title={`${cell.options.length > 1 ? cell.options.join(', ') : cell.shift}${cell.confirmed ? '' : ' · đăng ký, chưa chốt'}${elsewhere ? ` · hỗ trợ ${cell.covering_store}` : ''}`}
    >
      {cell.options.length > 1 ? `${cell.shift}+${cell.options.length - 1}` : cell.shift}{elsewhere ? '*' : ''}
    </span>
  );
}

export default function StoreWeekSchedule({ groupedEmployees, schedule, week, userId, className = '' }) {
  const today = new Date().toDateString();
  const days = WEEK_DAYS.map((day, i) => {
    const d = isoDay(week, i);
    return { day, label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`, isToday: d.toDateString() === today };
  });

  return (
    <section className={`print:hidden md:min-h-0 md:flex-1 md:overflow-y-auto p-2 space-y-3 ${className}`} aria-label="Lịch cả tuần của cửa hàng" data-testid="store-week-schedule">
      {!Object.keys(groupedEmployees).length && <p role="status" className="p-3 text-sm text-slate-600">Chưa có nhân viên trong cửa hàng của bạn.</p>}
      {Object.entries(groupedEmployees).map(([store, employees]) => {
        const rows = employees
          .map(emp => ({ emp, cells: Object.fromEntries(WEEK_DAYS.map(d => [d, normalizeShift(schedule[emp.id]?.[d])])) }))
          // Người chi viện từ cửa hàng khác: chỉ hiện nếu có ngày hỗ trợ cửa hàng này, và chỉ hiện các ngày đó.
          .filter(({ emp, cells }) => !emp.isBorrowedTo || WEEK_DAYS.some(d => cells[d].covering_store === store))
          .map(row => row.emp.isBorrowedTo
            ? { ...row, cells: Object.fromEntries(WEEK_DAYS.map(d => [d, row.cells[d].covering_store === store ? row.cells[d] : normalizeShift('')])) }
            : row)
          .sort((a, b) => (b.emp.id === userId) - (a.emp.id === userId)); // dòng của mình lên đầu
        return (
          <div key={store} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <h2 className="px-3 py-2 text-sm font-semibold text-slate-800">Cửa hàng {store} · {rows.length} người</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[328px] border-collapse text-xs">
                <caption className="sr-only">Lịch tuần {week}: mỗi dòng là một nhân viên, mỗi cột là một ngày</caption>
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th scope="col" className="sticky left-0 z-10 bg-slate-100 w-[76px] min-w-[76px] px-1.5 py-1.5 text-left font-semibold border-b border-slate-200">Nhân viên</th>
                    {days.map(({ day, label, isToday }) => (
                      <th key={day} scope="col" className={`min-w-[36px] px-0 py-1 text-center font-semibold border-b border-slate-200 ${isToday ? 'bg-blue-600 text-white' : ''}`}>
                        <span className="block">{day}</span>
                        <span className={`block text-[10px] font-normal ${isToday ? 'text-white' : 'text-slate-500'}`}>{label}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ emp, cells }) => {
                    const me = emp.id === userId;
                    return (
                      <tr key={emp.id + (emp.isBorrowedTo ? '_ht' : '')} className={`border-t border-slate-100 ${me ? 'bg-blue-50' : ''}`}>
                        <th scope="row" className={`sticky left-0 z-10 w-[76px] min-w-[76px] px-1.5 py-2 text-left font-medium text-slate-800 ${me ? 'bg-blue-50' : 'bg-white'}`}>
                          <span className="line-clamp-2 break-words leading-tight">{emp.name}</span>
                          {me && <span className="text-[10px] font-semibold text-blue-700">Bạn</span>}
                          {emp.isBorrowedTo && <span className="text-[10px] text-slate-500">Hỗ trợ</span>}
                        </th>
                        {days.map(({ day, isToday }) => (
                          <td key={day} className={`px-0.5 py-2 text-center ${isToday ? 'bg-blue-50/70' : ''}`}>
                            <Cell cell={cells[day]} store={store} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-3 py-2 text-[11px] text-slate-500 border-t border-slate-100">
              Viền đứt = đăng ký chưa chốt · * = hỗ trợ cửa hàng khác · Cột xanh = hôm nay
            </p>
          </div>
        );
      })}
    </section>
  );
}
