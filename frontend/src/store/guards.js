// Guards phân quyền & khóa tuần — hàm thuần nhận `state`, tách khỏi store để kiểm thử trực tiếp.
import { weekRecordKey, isWeekLocked } from '../utils/scheduleWeek';
import { isOpsManager, isBuiltinStoreManager, isAreaManagerFromEmp, getUserDepts } from '../lib/authSession';

export function userIsManager(user) {
  return isOpsManager(user);
}

/** Chặn sửa ô ca khi tuần ở trạng thái pending/approved. */
export function assertWeekEditable(state, storeId, weekDate) {
  if (!storeId || !weekDate) return;
  const rec = state.scheduleWeeks?.[weekRecordKey(storeId, weekDate)];
  if (isWeekLocked(rec?.status)) {
    throw new Error(rec.status === 'approved'
      ? 'Lịch tuần đã chốt. Bấm "Mở lại để sửa" (ghi lý do) nếu cần sửa.'
      : 'Tuần đang chờ chốt, không sửa ô ca.');
  }
}

/** Quyền ghi 1 ô ca: admin toàn quyền; SM giới hạn cửa hàng mình (trừ chính mình); NV chỉ được sửa ca của mình. */
export function assertCanEditShift(state, empId, weekDate) {
  const user = state.user;
  if (!user) throw new Error('Chưa đăng nhập');
  const emp = (state.employees || []).find(e => e.id === empId);
  const myDepts = getUserDepts(user);
  const targetDept = emp?.dept || myDepts[0] || '';
  const targetDepts = getUserDepts({ dept: targetDept });
  targetDepts.forEach(dept => assertWeekEditable(state, dept, weekDate));
  if (user.role === 'admin' || isAreaManagerFromEmp(user)) return;
  if (userIsManager(user)) {
    if (emp && emp.dept && !targetDepts.some(dept => myDepts.includes(dept)) && empId !== user.id) {
      throw new Error('Không có quyền sửa lịch cửa hàng khác');
    }
    return;
  }
  if (empId !== user.id) {
    throw new Error('Bạn chỉ được đăng ký ca của mình');
  }
}

/** Chỉ admin/SM mới được quản lý nhân sự. */
export function assertCanManageStaff(state) {
  const user = state.user;
  if (!user) throw new Error('Chưa đăng nhập');
  if (user.role === 'admin' || userIsManager(user)) return;
  throw new Error('Không có quyền quản lý nhân sự');
}

/**
 * Chỉ Admin (tài khoản `admin` / isBuiltinStoreManager) mới được tạo/xóa cửa hàng.
 * SM cửa hàng chỉ được cập nhật thông tin CH của mình (updateStore), không được tạo/xóa.
 */
export function assertCanManageStore(state) {
  const user = state.user;
  if (!user) throw new Error('Chưa đăng nhập');
  if (isBuiltinStoreManager(user)) return;
  throw new Error('Chỉ Admin mới được thêm hoặc xóa cửa hàng');
}

/**
 * SM chỉ được thao tác trên NV thuộc cửa hàng của mình.
 * Admin không bị giới hạn.
 * @param {string} empDept - dept của nhân viên cần kiểm tra
 */
export function assertCanManageEmpInDept(state, empDept) {
  assertCanManageStaff(state);
  const user = state.user;
  if (!user) throw new Error('Chưa đăng nhập');
  if (user.role === 'admin' || isBuiltinStoreManager(user) || isAreaManagerFromEmp(user)) return;
  const myDepts = getUserDepts(user);
  if (empDept && !getUserDepts({ dept: empDept }).some(dept => myDepts.includes(dept))) {
    throw new Error('Nhân viên không thuộc cửa hàng quản lý');
  }
}

/**
 * SEC-08: Chỉ Admin hoặc SM (thuộc cửa hàng) mới được duyệt/từ chối khiếu nại công (feedbacks).
 * Nhân viên thường tuyệt đối không được tự duyệt công cho mình.
 */
export function assertCanResolveFeedback(state, feedbackDept) {
  assertCanManageStaff(state);
  const user = state.user;
  if (!user) throw new Error('Chưa đăng nhập');
  if (user.role === 'admin' || isBuiltinStoreManager(user) || isAreaManagerFromEmp(user)) return;
  const myDepts = getUserDepts(user);
  if (feedbackDept && myDepts.length > 0 && !myDepts.includes(feedbackDept)) {
    throw new Error('Không có quyền duyệt phản hồi của cửa hàng khác');
  }
}

/**
 * SEC-08: Phân quyền duyệt đổi ca (shift_swaps).
 * - Trạng thái 'approved' / 'rejected': Chỉ Admin hoặc SM quản lý cửa hàng đó mới được duyệt.
 * - Trạng thái 'pending_manager': Người được đề nghị đổi (toEmpId) xác nhận đồng ý, hoặc Quản lý.
 */
export function assertCanRespondShiftSwap(state, swap, newStatus) {
  const user = state.user;
  if (!user) throw new Error('Chưa đăng nhập');
  if (user.role === 'admin' || isBuiltinStoreManager(user) || isAreaManagerFromEmp(user)) return;

  if (newStatus === 'approved' || newStatus === 'rejected') {
    if (newStatus === 'rejected' && swap?.status === 'pending_partner' && swap.toEmpId === user.id) return;
    assertCanManageStaff(state);
    const myDepts = getUserDepts(user);
    if (swap?.store && myDepts.length > 0 && !myDepts.includes(swap.store)) {
      throw new Error('Không có quyền duyệt đổi ca của cửa hàng khác');
    }
  } else if (newStatus === 'pending_manager') {
    if (swap?.toEmpId && user.id !== swap.toEmpId && !userIsManager(user)) {
      throw new Error('Chỉ nhân viên được đề nghị đổi ca mới có quyền xác nhận');
    }
  } else if (newStatus === 'cancelled') {
    if (swap?.fromEmpId && user.id !== swap.fromEmpId && !userIsManager(user)) {
      throw new Error('Chỉ người tạo yêu cầu hoặc Quản lý mới có quyền hủy đơn đổi ca');
    }
  }
}
