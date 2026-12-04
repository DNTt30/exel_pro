// Quét mã vạch bằng camera cho bảng date (03/12/2026, anh yêu cầu "làm giống app Scanner").
// - Đọc mã: dùng BarcodeDetector có sẵn của trình duyệt (Chrome Android); máy không có (iPhone/Safari,
//   Firefox) thì tải bộ đọc ZXing (WebAssembly, file nằm cùng app, không gọi CDN) khi mở camera lần đầu.
// - Mã trên hàng tạp hóa: EAN-13 / EAN-8 / UPC-A / UPC-E; thêm Code128 cho tem nội bộ.

export const SCAN_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code', 'data_matrix'];
const NUMERIC_FORMATS = new Set(['ean_13', 'ean_8', 'upc_a', 'upc_e']);

/** Chỉ giữ chữ số (mã hàng hóa luôn là số). */
export const normalizeScannedCode = raw => String(raw || '').replace(/\D/g, '');

/** Kiểm tra số kiểm tra GTIN (EAN-8, UPC-A 12, EAN-13, GTIN-14). Mã độ dài khác → coi như hợp lệ (tem nội bộ). */
export function isValidGtin(code) {
  const c = normalizeScannedCode(code);
  if (![8, 12, 13, 14].includes(c.length)) return c.length >= 6;
  const digits = c.split('').map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Nhận 1 kết quả quét: trả mã sạch hoặc null nếu quá ngắn / sai số kiểm tra (đọc nhầm). */
export function acceptScan(raw) {
  const code = normalizeScannedCode(raw);
  if (code.length < 6 || !isValidGtin(code)) return null;
  return code;
}

/**
 * Trang "Quét mã vạch" (kiểu app Scanner): nhận cả QR / Code128 có chữ. Mã EAN/UPC (hoặc chuỗi toàn số
 * dài 8/12/13) vẫn kiểm tra số kiểm tra để bỏ lần đọc nhầm. Trả chuỗi đã cắt khoảng trắng hoặc null.
 */
export function acceptAnyScan(raw, format = '') {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (NUMERIC_FORMATS.has(format) || (!format && /^\d{8,14}$/.test(text))) return acceptScan(text);
  return text.slice(0, 500);
}

/**
 * Chống quét lặp: app Scanner thường quét đi quét lại cùng 1 mã khi camera còn chĩa vào.
 * Cùng mã trong `gapMs` → bỏ qua. Trả hàm (code, now) => true nếu được nhận.
 */
export function createScanGate(gapMs = 1500) {
  let lastCode = '';
  let lastAt = -Infinity;
  return (code, now = Date.now()) => {
    if (code === lastCode && now - lastAt < gapMs) { lastAt = now; return false; }
    lastCode = code; lastAt = now;
    return true;
  };
}

// Âm thanh dùng chung 1 AudioContext. iPhone/Safari chỉ cho phát tiếng nếu AudioContext được tạo/mở
// NGAY TRONG lúc người dùng bấm → gọi primeScanSound() trong onClick nút 📷 (trước khi mở camera).
let audioCtx = null;
function getAudio() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctx();
  return audioCtx;
}

/** Gọi trong sự kiện bấm nút quét: mở khóa âm thanh (phát 1 tiếng câm). */
export function primeScanSound() {
  try {
    const ctx = getAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume?.();
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.connect(ctx.destination); src.start(0);
  } catch { /* không có âm thanh */ }
}

/**
 * Báo "đã quét": rung 2 nhịp ngắn (Android; iPhone Safari không cho web rung) + tiếng "bíp" 2 nốt như máy quét ở quầy.
 */
export function scanFeedback() {
  try { navigator.vibrate?.([70, 40, 70]); } catch { /* máy không rung */ }
  try {
    const ctx = getAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume?.();
    const t = ctx.currentTime;
    [[1600, 0], [2200, 0.07]].forEach(([freq, at]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + at);
      gain.gain.exponentialRampToValueAtTime(0.12, t + at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.07);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t + at); osc.stop(t + at + 0.08);
    });
  } catch { /* không phát được tiếng */ }
}

