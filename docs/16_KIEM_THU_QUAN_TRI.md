# Kiểm thử trang quản trị tại máy phát triển

Bộ mẫu ghi trực tiếp vào MySQL của dự án tại 127.0.0.1 cổng 3307. Dữ liệu có ảnh hưởng đến báo cáo của máy này. Các lệnh dưới đây chạy từ thư mục gốc sau khi khởi động MySQL, Redis, RustFS, API và frontend. Xem thêm [cấu hình dịch vụ](15_KIEM_TRA_TICH_HOP.md).

```powershell
npm run db:demo-admin --prefix backend
```

Lệnh dùng dữ liệu nền đã có của dự án, tạo bộ tài chính trước rồi mới thêm hồ sơ vận hành. Chạy lại giữ nguyên quyết định đã xử lý. Tài khoản mẫu không có mật khẩu. Xe DEMO-QT-02 tắt nhận đặt xe công khai để lịch thử không giữ chỗ xe thật. Giá xăng mẫu cũng tắt áp dụng. Không dùng dữ liệu thử để chi tiền, gọi cứu hộ hoặc xác minh danh tính thật.

| Mục | Tìm dữ liệu | Cách thử |
| --- | --- | --- |
| Tổng quan, đơn thuê, thanh toán và báo cáo | DEMO-TC-1 đến DEMO-TC-7 | Chọn tháng tạo dữ liệu, tải báo cáo và lọc theo xe. Giá trị bảy đơn là 8.525.000 đồng. |
| Điều phối và lịch | DEMO-DP-01, DEMO-QT-02 | Xem đơn cần tài xế và lịch bảo dưỡng cách lúc tạo mẫu hai ngày. Tác vụ định kỳ có thể thay đổi trạng thái khi quá hạn. |
| Tranh chấp | DEMO-TC-08 | Chọn miễn hoặc chấp nhận phí vệ sinh, ghi lý do, xem lại và đóng cửa sổ nếu muốn giữ mẫu. |
| Hỗ trợ, cảnh báo | DEMO-HT-01, diễn tập hỗ trợ xe hỏng | Xem nội dung, thử cập nhật trạng thái. |
| Chủ xe, xe đối tác, tài xế | Chủ xe mẫu An, DEMO-QT-01, Tài xế mẫu Bình | Tìm theo tên hoặc biển số và kiểm tra trạng thái chờ duyệt. |
| Hồ sơ | DEMO-CC-01, tai-xe.pdf | Mở tệp PDF thử từ kho riêng tư. |
| Giá nhiên liệu và nhập vật tư | [DEMO] | Xem giá xăng và phiếu nhập dung dịch rửa xe. |
| Rút tiền và hoàn tiền | Chủ xe mẫu An, DEMO-TC-1 | Xem yêu cầu 100.000 đồng và 50.000 đồng. Có thể chọn Quay lại để giữ trạng thái chờ duyệt. |

## Kiểm tra giao diện

```powershell
$env:PLAYWRIGHT_SKIP_WEB_SERVER="1"
$env:PLAYWRIGHT_WEB_PORT="5173"
$env:PLAYWRIGHT_API_PORT="4000"
$env:TEST_ADMIN_DEMO="1"
npm run test:e2e --prefix frontend -- --workers 1 --grep "admin checks every" --timeout=90000
```

TEST_ADMIN_DEMO yêu cầu các hồ sơ mẫu còn chờ xử lý. Bỏ biến này để kiểm tra điều hướng và biểu mẫu sau khi dùng mẫu. Bài thử dùng tài khoản quản trị phát triển theo cấu hình của bộ kiểm thử. Riêng đối soát VietQR chỉ mở màn hình đọc dữ liệu nội bộ.
