# Tiến độ khắc phục sau rà soát

Cập nhật: 15/12/2026.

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

- [x] Chốt chính sách giá gia hạn và lưu snapshot nhất quán; thêm báo giá trước khi gửi yêu cầu.
- [x] Thu hồi toàn bộ phiên khi đổi mật khẩu, vô hiệu mã đặt lại mật khẩu cũ và ngắt socket; chặn đăng nhập bằng mật khẩu cũ đang xử lý đồng thời.
- [x] Sửa so khớp địa danh và thay khoảng cách giả lập bằng cách tính từ tọa độ; cố định điểm xuất phát là bãi xe.
- [ ] Mở rộng tiếp theo: thay refresh token mỗi lần sử dụng và phát hiện tái sử dụng. Việc thu hồi refresh token khi đổi mật khẩu đã hoàn thành.

### Chính sách đã triển khai

- Gia hạn là một kỳ bổ sung, làm tròn lên theo giờ, tối thiểu một giờ và áp dụng giới hạn giá ngày của bảng giá ban đầu. Dùng đơn giá xe/tài xế, thuế và quy tắc phụ phí đã lưu lúc đặt; không thu lại phí giao xe, bảo hiểm, phí dịch vụ đặt xe hoặc áp lại khuyến mãi. Mỗi lần gia hạn lưu công thức, khoảng thời gian, thuế và phụ phí trong `RentalExtension.pricingSnapshot`.
- Đơn cũ có đơn giá/thuế hợp lệ nhưng chưa lưu quy tắc phụ phí được gia hạn không cộng phụ phí mới. Đơn thiếu đơn giá hoặc thuế hợp lệ phải liên hệ hỗ trợ, không tự thay bằng giá hiện tại. Yêu cầu đã chờ duyệt vẫn giữ số tiền đã báo.
- Khoảng cách giao xe dùng Haversine × 1,2, làm tròn 0,01 km và hiển thị là **ước tính**, chưa phải quãng đường đo từ dịch vụ định tuyến. Địa danh chỉ giúp xác định vị trí gần đúng; địa chỉ không nhận diện được hoặc hai địa chỉ cùng quy về một điểm phải nhập tọa độ. Không sinh khoảng cách từ chuỗi địa chỉ.
- Đổi mật khẩu đăng xuất cả phiên hiện tại và mọi thiết bị khác; người dùng đăng nhập lại bằng mật khẩu mới.

### Cập nhật database

Migration mới: `20261214000000_extension_pricing_snapshot` bổ sung cột JSON nullable, giữ nguyên dữ liệu cũ. Khi cập nhật database triển khai, chạy `npm run prisma:deploy` và `npm run prisma:generate` trong `backend/`. Bản kiểm chứng sử dụng database test riêng.

Kiểm chứng ngày 15/12/2026: 75 unit test, 23 integration test trên MySQL riêng và 1 E2E Chromium cho đổi mật khẩu đều đạt. TypeScript, lint và build của backend/frontend đạt; frontend vẫn có cảnh báo bundle lớn thuộc phần 3. Kiểm thử E2E đã phát hiện và xác nhận sửa lỗi điều hướng khi socket bị thu hồi trước phản hồi đổi mật khẩu.

## Phần 3 — Hiệu năng và khả năng bảo trì

- [ ] Tách cập nhật GPS khỏi tải lại toàn bộ dữ liệu realtime.
- [ ] Phân trang lịch sử đơn và giao dịch.
- [ ] Tách các màn hình frontend lớn theo chức năng.

## Phần 4 — Phát triển nghiệp vụ

- [ ] Hợp đồng và bộ chứng từ theo đơn.
- [ ] Lịch vận hành xe, tài xế và bảo dưỡng tập trung.
- [ ] Xử lý không đến nhận xe, đổi xe và quá hạn phản hồi.
- [ ] Báo cáo hiệu quả từng xe và kiểm chứng các tích hợp thực tế.
