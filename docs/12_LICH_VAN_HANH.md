# Lịch vận hành tập trung — phần 4.2

Cập nhật: 16/12/2026.

## Sử dụng

Vào cổng quản trị → **Lịch vận hành tập trung** trong nhóm Vận hành. Chọn ngày bắt đầu và khoảng xem 1, 7 hoặc 31 ngày. Giờ hiển thị và giờ nhập là giờ Việt Nam (UTC+7). Có thể tìm/lọc theo xe và tài xế; danh mục tài nguyên có phân trang 50 mục.

Lịch gồm đơn thuê và lịch chặn xe (bảo dưỡng, sửa chữa, chủ xe sử dụng hoặc khác). Khi lọc tài xế, hệ thống kèm lịch chặn của các xe phục vụ những đơn của tài xế trong khoảng đó. Các xung đột được tổng hợp phía trên lịch. Bật tùy chọn hiện đơn không còn giữ lịch để xem cả đơn hoàn tất, hủy hoặc hết thời gian giữ chỗ; chúng không tạo cảnh báo xung đột.

Chọn một đơn trên lịch để kiểm tra và phân công tài xế, hoặc xem bộ chứng từ. Chọn một lịch chặn để sửa thời gian, loại lịch và ghi chú, hoặc xác nhận xóa. Lịch chặn không đổi xe khi chỉnh sửa; xóa và tạo lịch mới nếu cần chuyển xe. Thao tác xóa có lưu nhật ký; không tự đổi trạng thái xe sang bảo dưỡng vĩnh viễn.

## Quy tắc xung đột

- Dùng khoảng thời gian nửa mở: kết thúc đúng lúc lịch tiếp theo bắt đầu không trùng nếu không có thời gian chuẩn bị.
- Hai đơn dùng cùng xe phải cách nhau ít nhất `bufferMinutes` của xe. Không nhân đôi khoảng chuẩn bị. Giá trị được đọc lại sau khi khóa xe khi lưu.
- Giữa bảo dưỡng và đơn thuê cũng phải đủ khoảng chuẩn bị, ở cả trước và sau đơn. Hai lịch chặn có thể tiếp giáp trực tiếp, nhưng không được chồng lên nhau.
- Một tài xế không được phục vụ các đơn chồng thời gian, kể cả hai xe khác nhau hoặc đơn DRIVER_ONLY. Hai ca tiếp giáp được phép; chưa có cấu hình thời gian di chuyển/nghỉ riêng cho tài xế.
- Đơn PENDING_PAYMENT giữ lịch khi chưa hết hạn hoặc chưa có `paymentExpiresAt`; đơn hết thời gian giữ chỗ không gây xung đột. Các trạng thái giữ lịch khác dùng chung quy tắc hiện có của đặt xe/gia hạn.
- Kiểm tra trước chỉ là ảnh chụp lịch, không giữ chỗ. Backend kiểm tra lại trong giao dịch khi ghi dữ liệu. Không có tùy chọn bỏ qua xung đột khi lưu.

Đây là lịch theo giờ nhận/trả đã lưu trong đơn. Chưa tự dự báo thời điểm trả thực tế của chuyến quá hạn; quy trình không đến nhận xe/quá hạn thuộc phần 4.3. Chưa bổ sung lịch nghỉ cá nhân của tài xế hoặc kéo-thả để sửa giờ đơn thuê.

## Tính nhất quán

Tạo/sửa/xóa lịch chặn khóa hàng xe. Luồng chủ xe và quản trị dùng cùng service với kiểm tra đơn thuê và các lịch chặn khác. Tạo/sửa ghi audit cùng giao dịch; thao tác thất bại không để lại thay đổi lịch. Khóa xe thống nhất với đặt xe và duyệt gia hạn.

Gán tài xế khóa hàng đơn trước, đọc lại trạng thái/giờ thuê sau khi chờ khóa, sau đó khóa tài xế và kiểm tra các đơn khác. Dùng Read Committed để không đọc lịch cũ sau khi chờ thao tác đồng thời.

