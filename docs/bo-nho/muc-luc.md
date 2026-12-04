# Mục Lục Ghi Chú & Quyết Định (`docs/bo-nho/muc-luc.md`)

 Mỗi ghi chú 1 dòng theo chuẩn **Bài 8 (Nâng cấp trí nhớ — 1000 giờ dùng Claude)**:

- `docs/16_BAI_HOC_1000_GIO_CLAUDE.md` — Tài liệu tóm tắt trọn bộ 16 bài học, 20 lời nhắn mẫu (P01–P16) và bảng lệnh từ `nhatanh.ai/1000-gio`.
- `.agents/skills/1000-gio-workflow/SKILL.md` — Skill tự động hóa quy trình làm việc 1000 giờ (Giao việc, Bộ nhớ 3 ngăn, Phân tầng Sub-agent, 4 nấc Eval).
- `.agents/skills/bug-hunt-pipeline/SKILL.md` — Quy trình 3 Agent độc lập (`bug_hunter` → `qa_tester` → `dev_fixer`) để rà quét lỗi, viết test Vitest tái hiện và vá lỗi.
- **Quyết định nghiệp vụ cốt lõi (23/10/2026):** Mọi nơi tính giờ chính thức (`StoreHoursBudget`, `Real-time Tracker`, `EmployeeRow`, `summaryMetrics`, `Dashboard`, `PTOvertimeModal`, `exportPayroll`, `exportOFC`, `excelExport`, `pdfExport`) chỉ tính ca đã chốt (`confirmed !== false`), tách bạch hoàn toàn với ca nhân viên đăng ký chờ duyệt (`:reg`).
- `docs/bo-nho/ghi-chu/ezhr9-doi-soat-phuong-an-1.md` — **Quyết định chốt (01/11/2026):** Chọn **Phương án 1** (Đối soát Giờ Vào/Ra từng phút đi muộn - về sớm qua file Excel ezHR9 + Xuất file phân ca mẫu ezHR9), thực hiện ngay sau khi hoàn tất Lộ trình khắc phục 3 Đợt lỗi logic.
- `docs/bo-nho/ghi-chu/ui-toi-gian-de-dung.md` — **Đang làm (01/12/2026):** Kế hoạch 4 đợt giao diện tối giản; quyết định giữ nhãn C&B/OFF, chữ cân bằng cho điện thoại; đã xong Trang chủ nhân viên + điều hướng + cỡ chữ tối thiểu.
- `.claude/agents/ui-ux-tester.md` — **Agent tester UI/UX (01/12/2026):** quét 20 trang × 5 thiết bị (`cd frontend && npm run test:uiux && npm run report:uiux`), xem ảnh, viết `artifacts/ui-ux/BAO_CAO_UIUX.md`; chỉ báo cáo, không sửa code. Sandbox: `frontend/src/sandbox/PageAuditSandbox.jsx`.
