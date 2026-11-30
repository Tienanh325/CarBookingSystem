# Bước 05: Thiết kế Database

## 1. Định hướng công nghệ & Tái sử dụng

- **MySQL 8.4 LTS** + **Prisma ORM**: dữ liệu giao dịch, khóa lịch đồng thời, sổ cái 4 bucket.
- **Redis + BullMQ** *(phase production / khi bật `REDIS_URL`)*: cache, distributed lock cho scheduler hết hạn đơn / nhắc lịch, hàng đợi quét hết hạn giấy tờ & đối soát.
- **Object Storage (S3/MinIO)**: lưu ảnh xe nhiều góc, giấy tờ xe, hồ sơ KYC khách thuê, ảnh biên bản Check-in/Check-out thông qua signed URL.

---

## 2. Phân nhóm bảng dữ liệu

### 2.1. Nhóm bảng dùng chung giữ nguyên & mở rộng nhẹ

| Bảng | Vai trò | Thay đổi khi sang Thuê xe |
| --- | --- | --- |
| `users`, `roles`, `permissions`, `role_permissions`, `user_roles` | Tài khoản & RBAC | Thêm role `OWNER`; thêm permission `owners.*`, `kyc.*`, `rentals.*`, `taxes.manage`, `expenses.manage` |
| `auth_sessions`, `password_reset_tokens` | Phiên đăng nhập & đổi mật khẩu | Giữ nguyên |
| `customer_profiles`, `addresses` | Hồ sơ khách & địa chỉ giao xe hay dùng | Giữ nguyên |
| `customer_wallets`, `customer_wallet_transactions`, `wallet_top_ups` | Ví 4 bucket của khách (`available`, `held`, `pendingSettlement`, `platformReceivable`) | Dùng thêm cho **giữ tiền cọc / giải phóng cọc / khấu trừ phát sinh** |
| `driver_wallets`, `wallet_transactions` | Ví 4 bucket của tài xế | Giữ cấu trúc, đổi FK từ `ride_id` → `rental_id`, thêm ghi nhận thuế khấu trừ hộ |
| `payments`, `payment_webhook_events`, `reconciliation_runs`, `refund_requests` | Thanh toán CASH/WALLET/VIETQR & đối soát | Đổi FK `ride_id` → `rental_id`; bổ sung phân biệt thanh toán tiền thuê vs tiền cọc |
| `promotions`, `promotion_usages` | Mã khuyến mãi | Thêm `sponsor_type` (`PLATFORM` \| `PARTNER` \| `SPLIT`) và `platform_share_pct` |
| `surcharge_rules`, `pricing_contexts` | Phụ phí linh hoạt | Mở rộng enum `SurchargeType` (`WEEKEND`, `HOLIDAY`, `OUT_OF_HOURS`, `CUSTOM`) |
| `notifications`, `push_subscriptions`, `audit_logs` | Thông báo & Truy vết tài chính | Giữ nguyên |
| `emergency_contacts`, `sos_alerts`, `support_tickets`, `ticket_messages` | An toàn & CSKH | Đổi FK `ride_id` → `rental_id` |

### 2.2. Nhóm bảng mới & tái cấu trúc cho Thuê xe 3-trong-1

