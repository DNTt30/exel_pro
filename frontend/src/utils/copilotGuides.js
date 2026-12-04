// Hướng dẫn dùng app trả lời tại máy (03/12/2026): không cần AI → luôn trả lời được, kể cả khi Gemini lỗi/quá tải hoặc mất mạng.
// Chỉ nhận câu hỏi "cách làm / ở đâu" về chức năng của app; câu hỏi nghiệp vụ (SOP, hủy hàng…) vẫn tra Sổ tay qua AI.

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const HOW = /(cach|lam sao|lam the nao|the nao|huong dan|o dau|cho nao|cho xem|muon|bam (vao )?dau|nut nao|khong (duoc|thay|ra)|ko (duoc|thay)|bi loi|sao (lai|khong))/;

// roles: 'staff' | 'manager' | 'admin' (manager gồm SM; admin = Admin/OFC). Không ghi roles = mọi người.
export const APP_GUIDES = [
  {
    id: 'register', title: 'Đăng ký ca rảnh', keys: ['dang ky ca', 'dang ky lich', 'dang ky ranh', 'bao ranh', 'dang ky gio', 'chon ca ranh'],
    text: ['📝 **Đăng ký ca rảnh:**', '1. Mở mục **Lịch ca** → chọn tuần cần đăng ký (thường là tuần sau).',
      '2. Bấm vào ô ngày của bạn (ô viền xanh nét đứt) → chọn Sáng / Chiều / Đêm hoặc tự nhập giờ. Chọn được nhiều ca.',
      '3. Ngày nghỉ thì chọn **OFF**. Xong bấm **Xong**, app tự lưu.',
      'Lưu ý: phải đăng ký trước hạn chót cửa hàng đặt; SM chốt lịch xong thì không sửa được nữa, cần nhắn SM.'],
  },
  {
    id: 'swap', title: 'Đổi ca', keys: ['doi ca', 'nho lam thay', 'lam thay', 'hoan doi ca'],
    text: ['🔄 **Đổi ca:**', '1. Mục **Lịch ca** → tạo đơn đổi ca, chọn ngày và đồng nghiệp đổi cùng.',
      '2. Đồng nghiệp xác nhận trên app của họ.', '3. SM duyệt, lịch hai bên tự đổi.'],
  },
  {
    id: 'compensation', title: 'Bù công / quên chấm công', keys: ['bu cong', 'quen cham cong', 'quen check', 'thieu cong', 'sai cong', 'cham cong bi thieu', 'quen bam'],
    text: ['🧾 **Bù công (quên chấm công / thiếu công):**', '1. Mở mục **Bù công C&B** → chọn ngày bị thiếu.',
      '2. Chọn lý do, rồi chọn **ca làm thực tế** (Sáng / Chiều / Đêm hoặc "Giờ khác" để nhập giờ vào – ra).',
      '3. Chụp ảnh minh chứng nếu có (app tự thu nhỏ ảnh) → **Gửi**.', 'SM sẽ xem và duyệt; trạng thái hiện ở danh sách bên dưới.'],
  },
  {
    id: 'timesheet', title: 'Xem bảng công', keys: ['xem cong', 'bang cong', 'xem cham cong', 'tong cong', 'gio cong', 'xac nhan cong'],
    text: ['⏱️ **Xem bảng công:** mở mục **Chấm công** → chọn tháng (chu kỳ 26 tháng trước – 25 tháng này).',
      'Kiểm tra từng ngày; nếu đúng thì bấm **Xác nhận công**. Ngày nào thiếu thì làm đơn **Bù công**.'],
  },
  {
    id: 'shelf-date', title: 'Nhập bảng date kệ', keys: ['nhap date', 'bang date', 'nhap hsd', 'nhap han', 'ghi date', 'luu bang date'],
    text: ['🏷️ **Nhập bảng date kệ được giao:**', '1. Mở **Kệ của tôi** (SM: **Kệ & date**) → bấm **Mở bảng** ở kệ cần làm.',
      '2. Ở thanh **Nhập nhanh**: gõ hạn dùng 1 lần (vd 1512 = 15/12), rồi mỗi sản phẩm gõ **6 số cuối mã** → số lượng → **Enter**.',
      '3. Cùng mã nhiều hạn: mỗi hạn tự thành 1 dòng. Trùng mã + trùng hạn: app tự cộng số lượng.',
      '4. Có danh sách sẵn (Zalo/Excel) thì dùng **Dán cả danh sách**: mỗi dòng "Mã, số lượng, hạn".', '5. Cuối cùng bấm **Lưu bảng**.'],
  },
  {
    id: 'shelf-assign', title: 'Giao kệ cho nhân viên', roles: ['manager', 'admin'], keys: ['giao ke', 'chia ke', 'phan ke', 'vong quay', 'quay ke'],
    text: ['🎡 **Giao kệ (SM):** mục **Kệ & date** → **Vòng quay giao kệ**.', 'App đã điền sẵn các kệ và nhân viên; bấm **QUAY** để chia ngẫu nhiên, hoặc **Sửa** để đổi danh sách. Xong bấm **GIAO N KỆ**.'],
  },
  {
    id: 'finalize', title: 'Chốt lịch tuần', roles: ['manager', 'admin'], keys: ['chot lich', 'duyet lich', 'cong bo lich'],
    text: ['✅ **Xếp và chốt lịch (SM):** mục **Lịch ca** → chọn tuần.', '1. Xem nhân viên đã đăng ký; bấm vào ô để chọn 1 ca cho từng người.',
      '2. Dòng đỏ "Chưa có người"/"Thiếu người" cho biết giờ nào còn trống.', '3. Xếp xong bấm **Chốt lịch**; nhân viên sẽ thấy lịch chính thức.'],
  },
  {
    id: 'staffing', title: 'Định biên', roles: ['admin'], keys: ['dinh bien', 'so nguoi moi ca', 'can bao nhieu nguoi'],
    text: ['👥 **Định biên (số người cần mỗi ca):** mục **Lịch ca** → xem tuần của 1 cửa hàng → dòng "Định biên" → **Sửa định biên**, bấm − / + rồi Lưu. Mặc định 1 người/ca.'],
  },
  {
    id: 'password', title: 'Đổi mật khẩu', keys: ['doi mat khau', 'quen mat khau', 'mat khau', 'doi pass', 'quen pass'],
    text: ['🔑 **Đổi mật khẩu:** bấm nút ☰ (menu) → **Đổi mật khẩu** (trên máy tính: biểu tượng chìa khóa ở góc trên).',
      'Quên mật khẩu thì nhờ SM hoặc quản trị viên đặt lại.'],
  },
  {
    id: 'install', title: 'Cài app vào điện thoại', keys: ['cai app', 'tai app', 'cai dat app', 'them vao man hinh', 'icon app'],
    text: ['📲 **Cài app vào điện thoại:** bấm nút ☰ (menu) → **Cài đặt App Lịch Ca** và làm theo hướng dẫn.',
      'iPhone: mở bằng Safari → nút Chia sẻ → "Thêm vào MH chính".'],
  },
  {
    id: 'notify', title: 'Bật thông báo', keys: ['thong bao', 'bat thong bao', 'nhan thong bao', 'chuong'],
    text: ['🔔 **Thông báo:** bấm biểu tượng chuông ở góc trên → **Bật thông báo** và cho phép khi điện thoại hỏi.'],
  },
  {
    id: 'feedback', title: 'Góp ý về app', keys: ['gop y', 'danh gia app', 'bao loi app', 'phan hoi app'],
    text: ['💬 **Góp ý về app:** bấm nút 💬 màu hồng trên thanh trên cùng → chọn mặt cười → **Gửi góp ý** (có thể ghi thêm).'],
  },
];

