# Tiến độ khắc phục sau rà soát

Cập nhật: 14/12/2026.

## Phần 1 — Lỗi ưu tiên cao

- [x] Gia hạn: khóa đơn trước khi đọc giờ trả hiện tại; chỉ một yêu cầu chờ xử lý cho mỗi đơn.
- [x] Duyệt gia hạn: chỉ một lần chuyển từ PENDING; kiểm tra lại trạng thái đơn, giờ trả cũ, lịch xe, tài xế và KYC.
- [x] Gia hạn tự động và chủ xe duyệt dùng chung giao dịch cập nhật lịch, cộng phí, giữ tiền ví và ghi nhật ký. Thiếu tiền hoặc xung đột sẽ hoàn tác toàn bộ.
- [x] Khóa lịch bảo dưỡng dùng chung khóa xe với đặt xe và gia hạn; kiểm tra cả thời gian chuẩn bị xe.
- [x] Khóa khuyến mãi trước khi kiểm tra giới hạn tổng lượt và lượt theo khách.
- [x] Kiểm tra lại KYC khi lập biên bản nhận xe và khi khách xác nhận nhận xe.
- [x] Bổ sung 13 bài integration, nâng tổng lên 20; đưa integration test vào CI.

Hành vi gửi lặp: yêu cầu gia hạn giống nhau đang PENDING trả lại cùng bản ghi. Duyệt lại yêu cầu đã xử lý bị từ chối. Gia hạn tự động gửi lại cùng giờ trả bị từ chối vì giờ trả mới không còn sau giờ trả hiện tại; không cộng phí hoặc giữ ví lần nữa.

Các yêu cầu gia hạn cũ có `previousReturnAt` không còn khớp đơn sẽ bị từ chối khi duyệt; chủ xe có thể từ chối yêu cầu cũ trước khi khách gửi yêu cầu mới.

Kiểm thử dùng MySQL riêng đã migrate và seed; không nâng cấp schema database phát triển hiện có. Hướng dẫn chạy: [backend/tests/integration/README.md](../backend/tests/integration/README.md).

## Phần 2 — Tính nhất quán và bảo mật

- [ ] Chốt chính sách giá gia hạn và lưu snapshot nhất quán.
- [ ] Thu hồi phiên cũ khi đổi mật khẩu; thay refresh token và phát hiện tái sử dụng.
- [ ] Sửa so khớp địa danh và thay khoảng cách giả lập bằng cách tính có căn cứ.

## Phần 3 — Hiệu năng và khả năng bảo trì

- [ ] Tách cập nhật GPS khỏi tải lại toàn bộ dữ liệu realtime.
- [ ] Phân trang lịch sử đơn và giao dịch.
- [ ] Tách các màn hình frontend lớn theo chức năng.

## Phần 4 — Phát triển nghiệp vụ

- [ ] Hợp đồng và bộ chứng từ theo đơn.
- [ ] Lịch vận hành xe, tài xế và bảo dưỡng tập trung.
- [ ] Xử lý không đến nhận xe, đổi xe và quá hạn phản hồi.
- [ ] Báo cáo hiệu quả từng xe và kiểm chứng các tích hợp thực tế.
