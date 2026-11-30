# Runbook local GoRent (Unified 3-in-1 Vehicle Rental Platform)

Tài liệu hướng dẫn khởi chạy hệ thống **GoRent** (Thuê xe trực tuyến hợp nhất: B2C Đội xe Công ty + P2P Xe Đối tác + Tự lái & Có tài xế) trên máy cá nhân.

## 1. Khởi động MySQL & Nạp dữ liệu mẫu

Yêu cầu Node.js >= 20 và MySQL 8 trên Windows.

```powershell
cd backend
npm install
powershell -ExecutionPolicy Bypass -File scripts/local-mysql.ps1
node scripts/bootstrap-local.cjs
npm run prisma:generate
npm run prisma:deploy
npm run db:seed
```

Instance MySQL chạy tại `127.0.0.1:3307`, dữ liệu nằm trong `backend/.local/mysql` (độc lập hoàn toàn với cổng 3306 hệ thống).

## 2. Tài khoản mẫu (sau khi chạy `npm run db:seed`)

| Vai trò | Số điện thoại | Mật khẩu | Ghi chú |
| --- | --- | --- | --- |
| **Admin** | `0900000000` | `Admin@123456` | Toàn quyền vận hành & duyệt cấu hình thuế/chi phí |
| **Khách thuê (Customer)** | `0911111111` | `Customer@123` | Đã duyệt KYC CCCD + GPLX B2, ví có 15.000.000đ để đặt cọc tự lái |
| **Chủ xe Đối tác (Owner)** | `0922222222` | `Owner@123` | Đã duyệt hồ sơ đối tác cá nhân (Model A), sở hữu 2 xe đối tác |
| **Tài xế (Driver)** | `0933333333` | `Driver@123` | Tài xế công ty bằng D (Model C), sẵn sàng nhận điều phối |

## 3. Khởi động ứng dụng

Terminal 1 (Backend + Worker + Socket.IO):
```powershell
cd backend
npm run dev
```

Terminal 2 (Frontend Vite):
```powershell
cd frontend
npm install
npm run dev -- --host 127.0.0.1
```

- **Web Portal**: `http://127.0.0.1:5173`
- **API Base**: `http://localhost:4000/api`
- **Health / Readiness**: `http://localhost:4000/ready`
- **OpenAPI Spec**: `backend/openapi.yaml` (161 operations)

## 4. Bộ kiểm thử & Nghiệm thu (Verification)

### Backend
```powershell
cd backend
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:integration
npm run build
# Chạy kiểm tra live end-to-end (khi backend đang bật):
npm run verify:live
```

### Frontend
```powershell
cd frontend
npm run typecheck
npm run lint
npm run format:check
npm run build
# Chạy Playwright E2E (Desktop 1440px & Mobile 390px):
npm run test:e2e
```

## 5. Dừng MySQL cục bộ

```powershell
cd backend
powershell -ExecutionPolicy Bypass -File scripts/local-mysql.ps1 -Stop
```

## 6. Ghi chú môi trường local

- Cổng **VietQR IPN** ở môi trường dev hỗ trợ ký HMAC (`POST /api/payments/vietqr/ipn`) và đối soát tự động/thủ công (`RECONCILIATION`).
- Upload KYC / giấy tờ hoạt động an toàn ngay cả khi chưa cấu hình AWS S3 (`storageReference` local fallback).
- OpenStreetMap tiles cần kết nối Internet; nếu mất mạng bản đồ nền vẫn giữ nguyên tọa độ bãi xe & giao nhận.
