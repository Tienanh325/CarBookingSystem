# Bước 04: Thiết kế Wireframe / UI UX

## 1. Nguyên tắc UI/UX cho Thuê xe Hợp nhất 3-trong-1

- **Tìm xe theo thời gian là điểm bắt đầu**: Thay vì chỉ nhập điểm đón/đến như gọi xe tức thời, người dùng chọn ngay **Địa điểm**, **Ngày/giờ nhận (`pickupAt`) – Trả (`returnAt`)** và **Hình thức (`Tự lái` / `Có tài xế`)** để thấy chỉ những xe **thực sự còn trống lịch**.
- **Minh bạch tài chính ngay từ thẻ xe & trang checkout**: Hiển thị rõ đơn giá theo giờ/ngày, giới hạn km, mức tiền đặt cọc, thuế GTGT (VAT) và phần phụ phí/khuyến mãi trước khi bấm đặt.
- **Định hướng ảnh & biên bản cho giao nhận**: Màn hình Chi tiết xe và Check-in/Check-out ưu tiên album ảnh 4 góc, chỉ số ODO, mức nhiên liệu/pin và trạng thái đối chiếu rõ ràng để hạn chế tranh chấp.
- **Tái sử dụng Design System sẵn có**: Giữ bộ token xanh ngọc/surface sạch, badge trạng thái nhất quán, responsive mobile-first và thanh điều hướng đa vai trò trên cùng `AppShell`.

---

## 2. Không gian Khách thuê (`Customer Portal` — `/customer`)

### 2.1. Màn hình Tìm kiếm & Khám phá xe

```text
+------------------------------------------------------------------------+
| Header: GoRent | [Thuê xe] [Chủ xe*] [Tài xế*] [Điều hành*] | SOS | 🔔 |
+------------------------------------------------------------------------+
| [ Địa điểm: TP.HCM ] [ Nhận: 26/11 08:00 ] [ Trả: 28/11 18:00 ]        |
| [ Hình thức: (•) Tự lái  ( ) Có tài xế ] [ Loại xe: Tất cả v ] [ Tìm ] |
+------------------------------------------------------------------------+
| Bộ lọc nhanh: [Hộp số] [Số chỗ] [Nguồn: Sàn / Đối tác] [Giao tận nơi]  |
+-------------------------------------+----------------------------------+
| Danh sách xe khả dụng (Cards)       | Bản đồ vị trí bãi / xe (Leaflet) |
| +---------------------------------+ |                                  |
| | [Ảnh] VinFast VF 8 (Tự động)    | |     [Pin 1.2tr]    [Pin 850k]    |
| | 5 chỗ · Điện · Sàn GoRent       | |                                  |
| | 1.200.000đ/ngày · Cọc 5.000.000 | |           [Pin 650k]             |
| | ⭐ 4.9 (28 chuyến) · Giao tận nơi | |                                  |
| +---------------------------------+ |                                  |
| +---------------------------------+ |                                  |
| | [Ảnh] Honda City RS (Tự động)   | |                                  |
| | 5 chỗ · Xăng · Chủ xe Minh Anh  | |                                  |
| | 750.000đ/ngày · Cọc 3.000.000   | |                                  |
| +---------------------------------+ |                                  |
+-------------------------------------+----------------------------------+
```

### 2.2. Màn hình Chi tiết xe & Đặt thuê (Checkout)

- Album ảnh xe + thông số (loại xe, số chỗ, truyền động, nhiên liệu, giới hạn km/ngày, phí vượt km/trễ giờ).
- Bảng lịch trống / các ngày đã khóa của xe.
- Chọn giao nhận: `Nhận tại điểm cố định` hoặc `Giao tận nơi` (chọn địa chỉ qua `AddressAutocomplete` để tính phí giao xe).
- Bảng phân tích giá realtime (`Estimate`):
  - Tiền thuê cơ bản (giờ/ngày)
  - Phụ phí cuối tuần / lễ / ngoài giờ
  - Phí tài xế *(nếu chọn Có tài xế)*
  - Phí giao xe *(nếu Giao tận nơi)*
  - Mã giảm giá
  - Thuế GTGT (VAT)
  - **Tổng thanh toán tiền thuê** + **Tiền đặt cọc giữ xe / thế chấp** (tách thành 2 dòng rõ ràng).
