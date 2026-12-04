import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isAgentSandbox } from '../../lib/agentSandbox';
import { acceptScan, cameraErrorMessage, CAMERA_CONSTRAINTS, createFrameReader, createScanGate, getBarcodeDetector, scanFeedback, tuneCamera } from '../../utils/barcodeScan';

// Màn quét mã vạch toàn màn hình, kiểu app Scanner (Cognex "Barcode Scanners"): chỉ có QUÉT, không chọn chế độ.
// Camera sau, khung ngắm + vạch laser, bíp 2 nốt + rung 2 nhịp + dấu ✓ xanh khi đọc được, đèn flash (nếu máy có), chống quét trùng.
//  - closeOnScan (bảng date): quét được là đóng, điền mã vào ô → nhảy sang Số lượng.
//  - Không closeOnScan (trang Quét mã vạch): quét được 1 mã thì DỪNG (hình đứng yên), hiện mã + nút
//    Copy / Tìm web / Chia sẻ (renderActions) → bấm "Xong, quét tiếp" mới quét mã sau (người dùng 03/12).
// onDetected(code, { format }) → câu ngắn hiện dưới mã (vd "mã mới" / "quét lần 2").

const SCAN_EVERY_MS = 120;

// accept(raw, format) → mã nhận hoặc null (mặc định: chỉ mã số hàng hóa cho bảng date).
export default function BarcodeScanner({ onDetected, onClose, accept = acceptScan, closeOnScan = true, hint = '', renderActions, title = 'Quét mã vạch' }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const gateRef = useRef(createScanGate());
  const busyRef = useRef(false);
  const [status, setStatus] = useState('starting'); // starting | scanning | error
  const [error, setError] = useState('');
  const [torch, setTorch] = useState({ supported: false, on: false });
  const [zoom, setZoom] = useState(null); // { min, max, value } nếu camera cho phóng to
  const [log, setLog] = useState([]); // các lần quét gần nhất (mới nhất đầu)
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState(false);
  const [paused, setPaused] = useState(false); // vừa quét được 1 mã, chờ người dùng bấm Xong
  const pausedRef = useRef(false);

  // Nhận 1 mã đã đọc được (từ camera hoặc từ màn thử).
  const handleRef = useRef(null);
  handleRef.current = (raw, format = '') => {
    const code = accept(raw, format);
    if (pausedRef.current || !code || !gateRef.current(code)) return;
    scanFeedback();
    setFlash(true); setTimeout(() => setFlash(false), 600);
    const message = onDetected(code, { format });
    if (closeOnScan) { onClose(); return; }
    setLog(l => [{ code, format, message, at: Date.now() }, ...l].slice(0, 4));
    setCount(n => n + 1);
    pausedRef.current = true; setPaused(true);
    videoRef.current?.pause?.(); // đứng hình như app Scanner
  };
  // Quét tiếp. Camera còn chĩa vào mã vừa quét thì không tính lại (phải đưa ra khỏi khung rồi mới quét lại được).
  const resume = () => {
    if (log[0]) gateRef.current(log[0].code);
    pausedRef.current = false; setPaused(false);
    videoRef.current?.play?.().catch(() => {});
  };

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no media'), { name: 'NoMediaDevices' });
        // Máy cũ không nhận ràng buộc 1080p/lấy nét → thử lại với yêu cầu tối thiểu.
        const stream = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS)
          .catch(err => (err?.name === 'OverconstrainedError' || err?.name === 'TypeError'
            ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } })
            : Promise.reject(err)));
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play().catch(() => {});
        const track = stream.getVideoTracks()[0];
        const caps = await tuneCamera(track);
        if (caps.torch) setTorch({ supported: true, on: false });
        if (caps.zoom?.max > 1) setZoom({ min: caps.zoom.min || 1, max: Math.min(caps.zoom.max, 4), value: track.getSettings?.().zoom || 1 });
        const detector = await getBarcodeDetector();
        const readFrame = createFrameReader(detector);
        if (cancelled) return;
        setStatus('scanning');
        timer = setInterval(async () => {
          if (busyRef.current || pausedRef.current || !video.videoWidth) return;
          busyRef.current = true;
          try {
            const found = await readFrame(video);
            if (!cancelled && found?.length) handleRef.current(found[0].rawValue, found[0].format);
          } catch { /* khung hình lỗi, bỏ qua */ }
          busyRef.current = false;
        }, SCAN_EVERY_MS);
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setError(cameraErrorMessage(err));
      }
    };
    start();
    return () => {
      cancelled = true;
      clearInterval(timer);
      streamRef.current?.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    };
  }, []);

  // Màn thử (agent sandbox) không có camera thật: cho phép bắn mã giả để kiểm tra luồng.
  useEffect(() => {
    if (!isAgentSandbox) return undefined;
    const onFake = e => (typeof e.detail === 'object' ? handleRef.current(e.detail.code, e.detail.format) : handleRef.current(e.detail));
    window.addEventListener('sandbox-barcode', onFake);
    return () => window.removeEventListener('sandbox-barcode', onFake);
  }, []);

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Phóng to 1x ↔ 2x: mã nhỏ / camera không lấy nét được ở gần (nhiều iPhone) thì đứng xa hơn và phóng to.
  const toggleZoom = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !zoom) return;
    const value = zoom.value >= 1.9 ? Math.max(1, zoom.min) : Math.min(2, zoom.max);
    try { await track.applyConstraints({ advanced: [{ zoom: value }] }); setZoom(z => ({ ...z, value })); } catch { setZoom(null); }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const on = !torch.on;
    try { await track.applyConstraints({ advanced: [{ torch: on }] }); setTorch(t => ({ ...t, on })); } catch { setTorch({ supported: false, on: false }); }
  };

    return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label={title} data-testid="barcode-scanner">
      <style>{`@keyframes scan-laser{0%,100%{top:8%}50%{top:88%}}@media (prefers-reduced-motion: reduce){.scan-laser{animation:none!important;top:50%!important}}`}</style>
      <div className="flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <button type="button" onClick={onClose} className="min-h-11 rounded-xl bg-white/15 px-4 font-black" data-testid="scanner-close">✕ Đóng</button>
        <p className="text-base font-black">{title}</p>
        <span className="flex gap-1.5">
          {zoom && <button type="button" onClick={toggleZoom} aria-label="Phóng to" className={`min-h-11 min-w-11 rounded-xl px-2 font-black ${zoom.value >= 1.9 ? 'bg-white text-slate-900' : 'bg-white/15'}`}>{zoom.value >= 1.9 ? '2x' : '1x'}</button>}
          {torch.supported
            ? <button type="button" onClick={toggleTorch} aria-pressed={torch.on} className={`min-h-11 rounded-xl px-3 font-black ${torch.on ? 'bg-yellow-300 text-slate-900' : 'bg-white/15'}`}>🔦 {torch.on ? 'Tắt' : 'Đèn'}</button>
            : !zoom && <span className="w-16" />}
        </span>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover" />
        {/* Khung ngắm: vùng ngoài tối đi, ở giữa có 4 góc + vạch laser đỏ chạy lên xuống */}
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div className={`relative aspect-[16/9] w-full max-w-md rounded-2xl shadow-[0_0_0_200vmax_rgba(0,0,0,0.55)] transition-colors ${flash ? 'bg-emerald-400/40' : paused ? 'bg-emerald-400/15' : ''}`}>
            {['left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl', 'right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl', 'left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl', 'right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl']
              .map(c => <span key={c} className={`absolute h-8 w-8 ${flash || paused ? 'border-emerald-400' : 'border-white'} ${c}`} />)}
            {(flash || paused) && (
              <span className="absolute inset-0 flex items-center justify-center" data-testid="scanner-ok" aria-hidden="true">
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-5xl font-black text-white shadow-lg ring-4 ring-white/80">✓</span>
              </span>
            )}
            {status === 'scanning' && !paused && <span className="scan-laser absolute left-3 right-3 h-0.5 bg-red-500 shadow-[0_0_8px_2px_rgba(239,68,68,0.8)]" style={{ animation: 'scan-laser 2s ease-in-out infinite' }} />}
          </div>
        </div>
        <p className="absolute inset-x-0 top-3 text-center text-sm font-bold drop-shadow" data-testid="scanner-status">
          {status === 'starting' && 'Đang mở camera…'}
          {status === 'scanning' && (paused ? 'Đã quét được mã' : 'Đưa mã vạch vào giữa khung')}
        </p>
        {status === 'error' && (
          <div className="absolute inset-x-4 top-1/3 rounded-2xl bg-white p-4 text-slate-900" role="alert" data-testid="scanner-error">
            <p className="font-bold">{error}</p>
            <button type="button" onClick={onClose} className="mt-3 min-h-11 w-full rounded-xl bg-blue-600 font-black text-white">Gõ mã bằng tay</button>
          </div>
        )}
      </div>

      <div className="space-y-2 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {paused && log[0] ? (
          <div aria-live="polite" className="space-y-2 rounded-2xl bg-white p-3 text-slate-900" data-testid="scanner-last">
            <p className="break-all font-mono text-xl font-black">{log[0].code}</p>
            {log[0].message && <p className="text-sm font-semibold text-emerald-700">✓ {log[0].message}</p>}
            {renderActions && <div className="flex gap-1.5">{renderActions(log[0])}</div>}
            <button type="button" autoFocus onClick={resume} data-testid="scanner-next" className="min-h-12 w-full rounded-xl bg-blue-600 text-base font-black text-white">✓ Xong, quét tiếp</button>
          </div>
        ) : (
          <>
            {hint && <p className="text-center text-sm text-white/80">{hint}</p>}
            {log.length > 0 && (
              <ul className="space-y-1" data-testid="scanner-log">
                {log.slice(0, 3).map(x => <li key={x.at} className="truncate rounded-lg bg-white/10 px-2 py-1 text-sm font-semibold">✓ {x.code}{x.message ? ` · ${x.message}` : ''}</li>)}
              </ul>
            )}
            {!closeOnScan && <button type="button" onClick={onClose} className="min-h-12 w-full rounded-xl bg-white/15 text-base font-black" data-testid="scanner-done">{count ? `Đóng camera · đã quét ${count} lần` : 'Đóng camera'}</button>}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
