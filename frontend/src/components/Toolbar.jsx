import React from 'react';
import { Search, Filter, X } from 'lucide-react';
import { useStore } from '../store/useStore';
import WeekPicker from './schedule/WeekPicker';
import { visibleDeptIds } from '../utils/dataScope';
import { canPickStore } from '../lib/authSession';
import { useShallow } from 'zustand/react/shallow';

export default function Toolbar({ 
  search, setSearch, 
  filterDept, setFilterDept, 
  filterRole, setFilterRole,
  showWeekPicker = true,
  disableDeptFilter = false,
  rightActions 
}) {
  const { employees, stores, user, currentWeek, setCurrentWeek } = useStore(useShallow((s) => ({ employees: s.employees, stores: s.stores, user: s.user, currentWeek: s.currentWeek, setCurrentWeek: s.setCurrentWeek })));
  const pickStore = canPickStore(user);
  const allowedDepts = new Set(visibleDeptIds(user, stores));
  // Chỉ liệt kê các phòng ban mà user có quyền truy cập
  const depts = [...allowedDepts].filter(Boolean).sort();
  const roles = [...new Set(employees.filter(e => !e.dept || allowedDepts.has(e.dept)).map(e => e.role || e.type))].sort();

  return (
    <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md px-3 md:px-4 py-2 border-b border-slate-200 flex flex-wrap gap-2 md:gap-3 items-center justify-between shadow-xs">
      <div className="flex flex-wrap gap-2 md:gap-3 items-center w-full md:w-auto min-w-0">
        {/* Search Box with Clear Button */}
        {setSearch && (
          <div className="relative basis-full sm:basis-auto flex-1 sm:flex-initial min-w-0">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
            <input 
              type="text" 
              placeholder="Tìm nhân viên / Mã NV..."
              aria-label="Tìm nhân viên trong lịch" data-testid="schedule-search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="min-h-11 md:min-h-0 pl-8 pr-7 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 w-full sm:w-52 transition-all outline-none"
            />
            {search && (
              <button 
                onClick={() => setSearch('')}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-9 min-w-9 flex items-center justify-center text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-200 transition-colors cursor-pointer"
                title="Xóa tìm kiếm"
                aria-label="Xóa tìm kiếm"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}
        
        {/* Dept Filter */}
        {setFilterDept && !disableDeptFilter && (
          <div className="flex flex-1 sm:flex-initial min-w-0 items-center gap-1.5">
            <Filter size={13} className="text-slate-400 hidden sm:block" />
            <select 
              aria-label="Cửa hàng"
              data-testid="schedule-store"
              value={filterDept}
              onChange={e => setFilterDept(e.target.value)}
              className="w-full min-w-0 min-h-11 md:min-h-0 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-semibold text-slate-700 hover:bg-slate-100 transition-colors outline-none focus:ring-2 focus:ring-blue-500"
            >
              {pickStore && <option value="ALL">Tất cả cửa hàng</option>}
              {depts.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        )}
        
        {/* Role Filter */}
        {setFilterRole && (
          <div className="flex flex-1 sm:flex-initial min-w-0 items-center gap-1">
            <select 
              value={filterRole}
              aria-label="Lọc vị trí nhân viên"
              onChange={e => setFilterRole(e.target.value)}
              className="w-full min-w-0 min-h-11 md:min-h-0 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-semibold text-slate-700 hover:bg-slate-100 transition-colors outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">Tất cả vị trí</option>
              {roles.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        )}

        {/* Chọn tuần bằng lịch tháng (02/12/2026, dùng chung mọi trang) */}
        {showWeekPicker && (
          <div className="flex basis-full sm:basis-auto min-w-0 items-center sm:border-l sm:border-slate-200 sm:pl-3 sm:ml-1">
            <WeekPicker value={currentWeek} onChange={setCurrentWeek} />
          </div>
        )}
      </div>
      
      <div className="flex flex-wrap gap-1.5 md:gap-2 items-center min-w-0">
        {rightActions}
      </div>
    </div>
  );
}
