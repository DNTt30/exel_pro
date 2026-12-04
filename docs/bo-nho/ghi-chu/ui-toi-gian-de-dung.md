# Kế hoạch giao diện tối giản, dễ dùng cho người ít dùng công nghệ

Cập nhật: 01/12/2026 · Nguồn: yêu cầu người dùng + khảo sát code `frontend/src` · Trạng thái: **Đợt 0 (một phần) + Đợt 1 (Trang chủ, điều hướng) đã làm & kiểm chứng local**; phần còn lại là đề xuất.
Nền tảng: định hướng đã có tại `ghi-chu/dinh-huong-san-pham.md` (rõ ràng, ít màu, dễ dùng trên điện thoại).

## Hiện trạng đo được (01/12/2026)
- Chữ quá nhỏ: `text-[8px]` 7 chỗ, `[9px]` 34, `[10px]` 191, `[11px]` 216, `text-xs` 672. Nặng nhất `EmployeeSchedule.jsx` (53 chỗ chữ ≤11px, 26 nút).
- Trang chủ nhân viên `EmployeeHome.jsx`: 4 thẻ số liệu nhiều màu ("Giờ đăng ký chờ xếp", "Ngày còn trống"...) — người dùng phải tự suy ra việc cần làm.
- Thuật ngữ khó: `OFF` (52), `C&B` (18), `Dashboard` (12), `KPI` (8), "Real-time Tracker", "Sổ tay AI".
- Menu nhân viên 7 mục, quản lý tới 11 mục; thanh dưới mobile 5 mục, nhãn "Kệ & Date".
- Trang trí dư: 63 gradient, 62 animation, 77 `uppercase`.
- Có sẵn để tận dụng: `components/ui/Button.jsx` (min-h-11, 3 biến thể), `EmployeeStartGuide.jsx`, `HelpDrawer.jsx`.

## Nguyên tắc thiết kế
1. Mỗi màn hình trả lời 1 câu hỏi: "Hôm nay tôi làm ca nào?", "Tôi cần làm gì?".
2. Chữ tối thiểu 14px (nội dung), 12px chỉ cho ghi chú phụ; vùng bấm ≥ 44px.
3. Nút có chữ + biểu tượng, không dùng nút chỉ có icon cho thao tác chính.
4. Tiếng Việt đời thường, không viết tắt; màu chỉ dùng cho trạng thái (xanh = xong, vàng = chờ, đỏ = cần xử lý).
5. Thao tác quan trọng: 1 nút chính rõ ràng mỗi màn; xác nhận bằng hộp thoại có chữ, có "Hoàn tác" khi được.
6. Thông báo lỗi nói cách khắc phục, không hiện mã lỗi kỹ thuật.

## Lộ trình (ưu tiên nhân viên trước, quản lý sau)

### Đợt 0 — Nền tảng (1–2 ngày)
- Token cỡ chữ/khoảng cách/màu trạng thái trong `index.css`; chuẩn hóa `Button` (thêm `size="lg"`), tạo `Card`, `EmptyState`, `ConfirmDialog` dùng chung.
- Từ điển nhãn `data/uiLabels.js`: OFF → "Nghỉ", Bù công C&B → "Xin sửa công", Dashboard → "Tổng quan", Kệ & Date → "Kiểm hạn dùng", Sổ tay AI → "Sổ tay & hỏi đáp".
- Lint/test chặn tái phát: test quét `text-[8|9|10px]` trong `pages/employee`.

