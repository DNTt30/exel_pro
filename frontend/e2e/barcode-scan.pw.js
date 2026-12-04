import { test, expect } from '@playwright/test';

// Quét mã vạch bằng camera (kiểu app Scanner) ở thanh nhập nhanh bảng date.
// Chrome dùng camera giả → kiểm tra mở camera + tải bộ đọc mã thật (wasm) chạy được;
// mã "quét được" bắn qua sự kiện sandbox-barcode (màn thử không có mã vạch thật trước camera).
test.use({
  permissions: ['camera'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

const scan = (page, code) => page.evaluate(c => window.dispatchEvent(new CustomEvent('sandbox-barcode', { detail: c })), code);

test('Quét được là điền mã vào ô, nhảy sang số lượng', async ({ page }) => {
  await page.goto('/?audit=/employee/shelves&as=employee');
  await page.getByRole('button', { name: 'Mở bảng' }).first().click();
  const code = page.getByLabel('Mã sản phẩm nhập nhanh');

  // Mở camera → bộ đọc sẵn sàng → quét → tự đóng, điền mã, nhảy sang SL.
  await page.getByTestId('scan-open').click();
  await expect(page.getByTestId('barcode-scanner')).toBeVisible();
  await expect(page.getByTestId('scanner-status')).toHaveText('Đưa mã vạch vào giữa khung', { timeout: 20000 });
  await scan(page, '8934673123450'); // đọc nhầm (sai số kiểm tra) → bỏ qua
  await expect(page.getByTestId('barcode-scanner')).toBeVisible();
  await scan(page, '8934673111119');
  await expect(page.getByTestId('barcode-scanner')).toHaveCount(0);
  await expect(code).toHaveValue('8934673111119');
  await expect(page.getByLabel('Số lượng nhập nhanh')).toBeFocused();
  // Không có nút chọn chế độ: quét là quét.
  await page.getByTestId('scan-open').click();
  await expect(page.getByTestId('scanner-continuous')).toHaveCount(0);
  await page.getByTestId('scanner-close').click();
});

test('Không có quyền camera thì báo rõ và quay về gõ tay', async ({ browser }) => {
  const context = await browser.newContext({ permissions: [] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
  });
  await page.goto('http://127.0.0.1:4174/?audit=/employee/shelves&as=employee');
  await page.getByRole('button', { name: 'Mở bảng' }).first().click();
  await page.getByTestId('scan-open').click();
  await expect(page.getByTestId('scanner-error')).toContainText('Chưa cho phép dùng camera');
  await page.getByRole('button', { name: 'Gõ mã bằng tay' }).click();
  await expect(page.getByTestId('barcode-scanner')).toHaveCount(0);
  await context.close();
});

// Bộ đọc thật (wasm, giống trên iPhone) đọc đúng 1 mã EAN-13 vẽ ra canvas.
test('Bộ đọc mã giải được mã EAN-13 thật', async ({ page }) => {
  await page.goto('/?audit=/employee/shelves&as=employee');
  const value = await page.evaluate(async () => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const G = L.map(p => p.split('').map(b => (b === '1' ? '0' : '1')).reverse().join(''));
    const R = L.map(p => p.split('').map(b => (b === '1' ? '0' : '1')).join(''));
    const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    const code = '8934673222228';
    const d = code.split('').map(Number);
    let bits = '101';
    for (let i = 1; i <= 6; i++) bits += (PARITY[d[0]][i - 1] === 'L' ? L : G)[d[i]];
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += R[d[i]];
    bits += '101';
    const m = 4, quiet = 15 * m;
    const canvas = document.createElement('canvas');
    canvas.width = bits.length * m + quiet * 2; canvas.height = 200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    [...bits].forEach((b, i) => { if (b === '1') ctx.fillRect(quiet + i * m, 20, m, 160); });
    const { getBarcodeDetector } = await import('/src/utils/barcodeScan.js');
    const detector = await getBarcodeDetector();
    const found = await detector.detect(canvas);
    return found.map(f => `${f.format}:${f.rawValue}`);
  });
  expect(value).toContain('ean_13:8934673222228');
});

// Độ nhạy: mã NHỎ (mỗi vạch 2px) nằm giữa khung hình 1920x1080 từ "camera" (video thật từ canvas)
// → đọc qua đường quét vùng giữa của createFrameReader.
test('Đọc được mã nhỏ giữa khung hình camera 1080p', async ({ page }) => {
  await page.goto('/?audit=/employee/shelves&as=employee');
  const value = await page.evaluate(async () => {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const G = L.map(p => p.split('').map(b => (b === '1' ? '0' : '1')).reverse().join(''));
    const R = L.map(p => p.split('').map(b => (b === '1' ? '0' : '1')).join(''));
    const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
    const d = '8934673333337'.split('').map(Number);
    let bits = '101';
    for (let i = 1; i <= 6; i++) bits += (PARITY[d[0]][i - 1] === 'L' ? L : G)[d[i]];
    bits += '01010';
    for (let i = 7; i <= 12; i++) bits += R[d[i]];
    bits += '101';
    const canvas = document.createElement('canvas');
    canvas.width = 1920; canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    const draw = () => {
      ctx.fillStyle = '#d8d8d8'; ctx.fillRect(0, 0, 1920, 1080); // nền xám như kệ hàng
      const m = 2, w = bits.length * m, x0 = (1920 - w) / 2;
      ctx.fillStyle = '#fff'; ctx.fillRect(x0 - 30, 500, w + 60, 80);
      ctx.fillStyle = '#000';
      [...bits].forEach((b, i) => { if (b === '1') ctx.fillRect(x0 + i * m, 505, m, 70); });
    };
    draw();
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true;
    video.srcObject = canvas.captureStream(10);
    await video.play();
    const keep = setInterval(draw, 100);
    while (!video.videoWidth) await new Promise(r => setTimeout(r, 50));
    const { getBarcodeDetector, createFrameReader } = await import('/src/utils/barcodeScan.js');
    const read = createFrameReader(await getBarcodeDetector());
    const results = [];
    for (let i = 0; i < 6 && !results.length; i++) results.push(...(await read(video)).map(f => `${f.format}:${f.rawValue}`));
    clearInterval(keep);
    return results;
  });
  expect(value).toContain('ean_13:8934673333337');
});
