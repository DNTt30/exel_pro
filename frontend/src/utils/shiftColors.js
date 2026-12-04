import { SHIFTS } from '../data/initialData';

// Màu ca DÙNG CHUNG cho SM và nhân viên (04/12/2026: người dùng báo bên NV "không có màu ca").
// Ca chuẩn lấy theo SHIFTS; ca tự nhập (vd 6-16) đoán theo giờ bắt đầu: sáng xanh lá, chiều xanh dương, đêm đỏ.
export function shiftColors(code) {
  if (!code || code === 'off') return null;
  const info = SHIFTS[code];
  if (info) return { bg: info.bg, text: info.text };
  const m = String(code).match(/^(\d+)/);
  const startH = m ? parseInt(m[1], 10) : 12;
  if (startH >= 5 && startH < 12) return { bg: '#047857', text: '#ffffff' };
  if (startH >= 12 && startH < 18) return { bg: '#2563eb', text: '#ffffff' };
  return { bg: '#be123c', text: '#ffffff' };
}
