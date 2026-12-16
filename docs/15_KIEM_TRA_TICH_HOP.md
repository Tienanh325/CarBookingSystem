# 4.4.3 · Kiểm tra dịch vụ trên máy phát triển

## Khởi động lại trên Windows

Từ thư mục gốc chạy lệnh sau trước khi khởi động backend.

```powershell
powershell -NoProfile -File backend/scripts/local-integrations.ps1
```

Máy hiện tại dùng Redis 8.12.2 trên 127.0.0.1 cổng 6384 và RustFS 1.0.7 trên 127.0.0.1 cổng 9044. Hai tiến trình chạy nền, không tự khởi động cùng Windows. Script dùng bản đã giải nén trong `.local/redis44/*/redis-server.exe`, `.local/redis44/local.conf`, `.local/rustfs44/rustfs.exe` và thông tin cục bộ trong `.local/infra44.env`. Dữ liệu RustFS nằm trong `.local/rustfs44/data`. Các tệp này và `backend/.env` nằm ngoài Git. Script chỉ dùng cho máy đã cài đặt.

Trên máy khác, cung cấp Redis và kho S3 riêng, điền REDIS_URL và các biến OBJECT_STORAGE_ trong `backend/.env` theo mẫu. Dùng bucket riêng tư, đặt một tệp văn bản nhỏ tại OBJECT_STORAGE_PROBE_KEY. Cấu hình CORS cho origin frontend (trên máy này là http://127.0.0.1:5173 và http://localhost:5173), cho phép GET, HEAD, PUT và các header Content-Type, If-None-Match. Endpoint phải truy cập được từ cả API và trình duyệt. Tạo khóa VAPID một lần bằng `npm run setup:push --prefix backend`. Giữ nguyên cặp khóa cho các đăng ký đã có.

## Kiểm chứng

Chạy backend có worker và frontend rồi thực hiện từng lệnh ở thư mục gốc.

```powershell
npm run verify:integrations --prefix backend -- --skip-vietqr --strict
npm run verify:infra --prefix backend
npm run verify:push --prefix backend
```

- Lệnh đầu đọc bảng MySQL, PING Redis, đọc tệp thử và yêu cầu có cấu hình VAPID. Bỏ qua VietQR.
- Lệnh thứ hai thử khóa, gửi job health.check cho worker và ghi tệp ngẫu nhiên dưới health/. Kiểm tra từ chối ghi đè, nội dung tải về, kích thước, quyền đọc ẩn danh rồi xóa tệp thử. Chỉ chạy ở môi trường cho phép ghi và xóa tệp thử.
- Lệnh cuối cần Chrome, Playwright của frontend và mạng. Dùng hồ sơ tạm, đăng ký mới và kiểm tra thông báo do service worker hiển thị. Có thể thêm `-- --local` để chỉ kiểm thử service worker bằng sự kiện giả lập. Phép thử qua nhà cung cấp không dùng tài khoản khách hàng.
- Với MySQL kiểm thử riêng đã migrate, đặt TEST_LOCAL_INTEGRATIONS=1 rồi chạy `npm run test:integration --prefix backend`. Ca KYC yêu cầu endpoint 127.0.0.1, dùng tệp PNG thử, kiểm tra quyền duyệt và tải về, sau đó dọn tệp. Tách Redis kiểm thử khỏi hàng đợi đang vận hành.

## Tải hồ sơ

Sau khi nhận uploadUrl, gửi PUT với Content-Type đúng như khai báo và If-None-Match bằng dấu sao. Giữ nguyên số byte. URL tải lên có hạn 15 phút, URL đọc có hạn 5 phút. Nếu cần thay tệp, xin URL mới. Khi duyệt hồ sơ có objectKey, API kiểm tra sự tồn tại, kích thước và MIME do kho trả về. Việc này chưa xác minh nội dung giấy tờ hay quét mã độc. Hồ sơ cũ không có objectKey vẫn theo luồng cũ.
