# Bước 03: Thiết kế User Flow

## 1. Flow tổng quan Thuê xe 3-trong-1 (End-to-End)

```text
Khách mở web
  -> Đăng nhập / Đăng ký
  -> Nhập địa điểm nhận xe, thời gian nhận (pickupAt) - trả (returnAt), hình thức (Tự lái | Có tài xế)
  -> Chọn xe khả dụng trong danh sách (đã lọc không trùng lịch)
  -> Xem chi tiết xe, thông số, chính sách cọc/km và bảng tính giá (thuê + phụ phí + tài xế + giao xe + VAT - KM)
  -> Nếu thuê Tự lái & chưa duyệt KYC:
       -> Upload CCCD + GPLX (hoặc chờ Admin duyệt trước khi nhận xe)
  -> Chọn phương thức nhận xe (Tại bãi/điểm cố định | Giao tận nơi) & Thanh toán (Ví | VietQR | Tiền mặt)
  -> Xác nhận đặt thuê:
       -> Backend khóa dòng Vehicle trong $transaction -> kiểm tra trùng lịch -> tạo RentalBooking
       -> Giữ/tạo Payment cho cọc hoặc tiền thuê -> sinh mã PIN bàn giao 4 số
  -> Xác nhận đơn:
       -> Nếu xe PLATFORM (tự động) -> CONFIRMED
       -> Nếu xe PARTNER -> chờ Owner xác nhận -> CONFIRMED
       -> Nếu WITH_DRIVER -> Operator/Hệ thống gán Driver rảnh lịch -> DRIVER_ASSIGNED
  -> Giao xe / Đón khách (Check-in):
       -> Chủ xe hoặc Tài xế/Nhân viên giao xe chụp ảnh hiện trạng, nhập ODO đầu, xăng/pin đầu
       -> Khách nhập/cung cấp PIN xác nhận biên bản Check-in -> IN_RENTAL
  -> Trong thời gian thuê:
       -> Nếu WITH_DRIVER: theo dõi GPS, sử dụng SOS / chia sẻ hành trình / chat
       -> Nếu muốn kéo dài: gửi yêu cầu Gia hạn -> kiểm tra trùng lịch -> duyệt & thanh toán thêm
  -> Trả xe (Check-out):
       -> Kiểm tra ODO cuối, nhiên liệu/pin cuối, giờ trả thực tế, tình trạng xe + ảnh
       -> Hệ thống tính chi phí phát sinh (vượt km, trễ giờ, thiếu xăng, vệ sinh, hư hỏng, cầu đường)
       -> Khách xác nhận (hoặc khiếu nại -> DISPUTED để Admin xử lý)
  -> Quyết toán tài chính & Hoàn tất:
       -> Khấu trừ phát sinh (nếu có) từ cọc / thu thêm -> Release hoàn phần cọc dư cho khách
       -> Hạch toán Doanh thu Sàn, VAT đầu ra, Thuế khấu trừ hộ, Hoa hồng & Ví Chủ xe/Tài xế
       -> Phát hành Hóa đơn (Invoice) -> Đánh giá 2 chiều -> COMPLETED
```

---

## 2. Flow kiểm tra lịch trống & Chống đặt trùng (Availability Locking)

```text
Input: vehicleId, pickupAt, returnAt, rentalMode, driverId?
  1. Kiểm tra pickupAt < returnAt và đạt thời lượng thuê tối thiểu (ví dụ >= 2 giờ).
  2. Lấy bufferMinutes cấu hình trên xe (mặc định 60 phút vệ sinh/chuẩn bị giữa 2 đơn).
     Khoảng khóa hiệu lực: [pickupAt - buffer, returnAt + buffer]
  3. Trong Prisma $transaction:
     - Lock bản ghi Vehicle (SELECT ... FOR UPDATE hoặc atomic update timestamp).
     - Kiểm tra không tồn tại VehicleAvailabilityBlock giao với [pickupAt, returnAt].
     - Kiểm tra không tồn tại RentalBooking ở trạng thái đang giữ lịch
       (PENDING_PAYMENT còn hạn, PENDING_CONFIRMATION, CONFIRMED, DELIVERING, IN_RENTAL, RETURN_INSPECTION, OVERDUE)
       thỏa mãn: existing.pickupAt < (returnAt + buffer) AND existing.returnAt > (pickupAt - buffer).
     - Nếu rentalMode = WITH_DRIVER và đã chọn/gán driverId:
       Lock bản ghi DriverProfile và kiểm tra không có đơn thuê nào khác của tài xế giao khoảng thời gian trên.
  4. Nếu hợp lệ -> tạo RentalBooking ngay trong cùng transaction.
```