| Bảng | Mục đích |
| --- | --- |
| `customer_documents` | Hồ sơ KYC của người thuê (`IDENTITY`, `DRIVER_LICENSE`), hạng bằng (`license_class`), ngày hết hạn |
| `owner_profiles` | Hồ sơ Chủ xe đối tác (`PARTNER`), loại hình thuế (`INDIVIDUAL` \| `BUSINESS`), tỷ lệ hoa hồng riêng (nếu có) |
| `owner_wallets`, `owner_wallet_transactions` | Ví 4 bucket của Chủ xe đối tác nhận tiền thuê sau hoa hồng & thuế khấu trừ |
| `withdrawal_requests` | Yêu cầu rút tiền dùng chung hoặc tách cho cả `Owner` và `Driver` (`payee_type`: `OWNER` \| `DRIVER`) |
| `vehicle_types` | Đa dạng loại xe (Xe máy, Sedan 4 chỗ, SUV 5 chỗ, MPV 7 chỗ, Xe điện, Bán tải…), yêu cầu hạng GPLX |
| `vehicles` | Tài sản xe cho thuê (`PLATFORM` hoặc `PARTNER`), chế độ (`SELF_DRIVE` \| `WITH_DRIVER` \| `BOTH`), bảng giá, cọc, giới hạn km, vị trí |
| `vehicle_images` | Nhiều ảnh cho 1 xe (ngoại thất, nội thất, giấy tờ hiển thị) |
| `vehicle_documents` | Đăng ký xe, đăng kiểm, bảo hiểm TNDS/thân vỏ kèm ngày hết hạn |
| `vehicle_availability_blocks` | Khoảng thời gian chủ xe/admin khóa xe (bảo dưỡng, dùng cá nhân) |
| `rental_bookings` | Đơn thuê xe trung tâm (thay cho `rides`), lưu lịch, chế độ, snapshot giá, snapshot thuế, tiền cọc |
| `rental_status_logs` | Nhật ký chuyển trạng thái đơn thuê |
| `rental_inspections` | Biên bản Check-in (`CHECK_IN`) và Check-out (`CHECK_OUT`): ODO, xăng/pin, ghi chú, xác nhận 2 bên |
| `rental_inspection_photos` | Ảnh hiện trạng đính kèm từng biên bản bàn giao |
| `rental_extra_charges` | Từng dòng chi phí phát sinh (`OVERAGE_KM`, `LATE_RETURN`, `FUEL_SHORTAGE`, `CLEANING_FEE`, `DAMAGE_FEE`, `TOLL_AND_FINE`) |
| `rental_extensions` | Yêu cầu gia hạn thời gian thuê & kiểm tra lịch trống |
| `rental_location_points`, `rental_share_links`, `rental_messages` | GPS (khi `WITH_DRIVER`), link chia sẻ hành trình và chat trong đơn thuê |
| `invoices` | Hóa đơn quyết toán đơn thuê: tách rõ trước thuế, VAT, khoản thu hộ không thuế, tổng cọc giữ/trừ/hoàn |
| `ratings` | Đánh giá sau hoàn thành (điểm xe, điểm chủ xe/tài xế) |
| `tax_rules`, `tax_withholdings` | Cấu hình thuế động & sổ ghi nhận thuế GTGT/TNCN khấu trừ hộ |
| `operating_expenses` | Chi phí vận hành đội xe (`PLATFORM`), trợ giá khuyến mãi, phí cổng thanh toán, bồi thường |

---

## 3. Thiết kế các bảng cốt lõi

### 3.1. `vehicle_types`

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | `CHAR(36) PK` | UUID loại xe |
| `code` | `VARCHAR UNIQUE` | `MOTORBIKE`, `CAR4`, `CAR7`, `SUV`, `EV_CAR`, `PICKUP`… |
| `name` | `VARCHAR` | Tên hiển thị |
| `category` | `ENUM` | `MOTORBIKE`, `CAR` |
| `seats` | `INT` | Số chỗ tiêu chuẩn |
| `required_license_class` | `VARCHAR` | `A1`, `B1`, `B2`, `C`… (để đối chiếu KYC khi thuê tự lái) |
| `default_hourly_rate`, `default_daily_rate` | `DECIMAL(12,2)` | Giá tham chiếu |
| `default_deposit` | `DECIMAL(12,2)` | Tiền cọc tham chiếu |
| `is_active` | `BOOLEAN` | Đang kinh doanh |

