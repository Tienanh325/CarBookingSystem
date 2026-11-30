# Bước 06: Thiết kế API / Backend

## 1. Định hướng kiến trúc Modular Monolith

Giữ nguyên toàn bộ lõi hạ tầng Express 5 + TypeScript + Prisma + Socket.IO + OpenAPI 3.1 và **các module dùng chung**, đồng thời thay thế nhóm module đặt xe cũ bằng nhóm module Thuê xe 3-trong-1:

| Nhóm Module | Trạng thái | Module chi tiết |
| --- | --- | --- |
| **Giữ nguyên / Dùng chung** | Tái sử dụng 95–100% | `auth`, `admin/access` (RBAC), `notifications`, `maps` (Geocoding/Routing), `payments` (VietQR/IPN/Reconciliation), `wallets` (mở rộng thêm `OwnerWallet` & Deposit Hold), `promotions` (thêm `sponsorType`), `safety`, `support`, `object-storage` |
| **Thay thế / Xây mới lõi Thuê xe** | Refactor thay thế `rides` & `matching` | `vehicles` (tìm kiếm lịch trống, ảnh, giấy tờ, lịch bận), `kyc` (CCCD/GPLX người thuê), `owners` (hồ sơ đối tác, xe đối tác, ví chủ xe), `rentals` (estimate, booking, availability lock, check-in/out, gia hạn, tranh chấp), `pricing` (giá giờ/ngày + phụ phí + `TaxRule`), `expenses` (`OperatingExpense` & báo cáo Lãi/Lỗ) |
| **Workers nền** | Thay thế `matching.service.ts` | `rental-scheduler.worker.ts` (hết hạn đơn `PENDING_PAYMENT`, nhắc lịch nhận/trả xe, gắn cờ `OVERDUE`) + `operations.worker.ts` (quét hết hạn giấy tờ xe/tài xế/KYC + đối soát VietQR) |

---

## 2. Danh sách API chính theo nhóm

### 2.1. Nhóm dùng chung giữ nguyên

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh-token`, `POST /api/auth/logout`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`.
- **Maps**: `GET /api/maps/autocomplete`, `GET /api/maps/reverse`.
- **Wallet & Payment**: `GET /api/customers/me/wallet`, `POST /api/customers/me/wallet/top-ups`, `POST /api/payments/vietqr/ipn`, `POST /api/payments/rentals/{id}/refunds`.
- **Notifications / Safety / Support**: `/api/notifications/*`, `/api/safety/*` (đổi ngữ cảnh `rides` sang `rentals`), `/api/support/tickets/*`.

### 2.2. Vehicles & Public Search API

| Method | Endpoint | Mô tả | Auth |
| --- | --- | --- | --- |
| GET | `/api/vehicle-types` | Danh sách loại xe đang hoạt động | No |
| GET | `/api/vehicles/available` | Tìm xe trống theo `pickupAt`, `returnAt`, `rentalMode`, `vehicleTypeId`, `ownershipType`, `transmission`, `fuelType`, tọa độ | Optional |
| GET | `/api/vehicles/{id}` | Chi tiết xe, ảnh, thông số, đánh giá & các khoảng lịch đã bận | Optional |

### 2.3. Customer KYC & Rentals API

