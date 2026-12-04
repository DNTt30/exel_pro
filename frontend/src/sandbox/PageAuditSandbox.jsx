// Môi trường thử cho agent kiểm tra UI/UX: mở MỌI trang thật (kèm AppLayout, menu thật) với dữ liệu mẫu.
// Chỉ chạy ở mode `agent-sandbox` (xem lib/agentSandbox.js); không kết nối Supabase.
// URL: /?audit=/employee/home&as=employee  (as = employee | manager | admin)
import { lazy, Suspense } from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const AppLayout = lazy(() => import('../components/layout/AppLayout'));
const Login = lazy(() => import('../pages/Login'));

export const AUDIT_PAGES = {
  '/employee/home': lazy(() => import('../pages/employee/EmployeeHome')),
  '/employee/schedule': lazy(() => import('../pages/employee/EmployeeSchedule')),
  '/employee/timesheet': lazy(() => import('../pages/employee/EmployeeTimesheet')),
  '/employee/feedback': lazy(() => import('../pages/employee/EmployeeFeedback')),
  '/employee/shelves': lazy(() => import('../pages/shared/ShelfDateBoard')),
  '/employee/handbook': lazy(() => import('../pages/shared/Handbook')),
  '/employee/profile': lazy(() => import('../pages/employee/EmployeeProfile')),
  '/employee/change-password': lazy(() => import('../pages/employee/EmployeeChangePassword')),
  '/scan': lazy(() => import('../pages/shared/ScanTool')),
  '/admin/dashboard': lazy(() => import('../pages/admin/Dashboard')),
  '/admin/schedule': lazy(() => import('../pages/admin/Schedule')),
  '/admin/timesheet': lazy(() => import('../pages/admin/Timesheet')),
  '/admin/feedback': lazy(() => import('../pages/admin/FeedbackCB')),
  '/admin/shelves': lazy(() => import('../pages/shared/ShelfDateBoard')),
  '/admin/handbook': lazy(() => import('../pages/admin/HandbookManager')),
  '/admin/employees': lazy(() => import('../pages/admin/Employees')),
  '/admin/stores': lazy(() => import('../pages/admin/Stores')),
  '/admin/logs': lazy(() => import('../pages/admin/AdminLogs')),
  '/admin/settings': lazy(() => import('../pages/admin/WorkspaceSettings')),
  '/admin/roles': lazy(() => import('../pages/admin/WorkspaceRoles')),
};

export function auditUser(as, employees) {
  const base = employees[0];
  if (as === 'admin') return { ...base, id: 'admin', name: 'Quản trị mẫu', role: 'admin', isManager: true, jobTitle: 'Admin' };
  if (as === 'manager') return { ...employees[4], role: 'SM', isManager: true, jobTitle: 'SM' };
  return { ...base, role: 'employee' };
}

const Loading = () => <p role="status" className="p-4">Đang tải màn hình thử…</p>;

export default function PageAuditSandbox({ path }) {
  if (path === '/login') return <MemoryRouter><Suspense fallback={<Loading />}><Login /></Suspense></MemoryRouter>;
  const Page = AUDIT_PAGES[path.split('?')[0]];
  if (!Page) return <p role="alert" className="p-4">Trang “{path}” chưa có trong danh sách kiểm tra (PageAuditSandbox.jsx).</p>;
  return (
    <MemoryRouter initialEntries={[path]}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<AppLayout />}>
            {Object.entries(AUDIT_PAGES).map(([p, C]) => <Route key={p} path={p.slice(1)} element={<C />} />)}
          </Route>
          <Route path="*" element={<p role="alert" className="p-4">Đã rời khỏi trang đang kiểm tra.</p>} />
        </Routes>
      </Suspense>
    </MemoryRouter>
  );
}
