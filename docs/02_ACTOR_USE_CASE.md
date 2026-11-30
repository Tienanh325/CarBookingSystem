# Bước 02: Xác định Actor và Use Case

## 1. Danh sách Actor chính

| Actor | Vai trò | Quyền hạn tổng quát |
| --- | --- | --- |
| **Guest** | Khách chưa đăng nhập | Xem danh mục xe cho thuê, lọc theo lịch trống, ước tính giá tham khảo, đăng ký/đăng nhập |
| **Customer** | Khách thuê xe | Nộp hồ sơ KYC (CCCD/GPLX), tìm & đặt xe, đóng cọc/thanh toán, Check-in/Check-out, gia hạn, đánh giá, hỗ trợ/SOS |
| **Owner (`PARTNER`)** | Chủ xe đối tác trên sàn | Đăng ký đối tác, đăng & cấu hình xe, khóa lịch bận, duyệt/từ chối đơn thuê, giao nhận xe, theo dõi ví & rút tiền |
| **Driver** | Tài xế (`WITH_DRIVER`) / Nhân viên giao xe (`DELIVERY`) | Đăng ký tài xế, nhận lịch phân công từ sàn/chủ xe, điều hướng/cập nhật GPS, thực hiện Check-in/Check-out, xem thù lao & rút tiền |
| **Admin** | Quản trị viên hệ thống | Toàn quyền cấu hình loại xe, đội xe `PLATFORM`, thuế, phụ phí, khuyến mãi, duyệt hồ sơ, đối soát VietQR, duyệt hoàn cọc/hoàn tiền/rút tiền, ghi nhận chi phí đội xe, xuất báo cáo thuế & tài chính và phân quyền RBAC |
| **Operator** | Điều phối viên vận hành | Giám sát đơn thuê, gán tài xế/nhân viên giao nhận, xử lý đơn quá hạn và tranh chấp Check-out |
| **Support** | Chăm sóc khách hàng | Duyệt hồ sơ KYC cơ bản (tùy phân quyền), xử lý ticket khiếu nại và cảnh báo SOS |
| **Payment Gateway** | Cổng thanh toán / VietQR | Sinh mã QR thanh toán/nạp ví và gửi Webhook IPN có chữ ký HMAC |
| **Map & Routing Service** | Dịch vụ bản đồ & định tuyến | Geocoding địa chỉ giao nhận, tính khoảng cách giao xe (`DELIVERY`), hiển thị vị trí xe/GPS tài xế |
| **Object Storage (S3)** | Lưu trữ tệp | Lưu ảnh xe, ảnh CCCD/GPLX, đăng kiểm, bảo hiểm và ảnh biên bản Check-in/Check-out qua signed URL |
| **Notification Service** | Dịch vụ thông báo | Gửi thông báo realtime Socket.IO, Web Push, cảnh báo nhắc lịch & hết hạn giấy tờ |

---

## 2. Use Case cho Customer

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-C01** | Đăng ký / Đăng nhập / Quên mật khẩu | Auth Service | Customer nhận JWT & truy cập cổng Thuê xe |
| **UC-C02** | Tìm kiếm & Lọc xe khả dụng | Map Service | Danh sách xe trống đúng khung `[pickupAt, returnAt]` |
| **UC-C03** | Xem chi tiết xe & Ước tính giá/cọc/thuế | Pricing & Tax Service | Xem ảnh, thông số, tách rõ tiền thuê, phụ phí, VAT, cọc |
| **UC-C04** | Nộp & Theo dõi hồ sơ KYC (CCCD, GPLX) | Object Storage | Upload giấy tờ xác minh thuê tự lái |
| **UC-C05** | Tạo đơn thuê xe & Thanh toán / Giữ cọc | Wallet / VietQR | Khóa lịch xe, tạo payment & mã PIN nhận xe |
| **UC-C06** | Xác nhận biên bản Check-in & Nhận xe | Owner / Driver | Ghi nhận ODO, xăng/pin, ảnh 4 góc → chuyển `IN_RENTAL` |
| **UC-C07** | Yêu cầu gia hạn thời gian thuê | Availability Service | Kéo dài `returnAt` nếu không trùng lịch sau |
| **UC-C08** | Xác nhận Check-out, Phát sinh & Quyết toán cọc | Wallet / Payment | Chốt phí vượt km/trễ/hư hỏng, hoàn cọc dư hoặc khiếu nại |
| **UC-C09** | Hủy đơn & Yêu cầu hoàn tiền | Wallet / Admin | Áp dụng phí hủy theo mốc giờ, tạo yêu cầu hoàn tiền nếu cần |
| **UC-C10** | Chat, Chia sẻ hành trình, SOS & Ticket hỗ trợ | Realtime / Safety | Liên lạc an toàn với chủ xe/tài xế hoặc gửi hỗ trợ |
| **UC-C11** | Đánh giá xe, chủ xe & tài xế | Backend | Lưu điểm rating và nhận xét sau khi hoàn tất |

---

