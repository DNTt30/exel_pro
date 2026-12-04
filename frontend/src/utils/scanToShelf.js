// Cầu nối "Quét mã vạch" → "Kệ & Date" (03/12/2026, người dùng đồng ý đề xuất).
// Trang Quét: chọn mã → "Đưa vào bảng date" → lưu tạm các mã (sessionStorage, chỉ trong phiên trình duyệt)
// → mở Kệ & Date → mở bảng kệ cần nhập → "Thêm vào bảng này". Không quét lại.
import { emptyShelfItemRow } from './shelfExpiry';
import { addOrMerge, codeKey, findByCode } from './quickShelfEntry';

export const PENDING_KEY = 'scan-to-shelf-v1';
const MAX_AGE_MS = 12 * 60 * 60 * 1000; // để quá nửa ngày thì bỏ, tránh thêm nhầm mã cũ

/** Chỉ nhận mã có ≥6 chữ số (mã hàng hóa); QR/link/chữ thì bỏ vì bảng date phân biệt theo 6 số cuối. */
export function shelfCodesFrom(items) {
  const ok = [];
  let skipped = 0;
  items.forEach(i => {
    const digits = String(i.code || '').replace(/\D/g, '');
    if (digits.length >= 6 && digits === String(i.code).trim()) ok.push({ code: digits, count: Math.max(1, Number(i.count) || 1) });
    else skipped += 1;
  });
  return { codes: ok, skipped };
}

export function setPendingShelfCodes(codes, storage = globalThis.sessionStorage, now = Date.now()) {
  try { storage?.setItem(PENDING_KEY, JSON.stringify({ codes, at: now })); return true; } catch { return false; }
}

export function getPendingShelfCodes(storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    const data = JSON.parse(storage?.getItem(PENDING_KEY) || 'null');
    if (!data || !Array.isArray(data.codes) || !data.codes.length) return [];
    if (now - (data.at || 0) > MAX_AGE_MS) { storage.removeItem(PENDING_KEY); return []; }
    return data.codes.filter(c => typeof c?.code === 'string' && /^\d{6,}$/.test(c.code));
  } catch {
    return [];
  }
}

export function clearPendingShelfCodes(storage = globalThis.sessionStorage) {
  try { storage?.removeItem(PENDING_KEY); } catch { /* bỏ qua */ }
}

/**
 * Thêm các mã vào bảng date đang mở. Số lần quét = số lượng; hạn dùng để trống cho người dùng nhập.
 * Tên: lấy theo mã đã có (trong bảng / các kệ của CH, khớp 6 số cuối), không có thì "SP 123456".
 * Mã đã có dòng chưa nhập hạn → cộng số lượng vào dòng đó.
 */
export function addCodesToRows(rows, codes, catalog = []) {
  let next = rows;
  codes.forEach(({ code, count }) => {
    const known = findByCode([...next.map(r => ({ key: codeKey(r.sku), sku: r.sku, name: r.productName })), ...catalog].filter(c => c.key), code);
    const productName = known?.name || `SP ${codeKey(code)}`;
    next = addOrMerge(next, { ...emptyShelfItemRow(), productName, sku: code, qty: String(count || 1), expiryDate: '' }).rows;
  });
  return next;
}
