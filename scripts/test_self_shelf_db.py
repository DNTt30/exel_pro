"""NV tự tạo bảng kiểm date (migration 20261203000002) trên PostgreSQL cục bộ dùng-xong-bỏ.

Chạy: STABILITY_PG_PORT=55441 python scripts/test_self_shelf_db.py
Kế thừa dữ liệu/actor của test_operational_hardening.py (Staff A thuộc CH 'A', Staff B thuộc 'B', SM A quản lý 'A').
"""
from test_operational_hardening import sql, actor, ROOT, sm, staff, other

migration = ROOT / 'supabase/migrations/20261203000002_employee_self_shelf.sql'
sql(migration.read_text(encoding='utf-8'))
sql(migration.read_text(encoding='utf-8'))  # chạy lại không lỗi
print('MIGRATED', migration.name, '(idempotent)', flush=True)

def create(emp, store, name='Kiểm date test'):
    return sql(actor(emp, f"SELECT r.id || '|' || r.assignee_id || '|' || r.created_by || '|' || r.store_id || '|' || r.name FROM public.create_self_shelf('{store}', '{name}', NULL) r;")).splitlines()[-1]

# 1. NV tạo bảng ở CH mình: giao cho chính mình, ghi người tạo, hạn nộp mặc định hôm nay.
shelf_id, assignee, created_by, store, name = create(staff, 'A').split('|')
assert (assignee, created_by, store, name) == (staff, staff, 'A', 'Kiểm date test'), (assignee, created_by, store, name)
assert sql(f"SELECT due_date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date FROM store_shelves WHERE id='{shelf_id}'") == 't'
print('PASS staff creates own shelf in own store (assignee=self, created_by=self, due today)', flush=True)

# 2. Tên trống → tên mặc định "Kiểm date dd/mm".
blank = create(staff, 'A', '   ').split('|')
assert blank[4].startswith('Kiểm date '), blank
print('PASS blank name gets default', flush=True)

# 3. Không tạo được ở CH khác; không chèn thẳng bảng store_shelves (vẫn chỉ SM/Admin).
sql(actor(staff, "SELECT public.create_self_shelf('B', 'x', NULL);"), error='SELF_SHELF_WRONG_STORE')
sql(actor(staff, "INSERT INTO store_shelves(store_id, code, name, assignee_id) VALUES ('A', 'HACK-1', 'x', '100000002');"), error='row-level security')
sql(actor(staff, f"UPDATE store_shelves SET assignee_id='{other}' WHERE id='{shelf_id}' RETURNING id;"))  # RLS: 0 dòng, không lỗi
assert sql(f"SELECT assignee_id FROM store_shelves WHERE id='{shelf_id}'") == staff
print('PASS cannot create in other store; direct insert/update still blocked', flush=True)

# 4. NV ghi date vào bảng tự tạo; NV khác CH không ghi được; SM của CH thấy và sửa được.
sql(actor(staff, f"INSERT INTO shelf_items(shelf_id, store_id, product_name, sku, qty, expiry_date) VALUES ('{shelf_id}', 'A', 'SP 222228', '8934673222228', 3, NULL);"))
sql(actor(other, f"INSERT INTO shelf_items(shelf_id, store_id, product_name, sku, qty) VALUES ('{shelf_id}', 'A', 'x', '1', 1);"), error='row-level security')
assert sql(actor(sm, f"SELECT count(*) FROM shelf_items WHERE shelf_id='{shelf_id}';")).splitlines()[-1] == '1'
assert sql(actor(sm, f"SELECT created_by FROM store_shelves WHERE id='{shelf_id}';")).splitlines()[-1] == staff
sql(actor(sm, f"UPDATE store_shelves SET name='Kệ bánh (SM sửa)' WHERE id='{shelf_id}';"))
print('PASS staff writes items; other store staff blocked; SM sees created_by and can edit', flush=True)

# 5. Tối đa 20 bảng tự tạo / NV / ngày.
for i in range(18):
    create(staff, 'A', f'Bảng {i}')
sql(actor(staff, "SELECT public.create_self_shelf('A', 'thứ 21', NULL);"), error='SELF_SHELF_LIMIT')
print('PASS daily limit 20 self-created shelves', flush=True)

# 6. Chưa đăng nhập → không gọi được.
sql("SET ROLE anon; SELECT public.create_self_shelf('A', 'x', NULL);", error='permission denied')
print('PASS anon cannot call', flush=True)
print('ALL SELF SHELF DB TESTS PASSED', flush=True)
