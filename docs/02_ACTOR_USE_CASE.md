# Bước 02: Xác định Actor và Use Case

> Tài liệu này phản ánh đầy đủ mô hình **Hệ thống Cho thuê Xe & Tài xế Trực tuyến Hợp nhất (GoRent)** hiện tại, bao gồm 2 nguồn xe (**Đội xe doanh nghiệp `PLATFORM`** & **Xe đối tác `PARTNER`**), 3 hình thức dịch vụ (**Tự lái `SELF_DRIVE`**, **Thuê xe kèm tài xế `WITH_DRIVER`**, **Thuê tài xế riêng lái xe của khách `DRIVER_ONLY`**) và cấu trúc phân quyền RBAC hiện hành (đã hợp nhất vai trò `ACCOUNTANT` vào `ADMIN`).

---

## 1. Danh sách Actor

### 1.1. Tác nhân con người (Human Actors)

| Actor | Vai trò | Phạm vi & Quyền hạn tổng quát |
| --- | --- | --- |
| **Guest** | Khách chưa đăng nhập | Xem danh mục loại xe, tìm kiếm xe trống theo khung giờ `[pickupAt, returnAt]`, xem chi tiết xe, tìm tài xế riêng khả dụng (`DRIVER_ONLY`), ước tính giá thuê (`/rentals/estimate`), xem link chia sẻ hành trình công khai (`/safety/share/:token`), đăng ký / đăng nhập (mật khẩu hoặc OTP) |
| **Customer** | Khách hàng sử dụng dịch vụ | Quản lý hồ sơ & địa chỉ, nộp hồ sơ KYC (CCCD/GPLX), nạp ví VietQR, đặt thuê xe (`SELF_DRIVE`, `WITH_DRIVER`) hoặc thuê tài xế riêng lái xe của mình (`DRIVER_ONLY`), thanh toán/đóng cọc, xác nhận Check-in (PIN) & Check-out, gia hạn, khiếu nại, hủy đơn/hoàn tiền, xem hóa đơn, đánh giá, chat, SOS & ticket hỗ trợ |
| **Owner (`PARTNER`)** | Chủ xe đối tác trên sàn | Đăng ký đối tác (`INDIVIDUAL` / `BUSINESS`), đăng & cấu hình xe đối tác (giá, cọc, chế độ thuê, giao tận nơi), upload ảnh & giấy tờ xe, khóa lịch bận/bảo dưỡng, duyệt/từ chối đơn thuê, duyệt gia hạn thuê, lập biên bản Check-in/Check-out, theo dõi ví 4 bucket, thuế khấu trừ hộ & rút tiền |
| **Driver** | Tài xế lái thuê / Tài xế riêng / Nhân viên giao nhận | Đăng ký tài xế (`COMPANY_STAFF` / `FREELANCE_PARTNER`), upload hồ sơ giấy tờ (CCCD/GPLX), bật/tắt trạng thái trực tuyến & cập nhật GPS, nhận lịch phân công (`WITH_DRIVER`, `DRIVER_ONLY` hoặc `DELIVERY`), lập biên bản Check-in/Check-out, xem thu nhập, thuế khấu trừ hộ & rút tiền |
| **Admin** | Quản trị viên hệ thống (bao gồm nghiệp vụ Tài chính & Kế toán) | Toàn quyền hệ thống: quản trị loại xe & đội xe công ty (`PLATFORM`), duyệt Chủ xe / Xe đối tác / Tài xế / KYC khách, điều phối đơn & gán tài xế, phân xử tranh chấp, cấu hình thuế (`TaxRule`), phụ phí (`SurchargeRule`), khuyến mãi (`Promotion`), quản lý chi phí vận hành (`OperatingExpense`), đối soát VietQR, duyệt hoàn tiền/rút tiền, xem Dashboard Lãi/Lỗ, xuất báo cáo CSV, quản lý người dùng, RBAC & Audit Log |
| **Operator** | Điều phối viên vận hành | Truy cập cổng điều hành theo phân quyền RBAC: xem Dashboard, giám sát & điều phối đơn thuê, gán tài xế (`WITH_DRIVER`, `DRIVER_ONLY`, `DELIVERY`), hỗ trợ Check-in/Check-out, phân xử tranh chấp Check-out, duyệt KYC khách & xe/giấy tờ xe đối tác, cập nhật bối cảnh thời tiết phụ phí và xử lý cảnh báo SOS |
| **Support** | Chăm sóc khách hàng | Truy cập cổng điều hành theo phân quyền RBAC: xem danh sách người dùng & đơn thuê, duyệt hồ sơ KYC khách thuê, xử lý Ticket hỗ trợ (trao đổi, cập nhật trạng thái/độ ưu tiên), tiếp nhận & xử lý cảnh báo SOS, tra cứu Audit Log |

