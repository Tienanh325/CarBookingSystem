# 5.2 · Bằng chứng giao nhận và hồ sơ xe đối tác

## Kiểm tra giao nhận

1. Mở một đơn đã xác nhận bằng tài khoản chủ xe, tài xế được phân công hoặc nhân viên có quyền quản lý đơn. Nhập số công tơ mét, mức nhiên liệu hoặc pin, ghi chú và chọn từ 1 đến 12 ảnh JPEG hoặc PNG. Mỗi tệp tối đa 5 MB. Chờ thông báo đã tải ảnh.
2. Nếu khách đã kiểm tra xe và cung cấp mã bàn giao 4 số, nhập mã rồi xác nhận. Nếu chưa có mã, gửi biên bản và chờ khách mở chi tiết đơn, kiểm tra ảnh rồi nhập mã. Các số 0 ở đầu được giữ nguyên. Chỉ chuyển sang đang thuê sau khi xác nhận đúng mã. Biên bản đang chờ khách có ảnh hợp lệ không cho phép ghi đè. Biên bản cũ thiếu ảnh cần được lập lại.
3. Khi nhận lại xe, nhập số công tơ mét không nhỏ hơn lúc giao, mức nhiên liệu hoặc pin và tải ảnh mới. Khách xem ảnh và chi phí trước khi xác nhận trả hoặc mở tranh chấp. Mã 4 số áp dụng cho bước nhận xe. Xác nhận trả xe dùng tài khoản khách.
4. Thử sai mã, bỏ ảnh, dùng lại biên nhận tệp từ đơn khác hoặc bước giao xe khi trả xe. Xác nhận hai lần đồng thời chỉ được tạo một lần chuyển sang đang thuê.

## Kiểm tra hồ sơ

- Chủ xe vào **Đội xe của tôi → Hồ sơ xe**. Sau khi tạo xe thành công, màn hình này tự mở. Nộp ảnh xe công khai, giấy đăng ký, đăng kiểm và bảo hiểm. Chỉ giấy tờ được dùng PDF. Đăng kiểm và bảo hiểm phải có ngày hết hạn. Giao diện tính đến hết ngày theo giờ Việt Nam.
- Quản trị vào **Duyệt xe đối tác → Sửa & chi tiết xe**. Xem tệp, duyệt hoặc từ chối từng giấy tờ kèm lý do. Chủ xe sửa và nộp lại, quản trị chỉ xét bản mới nhất đang chờ. Sau khi các giấy tờ hợp lệ, duyệt xe để mở cho thuê. Lý do từ chối toàn bộ xe được lưu trong nhật ký và hiển thị ở hồ sơ chủ xe.
- Xe đối tác tạo qua quản trị cũng phải chờ duyệt. Xe cũ đã duyệt mà chưa có giấy tờ lưu bằng khóa kho tệp vẫn theo trạng thái cũ. Khi bắt đầu chuyển xe cũ sang quy trình này, chuẩn bị đủ ba loại giấy tờ vì xe có thể tạm ngừng nhận đơn trong lúc chờ duyệt. Giấy tờ đã duyệt còn hiệu lực có thể dùng trong lúc chờ duyệt bản gia hạn. Không tự động hủy đơn cũ.
- Chính sách hiện áp dụng cùng bộ ba giấy tờ cho mọi loại xe đối tác. Đây là quy tắc nghiệp vụ của phiên bản này.

## Tích hợp

Cập nhật frontend và backend cùng phiên bản. Dùng kho tệp tương thích S3 hiện có. Không thay đổi lược đồ cơ sở dữ liệu. Kho tệp phải nhận được yêu cầu từ backend và trình duyệt phải truy cập được địa chỉ đọc có chữ ký. Không dùng đường dẫn localhost của máy chủ khi thử trên điện thoại khác máy.

- Tải từng tệp dạng nhị phân với kiểu nội dung tương ứng. Ảnh giao nhận dùng `POST /api/{owners|drivers|admin}/rentals/{id}/photos/{CHECK_IN|CHECK_OUT}`. Hồ sơ dùng `POST /api/owners/me/vehicles/{id}/files/{IMAGE|VEHICLE_REGISTRATION|INSPECTION|INSURANCE}`.
- Gửi nguyên dữ liệu biên nhận trong mảng `photos` hoặc trường `upload`. Biên nhận có hiệu lực một giờ và gắn với tài khoản, đơn hoặc xe và loại tệp. Quá hạn phải tải lại. Liên kết xem riêng tư có hiệu lực 5 phút. Không lưu liên kết tạm vào chứng từ.
- Kiểm tra tệp hiện dựa vào dung lượng, kiểu và dấu hiệu định dạng. Cần người duyệt kiểm tra nội dung và biển số. Tệp tải thành công nhưng người dùng bỏ dở có thể còn trong kho. Trước khi dọn tệp cần đối chiếu khóa đã được ghi vào cơ sở dữ liệu và thời hạn biên nhận.

Các kiểm thử nằm trong [kiểm thử bằng chứng](../backend/tests/evidence.test.ts), [kiểm thử tích hợp](../backend/tests/integration/critical-flows.integration.test.ts) và [kịch bản trình duyệt](../frontend/tests/portal-smoke.spec.ts). Khi kiểm chứng kho tệp cục bộ, đặt TEST_LOCAL_INTEGRATIONS=1. Chế độ tích hợp thông thường mô phỏng thao tác ghi kho tệp.
