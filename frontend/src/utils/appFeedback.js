// Đánh giá & góp ý về app (03/12/2026).
export const APP_FEEDBACK_TAGS = ['Dễ dùng', 'Khó dùng', 'Bị lỗi', 'Chậm', 'Muốn thêm chức năng'];
export const RATING_FACES = [
  { value: 1, face: '😞', label: 'Rất tệ' },
  { value: 2, face: '🙁', label: 'Chưa tốt' },
  { value: 3, face: '😐', label: 'Tạm được' },
  { value: 4, face: '🙂', label: 'Tốt' },
  { value: 5, face: '😍', label: 'Rất tốt' },
];

/** Tóm tắt: số lượt, điểm TB (1 số lẻ), số lượt mỗi mức, đếm thẻ (nhiều → ít). */
export function summarizeAppFeedback(rows = []) {
  const valid = rows.filter(r => Number(r.rating) >= 1 && Number(r.rating) <= 5);
  const byRating = [1, 2, 3, 4, 5].map(v => valid.filter(r => Number(r.rating) === v).length);
  const total = valid.length;
  const avg = total ? Math.round((valid.reduce((s, r) => s + Number(r.rating), 0) / total) * 10) / 10 : 0;
  const tagCount = new Map();
  valid.forEach(r => (r.tags || []).forEach(t => tagCount.set(t, (tagCount.get(t) || 0) + 1)));
  const tags = [...tagCount.entries()].sort((a, b) => b[1] - a[1]);
  return { total, avg, byRating, tags };
}
