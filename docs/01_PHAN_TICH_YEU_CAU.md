# Bước 01: Phân tích yêu cầu

## 1. Mục tiêu

Xác định đầy đủ yêu cầu chức năng, phi chức năng và quy tắc nghiệp vụ cho **Hệ thống Cho thuê Xe Trực tuyến Hợp nhất 3-trong-1 (GoRent)** hỗ trợ nhiều loại xe, kết hợp xe doanh nghiệp (`PLATFORM`), xe đối tác (`PARTNER`), và hai hình thức **Tự lái (`SELF_DRIVE`) / Có tài xế (`WITH_DRIVER`)**, cùng cơ chế tài chính – thuế – chi phí phát sinh minh bạch.

## 2. Nhóm người dùng (Stakeholders)

| Nhóm | Mô tả | Mục tiêu sử dụng |
| --- | --- | --- |
| **Khách hàng (`Customer`)** | Người thuê xe cá nhân hoặc doanh nghiệp | Tìm xe theo ngày/giờ, nộp KYC, đặt thuê & đóng cọc, nhận/trả xe, gia hạn, thanh toán, đánh giá |
| **Chủ xe đối tác (`Owner`)** | Cá nhân hoặc nhà xe đăng ký cho thuê xe lên sàn (`PARTNER`) | Đăng xe, cấu hình giá/cọc/chế độ thuê, khóa lịch bận, duyệt đơn, bàn giao/thu hồi xe, rút doanh thu |
| **Tài xế / Nhân viên giao nhận (`Driver`)** | Tài xế lái xe thuê (`WITH_DRIVER`) hoặc nhân viên giao xe (`DELIVERY`) | Nhận lịch chạy/giao xe, cập nhật trạng thái & GPS, thực hiện Check-in/Check-out tại hiện trường, xem thu nhập |
| **Quản trị viên (`Admin`)** | Quản trị toàn hệ thống, tài chính & thuế | Quản lý đội xe công ty (`PLATFORM`), duyệt đối tác/xe/KYC, cấu hình bảng giá/thuế/khuyến mãi, đối soát VietQR, duyệt hoàn cọc/rút tiền, hạch toán chi phí đội xe, xuất báo cáo tài chính & phân quyền RBAC |
| **Điều phối / CSKH (`Operator` / `Support`)** | Bộ phận vận hành và chăm sóc khách hàng | Phân công tài xế, giám sát đơn quá hạn, xử lý sự cố SOS/khiếu nại, phân xử tranh chấp Check-out |

## 3. Yêu cầu chức năng cho Khách hàng (`Customer`)

| Mã | Chức năng | Mô tả | Ưu tiên |
| --- | --- | --- | --- |
| **KH-01** | Đăng ký / Đăng nhập | SĐT + mật khẩu, JWT + Refresh Token, quên/đặt lại mật khẩu *(giữ nguyên module Auth)* | Cao |
| **KH-02** | Nộp hồ sơ KYC | Tải ảnh CCCD, GPLX (hạng xe máy / B1 / B2 / C…), ngày hết hạn để xác minh thuê tự lái | Cao |
| **KH-03** | Tìm kiếm & Lọc xe | Tìm xe trống theo khoảng thời gian `[pickupAt, returnAt]`, khu vực/bản đồ, loại xe, số chỗ, hộp số, nhiên liệu, tự lái/có tài xế, xe sàn/đối tác | Cao |
| **KH-04** | Xem chi tiết & Ước tính giá | Xem ảnh xe, thông số, lịch trống, chính sách km/giờ, chi tiết giá thuê + phụ phí + thuế GTGT + cọc + khuyến mãi | Cao |
| **KH-05** | Đặt thuê & Đóng cọc | Chọn nhận tại điểm hoặc giao tận nơi; thanh toán qua Ví GoRent, VietQR hoặc Tiền mặt; khóa lịch tức thì | Cao |
| **KH-06** | Quản lý đơn thuê & Hợp đồng | Theo dõi trạng thái đơn, mã PIN nhận xe, xem/tải tóm tắt hợp đồng điện tử & hóa đơn | Cao |
| **KH-07** | Xác nhận Check-in / Check-out | Xem ảnh hiện trạng xe, chỉ số ODO, mức xăng/pin, xác nhận biên bản nhận/trả xe và danh sách phát sinh | Cao |
| **KH-08** | Gia hạn thuê xe | Gửi yêu cầu kéo dài `returnAt` (tự động kiểm tra không vướng lịch sau và tính phí bổ sung) | Trung bình |
| **KH-09** | Hủy đơn & Hoàn tiền | Hủy đơn theo chính sách thời gian trước nhận xe; gửi yêu cầu hoàn cọc/hoàn tiền | Cao |
| **KH-10** | An toàn, Chat & Hỗ trợ | Chat với chủ xe/tài xế, chia sẻ hành trình `/share/:token` (khi có tài xế), SOS, tạo ticket hỗ trợ | Trung bình |
| **KH-11** | Đánh giá & Lịch sử | Chấm sao, nhận xét xe/chủ xe/tài xế sau khi hoàn thành; xem toàn bộ lịch sử thuê & biến động ví | Cao |

