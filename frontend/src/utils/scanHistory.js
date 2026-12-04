// Lịch sử quét mã vạch LƯU TRÊN MÁY (localStorage), kiểu app Scanner (03/12/2026).
// Trang chỉ dùng 1 danh sách ("Lịch sử quét"), mỗi mã 1 dòng, quét lại cùng mã → cộng số lần. Chỉ lưu mã vạch + ghi chú người dùng gõ, không gửi lên máy chủ.

export const SCAN_STORAGE_KEY = 'scan-history-v1';
export const MAX_ITEMS_PER_LIST = 2000;

const pad = n => String(n).padStart(2, '0');
export const fullTime = ts => { const d = new Date(ts); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const emptyHistory = () => ({ lists: [], activeId: null });

export function createList(history, name, now = Date.now()) {
  const list = { id: newId(), name: String(name || 'Danh sách').trim().slice(0, 60) || 'Danh sách', createdAt: now, items: [] };
  return { history: { lists: [list, ...history.lists], activeId: list.id }, list };
}

export const activeList = history => history.lists.find(l => l.id === history.activeId) || history.lists[0] || null;

const mapList = (history, listId, fn) => ({ ...history, lists: history.lists.map(l => (l.id === listId ? fn(l) : l)) });

/**
 * Thêm 1 lần quét vào danh sách. Mã đã có → cộng số lần, đưa lên đầu.
 * Trả { history, item, repeat } (repeat = true nếu mã đã có trước đó).
 */
export function addScan(history, listId, { code, format = '' }, now = Date.now()) {
  const clean = String(code || '').trim();
  if (!clean) return { history, item: null, repeat: false };
  let result = null;
  let repeat = false;
  const next = mapList(history, listId, list => {
    const old = list.items.find(i => i.code === clean);
    if (old) {
      repeat = true;
      result = { ...old, count: old.count + 1, lastAt: now };
      return { ...list, items: [result, ...list.items.filter(i => i.id !== old.id)] };
    }
    result = { id: newId(), code: clean, format, count: 1, note: '', firstAt: now, lastAt: now };
    return { ...list, items: [result, ...list.items].slice(0, MAX_ITEMS_PER_LIST) };
  });
  return { history: next, item: result, repeat };
}

export const updateItem = (history, listId, itemId, patch) =>
  mapList(history, listId, l => ({ ...l, items: l.items.map(i => (i.id === itemId ? { ...i, ...patch } : i)) }));

export const removeItem = (history, listId, itemId) =>
  mapList(history, listId, l => ({ ...l, items: l.items.filter(i => i.id !== itemId) }));

export function filterItems(items, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter(i => i.code.toLowerCase().includes(q) || (i.note || '').toLowerCase().includes(q));
}

/** Đọc lịch sử từ máy; dữ liệu hỏng → bắt đầu lại trống (không làm sập trang). */
export function loadHistory(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SCAN_STORAGE_KEY);
    if (!raw) return emptyHistory();
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.lists)) return emptyHistory();
    const lists = data.lists
      .filter(l => l && typeof l.id === 'string' && Array.isArray(l.items))
      .map(l => ({ ...l, items: l.items.filter(i => i && typeof i.code === 'string').map(i => ({ note: '', format: '', count: 1, ...i })) }));
    return { lists, activeId: lists.some(l => l.id === data.activeId) ? data.activeId : lists[0]?.id || null };
  } catch {
    return emptyHistory();
  }
}

/** Ghi lịch sử; máy hết chỗ → trả false để báo người dùng xuất file. */
export function saveHistory(history, storage = globalThis.localStorage) {
  try { storage?.setItem(SCAN_STORAGE_KEY, JSON.stringify(history)); return true; } catch { return false; }
}

// ── Hành động trên 1 mã ──
/** Link tìm trên mạng (Google, ảnh, Shopee); mã QR là link http thì có thêm nút mở thẳng. */
export function searchLinks(code) {
  const c = String(code || '').trim();
  const q = encodeURIComponent(c);
  return {
    google: `https://www.google.com/search?q=${q}`,
    images: `https://www.google.com/search?tbm=isch&q=${q}`,
    shopee: `https://shopee.vn/search?keyword=${q}`,
    url: /^https?:\/\/\S+$/i.test(c) ? c : null,
  };
}

/** Văn bản để copy / chia sẻ cả danh sách: mỗi dòng "mã ×số lần · ghi chú". */
export function listToText(list) {
  const lines = list.items.map(i => `${i.code}${i.count > 1 ? ` x${i.count}` : ''}${i.note ? ` · ${i.note}` : ''}`);
  return `${list.name} (${list.items.length} mã)\n${lines.join('\n')}`;
}

// ── Xuất CSV đúng định dạng file lịch sử của app iOS "Barcode Scanners" (mẫu người dùng gửi 03/12/2026):
// "BarcodeScanners History","6/10/26, 11:19"   ← giờ xuất, ngày/tháng/năm 2 số
// ""
// "Symbology","Code","Timestamp","Date"
// "UPC-EAN-EAN 13","4711931037008","1791260354.473268","6/10/26, 11:19"   ← mới nhất trước, Timestamp = giây Unix
// ""
// "<tên app>"   ← dòng cuối, không xuống dòng
// Mọi ô trong ngoặc kép, xuống dòng LF. Mỗi mã 1 dòng (giờ quét gần nhất); không có cột ghi chú/số lần.
const SYMBOLOGY = {
  ean_13: 'UPC-EAN-EAN 13', ean_8: 'UPC-EAN-EAN 8', upc_a: 'UPC-EAN-UPC A', upc_e: 'UPC-EAN-UPC E',
  qr_code: 'QR', code_128: 'Code 128', code_39: 'Code 39', itf: 'Interleaved 2 of 5', data_matrix: 'Data Matrix',
};
export function symbologyOf(item) {
  if (SYMBOLOGY[item.format]) return SYMBOLOGY[item.format];
  const c = String(item.code || '');
  if (/^\d{13}$/.test(c)) return SYMBOLOGY.ean_13;
  if (/^\d{12}$/.test(c)) return SYMBOLOGY.upc_a;
  if (/^\d{8}$/.test(c)) return SYMBOLOGY.ean_8;
  return /^https?:\/\//i.test(c) ? 'QR' : '';
}
const scannerDate = ts => { const d = new Date(ts); return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function listToScannerCsv(list, { now = Date.now(), footer = 'Lich Ca' } = {}) {
  const rows = [...list.items].sort((a, b) => b.lastAt - a.lastAt)
    .map(i => [symbologyOf(i), i.code, (i.lastAt / 1000).toFixed(6), scannerDate(i.lastAt)].map(q).join(','));
  return [
    [q('BarcodeScanners History'), q(scannerDate(now))].join(','),
    q(''),
    ['Symbology', 'Code', 'Timestamp', 'Date'].map(q).join(','),
    ...rows,
    q(''),
    q(footer),
  ].join('\n');
}

/** Tên file như app gốc: BarcodeScannersHistory_<số>.csv */
export const scannerCsvName = (now = Date.now()) => `BarcodeScannersHistory_${Math.floor(now / 1000)}.csv`;

