import { db } from './client';
import { isAgentSandbox } from '../../lib/agentSandbox';

// Đánh giá & góp ý về app (03/12/2026). Bảng public.app_feedback (migration 20261203000000_app_feedback.sql).
const sandboxRows = [];
const missingTable = error => error?.code === '42P01' || /app_feedback/.test(error?.message || '');
const friendly = error => new Error(missingTable(error)
  ? 'Máy chủ chưa bật chức năng góp ý. Báo quản trị viên chạy cập nhật database.'
  : 'Chưa gửi được góp ý. Kiểm tra mạng rồi thử lại.', { cause: error });

export async function sendAppFeedback({ rating, tags = [], message = '', page = '', storeId = '' }) {
  const row = { rating, tags, message: String(message).trim().slice(0, 1000), page: String(page).slice(0, 200), store_id: storeId || '' };
  if (isAgentSandbox) { sandboxRows.unshift({ ...row, id: `af-${Date.now()}`, emp_id: 'sandbox', created_at: new Date().toISOString() }); return; }
  const { error } = await db().from('app_feedback').insert(row);
  if (error) throw friendly(error);
}

export async function getAppFeedback({ limit = 200 } = {}) {
  if (isAgentSandbox) return [...sandboxRows];
  const { data, error } = await db().from('app_feedback').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw friendly(error);
  return data || [];
}
