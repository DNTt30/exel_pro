import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useStore } from '../../store/useStore';
import { appRoleLabel, appRoleOf, isOpsManager, isBuiltinStoreManager, canManageStoreList } from '../../lib/authSession';
import { CalendarDays, Clock, FileText, LogOut, KeyRound, LayoutDashboard, User, Users, Store, Menu, X, Sparkles, ScrollText, HelpCircle, Home, Rows3, ChevronRight, BookOpen, Smartphone } from 'lucide-react';
import NotificationBell from './NotificationBell';
import ChangePasswordModal from '../modals/ChangePasswordModal';
import PWAInstallModal from '../modals/PWAInstallModal';
import Toaster from '../ui/toast';
import { toast } from '../ui/toastStore';
import { AdminPageSkeleton, EmployeePageSkeleton } from '../ui/Skeleton';
import CloudSyncBadge from './CloudSyncBadge';
import AICopilotDrawer from '../ai/AICopilotDrawer';
import HelpDrawer from '../HelpDrawer';
import AppFeedbackButton from '../feedback/AppFeedbackButton';
import { usePWAInstall } from '../../utils/pwaHelper';
import { usePushNotification } from '../../hooks/usePushNotification';
import { requiredPasswordPath } from '../../utils/authNavigation';
import { useWorkspaceBranding } from '../../hooks/useWorkspaceBranding';
import { canConfigureWorkspace } from '../../utils/workspaceBranding';
import { remembersSession } from '../../lib/sessionStorage';
import { ADMIN_SESSION_MAX_MS, UNREMEMBERED_SESSION_MAX_MS } from '../../data/constants';

