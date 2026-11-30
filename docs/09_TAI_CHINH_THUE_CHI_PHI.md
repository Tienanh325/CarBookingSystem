# Tài liệu chuyên sâu: Mô hình Doanh thu, Tiền cọc, Thuế và Chi phí phát sinh

> Tài liệu này chuẩn hóa toàn bộ logic tài chính, kế toán quản trị, thuế và xử lý chi phí phát sinh cho nền tảng **Thuê xe hợp nhất 3-trong-1 (GoRent)** — bao gồm **Xe đội công ty (`PLATFORM`)**, **Xe đối tác (`PARTNER`)**, và hai hình thức **Tự lái (`SELF_DRIVE`) / Có tài xế (`WITH_DRIVER`)**.

---

## 1. Vì sao mô hình doanh thu cũ của Đặt xe không dùng lại trực tiếp được?

Trong hệ thống đặt xe cũ (`GoRide`), module tài chính (`financial-metrics.ts`, `finance-report.service.ts`) chỉ tính:

- `grossRevenue = sum(Payment.capturedAmount)`
- `netRevenue = grossRevenue - refunds`
- `platformCommission = 20%` cố định trên `grossFare`.

Nếu áp nguyên công thức này sang **Thuê xe 3-trong-1**, số liệu doanh thu sẽ **sai bản chất kế toán** do 4 yếu tố đặc thù:

1. **Tiền đặt cọc (Security Deposit) là tiền giữ hộ, không phải doanh thu**: Khách nộp cọc 3.000.000–15.000.000 VND khi thuê tự lái; khi trả xe nguyên vẹn phải hoàn lại 100%. Chỉ phần **khấu trừ cọc hợp lệ** (bồi thường hư hỏng, trả trễ, vượt km, phạt) mới trở thành khoản thu thực tế.
2. **Sự khác biệt giữa GMV và Doanh thu Sàn**:
   - Với xe `PLATFORM`: tiền thuê xe là **100% doanh thu của Sàn**.
   - Với xe `PARTNER`: tổng tiền khách trả là **GMV (Tổng giá trị giao dịch)**; phần trả lại cho Chủ xe là **công nợ phải trả đối tác**, còn **Doanh thu Sàn** chỉ gồm hoa hồng nền tảng (`commissionAmount`) + phí dịch vụ nền tảng (`platformServiceFee`).
3. **Thuế GTGT (VAT) và Thuế khấu trừ hộ (Withholding Tax)**:
   - Thuế GTGT đầu ra thu hộ Nhà nước **không được tính vào doanh thu thuần của Sàn**.
   - Khi chi trả thu nhập cho Chủ xe cá nhân hoặc Tài xế tự do, sàn có trách nhiệm tính/khấu trừ thuế theo quy định (hoặc để 0% nếu đối tác là Doanh nghiệp xuất hóa đơn GTGT).
4. **Chi phí phát sinh hai chiều**:
   - **Chiều khách thuê (Check-out / sự cố)**: vượt km, trả trễ, thiếu xăng/pin, vệ sinh, hư hỏng, cầu đường/phạt nguội, gia hạn, hủy muộn — mỗi khoản có **đối tượng thụ hưởng** và **quy tắc chịu thuế** khác nhau.
   - **Chiều doanh nghiệp vận hành (`VehicleExpense` / `Promotion` / `GatewayFee`)**: chi phí bảo dưỡng, đăng kiểm, bảo hiểm, sửa chữa đội xe công ty, mã khuyến mãi sàn tự tài trợ, phí cổng thanh toán — cần trừ đi để ra **Lợi nhuận hoạt động ròng (Net Operating Profit)**.

---

## 2. Phân loại dòng tiền & Thuật ngữ chuẩn