### 1.2. Tác nhân hệ thống & bên thứ ba (System / External Actors)

| Actor | Vai trò | Tương tác chính |
| --- | --- | --- |
| **Payment Gateway / VietQR** | Cổng thanh toán & ngân hàng | Sinh mã QR thanh toán đơn thuê / nạp ví (`WalletTopUp`), gửi Webhook IPN có chữ ký HMAC (`/api/payments/vietqr/ipn`) và cung cấp dữ liệu đối soát (`PROVIDER_POLL`) |
| **Object Storage (S3)** | Lưu trữ tệp đối tượng | Cấp presigned URL upload/download cho ảnh CCCD/GPLX của khách, giấy tờ tài xế, ảnh xe, đăng kiểm/bảo hiểm xe và ảnh biên bản Check-in/Check-out |
| **Notification & Realtime Service** | Dịch vụ thông báo & Socket.IO | Đẩy thông báo In-App, Web Push và sự kiện realtime (trạng thái đơn, biên bản kiểm tra, tranh chấp, vị trí GPS tài xế, biến động ví, tin nhắn chat, SOS) |
| **Background Workers** | Tác nhân nền tự động (`rental-scheduler` & `operations`) | Tự động hủy/hết hạn đơn `PENDING_PAYMENT` quá hạn (`EXPIRED`), đánh dấu đơn trễ hạn (`OVERDUE`), quét giấy tờ xe/tài xế/KYC hết hạn (`EXPIRED`) và gửi thông báo nhắc nhở |

---

## 2. Use Case cho Guest (Khách chưa đăng nhập)

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-G01** | Xem danh mục loại xe & Tìm kiếm xe trống | — | Lọc danh sách xe khả dụng theo `[pickupAt, returnAt]`, `SELF_DRIVE` / `WITH_DRIVER`, nguồn xe (`PLATFORM` / `PARTNER`), loại xe, hộp số, nhiên liệu, số chỗ, hỗ trợ giao xe |
| **UC-G02** | Xem chi tiết xe | — | Xem hình ảnh, thông số kỹ thuật, giá/cọc, chính sách km, điểm đánh giá và các khoảng lịch đã bận |
| **UC-G03** | Tìm kiếm & Xem danh sách tài xế riêng khả dụng | — | Lọc tài xế `DRIVER_ONLY` đã duyệt theo khung giờ trống, loại hộp số (`AUTO` / `MANUAL`), ngôn ngữ, đánh giá & bảng giá gói |
| **UC-G04** | Ước tính giá thuê dịch vụ (`/rentals/estimate`) | Pricing & Tax Service | Xem báo giá chi tiết cho cả 3 chế độ (`SELF_DRIVE`, `WITH_DRIVER`, `DRIVER_ONLY`): giá thuê/tài xế, phụ phí, phí giao xe tính theo km giữa 2 vị trí (lấy xe giao & giao cho khách), bảo hiểm, giảm giá, VAT và tiền cọc |
| **UC-G05** | Xem hành trình được chia sẻ công khai | Realtime | Mở liên kết `/safety/share/:token` để theo dõi trạng thái chuyến đi và vị trí hiện tại (khi chưa hết hạn/thu hồi) |
| **UC-G06** | Đăng ký / Đăng nhập / OTP / Quên mật khẩu | Auth Service | Tạo tài khoản mặc định vai trò `CUSTOMER`, đăng nhập bằng SĐT + mật khẩu hoặc OTP, cấp JWT + Refresh Session |

---

