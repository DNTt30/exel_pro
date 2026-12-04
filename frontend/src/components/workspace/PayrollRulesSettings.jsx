import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import * as api from '../../services/api';
import { setPayrollRulesCache } from '../../hooks/usePayrollRules';
import { cycleCloseAt, cycleOf, formatCloseAt, validatePayrollRules } from '../../utils/payrollRules';
import { SettingsSection, settingsInput, settingsButton } from './WorkspaceSettingsLayout';

// Admin chỉnh quy định chốt công & báo sai lương (03/12/2026).
export default function PayrollRulesSettings() {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const load = () => {
    setError(''); setMessage('');
    api.getPayrollRules().then(r => { setSaved(r); setDraft(r); }).catch(e => setError(e.message));
  };
  useEffect(load, []);
  if (!draft) {
    return (
      <SettingsSection number="03" title="Chốt công & báo sai lương" description="Hạn gửi bù công và cách xử lý khi nhân viên phát hiện sai lương.">
        {error ? <p role="alert" className="text-sm text-amber-800">{error} <button type="button" onClick={load} className="font-bold underline">Thử lại</button></p> : <p className="text-sm text-slate-500">Đang tải…</p>}
      </SettingsSection>
    );
  }
  const set = (k, v) => { setDraft(d => ({ ...d, [k]: v })); setMessage(''); };
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const problem = validatePayrollRules(draft);
  const example = cycleOf(new Date().toISOString().slice(0, 10));
  const exampleClose = cycleCloseAt(example, problem ? saved : draft);
  const submit = async e => {
    e.preventDefault();
    if (problem || !dirty || saving) return;
    setSaving(true); setError('');
    try {
      const next = await api.savePayrollRules(draft);
      setSaved(next); setDraft(next); setPayrollRulesCache(next);
      setMessage('Đã lưu. Nhân viên thấy quy định mới khi mở lại trang Bù công.');
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} data-testid="payroll-rules">
      <SettingsSection number="03" title="Chốt công & báo sai lương" description="Hạn gửi bù công và cách xử lý khi nhân viên phát hiện sai lương sau khi đã chốt công.">
        <div className="space-y-4">
          <div>
            <p className="text-sm font-bold text-slate-800">1. Hạn chốt công (hết hạn gửi bù công)</p>
            <p className="text-xs text-slate-500">Chu kỳ công: 26 tháng trước → 25 tháng này. Sau hạn này, bảng công của kỳ được khóa.</p>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              <label className="text-xs font-bold text-slate-700">Ngày (của tháng sau)
                <input type="number" min={1} max={25} value={draft.closeDay} onChange={e => set('closeDay', Number(e.target.value))} aria-label="Ngày chốt công" className={`${settingsInput} mt-1 w-24`} />
              </label>
              <label className="text-xs font-bold text-slate-700">Giờ
                <input type="time" value={draft.closeTime} onChange={e => set('closeTime', e.target.value)} aria-label="Giờ chốt công" className={`${settingsInput} mt-1 w-32`} />
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-600">Ví dụ: kỳ {example.label} ({example.start.slice(8)}/{example.start.slice(5, 7)} – {example.end.slice(8)}/{example.end.slice(5, 7)}) chốt lúc <b>{formatCloseAt(exampleClose)}</b>.</p>
          </div>
          <div className="border-t border-slate-100 pt-3">
            <label className="flex min-h-11 items-center gap-2 text-sm font-bold text-slate-800">
              <input type="checkbox" checked={draft.salaryReportEnabled} onChange={e => set('salaryReportEnabled', e.target.checked)} className="h-5 w-5" aria-label="Cho phép báo sai lương" />
              2. Cho nhân viên "Báo sai lương" sau khi đã chốt công
            </label>
            {draft.salaryReportEnabled && (
              <div className="mt-1 space-y-2 pl-7">
                <label className="block text-xs font-bold text-slate-700">Được báo trong bao nhiêu ngày sau hạn chốt
                  <input type="number" min={1} max={120} value={draft.salaryReportDays} onChange={e => set('salaryReportDays', Number(e.target.value))} aria-label="Số ngày được báo sai lương" className={`${settingsInput} mt-1 w-24`} />
                </label>
                <label className="block text-xs font-bold text-slate-700">Cách xử lý (hiện cho nhân viên)
                  <input value={draft.salaryReportNote} maxLength={300} onChange={e => set('salaryReportNote', e.target.value)} aria-label="Cách xử lý báo sai lương" className={`${settingsInput} mt-1 w-full`} />
                </label>
                <p className="text-xs text-slate-500">Báo sai lương không sửa bảng công đã chốt: SM xác nhận đúng/sai, C&B điều chỉnh theo ghi chú trên.</p>
              </div>
            )}
          </div>
          {problem && <p role="alert" className="text-sm font-semibold text-rose-700">{problem}</p>}
          {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
          {message && <p className="text-sm font-semibold text-emerald-700">{message}</p>}
          <button type="submit" disabled={!dirty || !!problem || saving} className={settingsButton} data-testid="payroll-save">
            <Save size={15} /><span>{saving ? 'Đang lưu…' : 'Lưu quy định'}</span>
          </button>
        </div>
      </SettingsSection>
    </form>
  );
}