- Chọn thanh toán: `Ví GoRent`, `VietQR` (hiển thị QR + đếm ngược TTL) hoặc `Tiền mặt`.

### 2.3. Màn hình Quản lý Đơn thuê & Check-in / Check-out

- Tab con trong Customer Portal: `Tìm xe` | `Đơn thuê của tôi` | `Hồ sơ KYC (CCCD/GPLX)` | `Ví GoRent`.
- Trong chi tiết đơn thuê:
  - Thanh trạng thái tiến trình (`PENDING_PAYMENT → CONFIRMED → IN_RENTAL → RETURN_INSPECTION → COMPLETED`).
  - Mã PIN nhận xe 4 số + thông tin Chủ xe / Tài xế (nếu có lái) + nút Chat / Chia sẻ hành trình / SOS.
  - Khối **Biên bản Check-in / Check-out**: xem ảnh giao nhận, ODO đầu/cuối, xăng/pin đầu/cuối, bảng kê **Chi phí phát sinh** (vượt km, trễ giờ, nhiên liệu, VETC, hư hỏng).
  - Nút hành động theo ngữ cảnh: `Xác nhận nhận xe`, `Yêu cầu gia hạn`, `Đồng ý quyết toán`, `Khiếu nại phát sinh`, `Hủy đơn`, `Đánh giá`, `Xem hóa đơn`.

---

## 3. Không gian Chủ xe đối tác (`Owner Portal` — `/owner`)

```text
+-------------------------------------------------------------------+
| Tabs: [ Tổng quan & Ví ] [ Đội xe của tôi ] [ Đơn thuê ] [ Rút tiền ]
+-------------------------------------------------------------------+
| KPI Ví chủ xe (4 bucket):                                         |
| [ Khả dụng ] [ Đang giữ ] [ Chờ quyết toán ] [ Phải thu nền tảng ] |
| Thu nhập gộp | Hoa hồng sàn | Thuế khấu trừ hộ (TNCN/GTGT)         |
+-------------------------------------------------------------------+
| Quản lý Xe:                                                       |
|  - Thêm xe mới (Loại xe, Biển số, Thông số, Chế độ Tự lái/Có lái) |
|  - Upload Ảnh xe (4 góc+) & Giấy tờ (Đăng ký, Đăng kiểm, Bảo hiểm)|
|  - Lịch xe (Calendar / Block ngày bảo dưỡng hoặc bận cá nhân)     |
+-------------------------------------------------------------------+
| Xử lý Đơn thuê:                                                   |
|  - Đơn chờ duyệt -> [ Xác nhận ] / [ Từ chối ]                    |
|  - Đơn cần giao -> Form Check-in (ODO, % Xăng/Pin, Upload ảnh)     |
|  - Đơn cần nhận lại -> Form Check-out + Đề xuất chi phí phát sinh |
+-------------------------------------------------------------------+
```

---

## 4. Không gian Tài xế / Giao nhận (`Driver Portal` — `/driver`)

- Toggle trạng thái nhận nhiệm vụ + nút **Chia sẻ GPS** (bắt buộc khi đang phục vụ đơn `WITH_DRIVER` hoặc đang đi `DELIVERY`).
- Danh sách **Nhiệm vụ được gán**:
  - Nhãn phân loại rõ: `[Có tài xế]` (phục vụ khách theo `[pickupAt, returnAt]`) hoặc `[Giao/Nhận xe]` (xe đội công ty giao tận nơi).
  - Nút hành động từng bước: `Nhận nhiệm vụ` → `Đang di chuyển` → `Đã tới điểm hẹn` → `Lập Check-in (PIN)` → `Hoàn tất giao / Kết thúc phục vụ (Check-out)`.
- Khối **Ví Tài xế**: hiển thị thù lao, thuế khấu trừ hộ (nếu `FREELANCE_PARTNER`), lịch sử giao dịch và tạo yêu cầu rút tiền.

---

## 5. Không gian Quản trị & Điều hành (`Admin Portal` — `/admin`)