## 3. Use Case cho Customer (Khách hàng)

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-C01** | Quản lý hồ sơ cá nhân & Địa chỉ đã lưu | — | Cập nhật họ tên/email/avatar, đổi mật khẩu, thêm/xóa địa chỉ giao nhận thường dùng |
| **UC-C02** | Nộp & Theo dõi hồ sơ KYC (CCCD, GPLX) | Object Storage | Upload ảnh CCCD, GPLX (kèm hạng bằng và ngày hết hạn) qua signed URL để đủ điều kiện thuê `SELF_DRIVE` |
| **UC-C03** | Quản lý ví khách hàng & Nạp tiền VietQR | Payment Gateway | Theo dõi số dư 4 bucket (`available`, `held`, `pendingSettlement`, `platformReceivable`), lịch sử giao dịch và tạo yêu cầu nạp ví (`WalletTopUp`) |
| **UC-C04** | Kiểm tra & Áp dụng mã khuyến mãi | Promotion Service | Xác thực điều kiện đơn tối thiểu, lượt dùng và mức giảm giá theo mã khuyến mãi |
| **UC-C05** | Đặt thuê xe (`SELF_DRIVE` / `WITH_DRIVER`) hoặc Thuê tài xế riêng (`DRIVER_ONLY`) | Wallet / Payment Gateway | - `SELF_DRIVE` / `WITH_DRIVER`: chọn xe, chọn `SELF_PICKUP` hoặc `DELIVERY` (nhập 2 vị trí: vị trí lấy xe giao và vị trí giao xe cho khách để tính phí giao theo số km giữa 2 địa điểm, không qua bản đồ), khóa lịch xe<br>- `DRIVER_ONLY`: chọn gói (`HOURLY` tối thiểu 3h / `DAILY` / `INTERCITY`), nhập thông tin xe nhà (`customerVehicleInfo`), yêu cầu tài xế (`driverPreferences`), nhập trực tiếp địa chỉ điểm đón và chọn tài xế ưu tiên<br>- Thanh toán/giữ cọc (`WALLET` / `VIETQR` / `CASH`) và nhận mã PIN bàn giao 4 số |
| **UC-C06** | Xác nhận biên bản Check-in & Bắt đầu chuyến | Owner / Driver / Realtime | Kiểm tra thông số ODO, mức xăng/pin, ảnh hiện trạng; xác nhận Check-in bằng mã PIN → chuyển trạng thái `IN_RENTAL` |
| **UC-C07** | Yêu cầu gia hạn thời gian thuê (`RentalExtension`) | Availability Service / Owner | Gửi thời gian trả mới `newReturnAt`; tự động kiểm tra không trùng lịch xe/tài xế; tự duyệt với xe `PLATFORM`/`DRIVER_ONLY` hoặc chờ `Owner` duyệt với xe `PARTNER` |
| **UC-C08** | Xác nhận Check-out, Phát sinh & Quyết toán | Wallet / Payment | Kiểm tra ODO cuối, nhiên liệu, giờ trả thực tế và các khoản phát sinh (`OVERAGE_KM`, `LATE_RETURN`, `FUEL_SHORTAGE`, `CLEANING_FEE`, `DAMAGE_FEE`, `TOLL_AND_FINE`); bấm xác nhận quyết toán (`COMPLETED`) hoặc mở khiếu nại (`DISPUTED`) |
| **UC-C09** | Hủy đơn & Yêu cầu hoàn tiền | Wallet / Admin | Hủy đơn trước lúc nhận xe (áp dụng phí hủy theo mốc `>= 48h`, `24h–<48h`, `<24h`), giải phóng giữ cọc hoặc tạo `RefundRequest` (nếu đã trả VietQR) |
| **UC-C10** | Xem hóa đơn & Đánh giá dịch vụ | Backend | Xem chi tiết `Invoice` (tách trước VAT, VAT, phụ phí, cọc) và đánh giá điểm xe / chủ xe / tài xế (`Rating`) sau khi `COMPLETED` |
| **UC-C11** | An toàn, Chat & Hỗ trợ | Realtime / Safety / Support | Quản lý danh bạ khẩn cấp, tạo link chia sẻ hành trình, phát cảnh báo SOS kèm tọa độ, chat trực tiếp trong đơn thuê và tạo/theo dõi `SupportTicket` |