| Chỉ tiêu | Ký hiệu | Định nghĩa & Công thức |
| --- | --- | --- |
| **Tổng giá trị giao dịch** | `GMV` | Tổng giá trị thuê xe + phụ phí + phí tài xế + phí giao xe + phí phát sinh khách hàng phải thanh toán (không bao gồm phần tiền cọc được hoàn lại). |
| **Tiền cọc giữ hộ** | `DepositHeld` | Tiền khách nạp/khóa trên ví hoặc thanh toán cọc trước khi giao xe; theo dõi tách biệt khỏi doanh thu. |
| **Doanh thu gộp Sàn (gồm VAT)** | `PlatformGrossRevenue` | Doanh thu từ xe `PLATFORM` + Hoa hồng từ xe `PARTNER` + Hoa hồng từ `WITH_DRIVER` + Phí dịch vụ nền tảng + Phần phạt/khấu trừ thuộc Sàn. |
| **Thuế GTGT đầu ra** | `OutputVAT` | Tổng thuế GTGT tính trên các khoản doanh thu chịu thuế của Sàn (không tính trên khoản thu hộ/tiền cọc). |
| **Doanh thu thuần trước chi phí** | `PlatformNetRevenue` | `PlatformGrossRevenue - OutputVAT - RefundSànChịu`. |
| **Thuế khấu trừ hộ đối tác/tài xế** | `WithholdingTax` | Thuế GTGT + TNCN khấu trừ tại nguồn trên thu nhập của Chủ xe cá nhân (`PARTNER`) và Tài xế tự do (`DRIVER`). |
| **Chi phí vận hành & Trợ giá** | `OperatingExpenses` | Chi phí bảo dưỡng/sửa chữa/bảo hiểm đội xe `PLATFORM` + Chi phí khuyến mãi Sàn tài trợ + Phí cổng thanh toán + Chi phí bồi thường/cứu hộ không thu hồi được. |
| **Lợi nhuận hoạt động ròng** | `NetProfit` | `PlatformNetRevenue - OperatingExpenses`. |

---

## 3. Cấu trúc giá một đơn thuê xe (`RentalBooking`)

### 3.1. Công thức ước tính ban đầu (Lúc đặt xe — `Estimate`)

```text
1. Giá thuê cơ bản (baseRentalFee):
   - Hỗ trợ tính linh hoạt theo block: Giờ (hourlyRate), Ngày (dailyRate), hoặc Gói nhiều ngày (tuần/tháng có chiết khấu).
   - Quy tắc ghép block thông minh:
     + Thuê < ngưỡng chuyển đổi (ví dụ <= 6 giờ): tính theo giờ * hourlyRate (tối thiểu 2 giờ hoặc 1 block tối thiểu).
     + Thuê >= ngưỡng hoặc nhiều ngày: số ngày nguyên * dailyRate + giờ lẻ * hourlyRate (nhưng tiền giờ lẻ không vượt quá 1 * dailyRate).

2. Phụ phí thời điểm (timeSurchargeAmount) — từ SurchargeRule:
   - Cuối tuần (Thứ 7, Chủ nhật): hệ số multiplier hoặc fixedAmount.
   - Ngày lễ / Tết: theo khoảng activeFrom - activeTo.
   - Ngoài giờ hành chính (nhận/trả xe 22:00 - 06:00): phụ thu giao nhận đêm.

3. Phí tài xế (driverFee) — chỉ khi rentalMode = WITH_DRIVER:
   - Tính theo số ngày/giờ thuê * đơn giá tài xế (driverDailyRate / driverHourlyRate).
   - Có thể áp dụng phụ phí qua đêm / lưu trú tỉnh nếu cấu hình.

4. Phí giao nhận xe tận nơi (deliveryFee) — chỉ khi pickupMethod = DELIVERY:
   - Tính từ vị trí bãi/xe tới điểm giao (miễn phí trong X km đầu hoặc fixed + perKm).

5. Phí dịch vụ nền tảng & Bảo hiểm chuyến thuê (platformServiceFee, tripInsuranceFee):
   - Tùy cấu hình (ví dụ phí bảo hiểm vật chất theo ngày thuê tự lái, phí vận hành sàn).

6. Tổng trước giảm giá (grossRentalSubtotal):
   = baseRentalFee + timeSurchargeAmount + driverFee + deliveryFee + platformServiceFee + tripInsuranceFee

7. Khuyến mãi (discountAmount) — từ Promotion:
   - Lưu rõ promotionSponsor: PLATFORM | PARTNER | SPLIT (tỷ lệ Sàn chịu / Chủ xe chịu).
   - Khách được trừ trực tiếp discountAmount khỏi số tiền phải trả.

8. Tổng tiền thuê phải trả (totalBeforeTax / vatAmount / rentalTotal):
   - Hỗ trợ cấu hình taxInclusive (mặc định giá niêm yết đã gồm VAT hay cộng thêm VAT tại bước tính).
   - Nếu cộng thêm VAT (taxInclusive = false):
       taxableSubtotal = max(0, grossRentalSubtotal - discountAmount)
       vatAmount = round(taxableSubtotal * vatRate)
       rentalTotal = taxableSubtotal + vatAmount
   - Nếu giá niêm yết đã bao gồm VAT (taxInclusive = true):
       rentalTotal = max(0, grossRentalSubtotal - discountAmount)
       taxablePreTax = round(rentalTotal / (1 + vatRate))
       vatAmount = rentalTotal - taxablePreTax

9. Tiền đặt cọc (depositAmount):
   - bookingDepositAmount: Cọc giữ chỗ khi đặt đơn (tính % trên rentalTotal hoặc cố định, ví dụ 30%).
   - securityDepositAmount: Cọc thế chấp tài sản khi nhận xe tự lái (ví dụ 3.000.000 - 15.000.000 VND theo phân khúc xe; WITH_DRIVER = 0).
```

