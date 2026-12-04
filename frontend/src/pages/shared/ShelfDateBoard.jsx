import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2, Search, CalendarClock, Save, Eye, X, Pencil } from 'lucide-react';
import ShelfTriagePanel from '../../components/shelves/ShelfTriagePanel';
import ShelfBulkAssign from '../../components/shelves/ShelfBulkAssign';
import ShelfQuickAdd from '../../components/shelves/ShelfQuickAdd';
import SelfShelfCreate from '../../components/shelves/SelfShelfCreate';
import CheckListField from '../../components/shelves/CheckListField';
import { addListToRows, missingExpiryCount, parseCheckList } from '../../utils/checkList';
import { productCatalog } from '../../utils/quickShelfEntry';
import { addCodesToRows, clearPendingShelfCodes, getPendingShelfCodes } from '../../utils/scanToShelf';
import { deptIncludes } from '../../utils/shiftHelper';
import { staffKind } from '../../utils/dashboardOverview';
import ConfirmModal from '../../components/modals/ConfirmModal';
import { useStore } from '../../store/useStore';
import { isOpsManager, canPickStore as canPickAnyStore, getUserDepts } from '../../lib/authSession';
import { getStoreLabel } from '../../utils/scheduleAnnotations';
import { useShallow } from 'zustand/react/shallow';
import { toast } from '../../components/ui/toastStore';
import {
  DEFAULT_NOTIFY_DAYS,
  collectExpiryAlerts,
  dueToneClass,
  emptyShelfItemRow,
  shelfCheckMeta,
  toShelfItemRow
} from '../../utils/shelfExpiry';
import {
  FIELD_CLS,
  Field,
  StoreSelect,
  ExpiryAlertBanner,
  ShelfItemTable
} from '../../components/shelves/ShelfDateUi';

