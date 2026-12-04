# Quy tắc xếp lịch

Cập nhật: 01/12/2026.
Trạng thái: Quyết định hiện hành; mức hoàn thành phải đối chiếu kiểm thử và phát hành.
Nguồn: Yêu cầu chỉ xếp ca NV đăng ký và các trả lời xác nhận của người dùng về giới hạn đêm, giờ nghỉ, quyền ghi đè.

- Gợi ý xếp lịch chỉ sử dụng những ca/khung giờ nhân viên đã đăng ký. Không tự xếp người OFF hoặc chưa đăng ký vào ca.
- Tính độ phủ theo khoảng thời gian thực, không chỉ đếm mã ca. Cần báo cả thiếu và dư người để quản lý điều chỉnh; phần định biên tăng cường phải có giải thích.
- Nghỉ giữa ca: 12 giờ. Tối đa 3 đêm liên tiếp. Đây là cấu hình vận hành đã được người dùng chọn, không phải kết luận rằng app kiểm tra đầy đủ mọi quy định pháp luật.
- Kiểm tra lịch sửa tay và lịch đề xuất phải dùng cùng bộ quy tắc; quyền và ràng buộc lưu cần được bảo vệ phía server.
- Với vượt giờ, thiếu giờ nghỉ và vượt giới hạn đêm: chặn theo quy tắc; Admin được ghi đè trong phạm vi cho phép, bắt buộc lý do và nhật ký. Không suy rộng ngoại lệ này sang mọi lỗi hoặc mọi quyền.
- Người có thể chi viện được đưa ra để quản lý quyết định, không tự kéo người OFF từ cửa hàng khác.
- Dữ liệu lịch, phân biệt chưa xếp/OFF, cửa hàng gốc và `covering_store` phải giữ theo [AGENTS.md](../AGENTS.md). Định mức giờ dùng các hằng số và hàm chung hiện có.
- Luồng bot thử nghiệm 20/10 lưu đề xuất vào bản nháp riêng, không ghi lịch chính thức. Giới hạn số ca cấu hình theo tuần không thay thế giới hạn giờ/ca hiện có. Nháp thiếu người được giữ để xem xét với thông báo rõ; trùng giờ/vượt giới hạn chặn lưu trên UI. API nháp chưa deploy; xem [hướng dẫn](../docs/AGENT_SCHEDULING.md) và kết quả local.
- Ngày 21/10, người dùng chọn phạm vi bot thật là **VN0500**, sau đó yêu cầu deploy. Bot dùng quyền riêng chỉ đọc dữ liệu xếp lịch và lưu nháp; không cấp quyền quản lý để thay thế. Đã triển khai, kiểm chứng Auth/API thật; chạy lại CLI giữ nguyên revision 1. Nháp tuần 26/10 chưa có ca vì thiếu đăng ký, không tự điền ca hoặc công bố.

- **Chốt lịch (quyết định 01/12/2026):** đơn vị không dùng OFC duyệt lịch. SM bấm **Chốt lịch** → lịch có hiệu lực (status `approved`, hiển thị "Đã chốt"), khóa sửa ô, nhân viên nhận thông báo. Sửa lịch đã chốt: **Mở lại để sửa** bắt buộc lý do (≥3 ký tự) → về Nháp, nhân viên được báo kèm lý do; sửa xong chốt lại. Chỉ AM/Admin còn quyền "Từ chối" (giữ tương thích). Server: migration `20261201000000_sm_self_finalize_schedule.sql`; kiểm thử `scripts/test_sm_finalize_db.py`.

- **Nhân viên xem lịch (quyết định 02/12/2026):** nhân viên chỉ thấy lịch cửa hàng mình làm việc (`visibleDeptIds`); nhân viên chưa gán cửa hàng không thấy cửa hàng nào. Người chi viện vẫn hiện ở ngày hỗ trợ. Xem lịch dạng **cả tuần** (tên + 7 ngày), trên điện thoại dùng `StoreWeekSchedule.jsx`; bảng máy tính bỏ cột STT/Mã NV/Vị trí/Cửa hàng/Số ca.
- **Đăng ký rảnh nhiều ca (quyết định 02/12/2026, người dùng: "rảnh cả 2 ca 3 ca tùy SM xếp"):** NV chọn 1 hoặc nhiều ca/ngày (Sáng/Chiều/Đêm, ca khác, hoặc tự nhập giờ như 8-16) trong `AvailabilityPicker.jsx`. Lưu `{shift: ca đầu, options: [...], registered: true, confirmed: false}`; 1 ca thì giữ dạng cũ. SM chạm ô → "✓ Chốt <ca>" chọn 1 ca; bộ xếp lịch chọn tối đa 1 ca/người/ngày theo chỗ thiếu. Không cần migration (server chỉ kiểm tra `shift`). Đã kiểm chứng: unit + e2e sandbox; chưa thử trên Supabase thật.

## Quyết định đã thay thế
- **Đã cũ (thay 02/12/2026):** nhân viên thấy cả các cửa hàng cùng SM; điện thoại xem lịch cửa hàng theo từng ngày (`StoreDaySchedule`, đã xóa).
- **Đã cũ (thay bằng quyết định 01/12/2026):** SM "Gửi duyệt" → OFC/AM/Admin "Duyệt/Từ chối" mới có hiệu lực. App không có giao diện OFC riêng, không có danh sách lịch chờ duyệt.

- **Đã cũ:** mức nghỉ 11 giờ. Người dùng đã chọn nâng lên **12 giờ**; không tái sử dụng 11 giờ khi viết code hoặc test mới.
- **Đã cũ:** tự động lấy người rảnh/OFF để lấp thiếu. Yêu cầu sau đó giới hạn gợi ý vào ca đã đăng ký; chi viện cần quản lý quyết định.

Kết quả đã kiểm chứng: [ket-qua-kiem-tra.md](ket-qua-kiem-tra.md). Công việc còn dở: [dang-lam.md](../dang-lam.md).
- **Định biên mặc định & cảnh báo thiếu người (quyết định người dùng 02/12/2026):** cửa hàng chưa cài định biên thì mỗi ca (6-14, 14-22, 22-6) cần **1 người**; cảnh báo khi đó = giờ nào chưa có ai ("chưa có ai"). Cửa hàng đã cài số lớn hơn thì cảnh báo ghi "có X/cần Y". Ca không cài trong định biên đã lưu = 0 người. Ca nối nhau (6-10 + 10-14) tính là 1 người có mặt mỗi giờ. Thay mặc định cũ 2-2-1. Sửa định biên: nút "Sửa định biên" trên Lịch ca (Admin/AM).