---

## 4. Chính sách Thuế chi tiết (Cấu hình động qua `TaxRule`)

Không hardcode thuế suất trong logic nghiệp vụ; quản lý qua bảng `tax_rules` với `code`, `name`, `taxType`, `rate`, `appliesTo`, `effectiveFrom`, `effectiveTo`, `isActive`:

| Loại thuế (`taxType`) | Áp dụng cho | Cách tính & Hạch toán |
| --- | --- | --- |
| **`OUTPUT_VAT`** (Thuế GTGT đầu ra) | Doanh thu xe `PLATFORM`, Hoa hồng sàn xe `PARTNER`, Phí dịch vụ nền tảng, Phí phạt/hủy thuộc Sàn | Mặc định `8%` hoặc `10%` (Admin cấu hình được). Ghi nhận riêng vào `vatAmount` trên `RentalBooking` và `Invoice`; **loại trừ khỏi Doanh thu thuần của Sàn**. |
| **`PARTNER_VAT_WITHHOLD`** + **`PARTNER_PIT_WITHHOLD`** (Thuế khấu trừ hộ Chủ xe cá nhân) | Chủ xe có `taxProfileType = INDIVIDUAL` | Áp dụng theo quy định đối với cá nhân cho thuê tài sản/hợp tác kinh doanh (ví dụ mặc định cấu hình 5% GTGT + 5% TNCN cho thuê tài sản, hoặc tỷ lệ khác theo `TaxRule`). Khấu trừ từ doanh thu chia cho chủ xe trước khi ghi có `OwnerWallet`; ghi sổ vào `tax_withholdings`. Nếu `taxProfileType = BUSINESS` (doanh nghiệp xuất hóa đơn), tỷ lệ khấu trừ tại nguồn = `0%`. |
| **`DRIVER_WITHHOLDING`** (Thuế khấu trừ hộ Tài xế tự do) | Tài xế có `employmentType = FREELANCE_PARTNER` | Khấu trừ theo cấu hình (ví dụ GTGT 3% + TNCN 1.5% hoặc TNCN dịch vụ). Với tài xế `COMPANY_STAFF` (nhân viên công ty), không khấu trừ tại nguồn trên chuyến mà hạch toán chi phí lương riêng. |

### Khoản **KHÔNG** tính thuế GTGT sàn & **KHÔNG** tính hoa hồng:
- Tiền đặt cọc thế chấp (`securityDepositAmount`) khi nhận và khi hoàn trả nguyên vẹn.
- Khoản thu hộ/chi hộ bên thứ 3 có chứng từ (`TOLL_AND_FINE` — vé cầu đường VETC, phạt nguội CSGT nộp hộ Nhà nước).

