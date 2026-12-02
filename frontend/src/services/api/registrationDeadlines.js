import { db } from './client';
import { isAgentSandbox } from '../../lib/agentSandbox';

function deadlineError(error) {
  if (error?.code === '42501') return new Error('Bạn không có quyền chỉnh hạn đăng ký cửa hàng này.');
  if (error?.message?.includes('DEADLINE_CONFLICT')) return new Error('Hạn đăng ký đã được người khác thay đổi. Tải lại trước khi lưu.');
  if (error?.message?.includes('INVALID_DEADLINE')) return new Error('Cấu hình hạn không hợp lệ. Gia hạn theo ngày cụ thể chỉ áp dụng cho một tuần.');
  return new Error('Chưa đồng bộ được hạn đăng ký. Kiểm tra kết nối và cập nhật database.', { cause: error });
}
export async function getRegistrationDeadline(storeId, weekDate) {
  // Bản thử (chỉ dev, mode agent-sandbox): không có máy chủ → hạn đăng ký luôn mở.
  if (isAgentSandbox) return { config: { enabled: false }, serverNow: new Date().toISOString(), defaultRevision: 0, weekRevision: 0 };
  const { data, error } = await db().rpc('get_registration_deadline', { p_store: storeId, p_week: weekDate });
  if (error) throw deadlineError(error);
  if (!data?.config || !data.serverNow) throw new Error('Máy chủ chưa trả về hạn đăng ký hợp lệ.');
  return data;
}
export async function saveRegistrationDeadline({ storeId, weekDate, config, applyToAllWeeks = false, snapshot }) {
  if (!snapshot) throw new Error('Hãy tải cấu hình hiện tại trước khi lưu.');
  const { data, error } = await db().rpc('save_registration_deadline', {
    p_store: storeId, p_week: weekDate, p_config: config, p_all: applyToAllWeeks,
    p_default_revision: snapshot.defaultRevision, p_week_revision: snapshot.weekRevision,
  });
  if (error) throw deadlineError(error);
  return data;
}
