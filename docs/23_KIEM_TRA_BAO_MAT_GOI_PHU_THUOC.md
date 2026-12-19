# Kiểm tra bảo mật gói phụ thuộc ngày 18/12/2026

## Kết quả npm audit

| Phạm vi | Nghiêm trọng | Cao | Trung bình | Tổng trước cập nhật | Sau cập nhật |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backend, toàn bộ | 2 | 6 | 15 | 23 | 0 |
| Backend, chỉ gói vận hành | 0 | 5 | 4 | 9 | 0 |
| Frontend, toàn bộ | 2 | 5 | 10 | 17 | 0 |
| Frontend, chỉ gói vận hành | 0 | 4 | 0 | 4 | 0 |

Các cột mức độ phản ánh kết quả trước cập nhật. Nhóm vận hành nằm trong tổng số của mỗi ứng dụng. Số liệu đếm gói bị ảnh hưởng theo npm, có thể có nhiều gói cùng liên quan đến một lỗ hổng.

Đợt đầu cập nhật [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) từ 7.0.6 lên 7.1.2 và [Vite](https://github.com/advisories/GHSA-p4f5-76q4-ffq7) từ 8.3.0 lên 8.4.4. Cả hai nằm trong nhóm công cụ phát triển. Sau bước này backend còn 21 cảnh báo, frontend còn 15, không còn cảnh báo nghiêm trọng.

Đợt sau cập nhật các gói còn lại, gồm bộ đọc dữ liệu HTTP, Socket.IO, BullMQ, Zod và React Router. Giữ nguyên phiên bản chính của các phụ thuộc trực tiếp. Không dùng `npm audit fix --force`.

## Kiểm tra lại

Chạy trong từng thư mục `backend` và `frontend` với tệp khóa đã lưu. Dừng tiến trình đang dùng thư mục `node_modules` đó trước khi cài sạch.

```sh
npm ci
npm ls --all
npm audit
npm audit --omit=dev
npm run format:check
npm run lint
npm run typecheck
npm run build
```

Quy trình kiểm tra tự động trong [ci.yml](../.github/workflows/ci.yml) báo lỗi khi phát hiện cảnh báo từ mức trung bình trở lên. Kết quả phụ thuộc vào tệp khóa và dữ liệu cảnh báo tại thời điểm chạy.

## Kiểm thử hồi quy

Dùng cơ sở dữ liệu MySQL riêng cho kiểm thử, đặt `DATABASE_URL` cho cả hai tiến trình. Trong `backend`, chạy `npm run prisma:deploy`, `npm run db:seed`, `npm test` và `npm run test:integration`. Trong `frontend`, chạy `npm run test:e2e` sau khi cài Chromium cho Playwright.

- [Dữ liệu đầu vào](../backend/tests/request-boundaries.test.ts) kiểm tra JSON sai, kích thước, kiểu nén, số trường biểu mẫu, phân trang lịch sử và giới hạn ảnh giao nhận. Các lỗi đọc dữ liệu trả mã 400, 413 hoặc 415 kèm thông báo tiếng Việt.
- [Giới hạn xác thực](../backend/tests/auth-rate-limit.test.ts) kiểm tra yêu cầu thứ 31 trong một phút từ cùng địa chỉ IP bị chặn với mã 429 và có thời gian chờ. Các tuyến khác vẫn hoạt động. Hai trình duyệt tự động dùng chung địa chỉ IP nên [máy chủ Playwright](../frontend/playwright.config.ts) đặt giới hạn riêng là 120. Backend chỉ đọc biến `TEST_AUTH_RATE_LIMIT` khi `NODE_ENV=test`.
- [API và Socket.IO](../backend/tests/integration/critical-flows.integration.test.ts) kiểm tra đăng nhập bằng biểu mẫu và JSON nén, từ chối kết nối thiếu thông tin xác thực, giới hạn sự kiện theo đơn và ngắt kết nối đúng phiên khi đăng xuất.
- [Giao diện](../frontend/tests/portal-smoke.spec.ts) kiểm tra khách truy cập trực tiếp trang quản trị, chủ xe hoặc tài xế và quay lại trang cá nhân sau đăng xuất trên máy tính lẫn điện thoại.

Khi có Redis, tiến trình xử lý hàng đợi và kho tệp thử nghiệm riêng, chạy `npm run verify:infra` trong `backend` để kiểm tra khóa Redis, gửi và nhận tác vụ BullMQ, tải lên và tải xuống tệp có xác thực, chặn đọc ẩn danh và dọn tệp đã tạo.

## Kết quả trên máy phát triển

- Cài sạch trên Windows với Node.js 24.13.0 và npm 11.6.2. Cả hai ứng dụng đều đạt kiểm tra định dạng, lint, kiểu dữ liệu và build.
- Backend đạt 173/173 kiểm thử đơn vị, 66/66 kiểm thử tích hợp trên MySQL riêng và các kiểm tra Redis, BullMQ, kho tệp cục bộ.
- Playwright đạt 130/130 lượt trên Chromium, gồm 65 lượt máy tính và 65 lượt mô phỏng điện thoại. Vite ghi nhận hai lần ngắt kết nối WebSocket (`ECONNRESET`) trong lượt chạy này. Kiểm thử sự kiện theo đơn và đăng xuất đều đạt.
- npm báo `prom-client@15.1.3` đã ngừng được khuyến nghị sử dụng. Việc chuyển thư viện đo lường cần được kiểm tra riêng với tuyến `/metrics`.

## Cập nhật ngày 19/12/2026

Đã thay `prom-client` bằng [@prometheus-io/client](https://github.com/prometheus/client_js) phiên bản 0.16.1. Bộ kiểm tra tự động dùng Node.js 22 và máy phát triển dùng Node.js 24. Khi triển khai cần chọn phiên bản Node.js phù hợp với cả Prisma và thư viện mới.

- [Kiểm thử HTTP](../backend/tests/http-metrics.test.ts) kiểm tra quyền đọc `/metrics`, định dạng Prometheus, bộ đếm và thời gian xử lý. Đối chiếu trên Windows cho thấy cả 29 tên và kiểu chỉ số ban đầu được giữ nguyên. Có thêm hai chỉ số về mức sử dụng vòng lặp sự kiện của Node.js.
- Các URL không khớp tuyến nào được thống kê chung dưới nhãn `route="unmatched"`. Không đưa đường dẫn tùy ý chứa mã riêng của người dùng vào chỉ số.
- [Kiểm thử kết nối](../frontend/tests/live-connection.spec.ts) kiểm tra đóng và mở lại trang, mất kết nối, chuyển sang HTTP khi WebSocket bị chặn, đăng ký nhận sự kiện đơn thuê, lỗi làm mới phiên tạm thời và phản hồi đến sau khi đăng xuất.
- Khi nhiều màn hình cùng theo dõi một đơn, trình duyệt chỉ đăng ký một lần cho đơn đó trên mỗi kết nối. Khi kết nối lại, trình duyệt chỉ đăng ký các đơn còn được theo dõi. Máy chủ tiếp tục kiểm tra quyền mỗi lần tham gia.
- Hai trình duyệt Playwright và các bước tạo dữ liệu dùng chung một IP nên riêng máy chủ kiểm thử đặt `API_RATE_LIMIT=1800` và `TEST_AUTH_RATE_LIMIT=120` mỗi phút. Mặc định của ứng dụng vẫn là 600 yêu cầu API và 30 yêu cầu xác thực mỗi phút. [Kiểm thử giới hạn](../backend/tests/auth-rate-limit.test.ts) kiểm tra riêng hai cơ chế và thời gian chờ khi nhận mã 429.

Để chạy riêng các ca này, dùng `npm test -- tests/http-metrics.test.ts` trong thư mục `backend`. Trong thư mục `frontend`, chạy `npm run test:e2e -- live-connection` với cơ sở dữ liệu kiểm thử đã nạp dữ liệu mẫu. Để kiểm tra đường truyền dự phòng trên môi trường triển khai, cần cho phép cả WebSocket và HTTP qua đường dẫn `/socket.io/`.

### Kết quả sau khi sửa

| Hạng mục | Kết quả |
| --- | --- |
| Kiểm thử đơn vị backend | 177/177 đạt |
| Kiểm thử tích hợp với MySQL riêng | 66/66 đạt |
| Chromium trên máy tính và mô phỏng điện thoại | 72/72 và 72/72 đạt |
| Kiểm tra Redis, BullMQ, kho tệp cục bộ | Đạt |
| Kiểu dữ liệu, lint, định dạng và build | Cả hai ứng dụng đạt |
| `npm audit` và `npm audit --omit=dev` | Cả hai ứng dụng đều có 0 cảnh báo |

Trong lần chạy đầy đủ cuối cùng, không ghi nhận `ECONNRESET`, `ECONNABORTED`, lỗi chuyển tiếp WebSocket hay cảnh báo trùng khóa React. Trên máy cục bộ với cấu hình mặc định, WebSocket kết nối thẳng tới cổng backend. HTTP dự phòng vẫn qua Vite. Kết quả này chưa kiểm chứng kết nối qua máy chủ trung gian ở môi trường triển khai.