Giữ kiến trúc sidebar trái + bảng dữ liệu mật độ cao của [AdminPortal.tsx](file:///d:/kienthuc/NAM4/DoAn4/frontend/src/pages/AdminPortal.tsx), cập nhật các mục quản trị:

1. **Tổng quan (Financial & Ops Dashboard)**:
   - Hàng KPI dòng tiền tách bạch: `GMV`, `Tiền cọc đang giữ`, `Doanh thu Sàn (trước VAT)`, `Thuế GTGT & Khấu trừ hộ`, `Chi phí vận hành & Trợ giá`, **`Lợi nhuận ròng`**.
   - Biểu đồ 7/30 ngày so sánh Doanh thu – Chi phí – Lợi nhuận và phân bố trạng thái đơn thuê.
2. **Đơn thuê xe**: Lọc theo trạng thái, nguồn xe (`PLATFORM`/`PARTNER`), chế độ (`SELF_DRIVE`/`WITH_DRIVER`); xem chi tiết, gán tài xế, hủy đơn, xử lý đơn `OVERDUE`.
3. **Tranh chấp Check-out**: Hàng đợi đơn `DISPUTED`, xem ảnh đối chiếu Check-in vs Check-out, quyết định chốt số tiền khấu trừ cọc / hoàn cọc.
4. **Đội xe Sàn & Xe Đối tác**: Quản lý CRUD đội xe công ty (`PLATFORM`) + duyệt xe đối tác (`PARTNER`), xem ảnh & đăng kiểm/bảo hiểm.
5. **Hồ sơ KYC & Đối tác**: 3 tab con rõ ràng: `Chủ xe đối tác`, `Tài xế`, `KYC Khách thuê (CCCD/GPLX)`.
6. **Thuế, Bảng giá, Phụ phí & Khuyến mãi**:
   - Quản lý `TaxRule` (VAT đầu ra, thuế khấu trừ hộ cá nhân/tài xế).
   - Quản lý `VehicleType`, `SurchargeRule` (cuối tuần, lễ, ngoài giờ), `Promotion` (chọn nguồn tài trợ `PLATFORM`/`PARTNER`/`SPLIT`).
7. **Chi phí vận hành (`OperatingExpense`)**: Ghi nhận và thống kê chi phí bảo dưỡng/sửa chữa/đăng kiểm/bảo hiểm theo từng xe `PLATFORM` và chi phí sàn.
8. **Tài chính dùng chung (giữ nguyên)**: Thanh toán, Đối soát VietQR, Hoàn tiền/Hoàn cọc, Rút tiền, Báo cáo CSV (mở rộng thêm cột thuế & chi phí), SOS, Hỗ trợ, Phân quyền RBAC, Audit Log.

---

## 6. Điều hướng UI tổng thể

```text
GoRent Web
|-- Khách thuê (/customer)
|   |-- Tìm & lọc xe trống
|   |-- Chi tiết xe -> Đặt & Đóng cọc
|   |-- Đơn thuê của tôi -> Check-in / Gia hạn / Check-out / Đánh giá
|   |-- Hồ sơ KYC (CCCD, GPLX)
|   `-- Ví GoRent (Nạp VietQR, 4 bucket, Lịch sử)
|-- Chủ xe (/owner)
|   |-- Tổng quan ví & Thuế khấu trừ
|   |-- Đội xe của tôi (Ảnh, Giấy tờ, Giá, Lịch bận)
|   |-- Đơn thuê & Biên bản Check-in/Check-out
|   `-- Rút tiền
|-- Tài xế / Giao nhận (/driver)
|   |-- Lịch nhiệm vụ (Có tài xế / Giao nhận xe)
|   |-- Thực hiện bàn giao & GPS live
|   `-- Thu nhập & Rút tiền
`-- Điều hành (/admin)
    |-- Tổng quan Lãi/Lỗ & Vận hành
    |-- Đơn thuê & Điều phối tài xế
    |-- Tranh chấp Check-out
    |-- Đội xe Sàn & Xe Đối tác
    |-- Duyệt Chủ xe / Tài xế / KYC Khách
    |-- Loại xe, Thuế, Phụ phí & Khuyến mãi
    |-- Chi phí đội xe & Vận hành
    `-- Thanh toán, Đối soát, Hoàn tiền, Rút tiền, Báo cáo CSV, SOS, Ticket, RBAC, Audit
```
