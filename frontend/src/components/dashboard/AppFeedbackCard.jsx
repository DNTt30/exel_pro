import { useEffect, useState } from 'react';
import * as api from '../../services/api';
import { RATING_FACES, summarizeAppFeedback } from '../../utils/appFeedback';

// Admin/OFC xem đánh giá & góp ý về app (03/12/2026).
const when = iso => new Date(iso).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function AppFeedbackCard() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => {
    let alive = true;
    api.getAppFeedback().then(r => { if (alive) setRows(r); }).catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, []);
  const sum = summarizeAppFeedback(rows || []);
  const list = (rows || []).slice(0, all ? 200 : 5);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4" data-testid="app-feedback-card">
      <h2 className="text-base font-black text-slate-800">💬 Đánh giá & góp ý về app</h2>
      {error ? <p className="mt-2 text-sm text-amber-700">{error}</p>
        : !rows ? <p className="mt-2 text-sm text-slate-500">Đang tải…</p>
        : !sum.total ? <p className="mt-2 text-sm text-slate-500">Chưa có góp ý nào. Nhân viên bấm nút 💬 trên thanh trên cùng để gửi.</p>
        : (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <p><span className="text-3xl font-black text-slate-800">{sum.avg.toFixed(1)}</span><span className="text-sm font-bold text-slate-500">/5 · {sum.total} lượt</span></p>
              <div className="flex gap-2 text-sm">
                {RATING_FACES.map((f, i) => <span key={f.value} title={f.label} className="font-bold text-slate-700">{f.face} {sum.byRating[i]}</span>)}
              </div>
            </div>
            {sum.tags.length > 0 && <p className="mt-1 text-xs text-slate-600">Hay chọn: {sum.tags.slice(0, 4).map(([t, n]) => `${t} (${n})`).join(' · ')}</p>}
            <ul className="mt-3 divide-y divide-slate-100">
              {list.map(r => (
                <li key={r.id} className="py-2 text-sm">
                  <p className="font-bold text-slate-800">{RATING_FACES[r.rating - 1]?.face} {RATING_FACES[r.rating - 1]?.label}
                    <span className="font-normal text-slate-500"> · {r.emp_id}{r.store_id ? ` · ${r.store_id}` : ''} · {when(r.created_at)}{r.page ? ` · ${r.page}` : ''}</span></p>
                  {(r.tags || []).length > 0 && <p className="text-xs text-blue-700">{r.tags.join(', ')}</p>}
                  {r.message && <p className="whitespace-pre-wrap text-slate-700">{r.message}</p>}
                </li>
              ))}
            </ul>
            {rows.length > 5 && <button type="button" onClick={() => setAll(v => !v)} className="mt-1 min-h-10 text-sm font-bold text-blue-700">{all ? 'Thu gọn' : `Xem tất cả ${rows.length} góp ý`}</button>}
          </>
        )}
    </section>
  );
}
