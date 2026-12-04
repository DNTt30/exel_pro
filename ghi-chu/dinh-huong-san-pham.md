# Định hướng sản phẩm

Cập nhật: 19/10/2026.
Trạng thái: Quyết định đang áp dụng; không phải xác nhận toàn bộ đã triển khai.
Nguồn: Các yêu cầu và xác nhận của người dùng trong cuộc trao đổi dự án; bản thiết kế bộ nhớ được đồng ý ngày 18/10/2026.

- App phục vụ quản lý lịch, chấm công và vận hành cho nhiều đơn vị/chuỗi. Tên mặc định được đề xuất là “Lịch Ca”; Admin có quyền điều chỉnh nhận diện và cấu hình đơn vị.
- Vai trò có thể đặt tên tùy chỉnh, trước mắt chọn nhóm quyền có sẵn thay vì xây trình cấu hình từng quyền riêng.
- Giao diện cần rõ ràng, ít màu, dễ dùng trên điện thoại. Giữ những gì cần cho quản lý theo dõi và nhân viên thao tác; gom component có chức năng giống nhau để dễ bảo trì.
- Bổ sung 19/10: tận dụng chiều ngang trang, tránh khoảng trống lớn hai bên. Áp dụng cho Sổ tay Admin/nhân viên và Cài đặt đơn vị/Vai trò; giữ padding và không tràn ngang trên mobile. Người dùng yêu cầu tiếp tục tự rà để bố cục phù hợp: gom thông tin liên quan, giảm khối trống, hướng dẫn ngắn ngay tại chức năng và dễ thấy nút lưu.
- Ưu tiên chức năng có luồng sử dụng hoàn chỉnh, lưu dữ liệu đúng và kiểm tra quyền phía server. Không hiển thị thành công khi lưu lỗi hoặc dùng số liệu minh họa như kết quả thực tế.
- TÚ mini trả lời ngắn, đúng trọng tâm, lấy nguồn Sổ tay phù hợp phạm vi và quyền của tài khoản. Công thức/định lượng không được suy đoán.
- Sửa theo phản hồi 19/10 về thống kê bịa: không đoán “mọi người thường hỏi gì” từ khả năng của trợ lý. Thống kê phải đọc lịch sử đã lưu theo quyền, nêu khoảng thời gian và giới hạn mẫu; không lấy số nhân viên/đơn chờ xử lý thay cho số lượt hỏi. Không có hoặc không tải được dữ liệu phải nói rõ; câu trả lời AI cũ không phải bằng chứng.
- Bổ sung theo câu hỏi double-click/spam 19/10: TÚ mini phải khóa gửi ngay, tránh ghi nhận trùng do bấm dồn. Giới hạn server dùng chung theo tài khoản qua nhiều tab/thiết bị. Mức triển khai ban đầu do Codex chọn: cách 3 giây giữa các lượt và tối đa 10 yêu cầu Gemini trong 60 giây; đây là giới hạn ứng dụng, không phải quota Google hoặc số người dùng duy nhất.
- Sửa theo phản hồi 19/10: ngày/giờ hiện tại là ngữ cảnh ứng dụng theo `Asia/Ho_Chi_Minh`, không đòi Sổ tay cung cấp. Câu hỏi thời gian cơ bản trả trực tiếp để không tốn Gemini; câu hỏi nghiệp vụ/lịch vẫn theo nguồn và quyền tương ứng.
- Thông báo thiếu người: trước mắt chỉ trong app, theo lựa chọn của người dùng; không tự bật gửi Telegram/email cho chức năng này.
- Đợt dọn đã được đồng ý gồm: hạn đăng ký dùng chung, xuất Excel có phạm vi rõ, checklist tự kiểm tra, nguồn công thức thống nhất, thống kê câu hỏi thật và đồng bộ trạng thái đọc thông báo.

## Trạng thái cần nói đúng

- ML và Jev vẫn thuộc phạm vi thử nghiệm/local trong công việc hiện tại; chưa có bằng chứng để ghi nhận là đã vận hành production.
- Kết quả từ dữ liệu giả không chứng minh chất lượng dự báo ở cửa hàng thật. Chỉ ghi nhận kết quả thử nghiệm cùng nguồn dữ liệu và giới hạn.
- “Sao lưu tự động” phụ thuộc vào việc mở Dashboard không đáp ứng yêu cầu sao lưu nền. Hướng xử lý đã chọn là bỏ lời hứa tự động, giữ xuất Excel và ghi rõ dữ liệu được xuất.

Quy tắc kỹ thuật gốc: [AGENTS.md](../AGENTS.md) và [skill ngữ cảnh dự án](../.agents/skills/schedule-app-context/SKILL.md). Việc chưa xong: [dang-lam.md](../dang-lam.md).
- **Thuật ngữ vai trò (người dùng xác nhận 02/12/2026):** OFC chính là Admin (quản lý khu vực/văn phòng), không phải nhân viên cửa hàng. Thống kê nhân sự cửa hàng chỉ đếm SM / Full-time / Part-time; OFC (Admin) tách riêng, không cộng vào tổng nhân viên cửa hàng. Giao diện nên ghi "Admin (OFC)" thay vì "Văn phòng".

## Hướng phát triển để sau (03/12/2026)

Nguồn: so sánh dự án với Deputy, When I Work, Homebase, 7shifts, MISA AMIS, Tanca, EasyHRM, Scandit, DLC Scan (03/12/2026). Người dùng chọn làm ngay **quét mã vạch bằng camera** (đã làm, xem `dang-lam.md`), các mục dưới **để phát triển sau**. Trạng thái: đề xuất, chưa làm.

1. **Gợi ý xếp lịch tự động:** từ đăng ký rảnh + định biên + quy tắc (nghỉ 12h, ≤3 đêm, PT 23h/91h) tạo lịch nháp, SM chỉ duyệt/sửa. Hiện app chỉ kiểm tra và cảnh báo.
2. **Xuất số liệu cho C&B / ezHR:** công đã chốt, bù công đã duyệt, "Báo sai lương" theo định dạng C&B đang dùng (cần mẫu file thật từ C&B).
3. **Đo hiệu quả khi chạy thử thật:** thời gian SM xếp lịch, tỷ lệ "Đã hiểu" của trợ lý, điểm góp ý app, số lần nhập date bằng quét vs gõ tay.
4. **Đọc hạn sử dụng bằng camera (OCR)** trên nhãn, tiếp nối quét mã vạch.
5. Chu kỳ công cho Admin cài (hiện cố định 26→25), nếu muốn dùng cho đơn vị khác.
6. Kết nối POS để dự báo nhu cầu — chỉ khi có nhu cầu thật.
7. **Đóng gói thành app gốc (CH Play / App Store) — QUYẾT ĐỊNH người dùng 03/12/2026: làm CUỐI CÙNG, khi web app đã hoàn thiện 100%.** Trước đó giữ web/PWA. Đề xuất lúc làm (chưa chốt): Capacitor bọc app hiện có, Android trước (làm được trên Windows), iPhone cần Mac + Apple Developer 99 USD/năm. Lợi ích: camera quét gốc nhạy hơn, iPhone rung được (Safari không cho web rung), thông báo đẩy ổn định.

Điểm yếu đã nhận so với thị trường (nêu ở phần "Hạn chế" của đồ án): không tự chấm công/tính lương (dựa ezHR + C&B), chưa chạy thật ở quy mô lớn, chưa có kiểm tra bảo mật độc lập, phụ thuộc 1 người phát triển và Gemini cho câu hỏi tự do.
