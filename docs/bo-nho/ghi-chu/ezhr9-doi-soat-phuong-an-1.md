# Quyết Định Đã Chốt: Phương Án 1 — Đối Soát Giờ Vào / Giờ Ra Từng Phút Qua File Excel ezHR9

- **Ngày chốt:** `2026-11-01`
- **Lý do chọn:** ezHR9 là hệ thống nhân sự do HQ quản trị (cửa hàng không có API key trực tiếp). Nâng cấp bộ đọc Excel ezHR9 sẵn có giúp chuẩn số liệu lương 100%, bắt chính xác đi muộn/về sớm từng phút mà không cần xin quyền IT trụ sở.
- **Thứ tự thực hiện đã thống nhất:** Hoàn thành **Lộ trình khắc phục 3 Đợt gọn & an toàn** trước → triển khai **Phương án 1 ezHR9** ngay sau đó.

## Phạm vi Phương án 1 (Triển khai ngay sau 3 Đợt vá lỗi logic)
1. **Đọc cặp `Giờ vào (Check-in)` – `Giờ ra (Check-out)` từ file Excel chi tiết của ezHR9:**
   - Mở rộng `ezhrAttendanceParser.js` & bảng `public.attendance` lưu thêm `check_in`, `check_out`, `late_minutes`, `early_minutes`, `punch_status` (`OK` | `LATE` | `EARLY` | `LATE_EARLY` | `MISSING_IN` | `MISSING_OUT`).
   - Đối chiếu trực tiếp với khung giờ ca đã chốt trong `schedules` (ví dụ ca `06:00–14:00`, chấm `07:00–13:00` → `Thực tế: 6h`, `Đi muộn: 60p`, `Về sớm: 60p`; kể cả đi lệch khung `08:00–16:00` đủ `8h` vẫn bắt đúng `Đi muộn: 120p`).
2. **Hiển thị trực quan trên Bảng công (`Timesheet.jsx` & `EmployeeTimesheet.jsx`) & Trang chủ nhân viên:**
   - Đưa nút **"Nhập công ezHR9"** ra ngoài thanh công cụ chính (không giấu trong thẻ `<details>`).
   - Hiển thị huy hiệu đi muộn / về sớm / thiếu vân tay ngay trên ô công + thống kê tổng phút muộn/sớm trong kỳ.
   - Cảnh báo cho nhân viên ngày bị lệch/thiếu vân tay kèm nút chuyển nhanh sang gửi giải trình Bù công trước hạn chốt sổ.
3. **Chiều ngược lại (App → ezHR9):**
   - Bổ sung nút **"Xuất file phân ca mẫu ezHR9"** từ lịch tuần/tháng đã duyệt để quản lý import lên ezHR9 nếu cần, không phải nhập lịch 2 nơi.