API lịch và kiểm tra trước đọc trong giao dịch Repeatable Read. Tối đa 1000 đơn và 1000 lịch chặn trong mỗi lần truy vấn; vượt giới hạn trả lỗi yêu cầu lọc/rút ngắn ngày, không cắt dữ liệu âm thầm. Kết quả xung đột hiển thị tối đa 200 cặp, trả tổng số và cờ `truncated` khi còn nhiều cặp hơn. Có xét các sự kiện nằm sát ngoài khoảng xem trong thời gian chuẩn bị xe.

Sau thay đổi bảo dưỡng, quản trị nhận `data.changed`; chủ xe nhận `schedule.updated` để tải lại lịch xe. Điều phối/gia hạn tiếp tục dùng sự kiện đơn thuê hiện có.

## API và quyền

| API (sau `/api/admin`) | Quyền |
| --- | --- |
| GET `/operations/calendar?startAt=...&endAt=...` | `rentals.view` |
| GET `/operations/resources?kind=vehicle\|driver&search=...&page=1` | `rentals.view` |
| POST `/operations/check` | `rentals.view` |
| POST `/operations/maintenance` | `vehicles.review` |
| PATCH `/operations/maintenance/:id` | `vehicles.review` |
| DELETE `/operations/maintenance/:id` | `vehicles.review` |
| POST `/rentals/:id/assign-driver` (API hiện có) | `rentals.manage` |

Các thời gian của API mới phải là ISO có múi giờ, ví dụ `2026-12-16T08:00:00+07:00`. Kiểm tra trước nhận `kind: RENTAL|BLOCK`, thời gian, `vehicleId`/`driverId`; khi sửa có thể loại trừ chính đơn hoặc lịch chặn đó. Kiểm tra bảo dưỡng không được loại trừ đơn thuê; kiểm tra đơn thuê không được bỏ qua lịch chặn. Kiểm tra lịch không thay thế các điều kiện trạng thái xe, xác minh tài xế và KYC trong các luồng ghi dữ liệu.

Phần 4.2 dùng các bảng hiện có, không thêm migration. Nếu chưa áp dụng migration của phần 4.1, cần hoàn tất trước khi dùng hồ sơ hợp đồng.

## Kiểm thử

- Unit `backend/tests/schedule.test.ts`: mốc giờ tiếp giáp, thời gian chuẩn bị một lần, tài xế trên xe khác/DRIVER_ONLY, bảo dưỡng trước/sau chuyến, sự kiện không giữ lịch, giới hạn kết quả và xác thực ngày/múi giờ.
- Integration trong `critical-flows.integration.test.ts`: chủ xe và quản trị tạo lịch cùng lúc; sửa lịch xung đột phải hoàn tác; xóa giải phóng lịch và lưu audit; lịch tổng hợp/phân quyền/hết hạn giữ chỗ; đặt xe tranh chấp với bảo dưỡng; gán đồng thời một tài xế cho hai đơn; đọc lại giờ thuê sau khi chờ khóa.
- Các kiểm thử gia hạn/thu tiền cũ được chạy lại vì dùng chung kiểm tra lịch.
- E2E `portal-smoke.spec.ts`, tên bắt đầu `phase4.2`: quản trị thêm/kiểm tra/sửa/xóa bảo dưỡng trên giao diện, điều phối và từ chối tài xế trùng giờ trên hai đơn DRIVER_ONLY.

Chạy unit bằng `npm test` trong backend; integration theo README của bộ kiểm thử. Trong frontend: `npx playwright test --grep "phase4.2" --project desktop-chromium`, dùng backend/database test riêng đã migrate và seed.

Kết quả ngày 16/12/2026: 96 unit backend, 33 integration trên MySQL riêng, 6 kiểm thử logic realtime và 7 E2E desktop Chromium đều đạt; TypeScript, lint và build của backend/frontend đạt. Phần 4.2 bổ sung 11 unit, 5 integration và 2 E2E. Chưa chạy kiểm thử giao diện mobile.
