import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../../store/useStore';
import { normalizeStaffingConfig, STAFFING_SHIFT_CODES } from '../../data/constants';
import { canManageStoreList } from '../../lib/authSession';
import { toast } from '../ui/toastStore';

// Định biên ngay trên Lịch ca (02/12/2026): người dùng không tìm thấy định biên (giấu sau icon bút chì ở trang Cửa hàng).
// Luôn hiện "cần mấy người mỗi ca" để hiểu cảnh báo Thiếu người; bấm "Sửa định biên" mở bảng nút +/− to, lưu tại chỗ.

const SHIFT = { '6-14': 'Sáng 6h–14h', '14-22': 'Chiều 14h–22h', '22-6': 'Đêm 22h–6h' };
const BUCKETS = [['weekday', 'Ngày thường (T2–T6)'], ['weekend', 'Cuối tuần (T7–CN)']];

export const isStaffingConfigured = staffing => {
  const src = staffing?.weekday || staffing;
  return Boolean(src) && STAFFING_SHIFT_CODES.some(code => src[code] != null);
};

const summary = counts => STAFFING_SHIFT_CODES.filter(c => counts[c] > 0).map(c => `${SHIFT[c].split(' ')[0]} ${counts[c]}`).join(' · ') || 'không cần người';

export default function StaffingQuickEdit({ store }) {
  const user = useStore(s => s.user);
  const updateStore = useStore(s => s.updateStore);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  if (!store) return null;
  const configured = isStaffingConfigured(store.staffing);
  const cfg = normalizeStaffingConfig(store.staffing);
  const canEdit = canManageStoreList(user);

  const change = (bucket, code, delta) => setDraft(d => ({ ...d, [bucket]: { ...d[bucket], [code]: Math.max(0, Math.min(20, (d[bucket][code] || 0) + delta)) } }));
  const save = async () => {
    setSaving(true);
    try {
      await updateStore(store.id, { staffing: { ...cfg, weekday: draft.weekday, weekend: draft.weekend } });
      toast.success('Đã lưu định biên. Cảnh báo Thiếu người đã tính lại.');
      setDraft(null);
    } catch (e) {
      toast.error(`Chưa lưu được định biên: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid="staffing-quick" className={`rounded-lg border px-3 py-2 text-sm ${configured ? 'border-slate-200 bg-white' : 'border-amber-300 bg-amber-50'}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-bold text-slate-800">Định biên {store.name || store.id}:</span>
        <span className="text-slate-700">T2–T6: {summary(cfg.weekday)}</span>
        <span className="text-slate-700">T7–CN: {summary(cfg.weekend)}</span>
        {canEdit && (
          <button type="button" data-testid="staffing-quick-open" onClick={() => setDraft({ weekday: { ...cfg.weekday }, weekend: { ...cfg.weekend } })}
            className="ml-auto min-h-10 rounded-lg bg-blue-600 px-3 font-bold text-white">Sửa định biên</button>
        )}
      </div>
      {!configured && (
        <p data-testid="staffing-default-note" className="mt-1 text-xs font-semibold text-amber-900">
          Cửa hàng chưa cài định biên nên đang tính mỗi ca 1 người: cảnh báo chỉ báo giờ nào chưa có ai.{canEdit ? ' Ca nào cần nhiều người hơn thì bấm "Sửa định biên".' : ' Ca nào cần nhiều người hơn thì báo Admin cài.'}
        </p>
      )}

      {draft && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="staffing-quick-title" className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4" onClick={() => !saving && setDraft(null)}>
          <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-4 space-y-4" onClick={e => e.stopPropagation()}>
            <div>
              <h2 id="staffing-quick-title" className="text-lg font-black text-slate-900">Mỗi ca cần mấy người?</h2>
              <p className="text-sm text-slate-600">{store.name || store.id}. Là số người phải có mặt <b>cùng lúc</b> trong ca. Ca không làm thì để 0.</p>
            </div>
            {BUCKETS.map(([bucket, label]) => (
              <fieldset key={bucket} className="space-y-2">
                <legend className="font-bold text-slate-800">{label}</legend>
                {STAFFING_SHIFT_CODES.map(code => (
                  <div key={code} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                    <span className="font-semibold text-slate-800">{SHIFT[code]}</span>
                    <span className="flex items-center gap-2">
                      <button type="button" aria-label={`Bớt 1 người ${SHIFT[code]} ${label}`} onClick={() => change(bucket, code, -1)} className="h-11 w-11 rounded-xl border border-slate-300 bg-white text-xl font-black">−</button>
                      <output data-testid={`staffing-${bucket}-${code}`} className="w-8 text-center text-2xl font-black tabular-nums">{draft[bucket][code]}</output>
                      <button type="button" aria-label={`Thêm 1 người ${SHIFT[code]} ${label}`} onClick={() => change(bucket, code, 1)} className="h-11 w-11 rounded-xl border border-slate-300 bg-white text-xl font-black">+</button>
                    </span>
                  </div>
                ))}
              </fieldset>
            ))}
            <div className="flex gap-2">
              <button type="button" onClick={() => setDraft(null)} disabled={saving} className="min-h-12 flex-1 rounded-xl border border-slate-300 font-bold">Hủy</button>
              <button type="button" data-testid="staffing-quick-save" onClick={save} disabled={saving} className="min-h-12 flex-[2] rounded-xl bg-emerald-600 font-black text-white disabled:opacity-60">{saving ? 'Đang lưu…' : 'Lưu định biên'}</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