---

## 3. Flow của Chủ xe đối tác (`Owner` — Xe `PARTNER`)

```text
Owner đăng nhập
  -> Đăng ký làm Đối tác (nếu chưa có OwnerProfile): điền CCCD, chọn loại hình thuế (INDIVIDUAL | BUSINESS), TK ngân hàng
  -> Chờ Admin duyệt OwnerProfile
  -> Thêm xe cho thuê: chọn VehicleType, biển số, hãng/mẫu, ảnh 4 góc, giấy tờ (Đăng ký, Đăng kiểm, Bảo hiểm),
     giá giờ/ngày, cọc, giới hạn km, chế độ (Tự lái / Có lái / Cả hai), vị trí giao xe
  -> Chờ Admin duyệt xe -> Xe hiển thị trên trang tìm kiếm
  -> Quản lý lịch bận: khóa ngày bảo dưỡng hoặc ngày dùng cá nhân
  -> Khi có đơn mới (PENDING_CONFIRMATION):
       -> Chấp nhận đơn -> CONFIRMED (hoặc Từ chối -> hoàn cọc/hủy giữ tiền cho khách)
  -> Đến giờ giao xe: lập biên bản Check-in (ảnh + ODO + xăng/pin) -> Khách xác nhận PIN -> IN_RENTAL
  -> Khi khách trả xe: lập biên bản Check-out + ghi nhận phát sinh (nếu có) -> Chờ khách xác nhận
  -> Sau quyết toán: doanh thu (sau hoa hồng sàn & thuế khấu trừ hộ) vào pendingSettlement -> availableBalance
  -> Tạo lệnh Rút tiền -> Admin duyệt -> Nhận tiền ngân hàng
```

---

## 4. Flow của Tài xế / Nhân viên giao nhận (`Driver`)

```text
Driver đăng nhập -> Chờ Admin duyệt hồ sơ & GPLX
  -> Xem danh sách nhiệm vụ được điều phối:
       + Trường hợp 1 (WITH_DRIVER): Lịch lái xe phục vụ khách trong [pickupAt, returnAt]
       + Trường hợp 2 (DELIVERY): Lệnh giao xe từ bãi công ty tới địa chỉ khách & thu hồi xe khi trả
  -> Xác nhận nhận lịch (hoặc báo bận để Operator gán tài xế khác)
  -> Trước giờ hẹn: bấm "Đang di chuyển tới điểm giao/đón" -> bật chia sẻ GPS
  -> Tại điểm hẹn:
       + Thực hiện Check-in (nhập ODO, nhiên liệu, chụp ảnh) và xác minh PIN với khách
       + Nếu WITH_DRIVER: giữ GPS active suốt thời gian phục vụ -> hoàn thành Check-out trả xe
       + Nếu DELIVERY (chỉ giao nhận xe tự lái): hoàn tất bàn giao Check-in (hoặc thu hồi Check-out) và kết thúc nhiệm vụ giao nhận
  -> Thù lao đơn hàng (trừ thuế khấu trừ hộ nếu là FREELANCE_PARTNER) cộng vào DriverWallet -> Rút tiền
```

---

## 5. Flow Check-in / Check-out & Xử lý tranh chấp cọc

```text
Check-in (Giao xe):
  Bên giao (Owner hoặc Driver/Staff) tạo Inspection(CHECK_IN):
    - odoStart, fuelLevelStart, conditionNotes, exterior/interior/dashboard photos (tối thiểu 4 ảnh)
  -> Khách kiểm tra thực tế trên app/web -> Nhập PIN / Bấm "Xác nhận nhận xe"
  -> Đơn chuyển sang IN_RENTAL; ghi nhận actualStartAt; nếu có securityDeposit thì phải đang ở trạng thái HELD/PAID

Check-out (Trả xe):
  Bên nhận tạo Inspection(CHECK_OUT):
    - odoEnd, fuelLevelEnd, actualReturnAt, conditionNotes, photos[]
    - Hệ thống tự tính: overageKmFee, lateReturnFee, fuelShortageFee
    - Bên nhận đề xuất thêm (nếu có): cleaningFee, damageFee, tollAndFineFee (kèm ảnh/biên lai)
  -> Hiển thị tổng quyết toán gửi Khách hàng:
       -> Khách ĐỒNG Ý: chuyển COMPLETED -> trừ phát sinh từ cọc / ví -> hoàn phần cọc dư -> hạch toán thuế & ví
       -> Khách KHIẾU NẠI (DISPUTED): đóng băng phần cọc liên quan tại heldBalance -> tạo SupportTicket / chuyển Operator & Admin phân xử
       -> Admin chốt phán quyết (chốt số tiền phát sinh cuối cùng) -> hoàn tất quyết toán & đóng đơn
```

