# 5.3 · Đánh giá sau chuyến và xử lý phản hồi

## Khách thuê

Vào **Chuyến đi → Lịch sử đơn thuê → Đánh giá chuyến**. Đơn phải ở trạng thái hoàn thành, người đánh giá phải là khách đã đặt. Mỗi đơn gửi một lần. Không chọn sẵn số sao.

| Chuyến đã hoàn thành | Mục cần chấm |
| --- | --- |
| Xe công ty tự lái | Xe |
| Xe đối tác tự lái | Xe và chủ xe |
| Xe công ty kèm tài xế | Xe và tài xế |
| Xe đối tác kèm tài xế | Xe, chủ xe và tài xế |
| Thuê tài xế lái xe cá nhân | Tài xế |

Hệ thống căn cứ vào xe, chủ xe và tài xế thực tế gắn với đơn. Mỗi mục nhận một số nguyên từ 1 đến 5 sao và có ô nhận xét riêng, tối đa 500 ký tự. Chỉ nội dung nhận xét về xe được đưa lên trang xe. Tránh nhập thông tin cá nhân vào ô này. Chủ xe xem phần xe và chủ xe trong lịch sử đơn. Tài xế xem phần tài xế. Khách thuê và quản trị có thể xem cả ba mục trong dữ liệu chi tiết đơn.

## Theo dõi chất lượng

Điểm của từng xe, chủ xe và tài xế là trung bình cộng các lượt chấm riêng cho đối tượng đó, lưu đến hai chữ số thập phân. Không lấy số chuyến làm số lượt chấm. Hồ sơ chưa có lượt hiển thị “Chưa có đánh giá”.

| Điểm thấp nhất trong đơn | Yêu cầu hỗ trợ |
| --- | --- |
| 1 hoặc 2 | Ưu tiên cao |
| 3 | Ưu tiên trung bình |
| 4 hoặc 5 | Không tự tạo yêu cầu |

Mỗi đánh giá thấp tạo một yêu cầu, kể cả khi nhiều mục có điểm thấp. Nhân viên vào **Quản trị → Yêu cầu hỗ trợ → Chỉ xem phản hồi sau chuyến**, chọn **Tiếp nhận**, xác minh nội dung, chọn **Nhập kết quả** rồi **Gửi kết quả**. Nội dung kết quả được gửi cho khách, cần ít nhất ba ký tự sau khi bỏ khoảng trắng đầu và cuối. Khách xem trong chi tiết chuyến hoặc danh sách yêu cầu hỗ trợ. Kết quả xử lý không làm thay đổi số sao. Hệ thống chưa tự phân tích cảm xúc của văn bản.

## Dữ liệu và triển khai

- Áp dụng [bản cập nhật cơ sở dữ liệu](../backend/prisma/migrations/20261217000000_separate_ratings/migration.sql) trước khi chạy phiên bản mới. Trong thư mục backend, chạy `npm run prisma:deploy` và `npm run prisma:generate` khi đã dừng tiến trình đang giữ tệp Prisma trên Windows. Dữ liệu cục bộ của phiên làm việc này đã được cập nhật.
- Điểm dịch vụ cũ chỉ chuyển vào vai trò có người dùng khớp người nhận đã lưu, ưu tiên tài xế nếu trùng. Giữ trường cũ để đối chiếu. Điểm trung bình và số lượt được tính lại từ bảng đánh giá. Không tạo phản hồi cho dữ liệu lịch sử.
- `POST /api/rentals/{id}/rating` nhận các trường điểm `vehicleScore`, `ownerScore`, `driverScore` và các nhận xét tương ứng `comment`, `ownerComment`, `driverComment`. Bỏ hẳn trường không áp dụng. Không gửi `serviceScore` trong yêu cầu mới. API kiểm tra theo đơn, không nhận mã đối tượng do trình duyệt tự chọn.
- Danh sách quản trị hỗ trợ `GET /api/admin/support/tickets?source=rating`, lọc thêm trạng thái hoặc mức ưu tiên. Điểm, nhận xét, tổng hợp và yêu cầu được ghi trong cùng giao dịch.

## Kiểm chứng

Xem [quy tắc chấm điểm](../backend/tests/rental-rating.test.ts), [kiểm thử cơ sở dữ liệu](../backend/tests/integration/critical-flows.integration.test.ts), [luồng trình duyệt](../frontend/tests/portal-smoke.spec.ts) và [cập nhật theo sự kiện](../frontend/tests/phase3-realtime.spec.ts). Các bài kiểm thử trình duyệt có tiền tố `phase53` mô phỏng API. Kiểm thử tích hợp dùng MySQL với dữ liệu tạm và dọn sau khi chạy.
