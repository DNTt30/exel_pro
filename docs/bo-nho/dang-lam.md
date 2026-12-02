# Việc Đang Làm & Bàn Giao (`docs/bo-nho/dang-lam.md`)

Cập nhật lần cuối: `2026-11-01`

## ✅ Vừa hoàn thành: Lộ trình khắc phục 3 Đợt gọn & an toàn (từ Kiểm toán luồng logic)
- [x] **Đợt 1 — Vá 7 lỗi `Critical` gây gãy nghiệp vụ:**
  1. `B-C1` & `B-C2`: Chặn đổi ca chéo ngày khi bên nhận đã có ca chốt (`validateCrossDaySwap` ở `shiftHelper.js`, `aiDecisionEngine.js`, `ShiftSwapModal.jsx`, SQL `guard_swap_transition`) và cho phép SM duyệt đổi ca trên tuần `approved` qua GUC `app.approved_swap_write` trong `guard_schedule_lock` (`supabase/migrations/20261101000000_logic_flow_fixes.sql`).
  2. `C-C1`: Chuẩn hóa `calculateCycleConfirmedHours` (`timesheetValues.js`) cho Part-time 91h, bỏ fallback nhân bản 1 tuần ở `EmployeeFeedback.jsx` & `PTOvertimeModal.jsx`, tự nạp đủ tuần & `attendance` của kỳ `26→25`.
  3. `C-C2`: Gỡ chặn RLS cho `shift = 'XAC_NHAN_CONG'` (`status = 'confirmed'`), tính đúng `AL`/`PL` (`8h`), `AL_H`/`PL_H` (`4h`), `{ actualHours: 0 }` (`0h`), mở khung xác nhận từ ngày 25 đến 17h30 ngày 10 tháng sau và gắn `MonthConfirmCard.jsx` lên `EmployeeTimesheet.jsx`.
  4. `C-C3` & `D-H4`: Neo khóa hạn bù công 17h30 ngày 10 theo chu kỳ lương `26→25` (`getFeedbackCycleDeadline`, `isFeedbackDateExpired`, `getFeedbackMinDate` trong `dateHelper.js`) và dùng giờ Local `formatISODate`.
  5. `C-C4`: Sửa `FeedbackCB.jsx` & `scheduleSlice.js` không ghi đè ca Thứ 2 (`T2`) khi duyệt đơn `XAC_NHAN_CONG` / `91h` và luôn gọi `deleteAttendanceCell` khi duyệt bù công ngày lẻ.
  6. `D-C5`: Loại ca chưa chốt (`confirmed === false`) khỏi `totalHours` trong `copilotContext.js` và gắn nhãn `(đăng ký chờ duyệt)`.
- [x] **Đợt 2 — Đa cửa hàng (`belongsToStore`), Ca chi viện trong Bảng công & Xuất báo cáo:**
  1. `A-H1`: Tách chuỗi đa cửa hàng `"VN0485, VN0497"` ở `useGroupedEmployees.js`, `Dashboard.jsx`, `EmployeeDemographicsWidget.jsx`, `Employees.jsx`, `ShiftSwapModal.jsx`.
  2. `B-H1`, `B-H2`, `B-H4`: Tách công nhân sự chi viện (`isBorrowedTo` + `getCoveringStore`) trong `useTimesheetValues.js` / `Timesheet.jsx`; chặn đổi ca trên ca `:reg` / chi viện; làm sạch `covering_store` & `:reg` và giữ đăng ký tuần mới khi "Chép tuần" + sửa `colSpan={4}` ở `Schedule.jsx`.
  3. `C-H2` & `D-M1`: Căn đủ `W = 7 + N + 24` cột tổng hợp + đếm ca đêm `22-6` qua `getRawShift` ở `exportPayroll.js`; unwrap object `{ shift }` trong `parseShiftTimeRange`.
