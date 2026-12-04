import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, KeyRound, LogOut, User } from 'lucide-react';

// Tên người dùng trên header = nút menu tài khoản (04/12/2026, yêu cầu người dùng).
// Chỉ Hồ sơ / Đổi mật khẩu / Đăng xuất (người dùng: các việc khác đã có ở thanh dưới).
export default function UserQuickMenu({ user, roleLabel, roleClass, onChangePassword, onLogout }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const go = to => { setOpen(false); navigate(to); };
  const initial = user?.name ? user.name.charAt(0).toUpperCase() : <User size={12} />;
  const item = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-bold text-slate-700 hover:bg-slate-100';

  return (
    <div ref={boxRef} className="relative ml-0.5 sm:ml-1">
      <button type="button" onClick={() => setOpen(v => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`${user?.name || 'Tài khoản'}: tài khoản`} data-testid="user-quick-open"
        className={`flex min-h-11 items-center gap-1.5 rounded-full border py-1 pl-1 pr-1.5 sm:min-h-0 sm:gap-2 sm:pl-2 sm:pr-2 ${open ? 'border-blue-300 bg-blue-50' : 'border-slate-200/80 bg-slate-100/90 hover:bg-slate-200/70'}`}>
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-bold text-white shadow-sm sm:h-6 sm:w-6">{initial}</span>
        <span className="hidden max-w-[150px] truncate text-xs font-bold text-slate-700 sm:inline">{user?.name}</span>
        <span className={`hidden rounded-full border px-1.5 py-0.5 text-[10px] font-bold sm:inline ${roleClass}`}>{roleLabel}</span>
        <ChevronDown size={14} className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" data-testid="user-quick-menu" className="absolute right-0 top-full z-50 mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="border-b border-slate-100 px-3 pb-2 pt-1">
            <p className="truncate text-sm font-black text-slate-800">{user?.name || 'Người dùng'}</p>
            <p className="text-xs text-slate-500">{roleLabel}{user?.dept ? ` · ${user.dept}` : ''}</p>
          </div>
          <div className="pt-1">
            {user?.id !== 'admin' && <button type="button" role="menuitem" onClick={() => go('/employee/profile')} className={item}><User size={17} aria-hidden="true" /> Hồ sơ của tôi</button>}
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onChangePassword(); }} className={item}><KeyRound size={17} aria-hidden="true" /> Đổi mật khẩu</button>
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className={`${item} text-rose-600 hover:bg-rose-50`}><LogOut size={17} aria-hidden="true" /> Đăng xuất</button>
          </div>
        </div>
      )}
    </div>
  );
}
