import { useState, lazy, Suspense } from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
const EmployeeSchedule = lazy(() => import('../pages/employee/EmployeeSchedule')); 
const EmployeeHome = lazy(() => import('../pages/employee/EmployeeHome'));
const EmployeeSupport = lazy(() => import('../pages/shared/EmployeeSupport'));
const Dashboard = lazy(() => import('../pages/admin/Dashboard')); 
import { useStore } from '../store/useStore';
import { WEEK_DAYS } from '../data/constants';
import { normalizeShift } from '../utils/shiftHelper';
import { isAgentSandbox } from '../lib/agentSandbox';
import AISchedulerModal from '../components/modals/AISchedulerModal';
import Button from '../components/ui/Button';
import StaffingMatrixFields from '../components/StaffingMatrixFields';
import RecipeCalculator from '../components/handbook/RecipeCalculator';
import { sampleRecipeEntries } from './recipeFixture';
import PageAuditSandbox, { auditUser } from './PageAuditSandbox';
import { createAgentFixture, createSandboxDraftRepository, SAMPLE_WEEK, NEXT_WEEK } from './fixture';

const fixture = createAgentFixture();
const preview = isAgentSandbox ? new URLSearchParams(location.search).get('preview') : null;
const auditPath = isAgentSandbox ? new URLSearchParams(location.search).get('audit') : null;
if (isAgentSandbox && auditPath) {
  // Agent kiểm tra UI/UX: dữ liệu mẫu đầy đủ, không mạng.
  fixture.ensureWeeksLoaded = async () => {};
  fixture.loadAttendanceRange = async () => {};
  fixture.initializeData = async () => {};
  fixture.setCurrentWeek = async week => useStore.setState({ currentWeek: week });
  fixture.user = auditUser(new URLSearchParams(location.search).get('as') || 'employee', fixture.employees);
  fixture.syncStatus = 'ok';
  // Lưu ca tại chỗ (không mạng) để thử thao tác đăng ký/xếp ca.
  fixture.updateShift = async (week, empId, day, value) => useStore.setState(st => ({
    schedule: { ...st.schedule, [week]: { ...st.schedule[week], [empId]: { ...st.schedule[week]?.[empId], [day]: value } } },
  }));
  fixture.addFeedback = async fb => {
    const created = { ...fb, id: `fb-${Date.now()}`, reason: fb.issue, status: 'pending', name: fb.empName };
    useStore.setState(st => ({ feedbacks: [created, ...(st.feedbacks || [])] }));
    return created;
  };
  fixture.saveShelf = async shelf => {
    const saved = { ...shelf, id: shelf.id || `sb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` };
    useStore.setState(st => ({ shelves: st.shelves.some(x => x.id === saved.id) ? st.shelves.map(x => (x.id === saved.id ? saved : x)) : [...st.shelves, saved] }));
    return saved;
  };
  fixture.createSelfShelf = async ({ storeId, name, dueDate }) => {
    const me = useStore.getState().user;
    const saved = { id: `self-${Date.now()}`, storeId, code: `NV-${Date.now()}`, name: name || 'Kiểm date', assigneeId: me.id, createdBy: me.id, dueDate: dueDate || new Date().toISOString().slice(0, 10), notifyDays: 3 };
    useStore.setState(st => ({ shelves: [...st.shelves, saved] }));
    return saved;
  };
  fixture.updateStore = async (id, updates) => useStore.setState(st => ({ stores: st.stores.map(x => (x.id === id ? { ...x, ...updates } : x)) }));
  // Cửa hàng thật thường 12–20 người: thêm 10 nhân viên mẫu để thử cuộn/bảng dài như thực tế.
  const extraNames = ['Giang', 'Hà', 'Khánh', 'Linh', 'Minh', 'Nam', 'Oanh', 'Phúc', 'Quân', 'Trang'];
  const rota = ['6-14', '14-22', '22-6', 'off', '6-14', '14-22', 'off'];
  extraNames.forEach((name, i) => {
    const id = String(990000101 + i);
    fixture.employees.push({ id, name: `Nguyễn Thị ${name}`, dept: 'TEST01', type: i % 3 ? 'STFT' : 'STPT', role: i % 3 ? 'STFT' : 'STPT', maxH: 48, isActive: true });
    for (const week of Object.keys(fixture.schedule)) {
      fixture.schedule[week][id] = Object.fromEntries(WEEK_DAYS.map((d, k) => [d, rota[(k + i) % 7]]));
    }
  });
  // Một NV rảnh nhiều ca trong ngày (SM chốt 1 ca) để thử hiển thị/chốt.
  if (fixture.schedule[NEXT_WEEK]?.[fixture.employees[0].id]) fixture.schedule[NEXT_WEEK][fixture.employees[0].id].T3 = { shift: '6-14', options: ['6-14', '14-22'], confirmed: false, registered: true };
  // Mô phỏng 1 cửa hàng cụ thể (?store=VN0470): quy mô/định biên GIẢ ĐỊNH để AI dùng thử theo từng cửa hàng.
  const STORE_PROFILES = {
    VN0470: { name: 'GS25 VN0470', staff: 8, weekday: { '6-14': 2, '14-22': 2, '22-6': 1 }, weekend: { '6-14': 2, '14-22': 2, '22-6': 1 } },
    VN0497: { name: 'GS25 VN0497', staff: 12, shared: 'VN0497,VN0500', weekday: { '6-14': 2, '14-22': 2, '22-6': 1 }, weekend: { '6-14': 3, '14-22': 3, '22-6': 1 } },
    VN0500: { name: 'GS25 VN0500', staff: 15, shared: 'VN0497,VN0500', weekday: { '6-14': 3, '14-22': 3, '22-6': 1 }, weekend: { '6-14': 4, '14-22': 4, '22-6': 1 } },
  };
  const storeId = new URLSearchParams(location.search).get('store');
  const profile = STORE_PROFILES[storeId];
  if (profile) {
    fixture.employees = fixture.employees.slice(0, profile.staff).map((emp, i) => ({ ...emp, dept: profile.shared && i === profile.staff - 1 ? profile.shared : storeId }));
    const ids = new Set(fixture.employees.map(e => e.id));
    for (const week of Object.keys(fixture.schedule)) fixture.schedule[week] = Object.fromEntries(Object.entries(fixture.schedule[week]).filter(([id]) => ids.has(id)));
    fixture.stores = [{ id: storeId, name: profile.name, staffing: { weekday: profile.weekday, weekend: profile.weekend } }];
    fixture.user = { ...fixture.user, dept: fixture.user.role === 'admin' ? storeId : fixture.user.dept === 'TEST01' ? storeId : fixture.user.dept };
  }
  // Một yêu cầu Bù công mẫu có ca thực tế NV khai (03/12/2026) để thử màn SM đối chiếu.
  { const e = fixture.employees[1]; fixture.feedbacks = [{ id: 'fb-sample-1', empId: e.id, empName: e.name, name: e.name, dept: String(e.dept).split(',')[0], empRole: e.role, empType: e.type, date: '2026-10-20', shift: '6-16', hours: 10, issue: 'Quên chấm công (In/Out)', reason: 'Quên chấm công (In/Out)', note: 'Ở lại thêm 2 tiếng kiểm hàng', status: 'pending', imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAP5FDvcfRYWgAAAAAElFTkSuQmCC' },
    // Báo sai lương mẫu (kỳ đã chốt) để thử màn SM.
    { id: 'fb-salary-1', empId: e.id, empName: e.name, name: e.name, dept: String(e.dept).split(',')[0], empRole: e.role, empType: e.type, date: '2026-10-25', shift: 'SAI_LUONG', hours: 8, issue: 'Báo sai lương kỳ 10/2026: Thiếu công / thiếu giờ', reason: 'Báo sai lương kỳ 10/2026: Thiếu công / thiếu giờ', note: '[SAI LƯƠNG kỳ 10/2026] Thiếu công / thiếu giờ. Chênh: 8 giờ. Thiếu ca 14/10', status: 'pending' },
    ...(fixture.feedbacks || [])]; }
  // Kệ mẫu giao cho NV đầu tiên + SP cũ để thử nhập nhanh bảng date (03/12/2026).
  { const e = fixture.employees[0]; const store = String(e.dept).split(',')[0];
    fixture.shelves = [{ id: 'shelf-sample-1', storeId: store, code: 'KE-MAT-1', name: 'Kệ mát trái', assigneeId: e.id, dueDate: '2026-12-10', notifyDays: 3 }];
    fixture.shelfItems = [{ id: 'item-old-1', shelfId: 'shelf-sample-1', productName: 'Sữa chua Vinamilk', sku: '8934673123456', qty: 4, expiryDate: '2026-12-20' }];
    fixture.saveShelfItems = async (shelfId, rows) => useStore.setState(st => ({ shelfItems: [...st.shelfItems.filter(i => i.shelfId !== shelfId), ...rows.filter(r => String(r.productName || '').trim()).map((r, i) => ({ ...r, id: `it-${Date.now()}-${i}`, shelfId }))] })); }
  // Trường hợp xấu nhất cho header: tên dài tối đa (40 ký tự) + tên đơn vị + logo.
  fixture.workspaceBranding = {
    appName: 'Cửa hàng GS25 Nguyễn Thị Minh Khai Q.1 ab'.slice(0, 40), organizationName: 'Công ty TNHH Thương mại Dịch vụ Mẫu',
    primaryColor: '#4338ca',
    logoDataUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="%234338ca"/></svg>',
  };
}
if (isAgentSandbox) {
  if (preview) {
    fixture.ensureWeeksLoaded = async () => { if (new URLSearchParams(location.search).has('failSchedule')) throw new Error('Lỗi thử nghiệm'); };
    fixture.loadAttendanceRange = async () => {};
    fixture.setCurrentWeek = async week => useStore.setState({ currentWeek: week });
    if (preview === 'home') fixture.schedule[NEXT_WEEK][fixture.employees[0].id] = { T2: { shift: '6-14', registered: true }, T3: { shift: '6-14', registered: true }, T4: { shift: '6-14', registered: true }, T5: '6-14', T6: '', T7: 'off', CN: 'off' };
    fixture.user = { ...fixture.employees[0], role: preview === 'dashboard' ? 'admin' : 'employee' };
    if (preview === 'support-admin') fixture.user = { ...fixture.employees[4], role: 'SM', isManager: true };
    fixture.schedule[SAMPLE_WEEK][fixture.employees[1].id].T2 = '14-22';
    fixture.schedule[SAMPLE_WEEK][fixture.employees[2].id].T2 = '22-6';
  }
  useStore.setState(fixture);
}
const loadAdjacent = async weeks => Object.fromEntries(weeks.map(week => [week, fixture.schedule[week] || {}]));

export default function AgentSandbox() {
  const stores = useStore(s => s.stores);
  const [open, setOpen] = useState(false);
  const [repository] = useState(() => createSandboxDraftRepository(localStorage));
  if (!isAgentSandbox) return null;
  if (auditPath) return <PageAuditSandbox path={auditPath} />;
  if (preview?.startsWith('support')) return <MemoryRouter><div className="h-[100dvh] overflow-auto"><Suspense fallback={<p role="status">Đang tải màn hình thử…</p>}><EmployeeSupport /></Suspense></div></MemoryRouter>;
  if (preview) return <MemoryRouter initialEntries={[preview === 'home' ? '/employee/home' : '/']}><div className="h-[100dvh] flex flex-col overflow-hidden"><header className="shrink-0 h-12 bg-white border-b p-3">Lịch Ca · Dữ liệu thử</header><main className="flex-1 min-h-0 min-w-0 overflow-auto"><Suspense fallback={<p role="status">Đang tải màn hình thử…</p>}>{preview === 'home' ? <Routes><Route path="/employee/home" element={<EmployeeHome />} /><Route path="/employee/schedule" element={<EmployeeSchedule />} /></Routes> : preview === 'employee' ? <EmployeeSchedule /> : <Dashboard />}</Suspense></main><nav className="shrink-0 h-16 border-t bg-white p-3">Thanh điều hướng mẫu</nav></div></MemoryRouter>;
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-8">
    <header><h1 className="text-2xl font-bold">Lịch Ca · Môi trường thử cho bot</h1>
      <p role="status" className="my-3 rounded border border-amber-300 bg-amber-50 p-3">Dữ liệu mẫu trên máy này. Không kết nối Supabase. Chỉ tạo bản nháp, không có thao tác công bố.</p></header>
    <section aria-labelledby="sample-employees"><h2 id="sample-employees" className="text-lg font-semibold">Danh sách nhân viên mẫu</h2>
      <div className="overflow-x-auto"><table data-testid="employee-list" className="w-full text-left"><caption className="sr-only">5 nhân viên mẫu</caption>
        <thead><tr>{['Mã nhân viên', 'Họ và tên', 'Cửa hàng', 'Loại'].map(text => <th scope="col" key={text} className="p-2">{text}</th>)}</tr></thead>
        <tbody>{fixture.employees.map(emp => <tr key={emp.id} data-testid={`employee-${emp.id}`}><th scope="row" className="p-2">{emp.id}</th><td>{emp.name}</td><td>{emp.dept}</td><td>{emp.type}</td></tr>)}</tbody>
      </table></div></section>
    <section aria-labelledby="sample-schedule"><h2 id="sample-schedule" className="text-lg font-semibold">Lịch hiện có · Tuần {SAMPLE_WEEK}</h2>
      <div className="overflow-x-auto"><table data-testid="current-schedule" className="w-full text-left"><caption className="sr-only">Lịch tuần mẫu hiện có</caption>
        <thead><tr><th scope="col" className="p-2">Nhân viên</th>{WEEK_DAYS.map(day => <th scope="col" key={day} className="p-2">{day}</th>)}</tr></thead>
        <tbody>{fixture.employees.map(emp => <tr key={emp.id}><th scope="row" className="p-2">{emp.name}</th>{WEEK_DAYS.map(day => <td key={day} className="p-2">{normalizeShift(fixture.schedule[SAMPLE_WEEK][emp.id][day]).shift}</td>)}</tr>)}</tbody>
      </table></div></section>
    <p>Tuần tiếp theo {NEXT_WEEK}: 5 nhân viên đã đăng ký ca 6–14. Cần 4 người/ngày trong tuần và 5 người/ngày cuối tuần; tối đa 6 ca/người.</p>
    <details><summary>Cấu hình cửa hàng thử</summary><StaffingMatrixFields staffing={stores[0]?.staffing} onChange={staffing => useStore.setState({ stores: [{ ...stores[0], staffing }] })} /></details>
    <Button data-testid="open-scheduler" variant="primary" onClick={() => setOpen(true)}>Tạo hoặc xem lịch nháp tuần tiếp theo</Button>
    <section className="rounded-xl border bg-white p-4"><h2 className="mb-4 text-lg font-semibold">Tính nhanh tỷ lệ</h2><RecipeCalculator entries={sampleRecipeEntries} identity="sandbox" /></section>
    <AISchedulerModal isOpen={open} onClose={() => setOpen(false)} currentWeek={NEXT_WEEK} storeId="TEST01" draftRepository={repository} loadAdjacent={loadAdjacent} draftOnly />
  </main>;
}