## 4. Yêu cầu chức năng cho Chủ xe đối tác (`Owner`)

| Mã | Chức năng | Mô tả | Ưu tiên |
| --- | --- | --- | --- |
| **CX-01** | Đăng ký làm Chủ xe | Nộp hồ sơ cá nhân/doanh nghiệp, thông tin thuế (`INDIVIDUAL` / `BUSINESS`), tài khoản ngân hàng | Cao |
| **CX-02** | Quản lý đội xe cá nhân | Thêm/sửa xe nhiều loại, upload ảnh xe, đăng ký xe, đăng kiểm, bảo hiểm; cấu hình giá giờ/ngày, cọc, giới hạn km, chế độ tự lái/có lái | Cao |
| **CX-03** | Quản lý lịch bận xe | Khóa/mở các khung ngày bảo dưỡng hoặc sử dụng riêng (`VehicleAvailabilityBlock`) | Cao |
| **CX-04** | Xử lý đơn thuê | Nhận thông báo đơn mới, xác nhận hoặc từ chối đơn (hoặc bật chế độ duyệt tự động) | Cao |
| **CX-05** | Thực hiện Check-in / Check-out | Lập biên bản giao và nhận xe (ODO, nhiên liệu, ảnh, ghi nhận khoản phát sinh vượt km/trễ giờ/hư hỏng) | Cao |
| **CX-06** | Ví & Đối soát thu nhập | Theo dõi ví 4 bucket (`available`, `held`, `pendingSettlement`, `platformReceivable`), thuế khấu trừ hộ, hoa hồng | Cao |
| **CX-07** | Yêu cầu rút tiền | Tạo yêu cầu rút tiền về tài khoản ngân hàng qua quy trình duyệt của Admin | Trung bình |

## 5. Yêu cầu chức năng cho Tài xế / Giao nhận (`Driver`)

| Mã | Chức năng | Mô tả | Ưu tiên |
| --- | --- | --- | --- |
| **TX-01** | Hồ sơ & Duyệt tài xế | Đăng ký tài xế (`COMPANY_STAFF` hoặc `FREELANCE_PARTNER`), upload GPLX, CCCD | Cao |
| **TX-02** | Lịch làm việc & Nhận nhiệm vụ | Xem lịch phân công đơn `WITH_DRIVER` hoặc lệnh giao/nhận xe `DELIVERY`, nhận/từ chối nhiệm vụ | Cao |
| **TX-03** | Thực hiện chuyến / Giao xe | Cập nhật tiến độ (`EN_ROUTE`, `ARRIVED`, `CHECK_IN`, `IN_RENTAL`, `CHECK_OUT`), chia sẻ GPS thời gian thực khi phục vụ | Cao |
| **TX-04** | Thu nhập & Rút tiền | Xem thù lao từng đơn, thuế khấu trừ hộ, biến động ví và tạo yêu cầu rút tiền | Cao |

## 6. Yêu cầu chức năng cho Admin / Điều phối / CSKH

