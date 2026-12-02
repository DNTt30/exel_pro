// Giao nhanh nhiều kệ (02/12/2026): SM nhập/chọn toàn bộ kệ, chọn NV, chia ngẫu nhiên hoặc vòng quay.
// Luôn chia đều: không ai nhận nhiều hơn người khác quá 1 kệ.

/** Tách danh sách kệ: mỗi dòng (hoặc dấu phẩy/chấm phẩy) một kệ, bỏ trùng (không phân biệt hoa thường). */
export function parseShelfNames(text) {
  const seen = new Set();
  return String(text || '').split(/[\n,;]+/).map(s => s.trim().replace(/\s+/g, ' ')).filter(name => {
    const key = name.toLowerCase();
    if (!name || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function shuffle(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Chọn ngẫu nhiên 1 NV trong số người đang nhận ít kệ nhất (để vòng quay vẫn chia đều). */
export function pickBalanced(empIds, counts = {}, rng = Math.random) {
  if (!empIds.length) return null;
  const min = Math.min(...empIds.map(id => counts[id] || 0));
  const pool = empIds.filter(id => (counts[id] || 0) === min);
  return pool[Math.floor(rng() * pool.length)];
}

/** Chia ngẫu nhiên đều: trả [{ name, empId }] theo thứ tự kệ ban đầu. */
export function randomAssign(shelfNames, empIds, rng = Math.random) {
  if (!empIds.length) return shelfNames.map(name => ({ name, empId: null }));
  const counts = {};
  const byName = {};
  shuffle(shelfNames, rng).forEach(name => {
    const id = pickBalanced(empIds, counts, rng);
    counts[id] = (counts[id] || 0) + 1;
    byName[name] = id;
  });
  return shelfNames.map(name => ({ name, empId: byName[name] }));
}
