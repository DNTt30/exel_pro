import { describe, expect, it } from 'vitest';
import { acceptAnyScan } from '../utils/barcodeScan';
import {
  activeList, addScan, createList, emptyHistory, filterItems, listToScannerCsv, listToText, loadHistory, scannerCsvName, symbologyOf,
  removeItem, saveHistory, searchLinks, updateItem, SCAN_STORAGE_KEY,
} from '../utils/scanHistory';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

describe('lịch sử quét lưu trên máy', () => {
  it('tạo danh sách, quét lại cùng mã thì cộng số lần và đưa lên đầu', () => {
    let { history, list } = createList(emptyHistory(), 'Hàng mới 03/12', 1);
    expect(activeList(history).id).toBe(list.id);
    history = addScan(history, list.id, { code: '8934673222228', format: 'ean_13' }, 10).history;
    history = addScan(history, list.id, { code: '8934673333337', format: 'ean_13' }, 20).history;
    const res = addScan(history, list.id, { code: '8934673222228', format: 'ean_13' }, 30);
    expect(res.repeat).toBe(true);
    expect(res.item.count).toBe(2);
    const items = activeList(res.history).items;
    expect(items.map(i => i.code)).toEqual(['8934673222228', '8934673333337']);
    expect(items[0].firstAt).toBe(10);
    expect(items[0].lastAt).toBe(30);
    expect(addScan(res.history, list.id, { code: '   ' }).item).toBeNull();
  });

  it('ghi chú, sửa số lần, xóa mã', () => {
    let { history, list } = createList(emptyHistory(), 'A');
    const r = addScan(history, list.id, { code: '123456789' });
    history = updateItem(r.history, list.id, r.item.id, { note: 'giá mới 15.000', count: 5 });
    expect(activeList(history).items[0]).toMatchObject({ note: 'giá mới 15.000', count: 5 });
    expect(filterItems(activeList(history).items, '15.000')).toHaveLength(1);
    expect(filterItems(activeList(history).items, 'xyz')).toHaveLength(0);
    expect(removeItem(history, list.id, r.item.id).lists[0].items).toHaveLength(0);
  });

  it('lưu rồi đọc lại; dữ liệu hỏng thì bắt đầu trống', () => {
    const store = memory();
    let { history, list } = createList(emptyHistory(), 'Kiểm kho');
    history = addScan(history, list.id, { code: 'https://gs25.com.vn', format: 'qr_code' }).history;
    expect(saveHistory(history, store)).toBe(true);
    expect(loadHistory(store)).toEqual(history);
    store.setItem(SCAN_STORAGE_KEY, '{hỏng');
    expect(loadHistory(store)).toEqual(emptyHistory());
    expect(saveHistory(history, { setItem: () => { throw new Error('QuotaExceeded'); } })).toBe(false);
  });

  it('copy / chia sẻ', () => {
    let { history, list } = createList(emptyHistory(), 'Lịch sử quét', 0);
    history = addScan(history, list.id, { code: '8934673222228', format: 'ean_13' }, 0).history;
    history = addScan(history, list.id, { code: '8934673222228', format: 'ean_13' }, 0).history;
    const cur = activeList(history);
    history = updateItem(history, list.id, cur.items[0].id, { note: 'giá "mới", 15k' });
    const l = activeList(history);
    expect(listToText(l)).toBe('Lịch sử quét (1 mã)\n8934673222228 x2 · giá "mới", 15k');
  });

  it('xuất CSV đúng định dạng app Barcode Scanners', () => {
    const t = (y, mo, d, h, mi, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();
    const list = { name: 'Lịch sử quét', items: [
      { code: '031146215690', format: 'upc_a', lastAt: t(2026, 10, 6, 11, 9, 10) + 341 },
      { code: '4711931037008', format: 'ean_13', lastAt: t(2026, 10, 6, 11, 19, 14) + 473 },
      { code: 'https://x.vn/"a"', format: 'qr_code', lastAt: t(2026, 10, 6, 11, 7) },
      { code: '8934673222228', format: 'manual', lastAt: t(2026, 10, 6, 11, 2) },
    ] };
    const csv = listToScannerCsv(list, { now: t(2026, 10, 6, 11, 19) });
    const lines = csv.split('\n');
    expect(lines[0]).toBe('"BarcodeScanners History","6/10/26, 11:19"');
    expect(lines[1]).toBe('""');
    expect(lines[2]).toBe('"Symbology","Code","Timestamp","Date"');
    // mới nhất trước; Timestamp = giây Unix, 6 số lẻ
    expect(lines[3]).toBe(`"UPC-EAN-EAN 13","4711931037008","${(list.items[1].lastAt / 1000).toFixed(6)}","6/10/26, 11:19"`);
    expect(lines[4]).toMatch(/^"UPC-EAN-UPC A","031146215690","\d+\.\d{6}","6\/10\/26, 11:09"$/);
    expect(lines[5].startsWith('"QR","https://x.vn/""a""",')).toBe(true); // dấu " nhân đôi
    expect(lines[6].startsWith('"UPC-EAN-EAN 13","8934673222228",')).toBe(true); // gõ tay 13 số → EAN 13
    expect(lines.slice(-2)).toEqual(['""', '"Lich Ca"']);
    expect(csv.endsWith('\n')).toBe(false);
    expect(symbologyOf({ code: 'ABC' })).toBe('');
    expect(scannerCsvName(1791260354473)).toBe('BarcodeScannersHistory_1791260354.csv');
  });

  it('link tìm trên mạng', () => {
    expect(searchLinks('8934673222228').google).toBe('https://www.google.com/search?q=8934673222228');
    expect(searchLinks('8934673222228').url).toBeNull();
    expect(searchLinks('https://gs25.com.vn/a b').url).toBeNull();
    expect(searchLinks('https://gs25.com.vn/ab').url).toBe('https://gs25.com.vn/ab');
    expect(searchLinks('javascript:alert(1)').url).toBeNull();
  });

  it('nhận QR có chữ, vẫn chặn mã EAN đọc nhầm', () => {
    expect(acceptAnyScan(' https://x.vn ', 'qr_code')).toBe('https://x.vn');
    expect(acceptAnyScan('ABC-123', 'code_128')).toBe('ABC-123');
    expect(acceptAnyScan('8934673222228', 'ean_13')).toBe('8934673222228');
    expect(acceptAnyScan('8934673222229', 'ean_13')).toBeNull();
    expect(acceptAnyScan('8934673222229')).toBeNull(); // gõ tay toàn số → kiểm tra
    expect(acceptAnyScan('')).toBeNull();
  });
});
