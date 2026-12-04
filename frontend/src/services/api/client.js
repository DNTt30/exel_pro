import { supabase } from '../../lib/supabase';

export function db() {
  if (!supabase) {
    throw new Error('Chưa kết nối được máy chủ dữ liệu. Vui lòng thử lại sau hoặc báo quản lý.');
  }
  return supabase;
}