### 3.2. `vehicles`

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | `CHAR(36) PK` | UUID xe |
| `ownership_type` | `ENUM` | `PLATFORM`, `PARTNER` |
| `owner_id` | `CHAR(36) FK NULL` | Trỏ `owner_profiles.id` nếu là xe `PARTNER` |
| `vehicle_type_id` | `CHAR(36) FK` | Trỏ `vehicle_types.id` |
| `plate_number` | `VARCHAR UNIQUE` | Biển số xe |
| `brand`, `model`, `year`, `color` | `VARCHAR / INT` | Thông tin xe |
| `transmission` | `ENUM` | `AUTO`, `MANUAL` |
| `fuel_type` | `ENUM` | `GASOLINE`, `DIESEL`, `ELECTRIC`, `HYBRID` |
| `seats` | `INT` | Số chỗ ngồi |
| `supported_modes` | `ENUM` | `SELF_DRIVE`, `WITH_DRIVER`, `BOTH` |
| `supports_delivery` | `BOOLEAN` | Có hỗ trợ giao xe tận nơi không |
| `hourly_rate`, `daily_rate` | `DECIMAL(12,2)` | Giá thuê theo giờ và theo ngày |
| `driver_hourly_rate`, `driver_daily_rate` | `DECIMAL(12,2)` | Đơn giá tài xế nếu hỗ trợ `WITH_DRIVER` |
| `booking_deposit_rate` | `DECIMAL(5,4)` | Tỷ lệ cọc giữ chỗ (ví dụ `0.3000` = 30%) |
| `security_deposit_amount` | `DECIMAL(12,2)` | Tiền cọc thế chấp tài sản khi thuê tự lái |
| `daily_km_limit` | `INT NULL` | Giới hạn km/ngày (`NULL` = không giới hạn) |
| `overage_fee_per_km` | `DECIMAL(12,2)` | Phí vượt mỗi km |
| `late_fee_per_hour` | `DECIMAL(12,2)` | Phí trả xe muộn mỗi giờ |
| `delivery_fee_per_km` | `DECIMAL(12,2)` | Phí giao xe tận nơi mỗi km |
| `buffer_minutes` | `INT` | Thời gian đệm dọn xe giữa 2 đơn (mặc định `60`) |
| `pickup_address`, `pickup_lat`, `pickup_lng` | `TEXT / DECIMAL` | Địa chỉ và tọa độ bãi/xe |
| `features` | `JSON` | Danh sách tiện nghi (Camera 360, ETC, CarPlay…) |
| `approval_status` | `ENUM` | `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED` |
| `is_available` | `BOOLEAN` | Bật/tắt cho thuê |

### 3.3. `owner_profiles` & `driver_profiles`

- **`owner_profiles`**: `id`, `user_id` (UNIQUE FK), `business_name`, `identity_number`, `tax_code`, `tax_profile_type` (`INDIVIDUAL` | `BUSINESS`), `commission_rate` (NULL = dùng mặc định sàn), `verification_status` (`PENDING` | `APPROVED` | `REJECTED` | `SUSPENDED`), `approved_at`.
- **`driver_profiles`** *(kế thừa từ bảng cũ)*: bổ sung `employment_type` (`COMPANY_STAFF` | `FREELANCE_PARTNER`), `license_class`, `service_status` (`AVAILABLE` | `ON_DUTY` | `OFFLINE`).

