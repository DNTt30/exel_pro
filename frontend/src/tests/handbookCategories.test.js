import { describe, it, expect } from 'vitest';
import { HANDBOOK_CATEGORIES, handbookCategoryGroup, handbookCategoryLabel, handbookDraftSchema } from '../utils/handbookKnowledge';

describe('loại tài liệu Sổ tay (gọn 4 loại)', () => {
  it('chỉ còn 4 loại, mỗi loại có ví dụ', () => {
    expect(HANDBOOK_CATEGORIES.map(c => c.value)).toEqual(['ops', 'recipe', 'quality', 'labor']);
    HANDBOOK_CATEGORIES.forEach(c => expect(c.hint).toBeTruthy());
  });
  it('tài liệu cũ "Quy định chung" hiển thị chung nhóm Nội quy nhân viên', () => {
    expect(handbookCategoryGroup('general')).toBe('labor');
    expect(handbookCategoryLabel('general')).toBe('Nội quy nhân viên');
    expect(handbookCategoryGroup('ops')).toBe('ops');
  });
  it('vẫn chấp nhận giá trị general cũ khi sửa tài liệu', () => {
    const ok = handbookDraftSchema.safeParse({ title: 'Nội quy', content: 'Đi làm đúng giờ.', category: 'general', store_id: null });
    expect(ok.success).toBe(true);
  });
});
