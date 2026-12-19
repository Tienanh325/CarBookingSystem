# GoRent Frontend

React + TypeScript + Vite frontend responsive cho nền tảng thuê xe hợp nhất 3-in-1 GoRent với 4 cổng nghiệp vụ thực tế:

- **Khách thuê (`/customer`)**: Lọc xe trống theo lịch & chế độ (`SELF_DRIVE` / `WITH_DRIVER`), ước tính giá + VAT + cọc thế chấp, quản lý hồ sơ KYC/GPLX, Check-in PIN, Check-out, khiếu nại, hóa đơn và Ví 4 ngăn + VietQR.
- **Chủ xe Đối tác (`/owner` - Model A P2P)**: Đăng ký xe, khóa lịch bảo dưỡng/cá nhân, xác nhận đơn, lập biên bản Check-in/Check-out với chi phí phát sinh, xem ví & thuế khấu trừ tại nguồn.
- **Tài xế (`/driver` - Model C)**: Online/Offline, GPS, nhận lịch điều phối có tài xế, Check-in/Check-out, quản lý giấy tờ & ví thu nhập.
- **Quản trị & Điều hành (`/admin`)**: Dashboard GMV / VAT / Thuế khấu trừ / Chi phí vận hành / Lợi nhuận ròng, quản lý đội xe B2C, duyệt KYC/Chủ xe/Tài xế/Xe, thuế & phụ phí, hoàn tiền/rút tiền, đối soát VietQR, báo cáo CSV 16 chỉ tiêu và phân quyền RBAC.

## Chạy local

Khởi động MySQL và backend trước, sau đó:

```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1
```

Mở `http://127.0.0.1:5173`. Khi chạy cục bộ với cấu hình mặc định, WebSocket kết nối thẳng tới `127.0.0.1:4000`. Vite chuyển tiếp các yêu cầu HTTP qua `/api` và `/socket.io/`, kể cả khi WebSocket bị chặn. Khi triển khai, máy chủ cần hỗ trợ HTTP và WebSocket tại `/socket.io/`.

## Kiểm tra

```powershell
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:e2e
```

Playwright kiểm tra cả Desktop (`1440x900`) và Mobile (`iPhone 13`, `390x844`) cho Customer, Owner, Driver, Admin và RBAC.

### Kiểm thử kết nối qua proxy cục bộ

Trong thư mục `frontend`, chạy `npm run test:proxy` để tạo bản build và kiểm tra trên hai kích thước màn hình. Playwright tự khởi động backend và Vite Preview. Trước khi chạy, đặt `DATABASE_URL` tới MySQL kiểm thử đã chạy `prisma:deploy` và `db:seed`. Ca đổi xe tạo khách hàng, xe và đơn thử. Đặt `VITE_API_URL=/api` hoặc không khai báo biến này để trình duyệt gửi yêu cầu qua cùng máy chủ.

Cổng mặc định cho bản xem trước là `4173`, backend là `4000`. Nếu đang chạy ứng dụng cá nhân trên các cổng này, có thể chọn cổng riêng trong PowerShell.

```powershell
$env:PLAYWRIGHT_WEB_PORT = "4174"
$env:PLAYWRIGHT_API_PORT = "4401"
$env:VITE_API_URL = "/api"
npm run test:proxy
```

Kiểm thử xác nhận trình duyệt mở WebSocket qua cổng xem trước, nhận và trả lời tín hiệu duy trì kết nối, chuyển sang HTTP khi bị chặn, kết nối lại sau gián đoạn và chỉ nhận một cập nhật cho mỗi lần đồng ý đổi xe. Để chạy toàn bộ các luồng trên cùng bản build, dùng `npm run test:e2e -- --config=playwright.proxy.config.ts`.
