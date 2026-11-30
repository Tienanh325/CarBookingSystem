# Bước 07: UI Design Contract

## 1. Phạm vi

Frontend web sử dụng một Design System thống nhất cho 4 không gian làm việc dựa trên vai trò `UserRole` của người dùng đăng nhập:

- **Customer Portal (`/customer`)**: Tìm kiếm xe trống theo ngày/giờ, nộp KYC, đặt thuê & đóng cọc, theo dõi Check-in/Check-out, gia hạn và ví.
- **Owner Portal (`/owner`)**: Quản lý xe đối tác, lịch chặn bận, duyệt đơn, lập biên bản giao/nhận xe, theo dõi doanh thu sau thuế/hoa hồng và rút tiền.
- **Driver Portal (`/driver`)**: Nhận nhiệm vụ lái thuê (`WITH_DRIVER`) hoặc giao nhận xe (`DELIVERY`), cập nhật trạng thái, GPS và ví thu nhập.
- **Admin Portal (`/admin`)**: Dashboard tài chính tách GMV/Cọc/Thuế/Chi phí/Lãi ròng, điều phối đơn, duyệt xe & KYC, phân xử tranh chấp, đối soát và RBAC.

Tên thương hiệu hiển thị tạm thời: **`GoRent`** (có thể đổi qua `Brand.tsx` mà không ảnh hưởng kiến trúc).

---

## 2. Nguyên tắc trải nghiệm

1. **Một thao tác trọng tâm nổi bật tại mỗi bước**: Tìm xe trống theo khung giờ, Xác nhận đặt & cọc, Lập biên bản Check-in/Check-out, hoặc Chốt quyết toán.
2. **Ảnh & Thông số là bề mặt chính ở trang xe**: Thẻ xe luôn hiển thị ảnh rõ, số chỗ, hộp số, nhiên liệu, đơn giá, mức cọc và badge nguồn xe (`Đội xe GoRent` / `Đối tác`).
3. **Bản đồ hỗ trợ chọn khu vực nhận/giao xe & theo dõi chuyến có tài xế**: Tái sử dụng `MapCanvas` (Leaflet + OSRM/Photon).
4. **Nhất quán màu sắc trạng thái (StatusBadge)**: Mọi trạng thái đơn thuê, KYC, duyệt xe, thanh toán, đối soát đều dùng cùng quy ước màu + nhãn tiếng Việt có dấu + icon hỗ trợ.
5. **Đầy đủ trạng thái UI**: Loading skeleton/status, Empty state có hướng dẫn hành động tiếp theo, Error feedback rõ mã lỗi và nút thử lại; không fallback về dữ liệu giả.
6. **Responsive Mobile-first**: Vùng chạm tối thiểu `44 x 44 px`; thanh điều hướng chuyển sang bottom/scrollable bar trên màn hình `< 720px`.

---

## 3. Design Tokens (kế thừa & chuẩn hóa từ codebase hiện tại)

### Bảng màu

| Token | Giá trị | Mục đích |
| --- | --- | --- |
| `--ink` | `#17211d` | Chữ chính |
| `--muted` | `#64716b` | Chữ phụ, metadata |
| `--surface` | `#ffffff` | Nền card, panel, modal |
| `--canvas` | `#f3f6f4` | Nền tổng thể ứng dụng |
| `--line` | `#dce4df` | Đường viền và phân tách |
| `--brand` | `#087a55` | CTA chính, trạng thái xác nhận/hoàn tất |
| `--brand-strong` | `#055f42` | Hover / active CTA |
| `--aqua` | `#087f8c` | Thông tin, bản đồ, badge xe điện/hướng dẫn |
| `--amber` | `#bd7b00` | Chờ duyệt, chờ thanh toán, quá hạn cảnh báo |
| `--danger` | `#c4493d` | Hủy, tranh chấp, từ chối, SOS |
| `--violet` | `#6c5b9a` | Khuyến mãi, thuế & chỉ số tài chính |

### Typography & Spacing

- Font: `Inter`, `Segoe UI`, system sans-serif.
- H1: `28–32 px`; Section heading: `18–22 px`; Body: `14–16 px`; Metadata/nhãn bảng: `12–13 px`.
- Grid spacing: `4, 8, 12, 16, 24, 32 px`.
- Border radius: `6 px` cho input/button, `8 px` cho card/modal.

---

## 4. Hợp đồng màn hình theo Portal

### 4.1. Customer Portal (`/customer`)

- **Desktop**: Thanh tìm kiếm cố định phía trên + Lưới thẻ xe bên trái (`>= 60%`) + Bản đồ vị trí xe/bãi bên phải (có thể ẩn/thu gọn trên màn hình hẹp).
- **Modal / Trang chi tiết xe**: Slider ảnh xe, thông số kỹ thuật, lịch trống theo ngày, bảng phân rã giá & cọc theo thời gian thực (`POST /api/rentals/estimate`), form chọn nhận tại điểm / giao tận nơi.
- **Đơn thuê hiện tại & Lịch sử**:
  - Hiển thị PIN nhận xe 4 số, biên bản Check-in/Check-out, nút Gia hạn, nút Xác nhận trả xe hoặc Khiếu nại phát sinh.
  - Nếu có đơn `VIETQR` `PENDING`, hiển thị mã QR + số tiền + nội dung chuyển khoản + thời gian hết hạn.