---

## 4. Use Case cho Owner (Chủ xe đối tác - `PARTNER`)

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-O01** | Đăng ký & Cập nhật hồ sơ Chủ xe đối tác | Admin | Nộp thông tin CCCD, tên doanh nghiệp (nếu có), loại hình thuế (`INDIVIDUAL` / `BUSINESS`), mã số thuế; được cấp vai trò `OWNER` và chờ Admin duyệt |
| **UC-O02** | Quản lý đội xe đối tác & Giấy tờ xe | Object Storage | Thêm/sửa/xóa xe `PARTNER`; upload ảnh nhiều góc và giấy tờ xe (đăng ký, đăng kiểm, bảo hiểm); cấu hình giá giờ/ngày, giá tài xế kèm xe, cọc giữ chỗ, cọc thế chấp, giới hạn km, phí vượt km/trễ giờ/giao xe, `bufferMinutes`, chế độ `SELF_DRIVE` / `WITH_DRIVER` / `BOTH` |
| **UC-O03** | Quản lý lịch bận / bảo dưỡng xe | Backend | Tạo và xóa `VehicleAvailabilityBlock` (`MAINTENANCE`, `OWNER_USE`, `REPAIR`, `OTHER`) để chặn lịch không cho đặt |
| **UC-O04** | Duyệt / Từ chối đơn thuê & Yêu cầu gia hạn | Notification | Xác nhận đơn `PENDING_CONFIRMATION` → `CONFIRMED` (hoặc từ chối để hoàn/giải phóng tiền cho khách); phê duyệt hoặc từ chối `RentalExtension` của đơn xe đối tác |
| **UC-O05** | Lập biên bản Check-in / Check-out | Object Storage / Realtime | Chụp ảnh bàn giao/thu hồi, nhập ODO, mức nhiên liệu/pin, xác minh mã PIN nhận xe (Check-in) và đề xuất các khoản phát sinh (Check-out) |
| **UC-O06** | Liên lạc, Theo dõi ví & Rút tiền | Admin / Safety | Chat với khách thuê trong đơn, theo dõi ví 4 bucket (`OwnerWallet`), hoa hồng sàn, thuế khấu trừ hộ và tạo `WithdrawalRequest` về tài khoản ngân hàng |

---

## 5. Use Case cho Driver (Tài xế & Nhân viên giao nhận)

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-D01** | Đăng ký & Quản lý hồ sơ, Giấy tờ Tài xế | Object Storage / Admin | Nộp thông tin CCCD, số/hạng GPLX, chọn hình thức hợp tác (`COMPANY_STAFF` / `FREELANCE_PARTNER`), upload giấy tờ qua S3 signed URL; quản lý cấu hình phục vụ lái xe riêng (`DRIVER_ONLY`: kinh nghiệm, ngôn ngữ, loại hộp số, bảng giá theo giờ/ngày/liên tỉnh) |
| **UC-D02** | Bật sẵn sàng & Cập nhật vị trí thời gian thực | Realtime | Bật/tắt trạng thái `ONLINE` / `OFFLINE` (yêu cầu hồ sơ đã duyệt); gửi cập nhật tọa độ (`lat`, `lng`, `heading`, `speed`) lưu `DriverLocation` & `RentalLocationPoint` |
| **UC-D03** | Nhận lịch phân công & Di chuyển tới điểm hẹn | Operator / Notification | Xem danh sách nhiệm vụ (`WITH_DRIVER`, `DRIVER_ONLY`, `DELIVERY`), xác nhận nhận nhiệm vụ (`accept` → `DRIVER_ASSIGNED`) và báo đang di chuyển tới điểm giao/đón (`heading` → `READY_FOR_HANDOVER`) |
| **UC-D04** | Thực hiện Check-in / Check-out tại hiện trường | Object Storage / Realtime | Chụp ảnh hiện trạng (xe sàn, xe giao tận nơi, hoặc xe của khách đối với `DRIVER_ONLY`), nhập ODO, nhiên liệu, xác minh PIN Check-in và lập biên bản Check-out / đề xuất phát sinh |
| **UC-D05** | Liên lạc & An toàn chuyến đi | Realtime / Safety | Chat với khách hàng trong đơn thuê và phát cảnh báo SOS khi xảy ra sự cố trên đường |
| **UC-D06** | Xem thu nhập, Ví & Rút tiền | Admin | Theo dõi thu nhập, ví 4 bucket (`DriverWallet`), thuế khấu trừ hộ (`FREELANCE_PARTNER`) và tạo yêu cầu rút tiền (`WithdrawalRequest`) |

