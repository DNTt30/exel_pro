import React, { memo, useState } from 'react';
import ShiftInput from './ShiftInput';
import { useStore } from '../store/useStore';
import { Edit2, Copy, Check } from 'lucide-react';
import { STANDARD_ROLES, getRoleBadgeInfo } from '../data/constants';
import { useEmployeeRoleName } from '../hooks/useEmployeeRoleName';
import { parseShiftForCell, calculateEmployeeWeeklyHours, validateEmployeeSchedule } from '../utils/shiftHelper';

// So sánh lịch theo GIÁ TRỊ: view tháng ở cha tạo object mới mỗi render,
// so sánh tham chiếu sẽ vô hiệu hóa memo.
const schedShallowEqual = (a, b) => {
  if (a === b) return true;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => a[k] === b[k]);
};

const EmployeeRow = memo(({ 
  emp, 
  empSched, 
  idx, 
  absoluteRowIdx, 
  handleShiftChange, 
  isAdmin, 
  canEdit,
  days,
  isDraft
}) => {
  const canEditShifts = canEdit ?? isAdmin;
  const customName = useEmployeeRoleName(emp);
  const updateEmployee = useStore(state => state.updateEmployee);
  
  const [isEditingName, setIsEditingName] = useState(false);
  const [editName, setEditName] = useState(emp.name);
  
  const [isEditingRole, setIsEditingRole] = useState(false);
  const [editRole, setEditRole] = useState(emp.role || emp.type);
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyId = (e) => {
    e.stopPropagation();
    if (!emp.id) return;
    const textToCopy = emp.id;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 1500);
      }).catch(() => fallbackCopy(textToCopy));
    } else {
      fallbackCopy(textToCopy);
    }
  };

  const fallbackCopy = (text) => {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1500);
    } finally {
      document.body.removeChild(textArea);
    }
  };

  const handleNameBlur = () => {
    setIsEditingName(false);
    if (editName !== emp.name && editName.trim()) {
      updateEmployee(emp.id, { name: editName.trim() });
    } else {
      setEditName(emp.name);
    }
  };

  const handleRoleBlur = () => {
    setIsEditingRole(false);
    if (editRole !== (emp.role || emp.type) && editRole.trim()) {
      const roleInfo = STANDARD_ROLES.find(r => r.id === editRole.trim()) || { type: 'STFT', defaultMaxH: 48 };
      updateEmployee(emp.id, { 
        role: editRole.trim(), 
        type: roleInfo.type, 
        maxH: roleInfo.defaultMaxH 
      });
    } else {
      setEditRole(emp.role || emp.type);
    }
  };

  const handleKeyDown = (e, blurFn) => {
    if (e.key === 'Enter') blurFn();
  };

  const isMonthView = days.length > 7;

  // Tính toán trực tiếp tổng giờ & tổng số ca từ lịch thực tế (bao gồm ca chi viện nếu là dòng CH gốc)
  const { totalHours, totalShifts, homeHours, coveringHours, allHours, allShifts } = calculateEmployeeWeeklyHours(
    emp, 
    empSched, 
    days, 
    { includeCovering: !emp.isBorrowedTo }
  );
  const pendingHours = Math.max(0, (allHours || 0) - totalHours);
  const pendingShifts = Math.max(0, (allShifts || 0) - totalShifts);

  // Validate theo rules (PT min/max, FT min hours/shifts)
  const validation = validateEmployeeSchedule(emp, totalHours, totalShifts, isMonthView);

  return (
    <tr className="hover:bg-slate-50 group/row h-[38px]">
      {/* STT */}
      <td className="hidden sm:table-cell text-center text-slate-400 font-mono text-xs min-w-[48px] w-[48px] max-w-[48px] sticky left-0 z-10 group-hover/row:bg-slate-50 bg-white border-r border-b border-slate-300 p-0">
        {idx + 1}
      </td>

      {/* Mã Nhân Viên - Click to Copy & Selectable */}
      <td 
        onClick={handleCopyId}
        title={copiedId ? "Đã copy mã NV!" : "Bấm để sao chép mã NV"}
        className="hidden lg:table-cell text-center font-mono text-slate-700 text-xs min-w-[96px] w-[96px] max-w-[96px] sticky left-[48px] z-10 group-hover/row:bg-slate-50 border-r border-b border-slate-300 bg-white shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)] p-0 align-middle select-all select-text cursor-pointer hover:bg-blue-50/80 hover:text-blue-700 transition-colors"
      >
        <div className="flex items-center justify-center gap-1 w-full px-1 group/copy">
          <span className="font-semibold">{emp.id}</span>
          {copiedId ? (
            <span className="text-emerald-600 text-[10px] font-bold flex items-center animate-in zoom-in">
              <Check size={12} className="text-emerald-600" />
            </span>
          ) : (
            <Copy size={11} className="opacity-0 group-hover/copy:opacity-70 group-hover/row:opacity-40 text-slate-400 hover:text-blue-600 flex-shrink-0 transition-opacity" />
          )}
        </div>
      </td>

      {/* Họ và Tên */}
      <td className="min-w-[125px] sm:min-w-[150px] md:min-w-[192px] w-[125px] sm:w-[150px] md:w-[192px] max-w-[125px] sm:max-w-[150px] md:max-w-[192px] sticky left-0 sm:left-[48px] lg:left-[144px] z-10 group-hover/row:bg-slate-50 border-r border-b border-slate-300 bg-white shadow-[3px_0_6px_-2px_rgba(0,0,0,0.12)] p-0">
        <div className="flex flex-col justify-center h-full">
          <div className="flex items-center gap-1 w-full overflow-hidden px-1">
            {isEditingName ? (
              <input 
                autoFocus
                className="w-full text-sm font-bold text-slate-800 border-b-2 border-blue-500 outline-none bg-white px-1"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                onBlur={handleNameBlur}
                onKeyDown={e => handleKeyDown(e, handleNameBlur)}
              />
            ) : (
              <div 
                className={`font-bold text-slate-800 min-w-0 flex items-center gap-1 ${
                  isAdmin && !emp.isBorrowedTo && !emp.workspaceRoleId ? 'cursor-pointer hover:bg-slate-200 px-1 -ml-1 rounded group/name' : ''
                }`}
                title={isAdmin && !emp.isBorrowedTo && !emp.workspaceRoleId ? "Click để sửa họ tên" : emp.name}
                onClick={() => { if (isAdmin && !emp.isBorrowedTo) setIsEditingName(true); }}
              >
                {/* Trên điện thoại cho tên xuống 2 dòng để phân biệt người (tên riêng thường ở cuối) */}
                <span className="min-w-0 line-clamp-2 sm:line-clamp-1 break-words leading-tight text-[13px] sm:text-sm">{emp.name}</span>
                {isAdmin && !emp.isBorrowedTo && (
                  <Edit2 size={12} className="opacity-0 group-hover/name:opacity-100 text-blue-500 flex-shrink-0" />
                )}
                {/* NV làm chung nhiều cửa hàng: SM cần biết người này có thể đang có ca ở cửa hàng khác (02/12/2026) */}
                {String(emp.dept || '').includes(',') && (
                  <span className="shrink-0 rounded border border-violet-300 bg-violet-50 px-1 text-[11px] font-semibold text-violet-800"
                    aria-label={`Làm chung ${String(emp.dept).split(",").length} cửa hàng: ${emp.dept}`} title={`Làm chung các cửa hàng: ${String(emp.dept).split(',').map(s => s.trim()).join(', ')}`}>
                    {String(emp.dept).split(',').filter(s => s.trim()).length} CH
                  </span>
                )}
                {emp.isBorrowedTo && (
                  <span className="text-xs text-orange-600 font-normal italic ml-1 flex-shrink-0">
                    (Hỗ trợ)
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </td>

      {/* Vị trí / Loại hình */}
      <td 
        className="hidden lg:table-cell min-w-[96px] w-[96px] max-w-[96px] text-center align-middle sticky z-10 group-hover/row:bg-slate-50 border-r border-b border-slate-300 bg-white shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)] p-0" 
        style={{ left: '336px' }}
      >
        {isEditingRole ? (
          <select 
            autoFocus
            className="w-full bg-white text-slate-700 px-1 py-0.5 rounded text-[10px] font-bold border-2 border-blue-500 outline-none"
            value={editRole}
            onChange={e => setEditRole(e.target.value)}
            onBlur={handleRoleBlur}
            onKeyDown={e => handleKeyDown(e, handleRoleBlur)}
          >
            {STANDARD_ROLES.map(r => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        ) : (
          (() => {
            const badge = getRoleBadgeInfo(emp.role || emp.type);
            return (
              <span 
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${badge.badgeCls} group/role ${
                  isAdmin && !emp.isBorrowedTo && !emp.workspaceRoleId ? 'cursor-pointer hover:brightness-95' : ''
                }`}
                title={isAdmin && !emp.isBorrowedTo && !emp.workspaceRoleId ? "Click để sửa vị trí" : ''}
                onClick={() => { if (isAdmin && !emp.isBorrowedTo && !emp.workspaceRoleId) setIsEditingRole(true); }}
              >
                <span className="truncate">{customName || badge.id}</span>
                {isAdmin && !emp.isBorrowedTo && !emp.workspaceRoleId && (
                  <Edit2 size={10} className="opacity-0 group-hover/role:opacity-100 text-blue-500 flex-shrink-0" />
                )}
              </span>
            );
          })()
        )}
      </td>
      
      {/* Dynamic Day Shift Cells */}
      {days.map((day, dIdx) => {
        const rawVal = empSched[day] ?? '';
        const { display, colorClass } = parseShiftForCell(emp, rawVal);
        
        return (
          <td key={day} className={`p-0 border-r border-b border-slate-300 ${colorClass}`}>
            <ShiftInput 
              value={display}
              rawValue={display === '' ? '' : rawVal}
              onChange={(newVal) => handleShiftChange(emp, day, newVal)}
              rowIndex={absoluteRowIdx}
              colIndex={dIdx}
              readOnly={!canEditShifts}
              isDraft={isDraft}
              empName={emp.name}
              empId={emp.id}
              dayLabel={day}
            />
          </td>
        );
      })}
      
      {/* Total Hours Cell with Dynamic Warning Badges */}
      <td className={`text-center font-bold border-b border-slate-300 relative group/totalcell ${
        validation.hasErrors 
          ? 'bg-red-100 text-red-700 font-extrabold cursor-help' 
          : validation.hasWarnings 
            ? 'bg-amber-50 text-amber-800 font-semibold cursor-help' 
            : totalHours === 0 
              ? 'text-slate-400 bg-slate-50' 
              : 'text-emerald-700 bg-emerald-50/50'
      }`}>
        <div className="flex flex-col items-center justify-center leading-tight py-0.5">
          <div className="flex items-center justify-center gap-1">
            {validation.hasErrors && <span className="text-[11px] text-red-600 animate-pulse">⚠️</span>}
            {!validation.hasErrors && validation.hasWarnings && <span className="text-[11px] text-amber-500">⚡</span>}
            <span>{totalHours}h</span>
            {validation.isFT && !isMonthView && (
              <span className="text-[10px] font-normal text-slate-500">({totalShifts}ca)</span>
            )}
          </div>
          {coveringHours > 0 && !isMonthView && (
            <span className="text-[10px] font-medium text-amber-700 tracking-tight leading-none mt-0.5">
              ({homeHours}h + {coveringHours}h CV)
            </span>
          )}
          {pendingHours > 0 && (
            <span
              className="text-[10px] font-semibold text-slate-600 bg-white/80 border border-dashed border-slate-400 px-1 rounded leading-tight mt-0.5"
              title={`Đã chốt ${totalHours}h • Còn +${pendingHours}h (${pendingShifts} ca) nhân viên đăng ký chờ chốt`}
            >
              +{pendingHours}h ĐK
            </span>
          )}
        </div>

        {/* Warning Tooltip */}
        {(validation.warnings.length > 0 || pendingHours > 0) && (
          <div className="absolute right-full top-1/2 -translate-y-1/2 mr-1 hidden group-hover/totalcell:block bg-slate-900 text-white text-[11px] font-medium py-2 px-3 rounded-xl shadow-2xl z-30 whitespace-nowrap pointer-events-none border border-slate-700 min-w-[200px] text-left">
            <div className="font-bold text-amber-300 border-b border-slate-700 pb-1 mb-1 flex items-center gap-1">
              <span>CHI TIẾT & QUY CHUẨN XẾP CA:</span>
            </div>
            <ul className="space-y-1 text-slate-200">
              {pendingHours > 0 && (
                <li className="flex items-start gap-1.5 text-sky-300">
                  <span>•</span>
                  <span>Đã chốt: {totalHours}h ({totalShifts} ca) • Chờ chốt: +{pendingHours}h ({pendingShifts} ca ĐK)</span>
                </li>
              )}
              {validation.warnings.map((w, wIdx) => (
                <li key={wIdx} className={`flex items-start gap-1.5 ${w.type === 'error' ? 'text-red-300' : 'text-amber-200'}`}>
                  <span>•</span>
                  <span>{w.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </td>
    </tr>
  );
}, (prevProps, nextProps) => {
  return (
    schedShallowEqual(prevProps.empSched, nextProps.empSched) && 
    prevProps.emp === nextProps.emp && 
    prevProps.idx === nextProps.idx && 
    prevProps.isAdmin === nextProps.isAdmin && 
    prevProps.canEdit === nextProps.canEdit && 
    prevProps.absoluteRowIdx === nextProps.absoluteRowIdx && 
    prevProps.days === nextProps.days &&
    prevProps.isDraft === nextProps.isDraft
  );
});

export default EmployeeRow;
