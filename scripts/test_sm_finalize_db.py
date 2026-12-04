"""SM tự chốt lịch tuần (migration 20261201000000) trên PostgreSQL cục bộ dùng-xong-bỏ.

Chạy: STABILITY_PG_PORT=55439 python scripts/test_sm_finalize_db.py
Kế thừa toàn bộ dữ liệu/actor của test_operational_hardening.py (chạy lại suite đó trước).
"""
from test_operational_hardening import sql, actor, ROOT, DB, sm, staff, other, admin, save

migration = ROOT / 'supabase/migrations/20261201000000_sm_self_finalize_schedule.sql'
sql(migration.read_text(encoding='utf-8'))
sql(migration.read_text(encoding='utf-8'))  # chạy lại không lỗi
print('MIGRATED', migration.name, '(idempotent)', flush=True)

week = '2027-06-07'
def note_count(kind):
    return sql(actor(staff, f"SELECT count(*) FROM employee_notifications WHERE week_date='{week}' AND kind='{kind}';")).splitlines()[-1]

# 1. SM chốt thẳng từ Nháp (không cần gửi duyệt) → nhân viên nhận thông báo "đã chốt".
sql(actor(sm, save(staff, week, {'T2': '6-14'})))
sql(actor(sm, f"INSERT INTO schedule_weeks(store_id,week_date,status) VALUES('A','{week}','draft');"))
sql(actor(sm, f"UPDATE schedule_weeks SET status='approved' WHERE store_id='A' AND week_date='{week}';"))
assert sql(f"SELECT status FROM schedule_weeks WHERE store_id='A' AND week_date='{week}'") == 'approved'
assert note_count('schedule_approved') == '1'
assert 'đã được chốt' in sql(actor(staff, f"SELECT message FROM employee_notifications WHERE week_date='{week}' AND kind='schedule_approved';")).splitlines()[-1]
print('PASS SM finalizes draft week directly; staff notified', flush=True)

# 2. Lịch đã chốt vẫn khóa sửa ô ca.
sql(actor(sm, save(staff, week, {'T2': '14-22'}, 1)), error='WEEK_LOCKED')
print('PASS finalized week stays locked', flush=True)

# 3. Mở lại phải có lý do; có lý do thì về Nháp, sửa được, nhân viên được báo.
sql(actor(sm, f"UPDATE schedule_weeks SET status='draft', review_note='' WHERE store_id='A' AND week_date='{week}';"), error='REOPEN_REASON_REQUIRED')
sql(actor(sm, f"UPDATE schedule_weeks SET status='draft', review_note='Đổi ca T2 cho NV ốm' WHERE store_id='A' AND week_date='{week}';"))
assert sql(f"SELECT status FROM schedule_weeks WHERE store_id='A' AND week_date='{week}'") == 'draft'
assert 'Đổi ca T2 cho NV ốm' in sql(actor(staff, f"SELECT message FROM employee_notifications WHERE week_date='{week}' AND kind='schedule_changed';")).splitlines()[-1]
sql(actor(sm, save(staff, week, {'T2': '14-22'}, 1)))
sql(actor(sm, f"UPDATE schedule_weeks SET status='approved' WHERE store_id='A' AND week_date='{week}';"))
print('PASS reopen requires reason, unlocks editing, notifies staff; re-finalize works', flush=True)

# 4. Dữ liệu cũ kẹt ở "Chờ duyệt": SM chốt được hoặc rút về Nháp.
legacy = '2027-06-14'
sql(actor(sm, f"INSERT INTO schedule_weeks(store_id,week_date,status) VALUES('A','{legacy}','pending');"))
sql(actor(sm, f"UPDATE schedule_weeks SET status='approved' WHERE store_id='A' AND week_date='{legacy}';"))
print('PASS legacy pending week can be finalized by SM', flush=True)

# 5. Phân quyền: nhân viên & SM cửa hàng khác không chốt/mở được; SM không "Từ chối".
other_week = '2027-06-21'
sql(actor(sm, f"INSERT INTO schedule_weeks(store_id,week_date,status) VALUES('A','{other_week}','draft');"))
sql(actor(staff, f"UPDATE schedule_weeks SET status='approved' WHERE store_id='A' AND week_date='{other_week}';"))
assert sql(f"SELECT status FROM schedule_weeks WHERE store_id='A' AND week_date='{other_week}'") == 'draft', 'staff must not finalize'
sql(actor(sm, f"INSERT INTO schedule_weeks(store_id,week_date,status) VALUES('B','{other_week}','approved');"), error='PERMISSION_DENIED')
sql(actor(sm, f"UPDATE schedule_weeks SET status='rejected' WHERE store_id='A' AND week_date='{legacy}';"), error='PERMISSION_DENIED')
sql(actor(admin, f"UPDATE schedule_weeks SET status='draft', review_note='Admin mở lại' WHERE store_id='A' AND week_date='{legacy}';"))
print('PASS staff/other-store blocked; SM cannot reject; admin can reopen', flush=True)
print('SM_FINALIZE_OK', DB, flush=True)