---

## 6. Use Case cho Admin / Operator / Support (Cổng Điều hành)

| Mã | Use Case | Actor được phép | Kết quả |
| --- | --- | --- | --- |
| **UC-A01** | Xem Dashboard tổng quan & Lãi/Lỗ | Admin, Operator | Theo dõi số lượng người dùng, chủ xe, tài xế, đội xe, trạng thái đơn, GMV, Tiền cọc giữ hộ, Doanh thu Sàn, Chi phí vận hành/trợ giá, Lợi nhuận ròng & biểu đồ 7 ngày |
| **UC-A02** | Quản trị Loại xe & Đội xe công ty (`PLATFORM`) | Admin *(CRUD)*, Operator *(Xem)* | CRUD `VehicleType` (hạng bằng yêu cầu, giá/cọc mặc định), CRUD xe thuộc sở hữu công ty `PLATFORM` |
| **UC-A03** | Duyệt Chủ xe đối tác, Tài xế & Tài liệu (giấy tờ xe/tài xế) | Admin *(Duyệt)*, Operator *(Xem; hoặc duyệt nếu được cấp quyền `documents.review`)* | Xem link tải bảo mật, phê duyệt hoặc từ chối `OwnerProfile`, `DriverProfile`, `DriverDocument` và `VehicleDocument` (kèm lý do từ chối) |
| **UC-A04** | Duyệt KYC Khách hàng & Xe đối tác (`PARTNER`) | Admin, Operator *(Cả hai)*; Support *(KYC)* | Phê duyệt hoặc từ chối hồ sơ CCCD/GPLX khách thuê và xe đối tác `PARTNER` |
| **UC-A05** | Điều phối đơn thuê, Gán tài xế & Xử lý tranh chấp | Admin, Operator *(Xử lý)*; Support *(Xem)* | Lọc đơn theo trạng thái/nguồn xe/chế độ thuê (`SELF_DRIVE`/`WITH_DRIVER`/`DRIVER_ONLY`), gán tài xế khả dụng, Check-in/Check-out thay mặt sàn, phân xử tranh chấp Check-out (`DISPUTED` → chốt hoặc miễn khoản phạt) và hủy đơn điều hành |
| **UC-A06** | Cấu hình Thuế, Phụ phí, Thời tiết & Khuyến mãi | Admin *(CRUD)*; Operator *(Xem & đổi thời tiết)* | Quản lý `TaxRule` (VAT đầu ra, thuế khấu trừ hộ đối tác/tài xế), `SurchargeRule` (cuối tuần, lễ, ngoài giờ, thời tiết…), `PricingContext` (trạng thái thời tiết toàn sàn) và `Promotion` (chia sẻ chi phí `PLATFORM`/`PARTNER`/`SPLIT`) |
| **UC-A07** | Quản lý Chi phí vận hành (`OperatingExpense`) | Admin | Ghi nhận và xóa chi phí bảo dưỡng, bảo hiểm, đăng kiểm, sửa chữa, vệ sinh, bãi đỗ, cổng thanh toán để tính lãi ròng thực tế |
| **UC-A08** | Đối soát VietQR, Duyệt Hoàn tiền/Rút tiền & Báo cáo | Admin | Chạy đối soát (`ReconciliationRun`), xử lý sai lệch (`REVIEW_REQUIRED`), duyệt/từ chối `RefundRequest` & `WithdrawalRequest`, xem thanh toán và xuất báo cáo `finance.csv` |
| **UC-A09** | Xử lý Ticket hỗ trợ & Cảnh báo SOS | Support, Admin *(Ticket & SOS)*; Operator *(SOS)* | Tiếp nhận, trao đổi và đóng `SupportTicket`; xác nhận (`ACKNOWLEDGED`) và xử lý hoàn tất (`RESOLVED`) các `SosAlert` |
| **UC-A10** | Quản lý Người dùng, Phân quyền RBAC & Audit Log | Admin *(Toàn quyền)*; Support *(Xem User & Audit)* | Khóa/mở khóa tài khoản `User`, gán role cho người dùng, cấu hình ma trận `RolePermission` và tra cứu nhật ký `AuditLog` |

