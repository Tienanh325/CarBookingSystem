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

Mở `http://127.0.0.1:5173` (Vite proxy `/api` và `/socket.io` sang `http://localhost:4000`).

## Kiểm tra

```powershell
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:e2e
```

Playwright kiểm tra cả Desktop (`1440x900`) và Mobile (`iPhone 13`, `390x844`) cho Customer, Owner, Driver, Admin và RBAC.