---

## 5. Danh mục Chi phí phát sinh (`RentalExtraCharge` & `OperatingExpense`)

### 5.1. Chi phí phát sinh trên đơn thuê (lúc Gia hạn / Check-out / Hậu kiểm)

| Mã (`category`) | Cách tính chuẩn | Thuế VAT | Người thụ hưởng mặc định (`beneficiary`) |
| --- | --- | --- | --- |
| `EXTENSION_FEE` | Thời gian gia hạn × đơn giá giờ/ngày + phụ phí thời điểm | Có | Chia như tiền thuê (`PLATFORM` hoặc `OWNER` trừ hoa hồng) |
| `OVERAGE_KM` | `max(0, (odoEnd - odoStart) - allowedKm) * overageFeePerKm` | Có | Chủ sở hữu xe (`PLATFORM` hoặc `OWNER` trừ hoa hồng) |
| `LATE_RETURN` | `max(0, lateMinutes - graceMinutes)` quy đổi giờ × `lateFeePerHour` | Có | Chủ sở hữu xe (`PLATFORM` hoặc `OWNER` trừ hoa hồng) |
| `FUEL_SHORTAGE` | Thiếu % xăng/pin so với Check-in × đơn giá quy đổi | Có | Chủ sở hữu xe (`OWNER` nhận 100% hoặc theo cấu hình, không mất hoa hồng hoặc hoa hồng thấp) |
| `CLEANING_FEE` | Mức cố định theo biểu phí vệ sinh/khử mùi | Có | Chủ sở hữu xe / đơn vị dọn xe |
| `DAMAGE_FEE` | Giá trị sửa chữa/thay thế theo biên bản + ảnh đối chiếu | Có (nếu dịch vụ sửa) / Bồi thường | Chủ sở hữu xe (khấu trừ từ tiền cọc của khách) |
| `TOLL_AND_FINE` | Phí cầu đường VETC/ePass, bến bãi, phạt nguội có biên lai | **Không (Thu hộ)** | `OWNER` / `THIRD_PARTY` (thu hộ 100%, không tính hoa hồng sàn) |
| `CANCELLATION_FEE` | Theo số giờ hủy trước `pickupAt` (bảng chính sách hủy) | Có | Chia theo tỷ lệ cấu hình giữa Sàn và Chủ xe giữ lịch |

### 5.2. Chi phí vận hành & Chi phí phát sinh phía Doanh nghiệp (`OperatingExpense`)

Lưu trong bảng `operating_expenses` để tính **Lợi nhuận thực**:
1. **Chi phí đội xe công ty (`VEHICLE_MAINTENANCE`, `VEHICLE_INSURANCE`, `VEHICLE_REGISTRATION`, `VEHICLE_REPAIR`, `VEHICLE_CLEANING`, `PARKING_FEE`)**: gắn trực tiếp `vehicleId` (cho xe `PLATFORM`) để biết **từng chiếc xe công ty đang lãi hay lỗ**!
2. **Chi phí khuyến mãi sàn tài trợ (`PROMO_SUBSIDY`)**: tự động ghi nhận khi đơn hoàn thành sử dụng mã giảm giá có `sponsorType = PLATFORM` hoặc `SPLIT`.
3. **Chi phí giao dịch thanh toán (`PAYMENT_GATEWAY_FEE`)**: phí chuyển khoản/IPN/rút tiền nếu cấu hình.
4. **Chi phí hỗ trợ sự cố / bồi thường (`CLAIM_SUPPORT`)**: khoản Sàn chi bù khi phát sinh tranh chấp/tai nạn.

---

## 6. Ví dụ hạch toán cụ thể (Minh họa bằng số VND)