// ─── Modal Xem Chi Tiết (Read-only) ───────────────────────────────────────────
function ShelfDetailModal({ shelf, items, empName, onClose }) {
  if (!shelf) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Chi tiết kệ: {shelf.name || shelf.code}
            </h3>
            <p className="text-xs text-slate-500">
              Mã kệ: {shelf.code} • Phụ trách: {empName(shelf.assigneeId)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {items.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">Chưa có sản phẩm nào trên kệ</p>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 text-left">Tên sản phẩm</th>
                    <th className="px-3 py-2 text-center w-24">Số lượng</th>
                    <th className="px-3 py-2 text-center w-28">Hạn sử dụng</th>
                    <th className="px-3 py-2 text-left">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it) => (
                    <tr key={it.id || it.productName}>
                      <td className="px-3 py-2 font-medium text-slate-800">{it.productName}</td>
                      <td className="px-3 py-2 text-center text-slate-600">{it.qty ?? '—'}</td>
                      <td className="px-3 py-2 text-center text-slate-600">
                        {it.expiryDate
                          ? new Date(it.expiryDate).toLocaleDateString('vi-VN')
                          : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{it.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 text-xs text-slate-400 text-right">
          Dữ liệu do <span className="font-semibold text-slate-600">{empName(shelf.assigneeId)}</span> nhập — chỉ đọc
        </div>
      </div>
    </div>
  );
}

export default function ShelfDateBoard() {
  const { user, employees, stores, shelves, shelfItems, saveShelf, deleteShelf, saveShelfItems, createSelfShelf } = useStore(useShallow((s) => ({ user: s.user, employees: s.employees, stores: s.stores, shelves: s.shelves, shelfItems: s.shelfItems, saveShelf: s.saveShelf, deleteShelf: s.deleteShelf, saveShelfItems: s.saveShelfItems, createSelfShelf: s.createSelfShelf })));
  const isManager = isOpsManager(user);
  const canPickStore = canPickAnyStore(user);

  const [filterStore, setFilterStore] = useState(user?.dept || '');
  const [selectedId, setSelectedId] = useState(null);
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterEmp, setFilterEmp] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [shelfToDelete, setShelfToDelete] = useState(null);
  const [form, setForm] = useState({
    id: null,
    code: '',
    assigneeId: [],
    name: '',
    dueDate: '',
    notifyDays: DEFAULT_NOTIFY_DAYS
  });

  // Mã chuyển từ trang "Quét mã vạch" (chờ người dùng mở bảng kệ cần nhập rồi bấm Thêm).
  const [pendingCodes, setPendingCodes] = useState(() => getPendingShelfCodes());
  const dropPending = () => { clearPendingShelfCodes(); setPendingCodes([]); };
  const [selfOpen, setSelfOpen] = useState(false);
  const [checkText, setCheckText] = useState(''); // SM: danh sách SP cần kiểm khi giao việc

  // State cho modal xem chi tiết
  const [detailShelf, setDetailShelf] = useState(null);

  const activeStore = canPickStore ? filterStore : (user?.dept || '');

  useEffect(() => {
    if (!canPickStore) {
      if (user?.dept && filterStore !== user.dept) setFilterStore(user.dept);
      return;
    }
    const valid = (stores || []).some(s => s.id === filterStore);
    if (!valid && stores[0]?.id) setFilterStore(stores[0].id);
  }, [canPickStore, user?.dept, stores, filterStore]);

  const changeStore = (id) => {
    setFilterStore(id);
    setSelectedId(null);
    setFilterEmp('');
    setForm(f => ({ ...f, assigneeId: [] }));
  };

  const storeEmps = useMemo(
    // Gồm cả NV làm chung nhiều cửa hàng ("A,B"); bỏ người đã nghỉ và Admin (OFC).
    () => (employees || []).filter(e => (!activeStore || deptIncludes(e.dept, activeStore)) && e.isActive !== false && staffKind(e) !== 'ADMIN'),
    [employees, activeStore]
  );

  const empName = useCallback((ids) => {
    if (!ids) return 'Chưa giao';
    return ids.split(',').map(id => (employees || []).find(e => e.id === id)?.name || id).join(', ');
  }, [employees]);
  const storeLabel = getStoreLabel(stores, activeStore) || 'Chưa chọn cửa hàng';

  const storeShelves = useMemo(() => {
    let list = (shelves || []).filter(s => !activeStore || s.storeId === activeStore);
    if (!isManager) list = list.filter(s => s.assigneeId && s.assigneeId.split(',').includes(user?.id));
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(s => {
        const emp = empName(s.assigneeId).toLowerCase();
        const items = (shelfItems || []).filter(i => i.shelfId === s.id);
        const hitItem = items.some(i =>
          (i.productName || '').toLowerCase().includes(q) || (i.sku || '').toLowerCase().includes(q)
        );
        return s.code.toLowerCase().includes(q) || (s.name || '').toLowerCase().includes(q) || emp.includes(q) || hitItem;
      });
    }
    if (filterEmp) list = list.filter(s => s.assigneeId && s.assigneeId.split(',').includes(filterEmp));
    return list;
  }, [shelves, shelfItems, activeStore, isManager, user?.id, search, filterEmp, empName]);

  const filteredShelves = useMemo(() => {
    if (filterStatus === 'all') return storeShelves;
    return storeShelves.filter(s => {
      const m = shelfCheckMeta(s, shelfItems);
      if (filterStatus === 'soon') return m.warn > 0;
      if (filterStatus === 'late') return m.due.key === 'late';
      if (filterStatus === 'done') return m.due.key === 'done';
      if (filterStatus === 'pending') return m.items.length === 0;
      return true;
    });
  }, [storeShelves, shelfItems, filterStatus]);

  const alerts = useMemo(
    () => collectExpiryAlerts(storeShelves, shelfItems),
    [storeShelves, shelfItems]
  );

  const openShelf = (shelf) => {
    setSelectedId(shelf.id);
    // Đọc store mới nhất (vừa lưu danh sách SP khi giao việc thì biến shelfItems của lần render này còn cũ).
    const existing = (useStore.getState().shelfItems || []).filter(i => i.shelfId === shelf.id);
    setRows(existing.length ? existing.map(toShelfItemRow) : [emptyShelfItemRow()]);
    setTimeout(() => {
      document.getElementById('shelf-editor-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // NV tự tạo bảng (SM dặn miệng) → mở luôn; có mã chờ từ trang Quét thì thêm luôn vào bảng mới.
  const handleCreateSelf = async (args) => {
    const saved = await createSelfShelf(args);
    if (!saved) return;
    setSelectedId(saved.id);
    if (pendingCodes.length) {
      const catalog = productCatalog((shelfItems || []).filter(i => (shelves || []).some(sh => sh.id === i.shelfId && sh.storeId === saved.storeId)));
      setRows(addCodesToRows([], pendingCodes, catalog));
      toast.success(`Đã tạo "${saved.name}" với ${pendingCodes.length} mã. Nhập hạn dùng rồi bấm Lưu bảng.`);
      dropPending();
    } else {
      setRows([emptyShelfItemRow()]);
      toast.success(`Đã tạo "${saved.name}". Ghi date rồi bấm Lưu bảng.`);
    }
    setTimeout(() => document.getElementById('shelf-editor-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const openDetail = (shelf) => {
    const items = (shelfItems || []).filter(i => i.shelfId === shelf.id);
    setDetailShelf({ shelf, items });
  };

  const editShelf = (shelf) => {
    setForm({
      id: shelf.id,
      code: shelf.code,
      assigneeId: shelf.assigneeId ? shelf.assigneeId.split(',') : [],
      name: shelf.name || '',
      dueDate: shelf.dueDate || '',
      notifyDays: shelf.notifyDays || DEFAULT_NOTIFY_DAYS
    });
    setTimeout(() => {
      document.getElementById('shelf-assign-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const selected = filteredShelves.find(s => s.id === selectedId) || storeShelves.find(s => s.id === selectedId) || null;

  const handleAssignTask = async () => {
    if (!activeStore) return toast.error('Chọn cửa hàng');
    if (!form.assigneeId || form.assigneeId.length === 0) return toast.error('Chọn ít nhất 1 nhân viên');
    if (!form.name.trim()) return toast.error('Nhập tên quầy / kệ');
    if (!form.dueDate) return toast.error('Chọn hạn nộp trên lịch');
    const slug = form.name.trim().replace(/\s+/g, '-').slice(0, 16) || 'KE';
    const code = form.id ? form.code : `${slug}-${String(Date.now()).slice(-4)}`.toUpperCase();
    try {
      const saved = await saveShelf({
        id: form.id,
        storeId: activeStore,
        code: code,
        name: form.name.trim(),
        assigneeId: form.assigneeId.join(','),
        dueDate: form.dueDate,
        notifyDays: form.notifyDays === '' || form.notifyDays == null ? DEFAULT_NOTIFY_DAYS : Number(form.notifyDays)
      });
      // Có danh sách SP cần kiểm → lưu sẵn vào bảng (hạn để trống) để NV mở ra là thấy.
      const list = parseCheckList(checkText).items;
      if (list.length) {
        const existing = (useStore.getState().shelfItems || []).filter(i => i.shelfId === saved.id).map(toShelfItemRow);
        const catalog = productCatalog((shelfItems || []).filter(i => storeShelves.some(sh => sh.id === i.shelfId)));
        await saveShelfItems(saved.id, addListToRows(existing, list, catalog));
        setCheckText('');
        toast.success(`Đã giao "${saved.name}" kèm ${list.length} sản phẩm cần kiểm.`);
      } else if (form.id) toast.success('Đã cập nhật kệ!');
      setForm({ id: null, code: '', assigneeId: [], name: '', dueDate: '', notifyDays: DEFAULT_NOTIFY_DAYS });
      openShelf(useStore.getState().shelves.find(sh => sh.id === saved.id) || saved);
    } catch (e) {
      toast.error(e.message || 'Không lưu được. Kiểm tra kết nối.');
    }
  };

  const handleSaveRows = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await saveShelfItems(selected.id, rows);
      // BUG-15 fix: sync lại rows từ store sau khi lưu để đảm bảo id đúng
      const freshItems = (useStore.getState().shelfItems || []).filter(i => i.shelfId === selected.id);
      if (freshItems.length) setRows(freshItems.map(toShelfItemRow));
      toast.success('✅ Đã lưu bảng date kệ: ' + (selected.name || selected.code));
    } catch (e) {
      toast.error('❌ Không lưu được: ' + (e.message || 'Kiểm tra kết nối mạng và thử lại.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full min-h-full shrink-0 p-4 sm:p-6 space-y-4">
      {pendingCodes.length > 0 && !selected && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 p-3 text-sm" data-testid="scan-pending-banner">
          <p className="mr-auto font-semibold text-blue-900">Có <b>{pendingCodes.length} mã</b> từ trang Quét mã vạch. Bấm <b>Mở bảng</b> ở kệ cần nhập để thêm vào{!isManager ? ', hoặc tạo bảng mới' : ''}.</p>
          {!isManager && <button type="button" onClick={() => setSelfOpen(true)} data-testid="scan-pending-new" className="min-h-10 rounded-lg bg-blue-600 px-3 font-bold text-white">Tạo bảng mới</button>}
          <button type="button" onClick={dropPending} className="min-h-10 rounded-lg px-3 font-bold text-slate-600 hover:bg-white">Bỏ</button>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-800">{isManager ? 'Kệ & date — giao việc' : 'Kệ được giao'}</h1>
          <p className="text-sm text-slate-500">
            {isManager
              ? 'Chọn nhân viên → tên quầy/kệ → hạn nộp → giao nhiệm vụ.'
              : 'Kiểm tra date hàng trên kệ, ghi vào bảng rồi Lưu trước hạn nộp.'}
          </p>
        </div>
        {canPickStore ? (
          <label className="text-sm font-semibold text-slate-600 min-w-[220px]">
            Cửa hàng
            <StoreSelect stores={stores} value={activeStore} onChange={changeStore} />
          </label>
        ) : (
          <div className="text-sm font-semibold text-slate-600">Cửa hàng: {storeLabel}</div>
        )}
      </div>

      {!isManager && (
        <SelfShelfCreate
          storeIds={getUserDepts(user)}
          storeLabel={id => getStoreLabel(stores, id) || id}
          onCreate={handleCreateSelf}
          open={selfOpen}
          onOpenChange={setSelfOpen}
          hint={pendingCodes.length ? `${pendingCodes.length} mã vừa quét sẽ được thêm vào bảng mới.` : ''}
        />
      )}

      {isManager && activeStore && (
        <ShelfBulkAssign storeId={activeStore} storeLabel={storeLabel} employees={storeEmps} existingShelves={storeShelves}
          saveShelf={saveShelf} defaultNotifyDays={DEFAULT_NOTIFY_DAYS} />
      )}

      {isManager && (
        <div id="shelf-assign-form" className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="text-sm font-black text-slate-800 mb-3">{form.id ? `Sửa nhiệm vụ kệ: ${form.name}` : `Giao nhiệm vụ tại ${storeLabel}`}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <Field label="1. Nhân viên (chọn nhiều)">
              <div className="mt-1 border border-slate-200 rounded-xl max-h-48 overflow-y-auto p-1 bg-white">
                {storeEmps.length === 0 ? <div className="p-2 text-xs text-slate-400">Không có NV</div> : storeEmps.map(e => (
                  <label key={e.id} className="flex items-center gap-2 py-1.5 px-2 hover:bg-slate-50 cursor-pointer rounded-lg transition-colors">
                    <input type="checkbox" className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4" checked={form.assigneeId.includes(e.id)} onChange={(ev) => {
                      const newIds = ev.target.checked ? [...form.assigneeId, e.id] : form.assigneeId.filter(id => id !== e.id);
                      setForm({ ...form, assigneeId: newIds });
                    }} />
                    <span className="text-sm font-medium text-slate-700">{e.name}</span>
                  </label>
                ))}
              </div>
            </Field>
            <Field label="2. Quầy / kệ (nhập tên)">
              <input className={FIELD_CLS} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Kệ mát trái, quầy A1..." />
            </Field>
            <Field label="3. Hạn nộp">
              <input type="date" className={FIELD_CLS} value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })} />
            </Field>
            <div className="flex gap-2 w-full">
              {form.id && (
                <button type="button" onClick={() => setForm({ id: null, code: '', assigneeId: [], name: '', dueDate: '', notifyDays: DEFAULT_NOTIFY_DAYS })} className="flex items-center justify-center h-[42px] px-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-sm font-bold transition-colors w-1/3">
                  Hủy
                </button>
              )}
              <button type="button" onClick={handleAssignTask} className={`flex items-center justify-center gap-2 h-[42px] px-4 text-white rounded-xl text-sm font-bold transition-colors ${form.id ? 'bg-indigo-600 hover:bg-indigo-700 w-2/3' : 'bg-blue-600 hover:bg-blue-700 w-full'}`}>
                {form.id ? <Save size={16} /> : <CalendarClock size={16} />} 
                {form.id ? 'Lưu thay đổi' : 'Giao nhiệm vụ'}
              </button>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-500 mt-4">
            Báo NV trước khi HSD còn
            <input type="number" min={0} max={14} className="w-14 border rounded-lg px-1.5 py-1 outline-none focus:ring-2 focus:ring-blue-500" value={form.notifyDays} onChange={e => setForm({ ...form, notifyDays: e.target.value })} />
            ngày
          </label>
          <CheckListField value={checkText} onChange={setCheckText} />
        </div>
      )}

      <ShelfTriagePanel shelves={storeShelves} items={shelfItems} />
      <ExpiryAlertBanner alerts={alerts} />

      <div className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap gap-2 items-center">
        <div className="relative basis-full sm:basis-auto flex-1 min-w-0 sm:min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            aria-label="Tìm kệ, nhân viên hoặc sản phẩm"
            className="w-full min-h-11 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-sm"
            placeholder="Tìm kệ, NV, tên SP, mã SP..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        {isManager && (
          <select aria-label="Lọc theo nhân viên" className="flex-1 sm:flex-initial min-w-0 min-h-11 border rounded-xl px-3 py-2 text-sm" value={filterEmp} onChange={e => setFilterEmp(e.target.value)}>
            <option value="">Tất cả NV</option>
            {storeEmps.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <select aria-label="Lọc theo trạng thái" className="flex-1 sm:flex-initial min-w-0 min-h-11 border rounded-xl px-3 py-2 text-sm" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
          <option value="all">Tất cả trạng thái</option>
          <option value="pending">Chưa kiểm tra</option>
          <option value="done">Đã nộp</option>
          <option value="late">Trễ hạn nộp</option>
          <option value="soon">Hàng gần hết hạn</option>
        </select>
        <span className="text-xs text-slate-500">{filteredShelves.length} kệ</span>
      </div>

      {filteredShelves.length === 0 ? (
        <p className="bg-white border border-slate-200 rounded-2xl px-4 py-8 text-center text-sm text-slate-600">
          {storeShelves.length === 0 ? 'Chưa có nhiệm vụ kệ.' : 'Không có kệ nào khớp bộ lọc. Hãy đổi từ khóa hoặc trạng thái.'}
        </p>
      ) : (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-auto">
        <p className="sm:hidden px-3 pt-2 text-xs text-slate-500">Kéo ngang để xem đủ cột →</p>
        <table className="w-full text-sm min-w-[800px]">
          <thead className="bg-slate-50 text-slate-600 text-left">
            <tr>
              <th className="px-3 py-2.5">Quầy / kệ</th>
              <th className="px-3 py-2.5">Nhân viên</th>
              <th className="px-3 py-2.5">Hạn nộp</th>
              <th className="px-3 py-2.5">Kiểm tra</th>
              <th className="px-3 py-2.5">Hàng HSD</th>
              <th className="px-3 py-2.5 w-52 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {filteredShelves.map(shelf => {
              const m = shelfCheckMeta(shelf, shelfItems);
              const isOwner = shelf.assigneeId && shelf.assigneeId.split(',').includes(user?.id);
              return (
                <tr key={shelf.id} className={`border-t border-slate-100 ${selectedId === shelf.id || form.id === shelf.id ? 'bg-blue-50/50' : 'hover:bg-slate-50'}`}>
                  <td className="px-3 py-2 font-bold text-slate-800">{shelf.name || shelf.code}{shelf.createdBy && <span className="ml-1.5 whitespace-nowrap rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700" title="Nhân viên tự tạo khi SM dặn miệng">NV tự tạo</span>}</td>
                  <td className="px-3 py-2 text-slate-600">{empName(shelf.assigneeId)}</td>
                  <td className={`px-3 py-2 font-semibold ${dueToneClass(m.due.key)}`}>{shelf.dueDate || '—'}<div className="text-[11px] font-normal">{m.due.label}</div></td>
                  <td className="px-3 py-2 text-slate-600">{m.items.length} món{m.lastSaved ? ` · ${String(m.lastSaved).slice(0, 10)}` : ''}</td>
                  <td className="px-3 py-2">{m.warn > 0 ? <span className="font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full text-xs">{m.warn} cảnh báo</span> : <span className="text-slate-400">OK</span>}</td>
                  <td className="px-3 py-2 flex items-center justify-end gap-1.5">
                    {/* Manager: Xem chi tiết */}
                    {isManager && (
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 font-bold hover:bg-indigo-100 transition-colors"
                        onClick={() => openDetail(shelf)}
                      >
                        <Eye size={13} /> Xem
                      </button>
                    )}
                    {/* Nhân viên được giao: Mở bảng nhập */}
                    {(isOwner || isManager) && (
                      <button
                        type="button"
                        className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold hover:bg-blue-100 transition-colors"
                        onClick={() => openShelf(shelf)}
                      >
                        Mở bảng
                      </button>
                    )}
                    {isManager && (
                      <>
                        <button type="button" className="text-slate-400 hover:text-blue-600 p-1.5 rounded-lg hover:bg-blue-50 transition-colors ml-1" onClick={() => editShelf(shelf)} title="Sửa thông tin kệ">
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer" onClick={() => setShelfToDelete(shelf)} title="Xóa kệ">
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      {selected && (
        <div id="shelf-editor-panel" className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md pb-3 mb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <div className="font-black text-slate-800">Bảng date · {selected.name || selected.code}</div>
                <div className="text-xs text-slate-500">NV {empName(selected.assigneeId)} · hạn nộp {selected.dueDate || '—'}</div>
                {missingExpiryCount(rows) > 0 && (
                  <div className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800" data-testid="missing-expiry">
                    Còn {missingExpiryCount(rows)} sản phẩm chưa nhập hạn
                  </div>
                )}
              </div>
              {filteredShelves.length > 1 && (
                <select
                  aria-label="Đổi nhanh kệ đang nhập"
                  value={selected.id}
                  onChange={(e) => {
                    const nextShelf = filteredShelves.find(s => s.id === e.target.value) || storeShelves.find(s => s.id === e.target.value);
                    if (nextShelf) openShelf(nextShelf);
                  }}
                  className="border border-blue-200 bg-blue-50/80 text-blue-700 rounded-xl px-2.5 py-1.5 text-xs font-bold outline-none cursor-pointer"
                >
                  {filteredShelves.map(s => (
                    <option key={s.id} value={s.id}>Đổi kệ: {s.name || s.code}</option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setRows([...rows, emptyShelfItemRow()])} className="px-3 py-2 border rounded-xl text-sm font-bold hover:bg-slate-50 cursor-pointer">+ Dòng</button>
              <button type="button" disabled={saving} onClick={handleSaveRows} className="flex items-center gap-1 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold disabled:opacity-50 cursor-pointer">
                <Save size={15} /> {saving ? 'Đang lưu' : 'Lưu bảng'}
              </button>
            </div>
          </div>
          {pendingCodes.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-blue-300 bg-blue-50 p-3" data-testid="scan-pending-add">
              <p className="mr-auto text-sm font-semibold text-blue-900">Thêm <b>{pendingCodes.length} mã</b> vừa quét vào bảng này? (số lần quét = số lượng, hạn dùng bạn nhập sau)</p>
              <button type="button" onClick={dropPending} className="min-h-11 rounded-xl px-3 text-sm font-bold text-slate-600 hover:bg-white">Bỏ</button>
              <button type="button" data-testid="scan-pending-confirm" onClick={() => {
                setRows(addCodesToRows(rows, pendingCodes, productCatalog((shelfItems || []).filter(i => storeShelves.some(sh => sh.id === i.shelfId)))));
                toast.success(`Đã thêm ${pendingCodes.length} mã. Nhập hạn dùng rồi bấm Lưu bảng.`);
                dropPending();
              }} className="min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-black text-white">Thêm vào bảng này</button>
            </div>
          )}
          <ShelfQuickAdd rows={rows} onChange={setRows} catalog={productCatalog((shelfItems || []).filter(i => storeShelves.some(sh => sh.id === i.shelfId)))} />
          <ShelfItemTable rows={rows} onChange={setRows} notifyDays={selected.notifyDays} />
        </div>
      )}

      {/* Modal xem chi tiết read-only */}
      {detailShelf && (
        <ShelfDetailModal
          shelf={detailShelf.shelf}
          items={detailShelf.items}
          empName={empName}
          onClose={() => setDetailShelf(null)}
        />
      )}

      {/* Modal xác nhận xóa kệ hàng */}
      <ConfirmModal
        isOpen={!!shelfToDelete}
        onClose={() => setShelfToDelete(null)}
        title="Xóa kệ hàng"
        message={`Bạn có chắc chắn muốn xóa kệ "${shelfToDelete?.name || shelfToDelete?.code}"?\n\n⚠️ Toàn bộ danh sách sản phẩm và date của kệ này sẽ bị xóa khỏi hệ thống.`}
        variant="danger"
        confirmText="Xác nhận xóa"
        onConfirm={async () => {
          if (!shelfToDelete) return;
          try {
            await deleteShelf(shelfToDelete.id);
            setSelectedId(id => id === shelfToDelete.id ? null : id);
            toast.success('Đã xóa kệ hàng thành công');
            setShelfToDelete(null);
          } catch (e) {
            toast.error('Không thể xóa: ' + (e.message || 'Lỗi không xác định'));
          }
        }}
      />
    </div>
  );
}