export function copilotRoleOf(user, isManager) {
  if (!isManager) return 'staff';
  const r = `${user?.role || ''} ${user?.type || ''} ${user?.jobTitle || ''}`.toUpperCase();
  return user?.id === 'admin' || /OFC|AREA_MANAGER|\bAM\b|ADMIN/.test(r) ? 'admin' : 'manager';
}

const visible = (guide, role) => !guide.roles || guide.roles.includes(role);

/** Tìm hướng dẫn hợp với câu hỏi; null nếu không phải câu hỏi cách dùng app. */
export function matchAppGuide(question, role = 'staff') {
  const q = norm(question);
  if (!q) return null;
  const hits = APP_GUIDES.filter(g => visible(g, role) && g.keys.some(k => q.includes(k)));
  if (!hits.length) return null;
  // Câu ngắn chỉ gồm tên chức năng ("bù công", "đổi mật khẩu") cũng tính là hỏi cách dùng;
  // câu dài hơn phải có ý hỏi cách làm, để không chặn câu hỏi dữ liệu ("ai chưa bù công tuần này").
  if (!HOW.test(q) && q.split(' ').length > 3) return null;
  return hits.sort((a, b) => Math.max(...b.keys.filter(k => q.includes(k)).map(k => k.length)) - Math.max(...a.keys.filter(k => q.includes(k)).map(k => k.length)))[0];
}

export function answerAppGuide(question, role = 'staff') {
  const g = matchAppGuide(question, role);
  return g ? g.text.join('\n') : null;
}

/** Danh sách chủ đề hướng dẫn theo vai trò (để gợi ý khi AI lỗi / mất mạng). */
export function guideTopics(role = 'staff') {
  return APP_GUIDES.filter(g => visible(g, role)).map(g => g.title);
}
