import { db } from './client';

function mapShelf(row) {
  if (!row) return null;
  return {
    id: row.id,
    storeId: row.store_id,
    code: row.code,
    name: row.name || '',
    assigneeId: row.assignee_id || '',
    notifyDays: row.notify_days == null ? 3 : Number(row.notify_days),
    dueDate: row.due_date || '',
    createdBy: row.created_by || '',
    createdAt: row.created_at
  };
}

function mapShelfItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    shelfId: row.shelf_id,
    storeId: row.store_id,
    productName: row.product_name,
    sku: row.sku || '',
    qty: row.qty == null ? '' : row.qty,
    expiryDate: row.expiry_date || '',
    expiryDate2: row.expiry_date_2 || '',
    expiryTime: row.expiry_time || '', expiryTime2: row.expiry_time_2 || '', averageSalesPerHour: row.average_sales_per_hour ?? '', triagePolicy: row.triage_policy || {},
    note: row.note || '',
    updatedBy: row.updated_by || '',
    updatedAt: row.updated_at
  };
}

export async function getShelves(opts = {}) {
  try {
    let q = db().from('store_shelves').select('*').order('code', { ascending: true });
    if (opts.assigneeId) q = q.ilike('assignee_id', `%${opts.assigneeId}%`);
    else if (opts.storeId) q = q.eq('store_id', opts.storeId);
    const { data, error } = await q;
    if (error) {
      console.error('Lỗi lấy kệ:', error);
      throw error;
    }
    return (data || []).map(mapShelf);
  } catch (err) {
    console.error('Lỗi lấy kệ:', err);
    throw err;
  }
}

export async function getShelfItems(opts = {}) {
  try {
    if (opts.shelfIds && opts.shelfIds.length === 0) return [];
    let q = db().from('shelf_items').select('*').order('product_name', { ascending: true });
    if (opts.storeId) q = q.eq('store_id', opts.storeId);
    else if (opts.shelfIds?.length) q = q.in('shelf_id', opts.shelfIds);
    const { data, error } = await q;
    if (error) {
      console.error('Lỗi lấy hàng kệ:', error);
      throw error;
    }
    return (data || []).map(mapShelfItem);
  } catch (err) {
    console.error('Lỗi lấy hàng kệ:', err);
    throw err;
  }
}

export async function saveShelf(shelf) {
  const row = {
    store_id: shelf.storeId,
    code: shelf.code,
    name: shelf.name || '',
    assignee_id: shelf.assigneeId || null,
    notify_days: shelf.notifyDays == null ? 3 : Number(shelf.notifyDays),
    due_date: shelf.dueDate || null
  };
  if (shelf.id) {
    const { data, error } = await db().from('store_shelves').update(row).eq('id', shelf.id).select().single();
    if (error) {
      if (/due_date|schema cache|column/i.test(error.message || '')) {
        const { due_date: _due_date, ...rest } = row;
        const retry = await db().from('store_shelves').update(rest).eq('id', shelf.id).select().single();
        if (retry.error) throw retry.error;
        return mapShelf({ ...retry.data, due_date: shelf.dueDate || '' });
      }
      throw error;
    }
    return mapShelf(data);
  }
  const { data, error } = await db().from('store_shelves').insert([row]).select().single();
  if (error) {
    if (/due_date|schema cache|column/i.test(error.message || '')) {
      const { due_date: _due_date, ...rest } = row;
      const retry = await db().from('store_shelves').insert([rest]).select().single();
      if (retry.error) throw retry.error;
      return mapShelf({ ...retry.data, due_date: shelf.dueDate || '' });
    }
    throw error;
  }
  return mapShelf(data);
}

export async function deleteShelf(id) {
  const { error } = await db().from('store_shelves').delete().eq('id', id);
  if (error) throw error;
}

export async function replaceShelfItems(shelfId, storeId, rows, empId) {
  const payload = (rows || [])
    .filter(r => String(r.productName || '').trim())
    .map(r => ({
      shelf_id: shelfId,
      store_id: storeId,
      product_name: String(r.productName).trim(),
      sku: String(r.sku || '').trim() || null,
      qty: r.qty === '' || r.qty == null || isNaN(Number(r.qty)) ? null : Number(r.qty),
      expiry_date: r.expiryDate || null,
      expiry_date_2: r.expiryDate2 || null,
      expiry_time: r.expiryTime || null,
      expiry_time_2: r.expiryTime2 || null,
      average_sales_per_hour: r.averageSalesPerHour === '' || r.averageSalesPerHour == null ? null : Number(r.averageSalesPerHour),
      triage_policy: r.triagePolicy || {},
      note: r.note || '',
      updated_by: empId || null
    }));

  // 1. Thử gọi RPC atomic (BUG-02 fix)
  const { data: rpcData, error: rpcErr } = await db().rpc('replace_shelf_items_atomic', {
    p_shelf_id: shelfId,
    p_store_id: storeId,
    p_items: payload,
    p_updated_by: empId || ''
  });

  if (!rpcErr) {
    return (rpcData || []).map(mapShelfItem);
  }

  // Never delete data as a fallback for a missing/misconfigured RPC.
  throw rpcErr;
}

/** NV tự tạo bảng kiểm date cho chính mình (RPC create_self_shelf, migration 20261203000002). */
export async function createSelfShelf({ storeId, name, dueDate }) {
  const { data, error } = await db().rpc('create_self_shelf', { p_store_id: storeId, p_name: name || '', p_due_date: dueDate || null });
  if (error) {
    const msg = error.message || '';
    if (/SELF_SHELF_LIMIT/.test(msg)) throw new Error('Hôm nay bạn đã tự tạo 20 bảng, nhờ SM tạo thêm.');
    if (/SELF_SHELF_WRONG_STORE/.test(msg)) throw new Error('Chỉ tạo được bảng ở cửa hàng bạn đang làm.');
    if (/create_self_shelf|function|schema cache|PGRST202/i.test(msg)) throw new Error('Máy chủ chưa bật chức năng NV tự tạo bảng. Báo Admin chạy SQL 20261203000002.');
    throw error;
  }
  return mapShelf(Array.isArray(data) ? data[0] : data);
}
