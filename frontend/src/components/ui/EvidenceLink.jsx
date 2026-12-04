import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, X, Download, ExternalLink } from 'lucide-react';

// Xem ảnh minh chứng Bù công (03/12/2026): ảnh NV tải lên được lưu dạng "data:image/…".
// Trình duyệt chặn mở link data: sang tab mới (SM bấm "Xem ảnh" chỉ thấy trang trắng) → xem trong khung ngay trong app.
// Link ngoài (Google Drive, Zalo…) vẫn mở tab mới. Chỉ chấp nhận ảnh data:image và link http(s).

export const evidenceKind = url => {
  const v = String(url || '').trim();
  if (/^data:image\/(png|jpe?g|gif|webp|heic|heif|bmp);base64,/i.test(v)) return 'image';
  if (/^https?:\/\//i.test(v)) return /\.(png|jpe?g|gif|webp)(\?|#|$)/i.test(v) ? 'image' : 'link';
  return null;
};

export default function EvidenceLink({ url, label = 'Xem ảnh', className = '' }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const kind = evidenceKind(url);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!kind) return <span className="text-xs text-slate-400" title="Minh chứng không đúng định dạng ảnh hoặc link">-</span>;
  const cls = `inline-flex min-h-9 items-center gap-1 text-xs font-bold text-blue-600 hover:underline cursor-pointer ${className}`;
  if (kind === 'link') {
    return <a href={url} target="_blank" rel="noreferrer noopener" className={cls}><ExternalLink size={13} />Mở link</a>;
  }
  return (
    <>
      <button type="button" data-testid="evidence-open" onClick={() => { setBroken(false); setOpen(true); }} className={cls}><ImageIcon size={14} />{label}</button>
      {open && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Ảnh minh chứng" data-testid="evidence-viewer"
          className="fixed inset-0 z-[110] flex flex-col bg-slate-950/90 p-3" onClick={() => setOpen(false)}>
          <div className="flex items-center justify-end gap-2" onClick={e => e.stopPropagation()}>
            <a href={url} download="minh-chung" className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white/15 px-3 text-sm font-bold text-white"><Download size={16} />Tải ảnh</a>
            <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-white text-slate-900"><X size={20} /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center pt-2">
            {broken
              ? <p role="alert" className="rounded-xl bg-white p-4 text-sm font-semibold text-rose-700">Không mở được ảnh này. Ảnh có thể bị lỗi khi tải lên, nhờ nhân viên gửi lại.</p>
              : <img src={url} alt="Ảnh minh chứng" onError={() => setBroken(true)} onClick={e => e.stopPropagation()} className="max-h-full max-w-full rounded-lg object-contain" />}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