| Method | Endpoint | Mô tả | Auth |
| --- | --- | --- | --- |
| GET | `/api/customers/me/documents` | Danh sách hồ sơ KYC (CCCD, GPLX) | Customer |
| POST | `/api/customers/me/documents/upload-url` | Lấy signed URL upload ảnh KYC | Customer |
| POST | `/api/rentals/estimate` | Tính chi tiết giá thuê (giờ/ngày), phụ phí, phí tài xế, giao xe, KM, **VAT** và **cọc** | Optional |
| POST | `/api/rentals` | Tạo đơn thuê (`$transaction` chống trùng lịch), khóa cọc/tạo VietQR | Customer |
| GET | `/api/rentals` | Lịch sử & danh sách đơn thuê theo vai trò (`?as=customer\|owner\|driver`) | Auth |
| GET | `/api/rentals/{id}` | Chi tiết đơn thuê, biên bản Check-in/Check-out, phát sinh, hóa đơn | Participant/Staff |
| POST | `/api/rentals/{id}/confirm-checkin` | Khách nhập PIN / xác nhận đã nhận xe từ biên bản Check-in | Customer |
| POST | `/api/rentals/{id}/extensions` | Yêu cầu gia hạn thời gian trả xe | Customer |
| POST | `/api/rentals/{id}/confirm-return` | Khách đồng ý biên bản Check-out & phát sinh → hoàn tất quyết toán | Customer |
| POST | `/api/rentals/{id}/dispute` | Khách khiếu nại khoản phát sinh Check-out (`DISPUTED`) | Customer |
| POST | `/api/rentals/{id}/cancel` | Hủy đơn theo chính sách thời gian trước nhận xe | Customer |
| POST | `/api/rentals/{id}/rating` | Đánh giá xe / chủ xe / tài xế | Customer |
| GET | `/api/rentals/{id}/invoice` | Xem hóa đơn quyết toán (tách rõ trước VAT, VAT, thu hộ, cọc) | Participant/Staff |

### 2.4. Owner (Chủ xe đối tác) API

| Method | Endpoint | Mô tả | Auth |
| --- | --- | --- | --- |
| POST | `/api/owners/register` | Đăng ký làm Chủ xe đối tác (`INDIVIDUAL` / `BUSINESS`) | Customer |
| GET | `/api/owners/me` | Xem hồ sơ Chủ xe | Owner |
| GET / POST / PATCH | `/api/owners/me/vehicles` | Quản lý danh sách xe đối tác | Owner |
| POST | `/api/owners/me/vehicles/{id}/images/upload-url` | Upload ảnh xe | Owner |
| POST | `/api/owners/me/vehicles/{id}/documents/upload-url` | Upload đăng ký/đăng kiểm/bảo hiểm xe | Owner |
| GET / POST / DELETE | `/api/owners/me/vehicles/{id}/blocks` | Quản lý lịch bận / bảo dưỡng xe | Owner |
| POST | `/api/owners/rentals/{id}/confirm` | Xác nhận hoặc từ chối đơn thuê xe đối tác | Owner |
| POST | `/api/owners/rentals/{id}/check-in` | Lập biên bản Check-in giao xe (ODO, nhiên liệu, ảnh) | Owner |
| POST | `/api/owners/rentals/{id}/check-out` | Lập biên bản Check-out nhận xe & đề xuất chi phí phát sinh | Owner |
| GET | `/api/owners/me/wallet` | Ví 4 bucket, lịch sử thuế khấu trừ hộ & hoa hồng | Owner |
| POST | `/api/owners/me/withdrawals` | Tạo yêu cầu rút tiền Chủ xe | Owner |

### 2.5. Driver (Tài xế có lái / Nhân viên giao nhận) API

| Method | Endpoint | Mô tả | Auth |
| --- | --- | --- | --- |
| POST | `/api/drivers/register` | Đăng ký tài xế (`COMPANY_STAFF` / `FREELANCE_PARTNER`) | Customer |
| GET / PATCH | `/api/drivers/me` | Hồ sơ tài xế & cập nhật trạng thái sẵn sàng | Driver |
| POST | `/api/drivers/me/location` | Cập nhật GPS thời gian thực khi đang phục vụ `WITH_DRIVER` / `DELIVERY` | Driver |
| GET | `/api/drivers/me/assignments` | Danh sách nhiệm vụ được phân công | Driver |
| POST | `/api/drivers/rentals/{id}/accept` | Xác nhận nhận lịch phục vụ/giao xe | Driver |
| POST | `/api/drivers/rentals/{id}/heading` | Bắt đầu di chuyển tới điểm giao/đón | Driver |
| POST | `/api/drivers/rentals/{id}/arrived` | Báo đã đến điểm hẹn | Driver |
| POST | `/api/drivers/rentals/{id}/check-in` | Thực hiện bàn giao Check-in & xác minh PIN | Driver |
| POST | `/api/drivers/rentals/{id}/check-out` | Hoàn tất phục vụ / thu hồi xe Check-out | Driver |
| GET / POST | `/api/drivers/me/wallet`, `/withdrawals` | Ví 4 bucket & rút tiền Tài xế | Driver |

