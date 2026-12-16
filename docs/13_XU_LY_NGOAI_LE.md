# Xử lý ngoại lệ đơn thuê — phần 4.3

Cập nhật: 16/12/2026.

## Phạm vi và chính sách phiên bản 1

Phần này gồm ba luồng: xác minh khách không đến nhận xe, đề nghị đổi xe trước bàn giao và chuyển việc quá hạn phản hồi vào hàng chờ điều hành. Mặc định nằm trong `backend/src/modules/rentals/rental-operations.policy.ts`.

### 4.3.1 — Không đến nhận xe

- Sau giờ nhận ít nhất 60 phút, đơn CONFIRMED/DRIVER_ASSIGNED/READY_FOR_HANDOVER chưa bắt đầu được đưa vào hàng chờ xác minh. Worker không tự hủy.
- Quản trị có `rentals.manage` phải xác nhận đã liên hệ, nhập lý do tối thiểu 10 ký tự rồi chọn **Xác nhận không đến và hủy đơn**. Không áp dụng cho đơn đã bắt đầu, đã xác nhận biên bản giao xe hoặc đã kết thúc.
- Chính sách ban đầu không thu phí phạt. Đơn chuyển CANCELLED_BY_SYSTEM, lưu lý do và audit; giải phóng lịch/khuyến mãi. Tiền ví đang giữ được giải phóng; khoản đã thanh toán đi qua quy trình yêu cầu hoàn tiền hiện có, không giả định tiền đã được chuyển ra ngân hàng.
- Các đề nghị còn chờ của đơn bị hết hiệu lực. Gửi lặp trả lại cùng kết quả; không giải phóng ví hoặc tạo yêu cầu hoàn tiền lần thứ hai.
- Không tự chuyển tài xế sang online khi hủy, vì tài xế có thể đang phục vụ chuyến khác.

### 4.3.2 — Đổi xe

- Quản trị mở đơn trên lịch, chọn xe thay thế và gửi đề nghị. Khách vào **Chuyến đi của tôi → Xử lý ngoại lệ đơn thuê** để đồng ý hoặc từ chối.
- Áp dụng trước giờ nhận, chưa bắt đầu và chưa có biên bản CHECK_IN. Chưa hỗ trợ đổi xe giữa chuyến hoặc đổi sau khi đã lập biên bản của xe cũ.
- Xe thay thế phải được duyệt và đang hoạt động, cùng chủ sở hữu, cùng loại xe, đủ số chỗ, hỗ trợ hình thức thuê/giao xe. Kiểm tra lại KYC nếu thuê tự lái.
- Giữ nguyên thời gian, giá đã chốt, tiền giữ, thuế/chiết khấu, đơn vị hưởng tiền và địa điểm giao nhận trong đơn. Không tạo khoản thanh toán mới, không tự báo lại giá theo xe thay thế.
- Đề nghị có hạn tối đa 60 phút và không muộn hơn giờ nhận. Chưa giữ chỗ xe thay thế khi đề nghị; khi khách đồng ý, kiểm tra lại lịch xe và bảo dưỡng dưới khóa xe. Có xung đột thì giữ nguyên xe cũ và đề nghị còn chờ để có thể xử lý lại trước hạn.
- Khách từ chối hoặc hết hạn: giữ xe cũ. Đề nghị mới được phép sau khi đề nghị trước hết hiệu lực. Mỗi đơn chỉ có một đề nghị còn chờ hợp lệ.
- Hợp đồng gốc không bị sửa/hash không đổi. Bộ chứng từ bổ sung phụ lục đề nghị đổi xe, xe cũ/mới, trạng thái và thời điểm xử lý. Chỉ bản APPROVED có hiệu lực. Đây vẫn là xác nhận trong ứng dụng, không phải chữ ký số.

### 4.3.3 — Quá hạn phản hồi

| Việc đang chờ | Hạn mặc định | Xử lý khi quá hạn |
| --- | --- | --- |
| Chủ xe xác nhận đơn | 2 giờ kể từ vào PENDING_CONFIRMATION, không muộn hơn giờ nhận | Tạo việc liên hệ trong hàng chờ |
| Khách xác nhận bàn giao | 2 giờ kể từ vào READY_FOR_HANDOVER | Tạo việc liên hệ |
| Khách xác nhận trả xe | 24 giờ kể từ vào RETURN_INSPECTION | Tạo việc liên hệ, không tự duyệt chi phí/quyết toán |
| Chủ xe phản hồi gia hạn | 60 phút kể từ yêu cầu, không muộn hơn giờ trả cũ | Tạo việc liên hệ, không tự gia hạn/thu tiền |
| Khách phản hồi đổi xe | 60 phút, không muộn hơn giờ nhận | Đề nghị hết hiệu lực, giữ xe cũ |

Worker chạy mỗi phút cùng lịch tác vụ hiện có. Mốc trạng thái lấy từ nhật ký chuyển trạng thái, không lấy `updatedAt` vì điều phối và các thao tác khác có thể cập nhật trường này. Nếu dữ liệu cũ không có nhật ký, dùng `createdAt` làm mốc dự phòng; cần đối chiếu thủ công các cảnh báo dữ liệu cũ.