- **Tab Hồ sơ KYC**: Trạng thái duyệt CCCD và GPLX, form upload ảnh mới qua signed URL.

### 4.2. Owner Portal (`/owner`)

- **Header ví đối tác**: 4 bucket ví + tổng hoa hồng + tổng thuế khấu trừ hộ.
- **Quản lý xe**: Danh sách xe kèm nút `Chỉnh sửa giá/chế độ`, `Ảnh & Giấy tờ`, `Khóa lịch bận`.
- **Quản lý đơn thuê**: Bộ lọc `Chờ duyệt` / `Sắp giao` / `Đang thuê` / `Chờ trả` / `Tranh chấp` / `Hoàn tất`; modal lập biên bản Check-in / Check-out có upload ảnh thực tế và thêm dòng chi phí phát sinh.

### 4.3. Driver Portal (`/driver`)

- **Đầu panel**: Trạng thái hồ sơ, nút bật/tắt `Chia sẻ GPS`, danh sách lịch phân công sắp tới và đang thực hiện.
- **Thẻ nhiệm vụ đang hoạt động**: 1 CTA chính theo bước hiện tại (`Nhận việc` → `Bắt đầu đi` → `Đã đến` → `Check-in & Nhập PIN` → `Hoàn tất Check-out`).
- **Thống kê ví tài xế**: 4 bucket số dư, số đơn đã phục vụ và nút Rút tiền.

### 4.4. Admin Portal (`/admin`)

- **Desktop**: Sidebar trái `224 px` phân nhóm rõ Vận hành – Tài sản – Tài chính/Thuế – Hệ thống; vùng nội dung phải bảng dữ liệu phân trang.
- **Dashboard Tài chính**: Hiển thị tách biệt **GMV**, **Tiền cọc đang giữ**, **Doanh thu Sàn trước VAT**, **Thuế VAT & Khấu trừ hộ**, **Chi phí vận hành & Trợ giá**, **Lợi nhuận ròng**, kèm biểu đồ 7 ngày.
- **Mọi thao tác duyệt/từ chối/phân xử/chi phí** đều mở modal xác nhận có nhập lý do/ghi chú để ghi `AuditLog`.

---

## 5. Responsive Breakpoints & Accessibility

| Breakpoint | Quy tắc bố cục |
| --- | --- |
| `< 720px` | 1 cột, bottom navigation, bộ lọc tìm xe dạng drawer, bảng Admin chuyển thành thẻ/cuộn ngang |
| `720–1099px` | Danh sách xe 1–2 cột, ẩn hoặc thu gọn bản đồ phụ, Admin nav dạng tab ngang |
| `>= 1100px` | Đầy đủ split view Tìm xe + Bản đồ, Admin sidebar 224 px + bảng nhiều cột |

- Đạt độ tương phản tối thiểu WCAG AA; mọi icon button có `aria-label` và `title`.
- Focus ring `3 px` rõ ràng; hỗ trợ điều hướng bàn phím đầy đủ trên form & modal.

---

## 6. Ánh xạ UI ↔ API chính

| Màn hình / Thao tác | API Endpoint |
| --- | --- |
| Tìm xe khả dụng | `GET /api/vehicles/available` |
| Chi tiết & lịch bận xe | `GET /api/vehicles/{id}` |
| Ước tính giá, thuế & cọc | `POST /api/rentals/estimate` |
| Đặt thuê xe | `POST /api/rentals` |
| Danh sách & chi tiết đơn thuê | `GET /api/rentals`, `GET /api/rentals/{id}` |
| Upload KYC khách thuê | `POST /api/customers/me/documents/upload-url` |
| Check-in / Check-out đơn thuê | `POST /api/rentals/{id}/check-in`, `POST /api/rentals/{id}/check-out` |
| Xác nhận / Khiếu nại Check-out | `POST /api/rentals/{id}/confirm-return`, `POST /api/rentals/{id}/dispute` |
| Gia hạn đơn thuê | `POST /api/rentals/{id}/extensions` |
| Quản lý xe & đơn phía Chủ xe | `/api/owners/me/vehicles`, `/api/owners/rentals` |
| Nhiệm vụ & GPS phía Tài xế | `/api/drivers/me/assignments`, `/api/drivers/me/location` |
| Quản trị đội xe, KYC, Tranh chấp, Thuế & Chi phí | `/api/admin/vehicles`, `/api/admin/kyc`, `/api/admin/rentals`, `/api/admin/tax-rules`, `/api/admin/expenses`, `/api/admin/reports/*` |

Frontend tiếp tục sử dụng contract chuẩn `{ success, message, data }` từ backend, lưu phiên trong `sessionStorage` và tự động refresh token khi hết hạn.