| Mã | Chức năng | Mô tả | Ưu tiên |
| --- | --- | --- | --- |
| **AD-01** | Dashboard Tổng quan & Lãi/Lỗ | Theo dõi GMV, Tiền cọc đang giữ, Doanh thu Sàn trước/sau VAT, Chi phí vận hành/trợ giá, Lợi nhuận ròng | Cao |
| **AD-02** | Quản lý đội xe Sàn (`PLATFORM`) | Thêm/sửa xe của công ty, phân loại `VehicleType`, cấu hình giá/cọc, lịch bảo dưỡng, hạch toán chi phí từng xe (`VehicleExpense`) | Cao |
| **AD-03** | Duyệt Chủ xe, Xe đối tác & Tài xế | Xét duyệt hồ sơ đối tác, giấy tờ xe (`VEHICLE_REGISTRATION`, `INSURANCE`, `INSPECTION`), giấy tờ tài xế | Cao |
| **AD-04** | Duyệt KYC Khách hàng | Kiểm tra và duyệt CCCD, GPLX của khách thuê tự lái | Cao |
| **AD-05** | Quản lý & Điều phối Đơn thuê | Lọc đơn theo trạng thái/loại xe/nguồn xe, gán tài xế cho đơn `WITH_DRIVER` hoặc nhân viên giao xe, can thiệp hủy/đổi xe | Cao |
| **AD-06** | Xử lý Tranh chấp & Check-out | Phân xử khi khách khiếu nại phí hư hỏng/vượt km/trễ giờ; quyết định số tiền khấu trừ cọc vs hoàn cọc | Cao |
| **AD-07** | Quản lý Thuế, Phụ phí & Khuyến mãi | Cấu hình `TaxRule` (VAT, khấu trừ hộ), `SurchargeRule` (cuối tuần, lễ, ngoài giờ), `Promotion` (chọn bên tài trợ) | Cao |
| **AD-08** | Tài chính, Đối soát & Chi phí | Quản lý Payment, Đối soát VietQR, duyệt Refund/Withdrawal, ghi nhận chi phí vận hành, xuất báo cáo CSV thuế & tài chính | Cao |
| **AD-09** | An toàn, CSKH, RBAC & Audit | Xử lý SOS, Support Ticket, ma trận quyền Role-Permission và nhật ký `AuditLog` *(tái sử dụng toàn bộ)* | Cao |

## 7. Quy tắc nghiệp vụ cốt lõi (Business Rules)

1. **Chống đặt trùng lịch (No Double-Booking)**: Tại mọi thời điểm, một chiếc xe chỉ thuộc tối đa một `RentalBooking` đang hiệu lực hoặc `VehicleAvailabilityBlock` trong khoảng `[pickupAt - buffer, returnAt + buffer]`. Điều tương tự áp dụng cho `DriverProfile` đối với đơn `WITH_DRIVER`.
2. **Điều kiện thuê tự lái (`SELF_DRIVE`)**: Xe phải hỗ trợ `SELF_DRIVE` hoặc `BOTH`; khách hàng phải có hồ sơ KYC (`IDENTITY` + `DRIVER_LICENSE` đúng hạng phù hợp `VehicleType`) ở trạng thái `APPROVED` trước thời điểm bàn giao xe.
3. **Khách hàng có thể đặt nhiều đơn không trùng hoặc song song hợp lệ**: Khác với đặt xe tức thời, khách hàng được phép đặt nhiều lịch thuê cho các ngày khác nhau (hoặc nhiều xe nếu đáp ứng hạn mức cọc/KYC).
4. **Quy tắc tiền cọc**:
   - Đơn `SELF_DRIVE` yêu cầu giữ/nộp `securityDepositAmount` trước khi chuyển sang `IN_RENTAL`.
   - Tiền cọc **không bao giờ được hạch toán là doanh thu** cho đến khi có khoản phát sinh được xác nhận khấu trừ.
5. **Quy tắc thuế & chi phí phát sinh**:
   - Mọi khoản phí thuê, phụ phí và phát sinh đều gắn cờ chịu thuế (`taxable`) và đối tượng thụ hưởng (`PLATFORM` / `OWNER` / `DRIVER` / `THIRD_PARTY`).
   - Thuế GTGT và thuế khấu trừ hộ được tính theo snapshot `TaxRule` tại thời điểm hoàn tất/phát sinh hóa đơn.
6. **Quy tắc hủy đơn**:
   - Hủy trước hạn miễn phí (ví dụ >= 48h trước `pickupAt`): hoàn 100% tiền đã thu/giải phóng giữ tiền.
   - Hủy cận giờ: tính phí hủy theo bậc thời gian (`cancellationFee`), phần còn lại hoàn/release về ví khách.

## 8. Yêu cầu phi chức năng

| Nhóm | Yêu cầu |
| --- | --- |
| **Tính toàn vẹn dữ liệu** | Kiểm tra trùng lịch, giữ cọc, khấu trừ phát sinh và ghi sổ cái ví phải thực hiện trong `$transaction` có khóa chống xung đột đồng thời |
| **Hiệu năng** | Tìm kiếm danh sách xe trống theo khung ngày/giờ phản hồi dưới 1.5 giây với bộ index phù hợp |
| **Realtime** | Cập nhật trạng thái đơn thuê, thông báo duyệt KYC/xe, chat và GPS tài xế qua Socket.IO |
| **Bảo mật & Truy vết** | Giữ nguyên JWT + Refresh Session DB, RBAC theo Permission, signed URL S3 cho ảnh CCCD/GPLX/xe, ghi `AuditLog` mọi thao tác nhạy cảm |
| **Khả năng mở rộng** | Giữ kiến trúc Modular Monolith rõ ranh giới để tái sử dụng các module dùng chung và dễ mở rộng về sau |
