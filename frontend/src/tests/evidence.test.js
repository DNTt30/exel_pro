import { describe, it, expect } from 'vitest';
import { evidenceKind } from '../components/ui/EvidenceLink';
import { fitSize } from '../utils/compressImage';

describe('ảnh minh chứng Bù công', () => {
  it('nhận ảnh data:image và link http(s); chặn link lạ', () => {
    expect(evidenceKind('data:image/jpeg;base64,AAAA')).toBe('image');
    expect(evidenceKind('https://x.com/a.png')).toBe('image');
    expect(evidenceKind('https://drive.google.com/file/d/1')).toBe('link');
    expect(evidenceKind('javascript:alert(1)')).toBeNull();
    expect(evidenceKind('data:text/html;base64,AAAA')).toBeNull();
    expect(evidenceKind('')).toBeNull();
  });
  it('thu nhỏ giữ tỷ lệ, không phóng to ảnh nhỏ', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