- [x] **Đợt 3 — Phân quyền Hạ vai trò SM, Realtime `store_shelves` & Giữ mốc `loginAt`:**
  1. `A-H2` & `A-H3`: Hạ quyền SM xóa đồng bộ `role` và `jobTitle` ở `Employees.jsx`; chuẩn hóa bổ nhiệm/gỡ CHT ở `Stores.jsx`; bổ sung kiểm tra đa cửa hàng `can_manage_store` cho RPC `admin_reset_employee_password_flag`.
  2. `A-H4`, `D-H5`, `D-M1`: Giữ nguyên `loginAt` gốc khi `initializeData()` trong `useStore.js`; đổi bảng Realtime `shelves` → `store_shelves`; merge `loadAttendanceRange` theo khoảng ngày không xóa cache kỳ khác; đọc state tươi sau khi lưu ở `ShelfDateBoard.jsx`.
- **Bằng chứng Eval (`2026-11-01`):**
  - `npx oxlint`: **0 warnings, 0 errors** (341 files).
  - `npx vitest run`: **103/103 test suites PASS** (`1,071 passed`, `0 failed`, bao gồm bộ test mới `src/tests/logicFlowFixes.test.js`).
  - `npm run build`: **PASS** (`1.86s`, `2,343 modules`).

## 🚧 Bước tiếp theo (Sẵn sàng triển khai ngay)
- [ ] **Phương án 1 — Đối soát Giờ Vào / Giờ Ra từng phút qua file Excel ezHR9 + Xuất file mẫu ca import ezHR9** (chi tiết thiết kế tại `docs/bo-nho/ghi-chu/ezhr9-doi-soat-phuong-an-1.md`).
- [ ] **Giao diện tối giản (01/12/2026):** Đã xong Trang chủ nhân viên, thanh điều hướng, cỡ chữ tối thiểu (kiểm chứng local, chưa deploy). Quyết định: giữ nhãn C&B/OFF, chữ cân bằng cho điện thoại. Đã tạo agent `ui-ux-tester` (quét 20 trang × 5 thiết bị, lần chạy đầu 100/100, 0 lỗi chặn; báo cáo `artifacts/ui-ux/BAO_CAO_UIUX.md`). Đã sửa 3 vòng theo báo cáo (0 lỗi chặn). Tiếp theo: lỗi trung bình còn lại → luồng Bù công từng bước → Đợt 2 (quản lý). Chi tiết `docs/bo-nho/ghi-chu/ui-toi-gian-de-dung.md`.

