# Hiệu quả từng xe và kiểm chứng tích hợp

## Đọc báo cáo

Vào **Quản trị → Tài chính & Thuế → Báo cáo CSV** với quyền `finance.view`. Chọn ngày hoặc tháng theo giờ Việt Nam, tìm theo biển số, hãng hoặc mẫu xe và lọc xe sàn hoặc xe đối tác. Danh sách xếp từ lãi cao đến thấp, gồm cả xe đã ngừng hoạt động và xe không có chuyến. Mỗi trang có 20 xe. Tổng và CSV áp dụng cho tất cả xe trong bộ lọc.

`GET /api/admin/reports/vehicles?period=month&date=2026-12&ownership=ALL&page=1` trả JSON. Dùng `period=day&date=2026-12-16` cho một ngày, `search` để tìm xe và `format=csv` để tải. Xuất CSV có nhật ký. Các cột tiền tính bằng VND.

| Chỉ số | Nguồn |
| --- | --- |
| Đơn hoàn tất và giá trị đơn | Đơn COMPLETED có completedAt trong kỳ, cộng finalTotal |
| Thu thuần sàn | platformNetRevenue đã chốt khi quyết toán |
| Trợ giá | promoPlatformCost trên đơn hoàn tất |
| Hoàn tiền | Khoản REFUND đã COMPLETED trong sổ ví khách theo ngày ghi sổ, kể cả hoàn cho đơn kỳ trước |
| Chi phí | OperatingExpense theo incurredAt. Ưu tiên xe ghi trên chi phí, nếu thiếu thì lấy xe của đơn. Loại PROMO_SUBSIDY đã tính ở trợ giá. Không cộng lại phiếu nhập vật tư |
| Lãi vận hành | Thu thuần sàn trừ trợ giá, hoàn tiền và chi phí |
| Biên lãi | Lãi vận hành chia thu thuần sàn, tính theo %. Bỏ trống khi mẫu số bằng 0 |

Đây là kết quả của sàn theo cách tính trong báo cáo tài chính hiện có. Tiền giữ cọc không cộng vào doanh thu. Không tự phân bổ chi phí chung hoặc khấu hao chưa được ghi sổ. Dữ liệu xe lấy từ danh mục hiện tại. Đơn đổi xe ghi nhận theo xe trên đơn lúc báo cáo. Khoảng ngày gồm đầu kỳ và loại trừ đầu kỳ kế tiếp. Khi không lọc xe, cộng dòng chưa phân bổ với tổng xe để đối chiếu toàn sàn, gồm cả đơn chỉ thuê tài xế. Báo cáo dùng các bảng sẵn có, không cần migration mới.

## Kiểm chứng

Trong backend chạy `npm run verify:integrations`. Lệnh chỉ đọc, không ghi ví hoặc gửi thông báo. PASS nghĩa là phép kiểm tra đã chạy thành công. SKIPPED nghĩa là thiếu cấu hình. FAIL nghĩa là kiểm tra lỗi. `npm run verify:integrations -- --strict` trả mã lỗi nếu một trong bốn phép thử bên dưới bị bỏ qua hoặc lỗi.

| Phép thử | Cấu hình và giới hạn |
| --- | --- |
| MySQL | DATABASE_URL, kiểm tra truy vấn các cột báo cáo |
| Redis | REDIS_URL, kiểm tra kết nối sẵn sàng, chưa thử tải hàng đợi |
| Đối soát VietQR | VIETQR_RECONCILIATION_URL và token khi cần, đọc giao dịch một giờ gần nhất và kiểm tra định dạng, không nhập giao dịch |
| Kho tệp | OBJECT_STORAGE_ENDPOINT, ACCESS_KEY, SECRET_KEY, BUCKET theo tiền tố OBJECT_STORAGE_ và OBJECT_STORAGE_PROBE_KEY trỏ tới tệp thử có sẵn. Đọc qua URL ký, không tải tệp lên |

Web Push chỉ báo tình trạng cấu hình khóa. Kiểm tra thiết bị nhận và kiểm tra webhook do ngân hàng gửi nằm ngoài bốn phép thử này.

Để chạy `npm run verify:live`, dùng backend và script trỏ tới cùng MySQL kiểm thử đã migrate, seed và đặt E2E_BASE_URL tới máy chủ thử. Script tạo tài khoản và đơn tạm, kiểm tra Socket.IO, thanh toán với IPN tự ký, bàn giao, trả xe, hóa đơn, ví chủ xe, số liệu từng xe và tải CSV. Không dùng database nghiệp vụ cho luồng tạo dữ liệu thử.

Kiểm thử bổ sung gồm `npm test`, `npm run test:integration` theo README backend và `npx playwright test --grep "phase4.4" --project desktop-chromium` trong frontend với database kiểm thử riêng. Xem [cấu hình cổng riêng](13_XU_LY_NGOAI_LE.md).

Ngày 16/12/2026 đã chạy MySQL và luồng 10 bước trên máy chủ cục bộ. Môi trường chưa có cấu hình Redis, kho tệp, Web Push và đối soát nhà cung cấp. Chưa kiểm chứng giao dịch ngân hàng thật.