### Đợt 1 — Nhân viên (3–5 ngày)
- **Trang chủ** `EmployeeHome.jsx`: thẻ lớn "Ca tiếp theo" (ngày, giờ, cửa hàng, làm cùng ai) → danh sách "Việc cần làm" (đăng ký ca tuần sau trước hạn X, xác nhận công tháng, đơn đổi ca chờ bạn, hàng sắp hết hạn). Gộp 4 thẻ số thành 1 dòng tóm tắt.
- **Lịch ca** `EmployeeSchedule.jsx`: mặc định chế độ "Lịch của tôi" dạng danh sách theo ngày trên mobile; đăng ký ca = chọn ngày → chọn ca có sẵn (nút to), bỏ nhập tay. Lịch cả cửa hàng chuyển sang tab phụ.
- **Chấm công/Xin sửa công**: luồng từng bước (1. chọn ngày → 2. chọn lý do → 3. gửi), hiện hạn chót bằng chữ ("Còn 3 ngày, hạn 17h30 ngày 10/12").
- **Điều hướng**: thanh dưới 4 mục (Trang chủ · Lịch · Công · Thêm); Hồ sơ, Sổ tay, Kiểm hạn dùng vào "Thêm".
- **Chế độ chữ lớn** trong Hồ sơ (lưu localStorage, đổi `font-size` gốc).

### Đợt 2 — Quản lý cửa hàng (4–6 ngày)
- **Tổng quan** `Dashboard.jsx` (1080 dòng): đầu trang là "Việc cần duyệt hôm nay" (đổi ca, sửa công, đăng ký chờ chốt) với nút Duyệt/Từ chối ngay tại chỗ; biểu đồ/KPI thu vào "Xem phân tích".
- **Xếp lịch** `Schedule.jsx`: gom 23 nút thành 3 nút chính (Tạo nháp · Kiểm tra · Chốt lịch) + menu "Khác"; cảnh báo vi phạm (nghỉ 12h, 3 đêm) bằng câu đầy đủ.
- Menu quản lý nhóm thành: Hằng ngày (Tổng quan, Lịch, Công, Duyệt đơn) / Quản lý (Nhân viên, Cửa hàng) / Cài đặt.

### Đợt 3 — Trợ giúp & hoàn thiện (2–3 ngày)
- Gợi ý ngắn "?" cạnh từng chức năng (tận dụng `HelpDrawer`), hướng dẫn lần đầu 3 bước thay khối chữ dài trong `EmployeeStartGuide`.
- Giảm gradient/animation/`uppercase`; tôn trọng `prefers-reduced-motion`.
- Kiểm tra tương phản (WCAG AA), thử với màn 360px.

## Cách kiểm chứng
- Mỗi đợt: `npx vitest run`, `npm run build`, Playwright chụp 360px/1280px các trang đổi.
- Thử thật với 3–5 nhân viên ít dùng công nghệ: giao 3 nhiệm vụ (xem ca mai, đăng ký ca tuần sau, xin sửa công) — đo số người làm được không cần hỏi, thời gian, chỗ bị kẹt.
- Không đổi logic nghiệp vụ (quy tắc ca `:reg`/`confirmed`, hạn 17h30 ngày 10) — chỉ đổi trình bày.

## Quyết định của người dùng (01/12/2026)
- **Giữ nguyên nhãn quen thuộc** ("C&B", "OFF", "Bù công C&B"...) — nhân viên đã quen. Bảng đổi tên ở Đợt 0 **bị hủy**.
- **Không bật chữ lớn mặc định**: nhân viên chủ yếu dùng điện thoại → cỡ chữ cân bằng (đủ đọc, không làm vỡ bố cục).
- Làm luôn Đợt 0 + Đợt 1.
- Ràng buộc có sẵn: Lịch ca nhân viên **mặc định tab Lịch cửa hàng** (e2e `mobile-layout.pw.js`) — không đổi sang "Lịch của tôi".

