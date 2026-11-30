# Tổng quan dự án: Hệ thống Cho thuê Xe Trực tuyến Hợp nhất (GoRent)

## 1. Giới thiệu

Dự án xây dựng **Hệ thống Cho thuê Xe Trực tuyến Hợp nhất 3-trong-1 (GoRent)** — nâng cấp và chuyển đổi kiến trúc từ nền tảng đặt xe `GoRide` sang hệ thống cho thuê nhiều loại xe (xe máy, ô tô 4 chỗ, 7 chỗ, SUV/MPV, xe điện, bán tải…) với độ linh hoạt cao, kết hợp trọn vẹn 3 mô hình vận hành trong một hệ thống duy nhất:

1. **Đội xe doanh nghiệp B2C (`PLATFORM`)**: Công ty trực tiếp sở hữu và vận hành đội xe, theo dõi doanh thu và chi phí bảo dưỡng/vận hành từng xe.
2. **Sàn kết nối Chủ xe đối tác P2P (`PARTNER`, kiểu Mioto)**: Chủ xe cá nhân hoặc nhà xe đăng ký xe lên sàn, quản lý lịch trống, duyệt/giao xe và hưởng doanh thu qua ví đối tác sau khi trừ hoa hồng và thuế khấu trừ hộ.
3. **Thuê xe Hybrid (`SELF_DRIVE` & `WITH_DRIVER`)**: Trên cùng một nền tảng, khách có thể chọn **thuê tự lái** (yêu cầu KYC CCCD/GPLX, đặt cọc thế chấp, biên bản Check-in/Check-out) hoặc **thuê có tài xế** (kèm đơn giá tài xế theo giờ/ngày, điều phối tài xế theo lịch và theo dõi hành trình), đồng thời linh hoạt hình thức **nhận tại điểm (`SELF_PICKUP`)** hoặc **giao xe tận nơi (`DELIVERY`)** và **thuê theo giờ / theo ngày / nhiều ngày**.

Hệ thống giữ nguyên và tái sử dụng các module hạ tầng dùng chung đã kiểm chứng của project cũ: **Auth/JWT/Sessions**, **RBAC Permission Matrix**, **Sổ cái Ví 4 bucket**, **VietQR & Đối soát IPN HMAC**, **Hoàn tiền/Rút tiền**, **Khuyến mãi**, **Thông báo/Web Push**, **An toàn SOS/Chat**, **Ticket hỗ trợ**, **Object Storage S3** và **Audit Log**.

## 2. Mục tiêu sản phẩm

- Cho phép khách hàng tìm kiếm xe khả dụng theo **khoảng thời gian thực `[pickupAt, returnAt]`**, khu vực, loại xe và hình thức thuê (**tự lái / có tài xế**), đảm bảo **không bao giờ đặt trùng lịch**.
- Minh bạch hoàn toàn **cơ cấu giá, tiền đặt cọc, thuế GTGT (VAT) và các khoản phát sinh** (vượt km, trả muộn, nhiên liệu/pin, hư hỏng, cầu đường/phạt nguội).
- Cung cấp quy trình **bàn giao & thu hồi xe chuẩn hóa (Check-in / Check-out)** kèm ảnh hiện trạng 4 góc, chỉ số ODO, mức nhiên liệu/pin và giải quyết tranh chấp cọc.
- Tách bạch chuẩn kế toán giữa **GMV**, **Tiền cọc giữ hộ**, **Doanh thu Sàn**, **Nghĩa vụ Thuế** và **Chi phí vận hành đội xe/trợ giá** để tính đúng lợi nhuận thực.

## 3. Phạm vi tài liệu theo quy trình chuẩn Đồ án

Bộ tài liệu phân tích và thiết kế chuẩn gồm:

1. [01_PHAN_TICH_YEU_CAU.md](01_PHAN_TICH_YEU_CAU.md): Yêu cầu chức năng, phi chức năng, quy tắc nghiệp vụ hợp nhất 3-trong-1.
2. [02_ACTOR_USE_CASE.md](02_ACTOR_USE_CASE.md): Tác nhân hệ thống (Customer, Owner, Driver, Staff/Admin), Use Case và ma trận phân quyền RBAC.
3. [03_USER_FLOW.md](03_USER_FLOW.md): Luồng đặt thuê xe, kiểm tra trùng lịch, thanh toán/cọc, Check-in/Check-out, gia hạn, hủy đơn và quyết toán.
4. [04_WIREFRAME_UI_UX.md](04_WIREFRAME_UI_UX.md): Thiết kế khung màn hình và luồng điều hướng cho 4 không gian làm việc.
5. [05_DATABASE_DESIGN.md](05_DATABASE_DESIGN.md): Thiết kế cơ sở dữ liệu MySQL/Prisma, quan hệ bảng, index và máy trạng thái.
6. [06_API_BACKEND_DESIGN.md](06_API_BACKEND_DESIGN.md): Kiến trúc module backend, danh sách API REST, sự kiện Realtime và chiến lược giữ lại các module dùng chung.
7. [07_UI_DESIGN_SPEC.md](07_UI_DESIGN_SPEC.md): Design system, hợp đồng màn hình và tiêu chí nghiệm thu UI.
8. [09_TAI_CHINH_THUE_CHI_PHI.md](09_TAI_CHINH_THUE_CHI_PHI.md): Đặc tả chuyên sâu về công thức doanh thu, tiền cọc, thuế GTGT/khấu trừ hộ, chi phí phát sinh và chi phí vận hành.

## 4. Giả định nghiệp vụ cốt lõi

- Một tài khoản `User` có thể mang nhiều vai trò đồng thời thông qua `user_roles` (ví dụ vừa là `CUSTOMER` đi thuê xe, vừa là `OWNER` cho thuê xe, vừa có thể là `DRIVER`).
- Mọi xe cho thuê đều được gắn `VehicleType` (xe máy, ô tô 4 chỗ, 7 chỗ, SUV, xe điện…) và cấu hình `ownershipType` (`PLATFORM` | `PARTNER`), `supportedModes` (`SELF_DRIVE` | `WITH_DRIVER` | `BOTH`).
- Khách thuê **tự lái** bắt buộc có hồ sơ KYC (CCCD + GPLX phù hợp hạng xe) được duyệt trước khi nhận xe.
- Giá dịch vụ, chính sách thuế và phụ phí được lưu thành **snapshot** tại thời điểm tạo đơn (`pricingSnapshot`, `taxSnapshot`) để đảm bảo tính nhất quán khi quyết toán sau khi trả xe.
- Mọi thay đổi số dư ví, tiền cọc, nghĩa vụ thuế và chi phí phát sinh đều hạch toán bằng giao dịch nguyên tử (`$transaction`) và ghi `audit_logs`.
