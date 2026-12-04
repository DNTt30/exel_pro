// Thu nhỏ ảnh minh chứng trước khi gửi (03/12/2026): ảnh điện thoại 3–5MB lưu thẳng dạng data URL
// làm danh sách Bù công tải chậm. Thu về cạnh dài tối đa 1600px, JPEG chất lượng 0.8 (thường < 400KB), vẫn đọc rõ chữ.

const readAsDataUrl = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error || new Error('Không đọc được ảnh'));
  reader.readAsDataURL(file);
});

const loadImage = src => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Không mở được ảnh'));
  img.src = src;
});

export function fitSize(width, height, maxSide = 1600) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Trả data URL JPEG đã thu nhỏ. Không thu được (định dạng lạ, trình duyệt cũ) thì trả ảnh gốc. */
export async function compressImage(file, { maxSide = 1600, quality = 0.8 } = {}) {
  const original = await readAsDataUrl(file);
  try {
    const img = await loadImage(original);
    const { width, height } = fitSize(img.naturalWidth || img.width, img.naturalHeight || img.height, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const out = canvas.toDataURL('image/jpeg', quality);
    return out.length < original.length ? out : original;
  } catch {
    return original;
  }
}