---

## 6. Flow Gia hạn thuê (`RentalExtension`)

```text
Khách đang ở trạng thái IN_RENTAL -> Chọn "Yêu cầu gia hạn" và nhập newReturnAt
  -> Hệ thống kiểm tra trong [currentReturnAt, newReturnAt + buffer] xem xe (và tài xế nếu WITH_DRIVER) có bị trùng đơn kế tiếp hoặc lịch chặn không
       -> Bị trùng: từ chối ngay và thông báo khung giờ tối đa có thể gia hạn
       -> Trống lịch: tính thêm tiền gia hạn (giờ/ngày + phụ phí thời điểm + phí tài xế nếu có + VAT)
  -> Với xe PARTNER: gửi Owner xác nhận (hoặc tự duyệt nếu bật autoAccept); xe PLATFORM: tự động duyệt
  -> Khách thanh toán phần bổ sung (Ví/VietQR) -> Cập nhật returnAt mới của RentalBooking
```

---

## 7. Flow Hủy đơn & Hoàn tiền / Giải phóng cọc

```text
Khách hủy đơn trước khi nhận xe (trạng thái PENDING_PAYMENT, PENDING_CONFIRMATION, CONFIRMED, DRIVER_ASSIGNED):
  -> Tính số giờ còn lại = (pickupAt - now) / 1 giờ
  -> Áp dụng bậc chính sách hủy:
       + PENDING_PAYMENT hoặc hủy trong thời gian ân hạn / >= 48h trước pickupAt -> phí hủy = 0
       + Từ 24h đến < 48h trước pickupAt -> phí hủy theo % tiền cọc giữ chỗ (ví dụ 30%)
       + Dưới 24h trước pickupAt -> phí hủy theo chính sách (ví dụ 100% cọc giữ chỗ hoặc 1 ngày thuê)
  -> Giải phóng lịch xe (và lịch tài xế nếu có)
  -> Nếu WALLET đang hold -> capture phí hủy, release phần còn lại về availableBalance
  -> Nếu VIETQR đã PAID -> tạo RefundRequest cho phần hoàn trả để Admin duyệt về ví khách
  -> Nếu có cancellationFee > 0 -> chia doanh thu phí hủy giữa Sàn & Chủ xe theo tỷ lệ cấu hình (tính VAT trên phần phí hủy)
```

---

## 8. Bảng tổng hợp trạng thái đơn thuê (`RentalStatus`)

| Trạng thái | Ý nghĩa |
| --- | --- |
| `PENDING_PAYMENT` | Đơn mới tạo, giữ lịch tạm thời trong TTL chờ thanh toán cọc/tiền thuê |
| `PENDING_CONFIRMATION` | Đã thanh toán/giữ cọc, chờ Chủ xe (`PARTNER`) xác nhận |
| `CONFIRMED` | Đơn đã được xác nhận, lịch xe đã khóa chắc chắn |
| `DRIVER_ASSIGNED` | Đã phân công Tài xế lái thuê (`WITH_DRIVER`) hoặc Nhân viên giao xe (`DELIVERY`) |
| `READY_FOR_HANDOVER` | Đang chuẩn bị giao xe / tài xế đang đến điểm hẹn |
| `IN_RENTAL` | Đã hoàn tất Check-in bàn giao, khách đang sử dụng xe |
| `OVERDUE` | Quá giờ `returnAt` mà chưa hoàn tất Check-out (do Worker cảnh báo tự động) |
| `RETURN_INSPECTION` | Đang kiểm tra xe lúc trả và chờ khách xác nhận biên bản Check-out |
| `DISPUTED` | Khách khiếu nại chi phí phát sinh Check-out, chờ Admin/Operator phân xử |
| `COMPLETED` | Đã quyết toán đầy đủ tiền thuê, phát sinh, hoàn cọc, thuế và xuất hóa đơn |
| `CANCELLED_BY_CUSTOMER` | Khách hàng chủ động hủy đơn |
| `CANCELLED_BY_OWNER` | Chủ xe từ chối hoặc hủy đơn (hoàn 100% cho khách) |
| `CANCELLED_BY_SYSTEM` | Hệ thống hủy do quá hạn thanh toán cọc hoặc Admin can thiệp hủy |
