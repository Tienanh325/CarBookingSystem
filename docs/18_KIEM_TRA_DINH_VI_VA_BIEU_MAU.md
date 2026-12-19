# 5.1 · Định vị, bãi xe và biểu mẫu

## Khi cập nhật hệ thống

- Triển khai giao diện chủ xe và quản trị cùng phiên bản API. Khi tạo xe hoặc gửi lại địa chỉ bãi, gửi đủ `pickupAddress`, `pickupLat` và `pickupLng`. Nếu chỉ đổi tọa độ, gửi cả cặp. Khi chỉ sửa giá qua API, bỏ cả ba trường. Các trường bỏ qua khi cập nhật giữ nguyên giá trị.
- Kiểm tra lại bãi xe đã tạo bằng phiên bản cũ. Đặc biệt lưu ý xe ngoài TP. Hồ Chí Minh từng có tọa độ 10.7769, 106.7009. Đối chiếu địa chỉ tại bãi trước khi sửa. Không thể kết luận một xe sai vị trí chỉ từ việc trùng tọa độ.
- Nút lấy vị trí dùng vị trí thiết bị. Chỉ dùng khi đang ở bãi và có quyền truy cập vị trí trên trình duyệt. Khi làm việc từ xa, nhập vĩ độ và kinh độ đã kiểm tra. Đổi địa chỉ sẽ xóa tọa độ cũ trong biểu mẫu.
- Phí giao xe dựa trên khoảng cách đường thẳng nhân hệ số 1,2. Khi khách chỉ nhập địa chỉ, hệ thống dùng mốc khu vực đã nhận diện. Nếu không nhận diện được hoặc hai điểm trùng mốc ước tính, cần bổ sung tọa độ. Chưa có dữ liệu tuyến đường thực tế.

## Cách kiểm tra

| Vai trò | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| Tài xế | Từ chối quyền, sau đó cấp lại và cập nhật ngoài trời | Lần đầu không gửi tọa độ. Lần sau hiển thị vị trí và thời gian máy chủ ghi nhận. |
| Chủ xe | Đăng xe trùng biển số rồi sửa và gửi lại | Biểu mẫu giữ nguyên dữ liệu khi lỗi và chỉ đóng sau khi lưu thành công. |
| Quản trị viên | Sửa giá một xe số sàn, sau đó kiểm tra lại hồ sơ | Năm, hộp số, tọa độ và tùy chọn giao xe không đổi. |
| Khách thuê | Mở xe chưa có ảnh, chưa có đánh giá | Hiện trạng thái thiếu ảnh và đánh giá. Xe có nhận xét hiện tối đa 20 nhận xét mới nhất. |
| Khách thuê | Đổi mã ưu đãi khi đang chờ báo giá | Chỉ báo giá của lựa chọn hiện tại được dùng. Không thể đặt khi báo giá lỗi. |
| Khách thuê tài xế riêng | Xóa ngày hoặc bỏ trống điểm đón | Form vẫn mở, không điền sẵn xe cá nhân và không cho đặt khi thiếu báo giá. |

Các ca trình duyệt có tiền tố `phase51` trong [portal-smoke.spec.ts](../frontend/tests/portal-smoke.spec.ts) mô phỏng định vị và một số phản hồi máy chủ. Kiểm thử lưu bãi xe qua cơ sở dữ liệu nằm trong [critical-flows.integration.test.ts](../backend/tests/integration/critical-flows.integration.test.ts).