## Kết quả đã làm (01/12/2026, kiểm chứng local)
- `EmployeeHome.jsx`: thứ tự mới Đầu trang → Việc cần làm → **Ca tiếp theo** (chữ to) → 2 nút chính → 1 thẻ "Giờ trong tuần" (gộp 4 ô, giữ `data-testid`) → lối tắt → lịch 7 ngày. Nút ≥44–48px, chữ ≥12px, bỏ gradient/uppercase; cảnh báo hạn đăng ký bấm được để mở đăng ký.
- `AppLayout.jsx`: thanh dưới giữ 5 mục cũ, icon 22px, nhãn 11px, vùng bấm 48px, bỏ phóng to/nhấp nháy; nút menu có `aria-label`; menu bên chữ 14px.
- Toàn app: `text-[8px]`/`[9px]` → `[10px]`; trang nhân viên (trừ bảng lịch dày) `[10px]` → `[11px]`. `index.css` tôn trọng `prefers-reduced-motion`.
- Test chặn tái phát: `frontend/src/tests/uiReadability.test.js`.
- Eval: vitest 1074 passed/7 skipped; build PASS; oxlint sạch; Playwright `employee-home` + `mobile-layout` 8/8 (desktop + mobile 390px).
- Chưa làm: luồng Bù công từng bước, Đợt 2 (quản lý), Đợt 3. Chưa thử với nhân viên thật; chưa deploy.

## Đợt sửa theo báo cáo ui-ux-tester (01/12/2026, kiểm chứng local)
- Đã sửa: thanh lọc Lịch ca QL vừa màn 360–390 (`Toolbar.jsx`, chọn tuần trong `Schedule.jsx`); header: nút AI/chuông/Đóng menu có tên + 44px, Đăng xuất & huy hiệu Live ẩn trên mobile (Đăng xuất vẫn ở menu); bảng Nhân viên/Cửa hàng/Bù công có `min-w` + "Kéo ngang…"; Kệ: trạng thái trống ra ngoài bảng; nhãn ô nhập (Bù công, Nhật ký, Đổi mật khẩu, Kệ); nút hiện/ẩn mật khẩu; bỏ ô tìm kiếm ở bảng công cá nhân; màu ca 6-14 `#047857`, 10-18 `#b45309`; câu lỗi kết nối tiếng Việt có dấu.
- Số đo (100 lượt): lỗi chặn 3→0, nút nhỏ 1188→834, tương phản thấp 470→253, nút không tên 87→20, ô thiếu nhãn 90→5.
- Chờ người dùng quyết: gợi ý "(mặc định: 1)" ở ô mật khẩu hiện tại.
- Lỗi có sẵn (không do đợt này): e2e `agent-draft.pw.js` fail vì `index.html` tải Google Fonts (yêu cầu sandbox không gọi mạng ngoài).

## Vòng sửa 2–3 theo ui-ux-tester (01/12/2026, kiểm chứng local)
- Đã sửa thêm: bảng công NV không bị bóp trên màn thấp; Kệ không bị menu dưới che; thông báo trống Bù công nằm trong khung nhìn; tên NV xuống 2 dòng trên điện thoại (Lịch ca, Chấm công); bảng Nhân viên/Cửa hàng/Nhật ký/Bù công QL cuộn theo trang trên điện thoại; tablet: cột Mã NV/Vị trí ở Lịch ca chỉ hiện từ `lg`; chú thích màu ca lấy từ `SHIFTS`; nút đổi tuần/tháng 44px; Cài đặt không hiện dấu tích xanh khi tải lỗi.
- Bộ quét bổ sung: phát hiện nút bị đẩy ra ngoài màn hình, bảng bị bóp trong khung cuộn thấp; đọc màu `oklch` qua canvas; ảnh `.full.png` kéo cao viewport; lọc `UIUX_PAGES` chịu được Git Bash đổi đường dẫn.
- Kết quả cuối: 100/100 lượt, 0 lỗi chặn; nút nhỏ 1188→807, tương phản thấp 470→239, nút không tên 87→20, ô thiếu nhãn 90→0. vitest 1074 passed; build PASS.
- Còn (trung bình/thấp, chưa làm): UX-07 Lịch ca NV nhiều nút cùng cấp, UX-09 Lịch ca QL 13 nút (Đợt 2), UX-11/12/13, UX-23 chữ slate-400 tương phản thấp, UX-25/26, UX-29. Chi tiết `artifacts/ui-ux/BAO_CAO_UIUX.md` (artifacts không commit).