### 3.4. `rental_bookings` (thay thế `rides`)

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | `CHAR(36) PK` | Mã đơn thuê |
| `booking_code` | `VARCHAR UNIQUE` | Mã hiển thị ngắn (ví dụ `GRT-20261125-XXXX`) |
| `customer_id` | `CHAR(36) FK` | Người thuê |
| `vehicle_id` | `CHAR(36) FK` | Chiếc xe được thuê |
| `owner_id` | `CHAR(36) FK NULL` | Chủ xe (nếu xe `PARTNER`) |
| `driver_id` | `CHAR(36) FK NULL` | Tài xế lái thuê hoặc nhân viên giao xe |
| `rental_mode` | `ENUM` | `SELF_DRIVE`, `WITH_DRIVER` |
| `pickup_method` | `ENUM` | `SELF_PICKUP`, `DELIVERY` |
| `pickup_address`, `pickup_lat`, `pickup_lng` | `TEXT / DECIMAL` | Điểm giao/nhận xe |
| `return_address`, `return_lat`, `return_lng` | `TEXT / DECIMAL` | Điểm trả xe |
| `pickup_at`, `return_at` | `TIMESTAMP` | Khoảng thời gian thuê dự kiến |
| `actual_start_at`, `actual_return_at` | `TIMESTAMP NULL` | Thời điểm Check-in và Check-out thực tế |
| `base_rental_fee` | `DECIMAL(12,2)` | Tiền thuê cơ bản (giờ/ngày) |
| `surcharge_amount`, `surcharge_breakdown` | `DECIMAL / JSON` | Phụ phí cuối tuần/lễ/ngoài giờ |
| `driver_fee` | `DECIMAL(12,2)` | Phí tài xế (`0` nếu tự lái) |
| `delivery_fee` | `DECIMAL(12,2)` | Phí giao nhận xe |
| `platform_service_fee`, `trip_insurance_fee` | `DECIMAL(12,2)` | Phí dịch vụ sàn & bảo hiểm chuyến |
| `discount_amount`, `promotion_id`, `promo_platform_cost` | `DECIMAL / UUID` | Giảm giá & phần chi phí Sàn tài trợ |
| `subtotal_before_tax`, `vat_rate`, `vat_amount` | `DECIMAL` | Tách rõ doanh thu trước thuế & thuế GTGT |
| `estimated_rental_total` | `DECIMAL(12,2)` | Tổng tiền thuê dự kiến |
| `booking_deposit_amount` | `DECIMAL(12,2)` | Cọc giữ chỗ |
| `security_deposit_amount` | `DECIMAL(12,2)` | Cọc thế chấp tài sản |
| `extra_charges_total` | `DECIMAL(12,2)` | Tổng chi phí phát sinh được xác nhận khi trả xe |
| `final_total` | `DECIMAL(12,2)` | Tổng quyết toán dịch vụ (chưa gồm cọc hoàn trả) |
| `deposit_deducted_amount`, `deposit_refunded_amount` | `DECIMAL(12,2)` | Số tiền khấu trừ từ cọc & số tiền hoàn trả cho khách |
| `platform_commission_amount`, `partner_net_amount`, `withholding_tax_amount` | `DECIMAL(12,2)` | Snapshot chia doanh thu & thuế khấu trừ hộ |
| `pricing_snapshot`, `tax_snapshot` | `JSON` | Snapshot công thức giá và thuế suất lúc tạo đơn |
| `payment_method` | `ENUM` | `CASH`, `WALLET`, `VIETQR` |
| `status` | `ENUM` | `RentalStatus` (13 trạng thái) |

### 3.5. `rental_inspections`, `rental_extra_charges` & `rental_extensions`

- **`rental_inspections`**: `id`, `rental_id`, `type` (`CHECK_IN` | `CHECK_OUT`), `inspector_user_id`, `odometer_km`, `fuel_level_pct` (`0–100`), `condition_notes`, `customer_confirmed_at`, `created_at`.
- **`rental_inspection_photos`**: `id`, `inspection_id`, `angle` (`FRONT`, `REAR`, `LEFT`, `RIGHT`, `INTERIOR`, `DASHBOARD`, `DAMAGE`), `file_url`, `object_key`.
- **`rental_extra_charges`**: `id`, `rental_id`, `category` (`EXTENSION_FEE`, `OVERAGE_KM`, `LATE_RETURN`, `FUEL_SHORTAGE`, `CLEANING_FEE`, `DAMAGE_FEE`, `TOLL_AND_FINE`, `CANCELLATION_FEE`), `description`, `quantity`, `unit_price`, `amount`, `taxable` (`BOOLEAN`), `vat_amount`, `beneficiary` (`PLATFORM` | `OWNER` | `DRIVER` | `THIRD_PARTY`), `status` (`PROPOSED` | `CONFIRMED` | `DISPUTED` | `WAIVED` | `RESOLVED`), `evidence_urls` (`JSON`).
- **`rental_extensions`**: `id`, `rental_id`, `previous_return_at`, `new_return_at`, `additional_fee`, `vat_amount`, `status` (`PENDING` | `APPROVED` | `REJECTED` | `CANCELLED`).