export default function AppLayout() {
  const branding = useWorkspaceBranding();
  const user = useStore(state => state.user);
  const logout = useStore(state => state.logout);
  const [showPw, setShowPw] = useState(false);
  const currentWeek = useStore(state => state.currentWeek);
  const isInitializing = useStore(state => state.isInitializing);
  const authWarning = useStore(state => state.authWarning);
  const syncStatus = useStore(state => state.syncStatus);
  const lastSyncedAt = useStore(state => state.lastSyncedAt);
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine !== false);
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isNavActive = (link, isActive) => isActive || (link.to === '/admin/settings' && pathname === '/admin/roles');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isAIOpen, setIsAIOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const { isInstallable } = usePWAInstall();

  const handleLogout = async () => { await logout(); navigate('/login'); };
  const isManager = isOpsManager(user);
  const { status: pushStatus, subscribe: pushSubscribe, unsubscribe: pushUnsubscribe } = usePushNotification(user?.id);

  // ── Bảo mật 2: tự đăng xuất khi không tương tác (20 phút) hoặc hết phiên tuyệt đối (12h)
  const logoutRef = useRef(handleLogout);
  logoutRef.current = handleLogout;
  useEffect(() => {
    if (!user) return undefined;
    const isRemembered = remembersSession();
    const IDLE_LIMIT_MS = 60 * 60 * 1000;
    const ABSOLUTE_LIMIT_MS = isRemembered ? ADMIN_SESSION_MAX_MS : UNREMEMBERED_SESSION_MAX_MS;
    const MAX_TIMEOUT_MS = 2_147_483_647;
    // Khi người dùng bật "Ghi nhớ đăng nhập", duy trì phiên 30 ngày thay vì ngắt sau 12h/20p.
    let idleTimer = null;
    let expiredTimer = null;
    const forceLogout = (reason) => () => {
      Promise.resolve(logoutRef.current()).finally(() => {
        toast.info(reason);
      });
    };
    const resetIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(forceLogout('Phiên hết hạn do không hoạt động — vui lòng đăng nhập lại.'), IDLE_LIMIT_MS);
    };
    const events = ['pointerdown', 'keydown', 'visibilitychange'];
    if (!isRemembered) {
      events.forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true }));
      resetIdle();
      // Idle timer chỉ kích hoạt khi không chọn ghi nhớ đăng nhập
    }
    // Idle timer chỉ kích hoạt khi không chọn ghi nhớ đăng nhập
    if (user.loginAt) {
      const remainMs = user.loginAt + ABSOLUTE_LIMIT_MS - Date.now();
      if (remainMs <= 0) {
        forceLogout('Phiên đăng nhập đã hết hạn — vui lòng đăng nhập lại.')();
        return undefined;
      }
      if (remainMs <= MAX_TIMEOUT_MS) {
        expiredTimer = setTimeout(forceLogout('Phiên đăng nhập đã hết hạn — vui lòng đăng nhập lại.'), remainMs);
      }
    }
    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (expiredTimer) clearTimeout(expiredTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdle));
    };
  }, [user]);

  const isFullAdmin = isBuiltinStoreManager(user);
  const feedbacks = useStore(state => state.feedbacks);
  const shiftSwaps = useStore(state => state.shiftSwaps);
  const pendingFeedbacksCount = (feedbacks || []).filter(f => f.status === 'pending').length;
  const pendingSwapsCount = (shiftSwaps || []).filter(s => s.status === 'pending_manager').length;

  const adminSections = [
    {
      title: 'VẬN HÀNH',
      items: [
        { to: '/admin/dashboard',  icon: <LayoutDashboard size={17} />, label: 'Dashboard' },
        { to: '/admin/schedule',   icon: <CalendarDays size={17} />,    label: 'Lịch ca', badge: pendingSwapsCount, badgeColor: 'bg-amber-400 text-slate-950 font-bold' },
        { to: '/admin/timesheet',  icon: <Clock size={17} />,           label: 'Chấm công' },
        { to: '/admin/feedback',   icon: <FileText size={17} />,        label: 'Bù công C&B', badge: pendingFeedbacksCount, badgeColor: 'bg-rose-400 text-white font-bold' },
        { to: '/admin/shelves',    icon: <Rows3 size={17} />,           label: 'Kệ & date' },
        { to: '/admin/handbook',   icon: <BookOpen size={17} />,        label: 'Sổ tay AI' },
      ]
    },
    {
      title: 'HỆ THỐNG',
      items: [
        ...(user?.id !== 'admin' ? [{ to: '/employee/profile', icon: <User size={17} />, label: 'Hồ sơ của tôi' }] : []),
        { to: '/admin/employees',  icon: <Users size={17} />,           label: 'Nhân viên' },
        ...(canManageStoreList(user) ? [{ to: '/admin/stores', icon: <Store size={17} />, label: 'Cửa hàng' }] : []),
        ...(isFullAdmin ? [{ to: '/admin/logs', icon: <ScrollText size={17} />, label: 'Nhật ký' }] : []),
        ...(canConfigureWorkspace(user) ? [{ to: '/admin/settings', icon: <Store size={17} />, label: 'Cài đặt đơn vị' }] : [])
      ]
    }
  ];

  const employeeSections = [
    {
      title: 'CÁ NHÂN',
      items: [
        { to: '/employee/profile',   icon: <User size={17} />,         label: 'Hồ sơ của tôi' },
        { to: '/employee/home',      icon: <Home size={17} />,         label: 'Trang chủ' },
        { to: '/employee/schedule',  icon: <CalendarDays size={17} />, label: 'Lịch ca' },
        { to: '/employee/timesheet', icon: <Clock size={17} />,        label: 'Chấm công' },
        { to: '/employee/feedback',  icon: <FileText size={17} />,     label: 'Bù công C&B' },
        { to: '/employee/shelves',   icon: <Rows3 size={17} />,        label: 'Kệ của tôi' },
        { to: '/employee/handbook',  icon: <BookOpen size={17} />,     label: 'Sổ tay nội bộ' },
      ]
    }
  ];

  const sections = isManager ? adminSections : employeeSections;

  const bottomNavItems = isManager
    ? [
        { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/admin/schedule', label: 'Lịch ca', icon: CalendarDays, badge: pendingSwapsCount },
        { to: '/admin/timesheet', label: 'Chấm công', icon: Clock },
        { to: '/admin/feedback', label: 'Bù công', icon: FileText, badge: pendingFeedbacksCount },
        { to: '/admin/shelves', label: 'Kệ & Date', icon: Rows3 },
      ]
    : [
        { to: '/employee/home', label: 'Trang chủ', icon: Home },
        { to: '/employee/schedule', label: 'Lịch ca', icon: CalendarDays },
        { to: '/employee/timesheet', label: 'Chấm công', icon: Clock },
        { to: '/employee/feedback', label: 'Bù công', icon: FileText },
        { to: '/employee/shelves', label: 'Kệ & Date', icon: Rows3 },
      ];

  // QW-5: Auto-close helper — chỉ một drawer mở tại một thời điểm
  const openAI = () => { setIsAIOpen(true); setIsHelpOpen(false); setMobileMenuOpen(false); };
  const openHelp = () => { setIsHelpOpen(true); setIsAIOpen(false); setMobileMenuOpen(false); };
  const openMobileMenu = () => { setMobileMenuOpen(true); setIsAIOpen(false); setIsHelpOpen(false); };

  const getRoleInfo = () => {
    const role = appRoleOf(user); const label = appRoleLabel(user);
    if (role === 'admin') return { label, side: 'bg-purple-500/20 text-purple-200 border-purple-400/30', top: 'bg-purple-50 text-purple-700 border-purple-200' };
    if (role === 'am')    return { label, side: 'bg-amber-500/20 text-amber-200 border-amber-400/30',    top: 'bg-amber-50 text-amber-700 border-amber-200' };
    if (role === 'sm')    return { label, side: 'bg-sky-400/20 text-sky-200 border-sky-400/30',          top: 'bg-sky-50 text-sky-700 border-sky-200' };
    return { label, side: 'bg-white/10 text-white/60 border-white/20', top: 'bg-slate-100 text-slate-600 border-slate-200' };
  };
  const ri = getRoleInfo();

  if (requiredPasswordPath(user)) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <span className="text-sm font-bold" style={{ color: branding.primaryColor }}>{branding.appName} · Bảo mật tài khoản</span>
          <button type="button" onClick={handleLogout} className="flex items-center gap-1 text-xs font-semibold text-slate-600">
            <LogOut size={16} /> Đăng xuất
          </button>
        </header>
        <main><Outlet /></main>
        <Toaster />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen h-[100dvh] w-full max-w-full bg-slate-50 print:bg-white print:h-auto print:block overflow-x-hidden overflow-y-hidden">

      {/* ── Header ── */}
      <header className="relative bg-white border-b border-slate-200/80 shadow-2xs z-40 px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 pt-safe flex items-center justify-between print:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">
          <button type="button" aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={mobileMenuOpen} onClick={() => mobileMenuOpen ? setMobileMenuOpen(false) : openMobileMenu()} className="md:hidden shrink-0 min-h-11 min-w-11 flex items-center justify-center text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          {/* Lịch Ca logo badge */}
          {/* Lịch Ca logo & nhận diện đơn vị */}
          <div title={branding.organizationName || branding.appName} style={{ backgroundColor: branding.primaryColor }} className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink max-w-[150px] sm:max-w-[290px] text-white pl-1 sm:pl-1.5 pr-2.5 sm:pr-3.5 py-1 rounded-2xl shadow-sm select-none border border-white/20">
            {branding.logoDataUrl && (
              <img src={branding.logoDataUrl} alt="" className="h-8 w-8 sm:h-10 sm:w-10 shrink-0 rounded-xl bg-white p-0.5 object-contain shadow-xs ring-1 ring-black/5" />
            )}
            <div className="min-w-0 py-0.5">
              <div className="font-black text-xs sm:text-sm tracking-tight truncate leading-tight">{branding.appName}</div>
              {branding.organizationName && (
                <div className="text-[10px] font-medium text-white/80 truncate leading-tight hidden sm:block">{branding.organizationName}</div>
              )}
            </div>



          </div>
          
          {/* Active store context pill */}
          {isManager && (
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 bg-slate-100/90 border border-slate-200 rounded-full text-xs font-semibold text-slate-700 ml-2">
              <Store size={13} className="text-blue-600" />
              <span>{user?.dept ? `Cửa hàng: ${user.dept}` : 'Toàn khu vực (OFC)'}</span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <CloudSyncBadge />
          {/* Nút Trợ lý AI trên Header - cố định, không che bất kỳ nút bấm hay hàng dữ liệu nào */}
          <button 
            type="button" 
            onClick={openAI} 
            aria-label="Trợ lý AI"
            className="flex items-center justify-center gap-1.5 min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 px-2.5 sm:px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs shadow-xs hover:shadow-md transition-all cursor-pointer"
            title="Mở Trợ lý ảo TÚ mini AI"
          >
            <Sparkles size={16} className="text-white" aria-hidden="true" />
            <span className="hidden sm:inline">Trợ lý AI</span>
          </button>
          {/* Nút "Cài App" chỉ để trong menu bên (tránh tràn header trên điện thoại) */}
          <button type="button" aria-label="Hướng dẫn sử dụng" onClick={openHelp} className="hidden sm:flex p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors" title="Hướng dẫn"><HelpCircle size={18} /></button>
          <AppFeedbackButton />
          <NotificationBell pushStatus={pushStatus} onPushSubscribe={pushSubscribe} onPushUnsubscribe={pushUnsubscribe} />
          <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-100/90 border border-slate-200/80 pl-1 sm:pl-2 pr-1.5 sm:pr-3 py-1 rounded-full ml-0.5 sm:ml-1" title={user?.name}>
            <div className="w-6 h-6 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs shadow-sm flex-shrink-0">
              {user?.name ? user.name.charAt(0).toUpperCase() : <User size={12} />}
            </div>
            <span className="text-xs font-bold text-slate-700 hidden sm:inline max-w-[150px] truncate">{user?.name}</span>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border hidden sm:inline ${ri.top}`}>{ri.label}</span>
          </div>
          <button type="button" aria-label="Đổi mật khẩu" onClick={() => setShowPw(true)} title="Đổi mật khẩu" className="hidden sm:flex p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"><KeyRound size={15} /></button>
          <button type="button" aria-label="Đăng xuất" onClick={handleLogout} className="hidden sm:flex p-2 text-slate-500 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors ml-0.5" title="Đăng xuất"><LogOut size={16} /></button>
        </div>
        {isInitializing && (<div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-100 overflow-hidden"><div className="h-full w-1/3 bg-blue-500 animate-pulse" /></div>)}
      </header>

      {/* Cảnh báo ngoại tuyến (Offline) — cho phép xem bản lưu Lịch làm & Bảng công */}
      {(!isOnline || syncStatus === 'offline') && (
        <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-amber-900 text-[11px] sm:text-xs font-semibold print:hidden flex items-center justify-between gap-2">
          <span>📴 <strong>Đang mất mạng:</strong> bạn vẫn xem được lịch và bảng công đã lưu trên máy{lastSyncedAt ? ` (cập nhật lúc ${new Date(lastSyncedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })})` : ''}. Có mạng lại app sẽ tự cập nhật.</span>
        </div>
      )}

      {/* Cảnh báo phiên dữ liệu chưa xác thực — RLS sẽ chặn ngầm ghi/đọc */}
      {authWarning && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-300 text-amber-900 text-[11px] sm:text-xs font-semibold print:hidden">
          ⚠️ Phiên dữ liệu chưa xác thực ({authWarning}). Hãy <strong>Đăng xuất → đăng nhập lại</strong>. Nếu vẫn lỗi: Supabase Dashboard → Authentication → Sign In / Providers → Email → tắt "Confirm email".
        </div>
      )}

      {/* ── Body ── */}
      <div className="flex min-h-0 flex-1 overflow-hidden print:overflow-visible print:h-auto print:block relative">
        {mobileMenuOpen && (<div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden" onClick={() => setMobileMenuOpen(false)} />)}

        {/* ── Sidebar (blue gradient) ── */}
        <aside style={{ background: `linear-gradient(180deg, ${branding.primaryColor}, #0f172a)` }} className={`fixed md:static inset-y-0 left-0 z-50 md:z-auto w-60 flex flex-col print:hidden border-r border-blue-950/30 transform transition-transform duration-200 ease-in-out ${mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'}`}>

          <div className="px-4 py-3 md:hidden flex items-center justify-between border-b border-white/10">
            <span className="font-bold text-sm text-white/80">Menu</span>
            <button type="button" aria-label="Đóng menu" onClick={() => setMobileMenuOpen(false)} className="min-h-11 min-w-11 flex items-center justify-center text-white/70 hover:text-white rounded-lg"><X size={20} /></button>
          </div>

          {/* User block */}
          <div className="px-4 pt-5 pb-4 border-b border-white/10 hidden md:flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center font-black text-base shadow-lg flex-shrink-0">
              {user?.name ? user.name.charAt(0).toUpperCase() : <User size={16} />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-white font-bold text-sm truncate leading-tight">{user?.name || 'Người dùng'}</p>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border mt-1 inline-block ${ri.side}`}>{ri.label}</span>
            </div>
          </div>

          {/* Nav links */}
          <nav className="flex-1 px-2.5 py-3 space-y-3.5 overflow-y-auto">
            {sections.map((section, sIdx) => (
              <div key={sIdx} className="space-y-1">
                <div className="px-3 pt-1 pb-0.5 text-[11px] font-bold text-white/60">
                  {section.title}
                </div>
                {section.items.map((link) => (
                  <NavLink key={link.to} to={link.to} onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) => `flex items-center gap-3 px-3 py-2.5 min-h-11 rounded-xl text-sm font-semibold transition-colors group ${isNavActive(link, isActive) ? 'bg-white text-slate-900 shadow-md' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                  >
                    {({ isActive }) => (<>
                      <span className={`flex-shrink-0 transition-colors ${isNavActive(link, isActive) ? 'text-indigo-600' : 'text-white/55 group-hover:text-white/90'}`}>{link.icon}</span>
                      <span className="truncate flex-1">{link.label}</span>
                      {link.badge > 0 && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full flex-shrink-0 shadow-2xs ${link.badgeColor || 'bg-amber-400 text-slate-950 font-bold'}`}>
                          {link.badge}
                        </span>
                      )}
                      {isNavActive(link, isActive) && <ChevronRight size={13} className="text-blue-400 flex-shrink-0" />}
                    </>)}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          {/* Footer */}
          <div className="px-3 py-3 border-t border-white/10 space-y-1">
            {isInstallable && (
              <button 
                type="button" 
                onClick={() => { setMobileMenuOpen(false); setShowInstallModal(true); }}
                className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors text-sm font-bold cursor-pointer mb-1 shadow-2xs"
              >
                <Smartphone size={14} className="text-amber-300" /> Cài đặt App Lịch Ca
              </button>
            )}
            <button 
              type="button" 
              onClick={() => { setMobileMenuOpen(false); setShowPw(true); }}
              className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors text-sm font-semibold cursor-pointer"
            >
              <KeyRound size={14} className="text-blue-300" /> Đổi mật khẩu
            </button>
            <button 
              type="button" 
              onClick={() => { setMobileMenuOpen(false); openHelp(); }}
              className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors text-sm font-semibold cursor-pointer"
            >
              <HelpCircle size={14} className="text-blue-300" /> Hướng dẫn sử dụng
            </button>
            <AppFeedbackButton variant="menu" onOpen={() => setMobileMenuOpen(false)} />
            <button onClick={handleLogout} className="w-full min-h-11 flex items-center gap-2.5 px-3 py-2 rounded-xl text-white/50 hover:text-red-300 hover:bg-white/10 transition-colors text-sm font-semibold cursor-pointer">
              <LogOut size={14} /> Đăng xuất
            </button>
            <p className="text-white/60 text-[10px] text-center mt-2 break-words">{branding.organizationName || branding.appName}</p>
          </div>
        </aside>

        {/* ── Page content ── */}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden w-full max-w-full bg-slate-50 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0 print:p-0 print:m-0 print:bg-white print:overflow-visible print:h-auto print:block flex flex-col">
          {/* Skeleton khi chưa có dữ liệu người dùng — khi đã có user thì Outlet luôn giữ mount */}
          {isInitializing && !user ? (isManager ? <AdminPageSkeleton /> : <EmployeePageSkeleton />) : <Outlet />}
        </main>

        {/* ── Mobile Bottom Navigation Bar (Thumb Zone Ergonomics + iOS Safe Area) ── */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-slate-200/90 z-30 flex items-center justify-around px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom,0px))] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] print:hidden">
          {bottomNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-1 min-w-0 min-h-12 flex-col items-center justify-center py-1 px-0.5 rounded-xl transition-colors ${
                  isActive
                    ? 'text-indigo-700 bg-indigo-50 font-bold'
                    : 'text-slate-600 hover:text-slate-900 font-semibold'
                }`
              }
            >
              <div className="relative">
                <item.icon size={22} aria-hidden="true" />
                {item.badge > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight mt-0.5 whitespace-nowrap">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <Toaster />
        <HelpDrawer isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} isAdmin={isManager} />
        <AICopilotDrawer isOpen={isAIOpen} onClose={() => setIsAIOpen(false)} currentWeek={currentWeek} storeId={user?.dept || 'ALL'} />
      </div>
    
      <ChangePasswordModal isOpen={showPw} onClose={() => setShowPw(false)} />
      <PWAInstallModal isOpen={showInstallModal} onClose={() => setShowInstallModal(false)} />
    </div>
  );
}
