import { describe, expect, it, vi } from 'vitest';
import { acceptScan, cameraErrorMessage, createScanGate, isValidGtin, normalizeScannedCode } from '../utils/barcodeScan';

describe('quét mã vạch', () => {
  it('chỉ giữ chữ số', () => {
    expect(normalizeScannedCode(' 893-4673 123456\n')).toBe('8934673123456');
  });

  it('kiểm tra số kiểm tra EAN-13 / EAN-8 / UPC-A', () => {
    expect(isValidGtin('8934673123457')).toBe(true);
    expect(isValidGtin('8934673123456')).toBe(false); // đọc nhầm 1 số
    expect(isValidGtin('96385074')).toBe(true); // EAN-8
    expect(isValidGtin('036000291452')).toBe(true); // UPC-A
    expect(isValidGtin('1234567')).toBe(true); // tem nội bộ độ dài khác
    expect(isValidGtin('12345')).toBe(false);
  });

  it('bỏ kết quả đọc nhầm hoặc quá ngắn', () => {
    expect(acceptScan('8934673123457')).toBe('8934673123457');
    expect(acceptScan('8934673123450')).toBeNull();
    expect(acceptScan('123')).toBeNull();
  });

  it('không nhận lặp cùng mã khi camera còn chĩa vào', () => {
    const gate = createScanGate(1500);
    expect(gate('A', 0)).toBe(true);
    expect(gate('A', 500)).toBe(false);
    expect(gate('A', 1900)).toBe(false); // vẫn chĩa liên tục → kéo dài thời gian chờ
    expect(gate('B', 2000)).toBe(true);
    expect(gate('A', 2100)).toBe(true); // đổi mã rồi quay lại thì nhận
    expect(gate('A', 4000)).toBe(true); // rời đi đủ lâu rồi quét lại
  });

  it('báo lỗi camera bằng câu dễ hiểu', () => {
    expect(cameraErrorMessage({ name: 'NotAllowedError' })).toMatch('Chưa cho phép');
    expect(cameraErrorMessage({ name: 'NotFoundError' })).toMatch('không tìm thấy camera');
    expect(cameraErrorMessage({})).toMatch('gõ 6 số cuối');
  });
});

describe('độ nhạy quét', () => {
  it('cắt vùng giữa khớp khung ngắm', async () => {
    const { centerCrop } = await import('../utils/barcodeScan');
    expect(centerCrop(1920, 1080)).toEqual({ x: 192, y: 297, w: 1536, h: 486 });
    expect(centerCrop(1080, 1920)).toEqual({ x: 108, y: 672, w: 864, h: 576 }); // ảnh dọc (điện thoại)
  });

  it('bật lấy nét liên tục khi camera hỗ trợ, bỏ qua khi không', async () => {
    const { tuneCamera } = await import('../utils/barcodeScan');
    const calls = [];
    const track = { getCapabilities: () => ({ focusMode: ['manual', 'continuous'], torch: true }), applyConstraints: c => { calls.push(c); return Promise.resolve(); } };
    expect((await tuneCamera(track)).torch).toBe(true);
    expect(calls).toEqual([{ advanced: [{ focusMode: 'continuous' }] }]);
    expect(await tuneCamera({})).toEqual({});
    const failing = { getCapabilities: () => ({ focusMode: ['continuous'] }), applyConstraints: () => Promise.reject(new Error('x')) };
    await expect(tuneCamera(failing)).resolves.toBeTruthy();
  });
});

describe('cảm giác "đã quét"', () => {
  it('rung 2 nhịp + bíp 2 nốt dùng chung 1 âm thanh đã mở khóa khi bấm nút', async () => {
    const { primeScanSound, scanFeedback } = await import('../utils/barcodeScan');
    const created = [];
    const started = [];
    class FakeCtx {
      constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = {}; created.push(this); }
      resume() { this.state = 'running'; }
      createBuffer() { return {}; }
      createBufferSource() { return { connect() {}, start: () => started.push('silent') }; }
      createOscillator() { return { frequency: {}, connect() {}, start: () => started.push('beep'), stop() {} }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    }
    const vib = [];
    vi.stubGlobal('window', { AudioContext: FakeCtx });
    vi.stubGlobal('navigator', { vibrate: p => vib.push(p) });
    primeScanSound();
    scanFeedback();
    scanFeedback();
    expect(created).toHaveLength(1); // không tạo mới mỗi lần quét (iPhone sẽ câm)
    expect(created[0].state).toBe('running');
    expect(started).toEqual(['silent', 'beep', 'beep', 'beep', 'beep']);
    expect(vib[0]).toEqual([70, 40, 70]);
    vi.unstubAllGlobals();
  });
});
