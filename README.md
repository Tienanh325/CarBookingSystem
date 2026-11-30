# GoRent — Nền tảng Thuê Xe Trực Tuyến Hợp Nhất (Unified 3-in-1 Vehicle Rental Platform)

**GoRent** là hệ thống cho thuê nhiều loại phương tiện (xe máy, ô tô 4 chỗ, SUV 5 chỗ, MPV 7 chỗ, ô tô điện, bán tải) hợp nhất **3 mô hình kinh doanh** trên cùng một lõi tài khoản, ví 4 ngăn, định giá, thanh toán và điều hành:

1. **Mô hình A (P2P Marketplace — Xe Đối tác)**: Chủ xe (`OWNER`) đăng ký xe, quản lý lịch bận (`VehicleAvailabilityBlock`), xác nhận đơn, bàn giao Check-in/Check-out; sàn khấu trừ hoa hồng và kê khai khấu trừ thuế tại nguồn cho chủ xe cá nhân (`TaxWithholding`).
2. **Mô hình B (B2C Company Fleet — Đội xe Công ty)**: Admin vận hành đội xe tự doanh (`PLATFORM`), xác nhận tự động ngay lập tức, 100% doanh thu thuộc về sàn và quản lý chi phí vận hành/khấu hao theo từng xe (`OperatingExpense`).
3. **Mô hình C (Hybrid Tự lái & Có tài xế)**: Mỗi xe hỗ trợ linh hoạt theo giờ/ngày, tự lái (`SELF_DRIVE` kiểm tra KYC `CustomerDocument` + bằng lái + giữ cọc thế chấp) hoặc có tài xế (`WITH_DRIVER` miễn cọc thế chấp, điều phối tài xế `DRIVER` & tracking GPS), nhận tại bãi (`SELF_PICKUP`) hoặc giao xe tận nơi (`DELIVERY`).

## Kiến trúc Tài chính, Thuế & Chi phí Phát sinh

- **Tách bạch GMV vs Tiền cọc thế chấp vs Doanh thu sàn**: Tiền cọc (`securityDepositAmount`) được giữ trong `CustomerWallet.heldBalance` và **không tính vào doanh thu**. Khi trả xe an toàn, cọc được hoàn lại cho khách; chỉ phần khấu trừ phí hư hỏng/vệ sinh/trễ giờ hoặc hoàn phí thu hộ mới tất toán.
- **Thuế (`TaxRule` & `TaxWithholding`)**: Tách bạch VAT đầu ra của sàn (`OUTPUT_VAT 10%`), thuế GTGT/TNCN khấu trừ hộ chủ xe cá nhân (`5% + 5%`) và tài xế tự do (`4.5%`). Doanh nghiệp và tài xế biên chế công ty không bị khấu trừ hộ.
- **Chi phí phát sinh 2 chiều**:
  - Khách thuê lúc trả xe (`RentalExtraCharge`): Tự động tính vượt km, trễ giờ, thiếu nhiên liệu/pin, kèm phí vệ sinh/hư hỏng (chịu thuế) hoặc **thu hộ cầu đường/VETC/phạt nguội (`TOLL_AND_FINE`)** miễn tính vào doanh thu chịu thuế của sàn; hỗ trợ quy trình khiếu nại (`DISPUTED`) và Admin phán quyết (`resolve-dispute`).
  - Sàn vận hành (`OperatingExpense` & `promoPlatformCost`): Bảo dưỡng, bảo hiểm, đăng kiểm, trợ giá khuyến mãi được khấu trừ để tính **Lợi nhuận ròng thực tế (`netOperatingProfit`)**.

## Cấu trúc dự án

- `docs/` — Hồ sơ thiết kế chuẩn đồ án (`00` đến `09`, bao gồm [docs/09_TAI_CHINH_THUE_CHI_PHI.md](docs/09_TAI_CHINH_THUE_CHI_PHI.md)).
- `backend/` — Node.js + Express + Prisma (MySQL 8) + Socket.IO + OpenAPI (`backend/openapi.yaml` — 161 operations).
- `frontend/` — React + TypeScript + Vite + Recharts + Leaflet (4 cổng: Khách thuê, Chủ xe, Tài xế, Quản trị & Điều hành).

## Khởi chạy nhanh

Xem hướng dẫn chi tiết từng bước tại [docs/08_LOCAL_RUNBOOK.md](docs/08_LOCAL_RUNBOOK.md):

```powershell
# 1. Database + Seed
cd backend
powershell -ExecutionPolicy Bypass -File scripts/local-mysql.ps1
npm run prisma:deploy
npm run db:seed

# 2. Backend (port 4000)
npm run dev

# 3. Frontend (port 5173)
cd ..\frontend
npm run dev -- --host 127.0.0.1
```