Mỗi trạng thái chờ/yêu cầu gia hạn chỉ tạo một việc nhờ khóa đơn và khóa duy nhất `dedupeKey`. Quản trị nhập kết quả liên hệ rồi chọn **Ghi nhận đã xử lý phản hồi**; thao tác này chỉ đóng việc liên hệ, không phê duyệt gia hạn hoặc quyết toán thay khách. Các nghiệp vụ đó vẫn dùng luồng hiện có. Worker tự đóng cảnh báo khi điều kiện chờ không còn hiệu lực. Cảnh báo đã đóng không được tạo lại cho cùng lần chờ.

Hàng chờ nằm ở đầu **Lịch vận hành tập trung**, có phân trang 20 mục. Chọn một mục để mở thao tác theo đơn. Các thay đổi phát realtime đến người liên quan và quản trị; đề nghị đổi xe/hủy do không đến có thông báo lưu trong ứng dụng.

## Nhất quán và phân quyền

- Khóa đơn trước khi đọc trạng thái trong xử lý ngoại lệ, bàn giao, xác nhận trả xe, tranh chấp và hủy. Chặn hủy/bàn giao đồng thời, gửi lặp và đọc lịch cũ.
- Đổi xe khóa cả xe cũ và mới theo thứ tự ID; kiểm tra xung đột dùng chung engine với đặt xe/gia hạn/bảo dưỡng. Khách phải là khách thuê của đơn; tài khoản khác không được đồng ý thay.
- Kiểm tra thời hạn thanh toán/giờ trả ngay trong điều kiện UPDATE của worker, tránh dùng danh sách quét cũ sau khi có gia hạn/thay đổi hạn.
- Ghi nhật ký/audit và thay đổi tiền cùng giao dịch; thất bại hoàn tác toàn bộ. Chỉ gửi sự kiện sau khi giao dịch hoàn tất.

## API

| API | Quyền / nội dung |
| --- | --- |
| GET `/api/rentals/:id/operations` | Người được xem đơn; lịch sử xử lý và chính sách |
| POST `/api/rentals/:id/operations/:operationId/respond` | Khách thuê; `{accept: boolean}` |
| GET `/api/admin/operations/queue?page=1` | `rentals.view`; hàng chờ 20 mục/trang |
| POST `/api/admin/rentals/:id/no-show` | `rentals.manage`; `{reason, contactConfirmed: true}` |
| POST `/api/admin/rentals/:id/replacement` | `rentals.manage`; `{vehicleId, reason}` |
| POST `/api/admin/rentals/:id/operations/:operationId/resolve` | `rentals.manage`; `{reason}` |

Các API được bổ sung vào OpenAPI. Đề nghị đã quyết định mà gửi quyết định trái ngược, quá hạn, hoặc gặp lịch xung đột trả 409.

## Database và triển khai

Migration `20261216000000_rental_operations` thêm bảng `rental_operations`, quan hệ theo đơn, lịch sử quyết định và khóa chống tạo việc trùng. Không sửa số liệu tiền hay trạng thái đơn cũ. Đã áp dụng trên MySQL kiểm thử riêng.

Trước khi chạy phiên bản mới trên database phát triển/triển khai, chạy `npm run prisma:deploy` và `npm run prisma:generate` trong `backend/`, sau đó khởi động lại backend/worker. Migration hợp đồng của phần 4.1 cũng cần được áp dụng.

## Kiểm thử

- Unit: biên 60 phút, trạng thái không hợp lệ, mốc phản hồi từng loại, xác thực xác minh liên hệ và quyết định rõ ràng; worker không dùng mốc cũ để đánh dấu hết hạn.
- Integration MySQL: hủy đồng thời/giải phóng ví một lần; hoàn khoản đã trả một lần; hủy tranh chấp với bàn giao; đồng ý đổi xe gửi lặp; cách ly khách; giữ nguyên hợp đồng/giá; bảo dưỡng xuất hiện sau đề nghị; hai đơn cùng chọn một xe; từ chối/hết hạn/không tương thích/đã có biên bản; quá hạn chủ xe, bàn giao, trả xe và gia hạn; đóng cảnh báo sau phản hồi, không tự thu tiền.
- Frontend: kiểm tra realtime theo đúng đơn; E2E quản trị đề nghị đổi xe, khách đồng ý bằng phiên đăng nhập riêng và chặn xác minh không đến trước giờ nhận.

Chạy `npm test` và `npm run test:integration` trong backend theo cấu hình MySQL test riêng. Trong frontend, đặt `DATABASE_URL` tới database kiểm thử đã migrate và seed trước khi chạy `npx playwright test --grep "phase4.3" --project desktop-chromium`. Nếu đang mở máy chủ phát triển, đặt `PLAYWRIGHT_API_PORT=4100` và `PLAYWRIGHT_WEB_PORT=5174` để chạy riêng. Playwright sẽ báo lỗi nếu cổng đã có máy chủ khác chạy.

Chưa triển khai đổi xe khác chủ, điều chỉnh giá khi đổi xe, đổi giữa chuyến, phí phạt không đến hoặc tự quyết toán do khách im lặng. Các chính sách này cần quy trình riêng và kiểm thử tài chính tương ứng.
