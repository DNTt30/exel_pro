import { describe, it, expect } from 'vitest';
import { summarizeAppFeedback } from '../utils/appFeedback';

describe('tóm tắt góp ý app', () => {
  it('điểm TB, số lượt mỗi mức, thẻ hay chọn', () => {
    const s = summarizeAppFeedback([
      { rating: 5, tags: ['Dễ dùng'] },
      { rating: 4, tags: ['Dễ dùng', 'Chậm'] },
      { rating: 2, tags: ['Bị lỗi'] },
      { rating: 9 },
    ]);
    expect(s.total).toBe(3);
    expect(s.avg).toBe(3.7);
    expect(s.byRating).toEqual([0, 1, 0, 1, 1]);
    expect(s.tags[0]).toEqual(['Dễ dùng', 2]);
  });
  it('không có dữ liệu', () => {
    expect(summarizeAppFeedback([])).toEqual({ total: 0, avg: 0, byRating: [0, 0, 0, 0, 0], tags: [] });
  });
});