**Giả sử**: Khách thuê **xe đối tác (`PARTNER`)**, hình thức **Tự lái (`SELF_DRIVE`)**, 2 ngày cuối tuần:
- Giá thuê 2 ngày (đã gồm VAT 10%): `2.000.000 VND` (trong đó phụ phí cuối tuần đã cộng vào giá thuê).
- Phí giao xe tận nơi (chủ xe tự giao): `100.000 VND`.
- Mã giảm giá Sàn tài trợ (`PROMO100K`, `sponsorType = PLATFORM`): `-100.000 VND`.
- Khách đặt cọc thế chấp qua Ví (`heldBalance`): `5.000.000 VND`.
- Lúc trả xe (Check-out): khách đi lố 30 km × 4.000đ = `120.000 VND` + phí VETC thu hộ = `80.000 VND`.

**Kết quả quyết toán**:
1. **Tổng GMV khách chịu**: `2.000.000 + 100.000 - 100.000 + 120.000 + 80.000 = 2.200.000 VND` (cộng cọc `5.000.000` giữ hộ → tổng dòng tiền qua ví/cổng = `7.200.000`).
2. **Giá trị tính hoa hồng & trợ giá**:
   - Cơ sở tính chia tiền thuê = `2.000.000 + 120.000 (vượt km) = 2.120.000 VND` (vì mã `100.000` do Sàn tài trợ nên Chủ xe không bị trừ phần mã này!).
   - Hoa hồng Sàn `15%` trên `2.120.000` = `318.000 VND` (trong đó tách `VAT đầu ra 10%` của phần hoa hồng ≈ `28.909 VND`, **Doanh thu thuần trước VAT của Sàn** = `289.091 VND`).
   - Chủ xe nhận trước thuế = `(2.120.000 - 318.000) + 100.000 (giao xe) + 80.000 (VETC thu hộ) = 1.982.000 VND`.
   - Thuế khấu trừ hộ Chủ xe cá nhân (ví dụ 10% trên phần doanh thu thuê `1.802.000`, không đánh lên VETC thu hộ) = `180.200 VND` (ghi nhận nghĩa vụ thuế nộp thay).
   - **Thực nhận vào `OwnerWallet`** = `1.801.800 VND`.
3. **Quyết toán tiền cọc của khách**:
   - Từ `5.000.000 VND` cọc đang `held`: khấu trừ `200.000 VND` phát sinh lúc trả xe (`120.000` vượt km + `80.000` VETC), **giải phóng `4.800.000 VND` về `availableBalance`** cho khách.
4. **Báo cáo Lợi nhuận Sàn cho đơn này**:
   - Doanh thu thuần Sàn (ex-VAT): `289.091 VND`
   - Trừ Chi phí trợ giá khuyến mãi (`PROMO_SUBSIDY`): `-100.000 VND`
   - **Lãi gộp Sàn từ đơn**: `+189.091 VND` (và toàn bộ tiền cọc `5.000.000` không bao giờ bị đếm nhầm vào doanh thu!).

---

## 7. Các bất biến tài chính bắt buộc (Financial Invariants)

Kế thừa và mở rộng các bất biến từ thiết kế ví 4 bucket hiện có:
1. `availableBalance >= 0`, `heldBalance >= 0`, `pendingSettlement >= 0`, `platformReceivable >= 0` cho cả `CustomerWallet`, `OwnerWallet`, `DriverWallet`.
2. Tổng `depositHeld` đang giữ không bao giờ được cộng vào `GrossRevenue` hoặc `NetRevenue`.
3. Mọi khoản phát sinh Check-out (`RentalExtraCharge`) đều phải gắn nguồn gốc (chỉ số ODO/nhiên liệu, ảnh biên bản, hoặc chứng từ) và trạng thái xác nhận trước khi chốt `COMPLETED`.
4. Nếu khách khiếu nại khoản phát sinh (`DISPUTED`), khoản tiền cọc tương ứng **tiếp tục giữ ở `heldBalance`** cho tới khi Admin/Operator phân xử, phần cọc không tranh chấp vẫn giải phóng bình thường.
5. Mọi biến động ví, tính thuế, hoàn cọc, duyệt chi phí vận hành và xuất báo cáo đều phải ghi đồng bộ vào `audit_logs` trong cùng một database `$transaction`.