### 3.6. `tax_rules`, `tax_withholdings` & `operating_expenses`

- **`tax_rules`**: `id`, `code` (UNIQUE), `name`, `tax_type` (`OUTPUT_VAT`, `PARTNER_VAT_WITHHOLD`, `PARTNER_PIT_WITHHOLD`, `DRIVER_WITHHOLDING`), `rate` (`DECIMAL(5,4)`), `applies_to` (`PLATFORM_REVENUE`, `INDIVIDUAL_PARTNER`, `FREELANCE_DRIVER`), `tax_inclusive` (`BOOLEAN`), `effective_from`, `effective_to`, `is_active`.
- **`tax_withholdings`**: `id`, `rental_id`, `payee_type` (`OWNER` | `DRIVER`), `payee_user_id`, `tax_rule_code`, `taxable_base`, `tax_rate`, `tax_amount`, `created_at` — phục vụ kê khai thuế khấu trừ hộ theo kỳ.
- **`operating_expenses`**: `id`, `vehicle_id` (nullable — gắn vào xe `PLATFORM` nếu là chi phí xe), `rental_id` (nullable), `category` (`VEHICLE_MAINTENANCE`, `VEHICLE_INSURANCE`, `VEHICLE_REGISTRATION`, `VEHICLE_REPAIR`, `VEHICLE_CLEANING`, `PARKING_FEE`, `PROMO_SUBSIDY`, `PAYMENT_GATEWAY_FEE`, `CLAIM_SUPPORT`, `OTHER`), `amount`, `incurred_at`, `description`, `receipt_url`, `recorded_by_id`.

---

## 4. Quan hệ dữ liệu tổng quát

```text
users 1--1 customer_profiles / customer_wallets
users 1--1 owner_profiles -- 1--1 owner_wallets
users 1--1 driver_profiles -- 1--1 driver_wallets
users 1--N customer_documents (KYC CCCD/GPLX)

vehicle_types 1--N vehicles
owner_profiles (PARTNER) 1--N vehicles
vehicles 1--N vehicle_images / vehicle_documents / vehicle_availability_blocks / operating_expenses

vehicles 1--N rental_bookings
users (Customer) 1--N rental_bookings
owner_profiles 1--N rental_bookings
driver_profiles 1--N rental_bookings

rental_bookings 1--N rental_status_logs / rental_inspections / rental_extra_charges / rental_extensions
rental_bookings 1--N payments (hoặc tách payment thuê & payment cọc / bổ sung)
rental_bookings 1--1 invoices / ratings
rental_bookings 1--N tax_withholdings
```

---

## 5. Index tối ưu quan trọng

- `vehicles(approval_status, is_available, ownership_type, supported_modes, vehicle_type_id)`
- `rental_bookings(vehicle_id, status, pickup_at, return_at)` — phục vụ truy vấn tìm xe không trùng lịch cực nhanh
- `rental_bookings(driver_id, status, pickup_at, return_at)` — phục vụ kiểm tra lịch rảnh tài xế
- `rental_bookings(customer_id, created_at)` và `rental_bookings(owner_id, status, pickup_at)`
- `vehicle_availability_blocks(vehicle_id, start_at, end_at)`
- `customer_documents(user_id, type, status, expires_at)`
- `operating_expenses(vehicle_id, category, incurred_at)`
- `tax_withholdings(payee_user_id, created_at)`
- Giữ nguyên toàn bộ index chống trùng webhook (`payment_webhook_events.provider_transaction_id`) và index ledger 4 bucket.