/** Lý do không mở được camera → câu tiếng Việt dễ hiểu. */
export function cameraErrorMessage(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Chưa cho phép dùng camera. Bấm biểu tượng 🔒 trên thanh địa chỉ → Cho phép Camera, rồi mở lại.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Máy này không tìm thấy camera.';
  if (name === 'NotReadableError') return 'Camera đang bị ứng dụng khác dùng. Tắt app đó rồi thử lại.';
  if (name === 'NoMediaDevices') return 'Trình duyệt không hỗ trợ camera (cần mở app bằng https).';
  return 'Không mở được camera. Bạn vẫn gõ 6 số cuối mã bằng tay được.';
}

let detectorPromise = null;
/** Tạo bộ đọc mã 1 lần, dùng lại cho các lần quét sau. */
export function getBarcodeDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const Native = typeof window !== 'undefined' ? window.BarcodeDetector : undefined;
      if (Native) {
        try {
          const supported = await Native.getSupportedFormats?.();
          const formats = SCAN_FORMATS.filter(f => !supported || supported.includes(f));
          if (formats.length) return new Native({ formats });
        } catch { /* dùng bộ đọc ZXing */ }
      }
      const [{ BarcodeDetector, setZXingModuleOverrides }, { default: wasmUrl }] = await Promise.all([
        import('barcode-detector/ponyfill'),
        import('zxing-wasm/reader/zxing_reader.wasm?url'),
      ]);
      setZXingModuleOverrides({ locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) });
      return new BarcodeDetector({ formats: SCAN_FORMATS });
    })().catch(err => { detectorPromise = null; throw err; });
  }
  return detectorPromise;
}

// ── Độ nhạy quét (03/12/2026) ──
// 1) Camera độ phân giải cao (1080p) + lấy nét liên tục nếu máy hỗ trợ.
// 2) Mỗi lượt quét lần lượt: vùng GIỮA khung (cắt ra, mã to hơn trong ảnh → đọc được mã nhỏ/xa) và cả khung hình.
// 3) Quét dày hơn (mỗi ~120ms), bộ đọc ZXing để chế độ "cố gắng hơn" (tryHarder, mặc định của thư viện).

export const CAMERA_CONSTRAINTS = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    advanced: [{ focusMode: 'continuous' }],
  },
};

/** Vùng giữa ảnh (khớp khung ngắm): rộng 80%, cao 45% (ảnh dọc thì cao 30%). */
export function centerCrop(width, height) {
  const w = Math.round(width * 0.8);
  const h = Math.round(height * (height > width ? 0.3 : 0.45));
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), w, h };
}

/** Bật lấy nét liên tục / phơi sáng tự động nếu camera hỗ trợ (bỏ qua nếu không). */
export async function tuneCamera(track) {
  const caps = track?.getCapabilities?.() || {};
  const advanced = [];
  if (caps.focusMode?.includes('continuous')) advanced.push({ focusMode: 'continuous' });
  if (caps.exposureMode?.includes('continuous')) advanced.push({ exposureMode: 'continuous' });
  if (advanced.length) { try { await track.applyConstraints({ advanced }); } catch { /* máy không cho chỉnh */ } }
  return caps;
}

/**
 * Tạo hàm đọc 1 khung hình: lượt chẵn đọc vùng giữa (cắt ra canvas), lượt lẻ đọc cả khung.
 * Trả mảng kết quả của bộ đọc (rỗng nếu không thấy).
 */
export function createFrameReader(detector) {
  let canvas = null;
  let ctx = null;
  let turn = 0;
  return async video => {
    turn += 1;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return [];
    if (turn % 2 === 1) {
      const c = centerCrop(vw, vh);
      if (!canvas) {
        canvas = document.createElement('canvas');
        ctx = canvas.getContext('2d', { willReadFrequently: true });
      }
      if (canvas.width !== c.w || canvas.height !== c.h) { canvas.width = c.w; canvas.height = c.h; }
      ctx.drawImage(video, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h);
      return (await detector.detect(canvas)) || [];
    }
    return (await detector.detect(video)) || [];
  };
}