- [ ] **SM tự chốt lịch (01/12/2026):** bỏ bước "Gửi duyệt" OFC. Đã làm & kiểm chứng local: migration `supabase/migrations/20261201000000_sm_self_finalize_schedule.sql` (PostgreSQL tạm: `scripts/test_sm_finalize_db.py` PASS), `WeekFlowBar.jsx` nút "Chốt lịch"/"Mở lại để sửa", vitest 1075 passed, e2e 22/22. **Chưa áp dụng migration lên Supabase, chưa deploy frontend** — frontend mới cần migration chạy trước, nếu không SM bấm Chốt sẽ bị server từ chối. Quyết định: `ghi-chu/quy-tac-xep-lich.md`.
- Cũng đã làm 01/12: bỏ gợi ý "(mặc định: 1)" ở ô mật khẩu; sandbox bỏ Google Fonts (`vite.config.js`) → e2e `agent-draft` đạt lại.
- [ ] **Lịch nhân viên (02/12/2026):** chỉ cửa hàng mình + bảng cả tuần gọn (điện thoại & máy tính). Kiểm chứng local: vitest 1077 passed, e2e 22/22, quét UI 5 thiết bị đạt. Chưa deploy.
- [ ] **Header mobile (02/12/2026):** thu gọn tên cửa hàng (tối đa 150px, cắt "…"), bỏ nút "Cài App" khỏi header (vẫn trong menu bên), ẩn tên người dùng ở avatar trên điện thoại. Bộ quét UI giờ luôn dùng tên 40 ký tự + logo; 100/100 đạt. Chưa deploy.
- [ ] **Xem lịch khi mất mạng (02/12/2026):** SW mở bản lưu nếu mạng chập chờn quá 4 giây (`public/sw.js`); tuần chưa lưu trên máy báo rõ thay vì bảng trống; thanh offline ghi giờ cập nhật. Kiểm chứng: `e2e/offline-schedule.pw.js` (sandbox) + `npm run test:offline` (bản build thật có SW, tắt mạng mở lại được app). Chưa thử đăng nhập thật trên điện thoại khi mất mạng; chưa deploy.
- [ ] **02/12/2026 (tiếp):** (1) Vuốt cuộn: bộ quét `npm run test:scroll` (chạm-kéo thật qua CDP, 4 thiết bị cảm ứng × 20 trang); bỏ khung cuộn lồng trên điện thoại ở Chấm công QL, Lịch tuần NV, Bù công NV → 80/80 vuốt tới cuối/về đầu, không kẹt. Sandbox quét có 15 nhân viên. (2) Chuông thông báo bị bảng lịch che: header bỏ `backdrop-blur`, z-40; test `e2e/notification-panel.pw.js`. (3) Lịch ca NV mặc định mở tuần này (trừ `?week=`), chọn tuần bằng lịch tháng `WeekPicker.jsx`. (4) 02/12: WeekPicker (lịch tháng, popover gắn `<body>` position fixed để không bị che) thay mọi bộ chọn tuần dạng danh sách: Toolbar (Lịch ca SM/AM/Admin; bỏ ô chọn tuần trùng trên đầu bảng), Dashboard (chế độ Tuần), Lịch NV (bảng, Ca của tôi đầu + cuối). Kỳ công tháng dùng `MonthPicker.jsx` (lưới 12 tháng, thay danh sách tháng thả xuống): Dashboard (3 chỗ, mặc định chế độ Tháng) và Chấm công QL. Test `e2e/week-picker.pw.js` 5 trang × 2 thiết bị. (5) Cảnh báo thiếu người THEO GIỜ (yêu cầu người dùng 02/12: "cần biết giờ nào còn thiếu người"): `utils/hourlyCoverage.js` thay badge "Thiếu N ca" ở đầu cột ngày Lịch ca SM; mọi ca (4h/6h/lệch/HC=8-17/ca gãy) tính theo giờ phủ, chỉ ca đã xếp; tách khoảng theo ranh giới ca định biên; chỉ hiện khi xem 1 cửa hàng. Sửa `calculateStaffingGap` đếm NV nhiều cửa hàng "A,B". Chuông thông báo vẫn dùng cách đếm ca cũ. Chưa deploy.

- [x] **02/12/2026 — Dọn thư mục:** người dùng xác nhận đã chạy migration 20261101 + 20261201 lên Supabase (chưa tự kiểm chứng). Xóa `artifacts/` cũ (giữ `release/` backup schema, zip 17/10, `ui-ux/BAO_CAO_UIUX.md`), `legacy_sql_scripts/`, 6 file `docs/sql_*.sql` đã chạy. SQL cũ mà test DB cục bộ cần dời sang `scripts/fixtures/` (`legacy_sql/`, catchup). Giữ nguyên `supabase/migrations/`. Test DB cục bộ dừng ở migration 20260929 (cần extension `supabase_vault`, Postgres local không có) — hạn chế có sẵn.

- [ ] **02/12/2026 — Đăng ký rảnh nhiều ca:** xong code + test (unit, e2e sandbox NV & SM); sửa luôn lỗi nút "✓ Chốt ca" không lưu khi chọn đúng ca đăng ký. Chưa thử trên Supabase thật, đã commit `495e660b` (chưa push). Quy tắc: [quy-tac-xep-lich](../../ghi-chu/quy-tac-xep-lich.md).
