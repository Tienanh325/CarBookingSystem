# Hợp đồng và bộ chứng từ theo đơn — phần 4.1

Cập nhật: 16/12/2026.

## Sử dụng

Mở một đơn ở màn hình chuyến đi/chi tiết đơn hoặc chọn **Hồ sơ [mã đơn]** trong lịch sử. Bấm **Hợp đồng và chứng từ** để tải dữ liệu. Đơn đã xác nhận và chưa hủy cho phép khách, chủ xe hoặc quản trị viên **Lập bản hợp đồng**. Tài xế được phân công có quyền xem/tải.

Khách đọc bản lưu, đánh dấu **Tôi đã đọc bản hợp đồng được hiển thị ở trên**, rồi xác nhận. Hệ thống lưu người và thời điểm xác nhận; thao tác này không thu tiền và không phải ký số.

**Tải hồ sơ để in** xuất HTML độc lập; mở trong trình duyệt và dùng In → Lưu thành PDF. **Tải dữ liệu chứng từ** xuất JSON. Chứng từ thanh toán phân biệt số tiền yêu cầu, đã thu và đã hoàn theo dữ liệu lưu. Bảng quyết toán là chứng từ nội bộ, chưa phải hóa đơn điện tử từ nhà cung cấp.

## API

| Phương thức | Đường dẫn (sau `/api`) | Chức năng |
| --- | --- | --- |
| GET | `/rentals/:id/documents` | Đọc hồ sơ, không tự lập hợp đồng |
| POST | `/rentals/:id/contract` | Lập bản lưu; gửi lặp trả cùng bản |
| POST | `/rentals/:id/contract/acknowledge` | Body `{contentHash, acknowledged: true}`; chỉ khách của đơn |
| GET | `/rentals/:id/documents/export?format=html` | File HTML có escape và chính sách không tải tài nguyên ngoài |
| GET | `/rentals/:id/documents/export?format=json` | File JSON của hồ sơ |

Mọi API kiểm tra phiên và quyền tham gia đơn, hoặc vai trò ADMIN giống API chi tiết đơn hiện có. Sai hash hoặc trạng thái không phù hợp trả 409; thiếu xác nhận rõ ràng trả 422; người ngoài đơn trả 403. API tải cũng kiểm tra quyền, không có URL tải công khai.

## Dữ liệu và tính nhất quán

`RentalContract` có khóa duy nhất `rentalId`, phiên bản mẫu, JSON nội dung, SHA-256, người/thời điểm lập và người/thời điểm xác nhận. Khóa hàng đơn thuê trong giao dịch để tuần tự hóa lập/xác nhận đồng thời. Hash dùng thứ tự khóa JSON chuẩn hóa nên không phụ thuộc việc MySQL sắp lại khóa JSON.

Bản hợp đồng lưu thông tin **tại thời điểm lập**, kể cả khi lập cho đơn cũ đã hoàn tất; không giả định được ký từ thời điểm đặt xe. Các khoản cọc được tách riêng khỏi tổng tiền thuê. Đơn giá lấy từ snapshot lúc đặt; thiếu dữ liệu ghi rõ chưa lưu, không dùng giá hiện tại để điền lại.

Hợp đồng đã lưu không đổi khi địa chỉ, giá, gia hạn hoặc hồ sơ người dùng thay đổi. Các chứng từ còn lại được tổng hợp từ dữ liệu hiện tại trong cùng giao dịch đọc Repeatable Read; mỗi file xuất có thời điểm xuất. Chỉ gia hạn APPROVED được xem là phụ lục. Trạng thái đơn hiện tại luôn hiển thị, kể cả sau khi hủy. Không sửa tài chính hoặc khóa lịch khi xem/xuất hồ sơ.

Frontend tải hồ sơ khi người dùng mở mục chứng từ. Sự kiện `rental.documents.updated` chỉ làm mới hồ sơ đúng đơn; các sự kiện gia hạn, bàn giao, thanh toán tiếp tục cập nhật phần chứng từ tương ứng.

## Triển khai

Trong `backend/`, áp dụng migration `20261215000000_rental_contracts` bằng `npm run prisma:deploy`, sau đó `npm run prisma:generate`. Migration bổ sung bảng mới, không sửa số tiền hoặc trạng thái của đơn cũ. Lần kiểm chứng này chỉ nâng cấp database test riêng.

## Kiểm thử

Kết quả đã kiểm chứng: 85 unit backend, 28 integration trên MySQL riêng, 6 kiểm thử logic realtime và 5 E2E desktop Chromium đều đạt. TypeScript, lint và build của backend/frontend đạt. Chưa chạy E2E mobile cho phần 4.1.

- `backend/tests/rental-documents.test.ts`: hash không phụ thuộc thứ tự khóa, thay đổi nội dung làm đổi hash, escape HTML và yêu cầu xác nhận đúng schema.
- `backend/tests/integration/critical-flows.integration.test.ts`: lập/xác nhận đồng thời chỉ một bản; hợp đồng không đổi sau khi đơn đổi; không thay đổi số dư hoặc tạo payment; người ngoài không được đọc/tải; tài xế không được lập; chỉ khách được xác nhận; đơn chờ/hủy bị chặn; hồ sơ lấy đúng biên bản, gia hạn đã duyệt, thanh toán và quyết toán.
- `frontend/tests/portal-smoke.spec.ts`, tên bắt đầu `phase4`: tạo đơn DRIVER_ONLY bằng API thật, lập hợp đồng bằng giao diện, bắt buộc đánh dấu đã đọc, xác nhận, tải và kiểm tra nội dung HTML, tải lại trang để kiểm tra xác nhận đã lưu.
- `frontend/tests/phase3-realtime.spec.ts`, ca `phase4 document events`: chỉ làm mới hồ sơ đúng đơn khi lập/xác nhận hợp đồng; vẫn nhận cập nhật bàn giao, quyết toán và thanh toán.

Chạy unit bằng `npm test` trong backend; integration theo `backend/tests/integration/README.md`. Chạy E2E bằng `npx playwright test --grep phase4 --project desktop-chromium` trong frontend với backend dùng database test đã migrate/seed.

## Phạm vi tiếp theo

Chưa tích hợp chữ ký số, phát hành hóa đơn điện tử hoặc quy trình hủy/thay thế hợp đồng bằng bản mới. Mẫu hiện tại ghi nhận dữ liệu nghiệp vụ; không tự thêm danh tính pháp nhân, mã số thuế hoặc điều khoản pháp lý chưa được cấu hình. Bước tiếp theo của phần 4 là lịch vận hành xe, tài xế và bảo dưỡng tập trung.
