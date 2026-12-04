import { describe, expect, it } from 'vitest';
import { addListToRows, missingExpiryCount, parseCheckList } from '../utils/checkList';

describe('danh sách SP SM giao kiểm', () => {
  it('dán từ Excel/Zalo: có hoặc không có tiêu đề, tên và SL tùy chọn, gộp mã trùng', () => {
    const r = parseCheckList('Mã\tTên\tSL\n8934673222228\tBánh Kinh Đô\t2\n8934673123456\n8934673222228\t\t3\n031146215690, Kẹo Mỹ');
    expect(r.items).toEqual([
      { sku: '8934673222228', productName: 'Bánh Kinh Đô', qty: '5' },
      { sku: '8934673123456', productName: '', qty: '' },
      { sku: '031146215690', productName: 'Kẹo Mỹ', qty: '' },
    ]);
    expect(r.errors).toEqual([]);
  });

  it('đọc file CSV của app Barcode Scanners (chỉ lấy cột Code, bỏ QR)', () => {
    const csv = '"BarcodeScanners History","6/10/26, 11:19"\n""\n"Symbology","Code","Timestamp","Date"\n"UPC-EAN-EAN 13","4711931037008","1791260354.473268","6/10/26, 11:19"\n"QR","https://x.vn/a,b","1791259675.909330","6/10/26, 11:07"\n"UPC-EAN-UPC A","031146215690","1791259750.341751","6/10/26, 11:09"\n""\n"Cognex Corporation"';
    expect(parseCheckList(csv).items.map(i => i.sku)).toEqual(['4711931037008', '031146215690']);
  });

  it('báo dòng thiếu mã, giới hạn 500 SP', () => {
    expect(parseCheckList('8934673222228\nchỉ có chữ 12').errors).toHaveLength(0); // "chỉ có chữ" là tên, 12 là SL → hợp lệ
    expect(parseCheckList('8934673222228\n12').errors[0]).toMatch('thiếu mã');
    const many = Array.from({ length: 520 }, (_, i) => String(893000000000 + i)).join('\n');
    const big = parseCheckList(many);
    expect(big.items).toHaveLength(500);
    expect(big.total).toBe(520);
    expect(big.errors[0]).toMatch('Chỉ lấy 500');
  });

  it('thêm vào bảng: tên theo danh sách / theo mã đã có / "SP …", hạn để trống, đếm dòng chưa nhập hạn', () => {
    const catalog = [{ key: '123456', sku: '8934673123456', name: 'Sữa chua Vinamilk' }];
    const rows = addListToRows([], [
      { sku: '8934673222228', productName: 'Bánh Kinh Đô', qty: '2' },
      { sku: '8934673123456', productName: '', qty: '' },
      { sku: '8930000999995', productName: '', qty: '' },
    ], catalog);
    expect(rows.map(r => [r.productName, r.qty, r.expiryDate])).toEqual([
      ['Bánh Kinh Đô', '2', ''], ['Sữa chua Vinamilk', '', ''], ['SP 999995', '', ''],
    ]);
    expect(missingExpiryCount([...rows, { productName: 'X', expiryDate: '2026-12-20' }, { productName: '', expiryDate: '' }])).toBe(3);
  });

  it('dòng copy từ Excel của app Barcode Scanners: lấy cột mã, bỏ QR, báo mã bị Excel đổi dạng E+12', () => {
    // Dữ liệu thật người dùng dán (04/12/2026): Excel đã đổi mã 13 số thành 4.71193E+12 → mất số.
    const t = 'UPC-EAN-EAN 13\t4.71193E+12\t1791260354.473268\t6/10/26, 11:19\nUPC-EAN-UPC A\t031146215690\t1791259750.341751\t6/10/26, 11:09\nQR\thttps://oishi.com.vn\t1791259675.909330\t6/10/26, 11:07\nQR\t(90)MD241188005300212\t1791259418.917129\t6/10/26, 11:03\nUPC-EAN-EAN 13\t8.9348E+12\t1791259372.392136\t6/10/26, 11:02\nUPC-EAN-EAN 13\t8934673222228\t1791259372.1\t6/10/26, 11:02';
    const r = parseCheckList(t);
    expect(r.items.map(i => i.sku)).toEqual(['031146215690', '8934673222228']);
    expect(r.items.every(i => i.productName === '')).toBe(true);
    expect(r.errors[0]).toMatch(/^2 dòng có mã bị Excel đổi thành dạng 8\.9348E\+12/);
    expect(r.errors[1]).toBe('Bỏ 2 mã không phải mã hàng (QR, link…).');
  });

  it('dán thường có mã dạng E+12: báo lỗi, không nhận thành tên SP', () => {
    const r = parseCheckList('8.9348E+12\t5\n8934673222228\t2');
    expect(r.items).toEqual([{ sku: '8934673222228', productName: '', qty: '2' }]);
    expect(r.errors[0]).toMatch(/^1 dòng có mã bị Excel/);
  });
});