## 3. Use Case cho Owner (Chủ xe đối tác)

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-O01** | Đăng ký trở thành Chủ xe đối tác | Admin | Tạo `OwnerProfile` kèm loại hình thuế (`INDIVIDUAL` / `BUSINESS`) |
| **UC-O02** | Quản lý xe & Giấy tờ xe | Object Storage | Thêm xe nhiều loại, ảnh nhiều góc, đăng kiểm, bảo hiểm, giá & cọc |
| **UC-O03** | Quản lý lịch bận / bảo dưỡng xe | Backend | Chặn các khoảng thời gian không cho thuê |
| **UC-O04** | Xác nhận hoặc từ chối đơn thuê mới | Notification | Duyệt đơn thuê xe `PARTNER`, chốt lịch giao xe |
| **UC-O05** | Lập biên bản Check-in / Check-out | Object Storage | Chụp ảnh giao/nhận xe, ghi ODO, đề xuất chi phí phát sinh |
| **UC-O06** | Xem ví, thuế khấu trừ hộ & Rút tiền | Admin | Theo dõi `OwnerWallet` 4 bucket và tạo `WithdrawalRequest` |

---

## 4. Use Case cho Driver (Tài xế lái thuê & Nhân viên giao nhận)

| Mã | Use Case | Tác nhân phụ | Kết quả |
| --- | --- | --- | --- |
| **UC-D01** | Đăng ký / Cập nhật hồ sơ Tài xế | Object Storage | Nộp GPLX, CCCD, chọn loại hợp tác (`COMPANY_STAFF` / `FREELANCE_PARTNER`) |
| **UC-D02** | Bật sẵn sàng & Xem lịch phân công | Notification | Xem danh sách đơn `WITH_DRIVER` và lệnh `DELIVERY` được giao |
| **UC-D03** | Chấp nhận / Từ chối nhiệm vụ được gán | Operator | Xác nhận lịch phục vụ không bị trùng giờ |
| **UC-D04** | Thực hiện giao nhận / phục vụ chuyến | Map / Realtime | Cập nhật trạng thái, chia sẻ GPS trực tiếp, hỗ trợ Check-in/Check-out |
| **UC-D05** | Xem thu nhập & Rút tiền | Admin | Theo dõi `DriverWallet` và thuế khấu trừ hộ (nếu là đối tác tự do) |

---

## 5. Use Case cho Admin / Operator / Support

| Mã | Use Case | Actor | Kết quả |
| --- | --- | --- | --- |
| **UC-A01** | Quản trị Loại xe & Đội xe công ty (`PLATFORM`) | Admin | CRUD `VehicleType`, CRUD xe đội công ty, lịch bảo dưỡng |
| **UC-A02** | Duyệt Chủ xe, Xe đối tác, Tài xế & KYC Khách | Admin / Operator / Support | Cấp quyền hoạt động và kiểm soát tính hợp lệ giấy tờ |
| **UC-A03** | Điều phối đơn thuê & Gán tài xế | Admin / Operator | Gán tài xế cho đơn `WITH_DRIVER` hoặc nhân viên giao xe `DELIVERY` |
| **UC-A04** | Phân xử tranh chấp Check-out & Chi phí phát sinh | Operator / Admin | Phê duyệt/điều chỉnh khoản phạt hư hỏng, hoàn hoặc giữ cọc |
| **UC-A05** | Cấu hình Thuế (`TaxRule`), Phụ phí & Khuyến mãi | Admin | Quản lý VAT, thuế khấu trừ hộ, phụ phí lễ/cuối tuần, sponsor mã giảm giá |
| **UC-A06** | Quản lý Chi phí vận hành đội xe (`OperatingExpense`) | Admin | Ghi nhận phí bảo dưỡng, đăng kiểm, bảo hiểm, sửa chữa để tính lãi ròng |
| **UC-A07** | Đối soát VietQR, Duyệt Hoàn tiền & Rút tiền | Admin | Chạy đối soát tự động/thủ công, duyệt `RefundRequest` & `WithdrawalRequest` |
| **UC-A08** | Xem Dashboard Lãi/Lỗ & Xuất báo cáo CSV | Admin | Theo dõi GMV, Tiền cọc, Doanh thu Sàn, Thuế, Chi phí & Lợi nhuận |
| **UC-A09** | Xử lý SOS, Support Ticket, Phân quyền RBAC & Audit | Support / Admin | Đảm bảo an toàn vận hành và truy vết toàn bộ thao tác |

---

## 6. Ma trận phân quyền RBAC

| Chức năng | Customer | Owner | Driver | Support | Operator | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Tìm & Đặt thuê xe | Có | Có *(vai trò khách)* | Có *(vai trò khách)* | Không | Không | Không |
| Quản lý xe đối tác & Duyệt đơn xe mình | Không | Có | Không | Không | Không | Có *(toàn sàn)* |
| Nhận lịch lái (`WITH_DRIVER`) / Giao xe (`DELIVERY`) | Không | Không | Có | Không | Không | Không |
| Duyệt KYC khách / Tài xế / Chủ xe / Xe | Không | Không | Không | Hạn chế (KYC) | Có | Có |
| Điều phối & Gán tài xế đơn thuê | Không | Tự lái xe mình | Không | Không | Có | Có |
| Phân xử tranh chấp Check-out | Không | Tham gia đối chứng | Không | Hạn chế | Có | Có |
| Cấu hình Bảng giá, Phụ phí, Thuế, Khuyến mãi | Không | Giá xe riêng | Không | Không | Không | Có |
| Đối soát, Duyệt hoàn tiền/rút tiền, Chi phí & Báo cáo | Ví cá nhân | Ví chủ xe | Ví tài xế | Không | Không | Có |
| Quản lý Phân quyền RBAC & Audit Log | Không | Không | Không | Xem (Audit) | Không | Có |