### 2.6. Admin / Operator / Support API

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| GET | `/api/admin/dashboard` | KPI tổng hợp: GMV, Tiền cọc giữ hộ, Doanh thu Sàn, Thuế, Chi phí & Lợi nhuận |
| CRUD | `/api/admin/vehicle-types`, `/api/admin/vehicles` | Quản lý loại xe và đội xe công ty (`PLATFORM`) + duyệt xe đối tác (`PARTNER`) |
| GET / POST | `/api/admin/owners`, `/api/admin/drivers`, `/api/admin/kyc` | Duyệt/từ chối Chủ xe, Tài xế và hồ sơ KYC Khách thuê |
| GET / POST | `/api/admin/rentals`, `/assign-driver`, `/check-in`, `/check-out`, `/resolve-dispute`, `/cancel` | Điều phối đơn thuê, gán tài xế, giao nhận xe Sàn và phân xử tranh chấp cọc |
| CRUD | `/api/admin/tax-rules`, `/api/admin/surcharges`, `/api/admin/promotions` | Cấu hình thuế VAT/khấu trừ hộ, phụ phí thời điểm và mã khuyến mãi theo nguồn tài trợ |
| CRUD | `/api/admin/expenses` | Ghi nhận & thống kê chi phí đội xe `PLATFORM` và chi phí vận hành |
| GET / POST | `/api/admin/payments`, `/withdrawals`, `/refunds`, `/reconciliation/*` | Giữ nguyên hệ thống tài chính – đối soát VietQR |
| GET | `/api/admin/reports/finance.csv` | Xuất báo cáo CSV theo ngày/tháng (bổ sung GMV, Cọc, Thuế VAT, Thuế khấu trừ hộ, Chi phí, Lợi nhuận) |

---

## 3. Realtime Events (Socket.IO)

| Event | Chiều gửi | Mô tả |
| --- | --- | --- |
| `rental.created` | Backend → Owner / Admin | Có đơn thuê mới hoặc cần duyệt |
| `rental.status.changed` | Backend → Customer / Owner / Driver / Admin | Trạng thái đơn thuê thay đổi |
| `rental.inspection.submitted` | Backend → Customer / Owner | Có biên bản Check-in / Check-out mới cần xác nhận |
| `rental.dispute.opened` | Backend → Operator / Admin | Khách khiếu nại phát sinh Check-out |
| `driver.location.updated` | Driver → Customer / Admin | Cập nhật vị trí GPS khi đang chạy `WITH_DRIVER` / `DELIVERY` |
| `payment.updated` / `wallet.updated` | Backend → Customer / Owner / Driver | IPN VietQR hoặc quyết toán ví thành công |
| `data.changed` | Backend → Admin | Làm mới dữ liệu màn hình điều hành |

---

## 4. Logic xử lý đồng thời & Bảo mật

- **Chống đặt trùng lịch**: Dùng Prisma `$transaction` khóa dòng `Vehicle` (và `DriverProfile` nếu `WITH_DRIVER`) trước khi kiểm tra giao thoa thời gian `[pickupAt - buffer, returnAt + buffer]` và tạo `RentalBooking`.
- **Bảo mật tài liệu KYC & Ảnh xe**: Mọi upload/download ảnh CCCD, GPLX, giấy tờ xe đều đi qua S3 presigned URL; phân quyền chặt theo chủ sở hữu hoặc staff có permission `kyc.review` / `vehicles.view`.
- **Tái sử dụng trọn vẹn chuẩn bảo mật cũ**: JWT ngắn hạn + Refresh hash SHA-256 trong `auth_sessions`, RBAC middleware `requirePermission`, verify chữ ký HMAC cho VietQR IPN, và ghi `audit_logs` trong cùng transaction tài chính.