---

## 7. Sơ đồ quan hệ Actor & Nhóm Use Case tổng quát

```mermaid
flowchart LR
    Guest([Guest]) --> UC_Public["Xem xe / Tài xế trống / Ước tính giá / Đăng ký & Đăng nhập"]
    Customer([Customer]) --> UC_Booking["KYC / Ví & Nạp tiền / Đặt thuê (Tự lái, Có tài, Tài xế riêng)"]
    Customer --> UC_Trip["Check-in PIN / Gia hạn / Check-out & Khiếu nại / Hủy & Hoàn tiền"]
    Customer --> UC_Engage["Hóa đơn / Đánh giá / Chat / SOS / Chia sẻ hành trình / Ticket"]

    Owner([Owner]) --> UC_OwnerFleet["Hồ sơ đối tác / Đăng xe & Giấy tờ / Lịch bận"]
    Owner --> UC_OwnerOps["Duyệt đơn & Gia hạn / Check-in & Check-out / Ví & Rút tiền"]

    Driver([Driver]) --> UC_DriverOps["Hồ sơ & Giấy tờ / Bật Online & GPS / Nhận lịch lái & Giao xe"]
    Driver --> UC_DriverTrip["Check-in & Check-out / Chat & SOS / Ví & Rút tiền"]

    Operator([Operator]) --> UC_Ops["Dashboard / Duyệt KYC & Xe / Gán tài xế / Tranh chấp / SOS"]
    Support([Support]) --> UC_Supp["Duyệt KYC / Ticket hỗ trợ / Cảnh báo SOS / Audit Log"]
    Admin([Admin]) --> UC_Ops
    Admin --> UC_Supp
    Admin --> UC_AdminCore["Đội xe sàn / Duyệt đối tác & Tài xế / Thuế, Phụ phí, KM / Chi phí"]
    Admin --> UC_AdminFin["Đối soát VietQR / Duyệt Hoàn & Rút tiền / Báo cáo Lãi-Lỗ / RBAC"]

    UC_Booking --> ExtPay([Payment Gateway / VietQR])
    UC_OwnerFleet --> ExtS3([Object Storage S3])
    UC_Trip --> ExtNotify([Notification & Socket.IO])
    Worker([Background Workers]) --> UC_Trip
```

---

## 8. Ma trận phân quyền RBAC

Hệ thống áp dụng phân quyền kết hợp giữa **Vai trò (`Role`)** và **Quyền chi tiết (`Permission`)** lưu trong DB (`roles`, `permissions`, `role_permissions`, `user_roles`). Một `User` có thể sở hữu nhiều vai trò đồng thời (ví dụ vừa là `CUSTOMER`, vừa là `OWNER` hoặc `DRIVER`).

### 8.1. Ma trận theo nhóm chức năng chính

