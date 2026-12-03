import { describe, it, expect } from 'vitest';
import { parseQuickDate, parsePastedItems, productCatalog, appendRows, addDaysIso, codeKey, findByCode, addOrMerge, checkDuplicates, mergeDuplicateRows } from '../utils/quickShelfEntry';

const today = new Date(2026, 11, 3); // 03/12/2026

describe('nhập nhanh bảng date', () => {
  it('đọc HSD gõ tắt', () => {
    expect(parseQuickDate('15/12', today)).toBe('2026-12-15');
    expect(parseQuickDate('1512', today)).toBe('2026-12-15');
    expect(parseQuickDate('15-12-27', today)).toBe('2027-12-15');
    expect(parseQuickDate('15.12.2026', today)).toBe('2026-12-15');
    expect(parseQuickDate('05012027', today)).toBe('2027-01-05');
    expect(parseQuickDate('2026-12-20', today)).toBe('2026-12-20');
    expect(parseQuickDate('5/1', today)).toBe('2027-01-05'); // tháng 1 đã qua lâu → năm sau
    expect(parseQuickDate('1/12', today)).toBe('2026-12-01'); // vừa qua vài ngày → vẫn năm nay
    expect(parseQuickDate('31/2', today)).toBeNull();
    expect(parseQuickDate('abc', today)).toBeNull();
    expect(addDaysIso(1, today)).toBe('2026-12-04');
  });

  it('mã SP phân biệt bằng 6 số cuối', () => {
    expect(codeKey('8934673123456')).toBe('123456');
    expect(codeKey('SP-123456')).toBe('123456');
    const cat = productCatalog([{ productName: 'Sữa chua', sku: '8934673123456' }, { productName: 'Sữa chua mới', sku: '123456' }, { productName: 'Không mã' }]);
    expect(cat).toEqual([{ key: '123456', sku: '123456', name: 'Sữa chua mới' }]);
    expect(findByCode(cat, '8930000123456')?.name).toBe('Sữa chua mới');
    expect(findByCode(cat, '12345')).toBeNull();
  });

  it('1 mã nhiều date: mỗi hạn 1 dòng, trùng mã + hạn thì cộng SL', () => {
    const base = [
      { productName: 'A', sku: '111222', qty: '3', expiryDate: '2026-12-15' },
      { productName: 'B', sku: '333444', qty: '1', expiryDate: '2026-12-15' },
    ];
    const r1 = addOrMerge(base, { productName: 'A', sku: '999111222', qty: '2', expiryDate: '2026-12-15' });
    expect(r1.merged).toBe('qty');
    expect(r1.rows[0].qty).toBe('5');
    const r2 = addOrMerge(r1.rows, { productName: 'A', sku: '111222', qty: '1', expiryDate: '2026-12-20' });
    expect(r2.merged).toBe('newDate');
    expect(r2.dates).toBe(2);
    expect(r2.rows.map(r => `${r.productName}${r.expiryDate.slice(8)}:${r.qty}`)).toEqual(['A15:5', 'A20:1', 'B15:1']);
    const r3 = addOrMerge(r2.rows, { productName: 'A', sku: '111222', qty: '4', expiryDate: '2026-12-25' });
    expect(r3.dates).toBe(3);
    expect(r3.rows.map(r => r.expiryDate.slice(8))).toEqual(['15', '20', '25', '15']);
  });

  it('kiểm tra trùng mã trong bảng và gộp', () => {
    const rows = [
      { productName: 'Sữa', sku: '8934673111222', qty: '2', expiryDate: '2026-12-15' },
      { productName: 'Sữa', sku: '111222', qty: '3', expiryDate: '2026-12-15' },
      { productName: 'Sữa', sku: '111222', qty: '1', expiryDate: '2026-12-20' },
      { productName: 'Bánh', sku: '555666', qty: '1', expiryDate: '' },
      { productName: 'Kẹo', sku: '000555666', qty: '1', expiryDate: '2026-12-18' },
      { productName: 'SP 555666', sku: '555666', qty: '1', expiryDate: '2026-12-19' },
    ];
    const { dupRows, nameConflicts, multiDate } = checkDuplicates(rows);
    expect([...dupRows]).toEqual([0, 1]);
    expect(multiDate.get('111222')).toBe(2);
    expect(nameConflicts).toEqual([{ key: '555666', names: ['Bánh', 'Kẹo'] }]);
    const merged = mergeDuplicateRows(rows);
    expect(merged).toHaveLength(5);
    expect(merged[0].qty).toBe('5');
  });

  it('dán nhiều dòng: mã, SL, HSD theo nhiều kiểu', () => {
    const { items, errors } = parsePastedItems('123456, 12, 15/12\n8934673654321\tBánh mì\t5\t1612\n777888 Mì 3 Miền 20 20/12\nSữa chua Vinamilk, 4, 18/12\n , 3\n', today);
    expect(items).toEqual([
      { sku: '123456', productName: '', qty: '12', expiryDate: '2026-12-15' },
      { sku: '8934673654321', productName: 'Bánh mì', qty: '5', expiryDate: '2026-12-16' },
      { sku: '777888', productName: 'Mì 3 Miền', qty: '20', expiryDate: '2026-12-20' },
      { sku: '', productName: 'Sữa chua Vinamilk', qty: '4', expiryDate: '2026-12-18' },
    ]);
    expect(errors).toHaveLength(1);
  });

  it('bỏ dòng trống khi thêm', () => {
    expect(appendRows([{ productName: '', sku: '', qty: '', expiryDate: '', expiryDate2: '' }], [{ productName: 'X' }])).toEqual([{ productName: 'X' }]);
  });
});
