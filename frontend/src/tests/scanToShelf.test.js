import { describe, expect, it } from 'vitest';
import { addCodesToRows, clearPendingShelfCodes, getPendingShelfCodes, PENDING_KEY, setPendingShelfCodes, shelfCodesFrom } from '../utils/scanToShelf';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

describe('Quét mã vạch → bảng date', () => {
  it('chỉ lấy mã hàng hóa (≥6 chữ số), bỏ QR/link/chữ', () => {
    const r = shelfCodesFrom([
      { code: '8934673222228', count: 3 }, { code: 'https://x.vn', count: 1 }, { code: 'ABC-001', count: 1 }, { code: '12345', count: 1 }, { code: '031146215690' },
    ]);
    expect(r.codes).toEqual([{ code: '8934673222228', count: 3 }, { code: '031146215690', count: 1 }]);
    expect(r.skipped).toBe(3);
  });

  it('lưu tạm trong phiên, đọc lại, quá 12 giờ thì bỏ', () => {
    const s = memory();
    setPendingShelfCodes([{ code: '8934673222228', count: 2 }], s, 1000);
    expect(getPendingShelfCodes(s, 2000)).toEqual([{ code: '8934673222228', count: 2 }]);
    expect(getPendingShelfCodes(s, 1000 + 13 * 3600 * 1000)).toEqual([]);
    expect(s.getItem(PENDING_KEY)).toBeNull();
    setPendingShelfCodes([{ code: '8934673222228', count: 2 }], s, 1000);
    clearPendingShelfCodes(s);
    expect(getPendingShelfCodes(s, 2000)).toEqual([]);
    s.setItem(PENDING_KEY, '{hỏng');
    expect(getPendingShelfCodes(s)).toEqual([]);
  });

  it('thêm vào bảng: số lần quét = SL, tên theo mã đã có, mã chưa nhập hạn thì cộng SL', () => {
    const rows = [
      { key: 'a', productName: 'Sữa chua Vinamilk', sku: '8934673123456', qty: '4', expiryDate: '2026-12-20' },
      { key: 'b', productName: '', sku: '', qty: '', expiryDate: '' }, // dòng trống bị bỏ
    ];
    const catalog = [{ key: '222228', sku: '8934673222228', name: 'Bánh Kinh Đô' }];
    const next = addCodesToRows(rows, [
      { code: '8934673123456', count: 2 }, // mã có trong bảng (hạn khác) → dòng mới cạnh dòng cũ, hạn trống
      { code: '8934673222228', count: 3 }, // tên lấy theo danh mục CH
      { code: '8930000999999', count: 1 }, // mã mới → "SP 999999"
      { code: '8930000999999', count: 1 }, // trùng mã, cùng hạn trống → cộng SL
    ], catalog);
    expect(next.map(r => [r.productName, r.sku, r.qty, r.expiryDate])).toEqual([
      ['Sữa chua Vinamilk', '8934673123456', '4', '2026-12-20'],
      ['Sữa chua Vinamilk', '8934673123456', '2', ''],
      ['Bánh Kinh Đô', '8934673222228', '3', ''],
      ['SP 999999', '8930000999999', '2', ''],
    ]);
  });
});