| Nhóm chức năng | Guest | Customer | Owner | Driver | Support | Operator | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Xem danh mục xe, tài xế riêng trống & ước tính giá | Có | Có | Có *(vai trò khách)* | Có *(vai trò khách)* | Không | Không | Có *(kiểm tra portal)* |
| Nộp KYC, nạp ví, đặt thuê (`SELF_DRIVE` / `WITH_DRIVER` / `DRIVER_ONLY`), gia hạn, hủy, đánh giá | Không | Có | Không *(trừ khi có role `CUSTOMER`)* | Không *(trừ khi có role `CUSTOMER`)* | Không | Không | Có *(kiểm tra portal)* |
| Đăng ký đối tác, quản lý xe `PARTNER`, lịch bận, duyệt đơn/gia hạn & rút ví Owner | Không | Đăng ký mới | Có | Không | Không | Không | Có *(toàn sàn)* |
| Đăng ký tài xế, nhận lịch (`WITH_DRIVER` / `DRIVER_ONLY` / `DELIVERY`), cập nhật GPS & rút ví Driver | Không | Đăng ký mới | Không | Có | Không | Không | Có *(toàn sàn)* |
| Chat trong đơn, SOS, Ticket hỗ trợ cá nhân | Không | Có | Có | Có | Xử lý Ticket & SOS | Xử lý SOS | Có |
| Dashboard vận hành & tài chính | Không | Không | Không | Không | Không | Có *(vận hành)* | Có *(đầy đủ Lãi/Lỗ)* |
| Quản lý `VehicleType` & đội xe công ty (`PLATFORM`) | Không | Không | Không | Không | Không | Xem | Có |
| Duyệt `Owner` & `Driver` (và giấy tờ tài xế) | Không | Không | Không | Không | Không | Xem | Có |
| Duyệt KYC Khách thuê | Không | Không | Không | Không | Có | Có | Có |
| Duyệt xe `PARTNER` | Không | Không | Không | Không | Không | Có | Có |
| Duyệt giấy tờ xe & tài xế (`documents.review`) | Không | Không | Không | Không | Không | Xem *(mặc định)* | Có |
| Điều phối đơn, gán tài xế, Check-in/Check-out thay sàn, phân xử tranh chấp | Không | Không | Xe của mình | Chuyến được gán | Xem đơn | Có | Có |
| Cấu hình `TaxRule`, `SurchargeRule`, `Promotion` & `OperatingExpense` | Không | Không | Giá xe riêng | Không | Không | Đổi thời tiết / Xem phụ phí | Có |
| Đối soát VietQR, duyệt hoàn tiền/rút tiền & xuất báo cáo `finance.csv` | Không | Không | Không | Không | Không | Không | Có |
| Quản lý người dùng (khóa/mở), ma trận RBAC & Audit Log | Không | Không | Không | Không | Xem User & Audit | Không | Có |

### 8.2. Danh mục 24 Permission mặc định trong cổng điều hành (`Admin` / `Operator` / `Support`)

| Permission Key | Mô tả | `ADMIN` | `OPERATOR` | `SUPPORT` |
| --- | --- | :---: | :---: | :---: |
| `dashboard.view` | Xem dashboard | x | x | — |
| `rentals.view` | Xem đơn thuê xe | x | x | x |
| `rentals.manage` | Điều phối & xử lý đơn thuê | x | x | — |
| `owners.view` | Xem chủ xe đối tác | x | x | — |
| `owners.review` | Duyệt chủ xe đối tác | x | — | — |
| `drivers.view` | Xem tài xế | x | x | — |
| `drivers.review` | Duyệt tài xế | x | — | — |
| `kyc.view` | Xem hồ sơ KYC khách thuê | x | x | x |
| `kyc.review` | Duyệt hồ sơ KYC khách thuê | x | x | x |
| `documents.view` | Xem tài liệu | x | x | — |
| `documents.review` | Duyệt tài liệu | x | — | — |
| `vehicles.view` | Xem phương tiện | x | x | — |
| `vehicles.review` | Duyệt phương tiện | x | x | — |
| `finance.view` | Xem tài chính | x | — | — |
| `finance.manage` | Quản lý tài chính | x | — | — |
| `taxes.manage` | Quản lý cấu hình thuế | x | — | — |
| `expenses.manage` | Quản lý chi phí vận hành | x | — | — |
| `support.manage` | Xử lý hỗ trợ | x | — | x |
| `safety.manage` | Xử lý SOS | x | x | x |
| `users.view` | Xem người dùng | x | — | x |
| `users.manage` | Quản lý người dùng | x | — | — |
| `pricing.manage` | Quản lý giá, phụ phí và khuyến mãi | x | — | — |
| `access.manage` | Quản lý phân quyền | x | — | — |
| `audit.view` | Xem audit log | x | — | x |

> *Lưu ý: Quyền của `OPERATOR` và `SUPPORT` có thể được `ADMIN` tùy biến trực tiếp trên giao diện Quản lý phân quyền (`/api/admin/access/roles/:id/permissions`).*
