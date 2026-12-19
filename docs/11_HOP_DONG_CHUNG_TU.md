# Hợp đồng và bộ chứng từ theo đơn · Phần 4.1 và 5.7

Cập nhật ngày 18/12/2026.

## Sử dụng

Mở **Chi tiết đơn → Hợp đồng và chứng từ** hoặc **Lịch sử đơn thuê → Hồ sơ [mã đơn]**. Khách thuê, chủ xe và tài xế thuộc đơn cùng quản trị viên có thể xem và tải tài liệu. Trên đơn mới, hệ thống tự lập hợp đồng khi xác nhận đặt xe. Nếu đơn cần chờ thanh toán hoặc chủ xe duyệt, hệ thống chờ hoàn tất các bước này. Với đơn cũ đủ điều kiện nhưng chưa có hợp đồng, khách thuê, chủ xe hoặc quản trị viên vẫn có thể chọn **Lập bản hợp đồng**.

Khách đọc bản lưu, đánh dấu **Tôi đã đọc bản hợp đồng được hiển thị ở trên**, rồi xác nhận. Hệ thống lưu người và thời điểm xác nhận. Thao tác này không thu tiền và không phải ký số.

Chọn **Tải bộ chứng từ (PDF)** để nhận một tệp A4 theo đơn. Các nút bên dưới cho phép tải riêng từng tài liệu đã có. Vẫn có thể chọn **Tải bản để in (HTML)** hoặc **Tải dữ liệu (JSON)**.

| Tệp | Thời điểm lập và dữ liệu |
| --- | --- |
| Hợp đồng | Khi xác nhận đơn. Lưu thông tin, giá, cọc, phạm vi áp dụng và mã kiểm tra nội dung. Bổ sung ngày khách xác nhận đọc trên bản PDF. |
| Biên bản giao xe | Khi lập biên bản giao. Cập nhật sau khi khách xác nhận. |
| Biên bản nhận lại xe | Khi lập biên bản trả. Nếu điều hành xử lý tranh chấp thì giữ nguyên thông tin khách đã xác nhận hay chưa. |
| Hóa đơn quyết toán nội bộ | Sau khi lưu quyết toán. Tổng gồm tiền thuê, phát sinh đã có thuế và khoản thu hộ. Thuế và tiền cọc được nêu riêng để đối chiếu. |
| Bộ chứng từ | Tổng hợp tài liệu hiện có, tình trạng đơn, phụ lục gia hạn đã duyệt, đổi xe, chặng, phát sinh, thanh toán và kết quả phạt nguội đã qua bước xác minh. |

Hai biên bản dùng xe của chặng đầu và cuối nếu đơn có đổi xe. Ảnh được liệt kê theo mã để mở trong chi tiết đơn có kiểm tra quyền. PDF không chứa đường dẫn tải ảnh riêng tư. Nội dung PDF chỉ phản ánh dữ liệu đã được ghi nhận. Hệ thống không tự xác nhận giao nhận thay khách, không thu tiền khi tải và không tự ký số hay phát hành hóa đơn điện tử qua nhà cung cấp.

## API

| Phương thức | Đường dẫn (sau `/api`) | Chức năng |
| --- | --- | --- |
| GET | `/rentals/:id/documents` | Đọc hồ sơ, không tự lập hợp đồng |
| POST | `/rentals/:id/contract` | Lập bản lưu. Gửi lặp trả cùng bản |
| POST | `/rentals/:id/contract/acknowledge` | Body `{contentHash, acknowledged: true}`. Chỉ khách của đơn |
| GET | `/rentals/:id/documents/export?format=pdf&type=bundle` | PDF toàn bộ hồ sơ. Đổi `type` sang `contract`, `handover`, `return` hoặc `invoice` để tải riêng. |
| GET | `/rentals/:id/documents/export?format=html` | File HTML có escape và chính sách không tải tài nguyên ngoài |
| GET | `/rentals/:id/documents/export?format=json` | File JSON của hồ sơ |

Mọi API kiểm tra phiên và quyền tham gia đơn, hoặc vai trò ADMIN giống API chi tiết đơn hiện có. Sai hash hoặc trạng thái không phù hợp trả 409. Thiếu xác nhận rõ ràng trả 422. Người ngoài đơn trả 403. API tải cũng kiểm tra quyền, không có URL tải công khai.

Khi không truyền tham số, máy chủ vẫn xuất HTML. Phản hồi đọc hồ sơ có trường `availablePdfs`. Yêu cầu tài liệu chưa phát sinh nhận mã 409. Loại tệp không hợp lệ hoặc yêu cầu tách riêng HTML và JSON nhận mã 422.

## Triển khai và tạo PDF tự động

Trên máy khác, chạy các lệnh sau trong thư mục `backend` trước khi khởi động lại ứng dụng.

```powershell
npm ci
npm run prisma:deploy
npm run prisma:generate
npm run build
```

Bản cập nhật `20261218020000_rental_pdfs` cho phép hợp đồng tự động có `issuedById` trống. Bảng `rental_pdfs` lưu một bản cho mỗi đơn và loại tệp. Hàng đợi được ghi trong cùng giao dịch với nghiệp vụ. Máy chủ kiểm tra mỗi 5 giây, nhận tối đa 8 việc mỗi lượt. Sau 60 giây, việc bị gián đoạn có thể được nhận lại. Kết quả cũ không được ghi đè phiên bản mới. Cơ chế này chạy trực tiếp với MySQL và không phụ thuộc Redis.

Lúc tải, máy chủ kiểm tra quyền, mã kiểm tra hợp đồng và đối chiếu dữ liệu mới nhất với bản PDF đã lưu. Nếu chưa tạo xong hoặc dữ liệu đã thay đổi, hệ thống tạo PDF ngay từ dữ liệu hiện tại. Với đơn cũ, hệ thống tạo tệp theo yêu cầu khi đã có dữ liệu nguồn. Tệp không có đường dẫn công khai. Nếu bộ hồ sơ vượt 150 trang, hãy tải riêng từng chứng từ.

## Dữ liệu và tính nhất quán

`RentalContract` có khóa duy nhất `rentalId`, phiên bản mẫu, JSON nội dung, SHA-256, người/thời điểm lập và người/thời điểm xác nhận. Khóa hàng đơn thuê trong giao dịch để tuần tự hóa lập/xác nhận đồng thời. Hash dùng thứ tự khóa JSON chuẩn hóa nên không phụ thuộc việc MySQL sắp lại khóa JSON.

Bản hợp đồng lưu thông tin **tại thời điểm lập**, kể cả khi lập cho đơn cũ đã hoàn tất. Không giả định được ký từ thời điểm đặt xe. Các khoản cọc được tách riêng khỏi tổng tiền thuê. Đơn giá lấy từ snapshot lúc đặt. Thiếu dữ liệu ghi rõ chưa lưu, không dùng giá hiện tại để điền lại.

Hợp đồng đã lưu không đổi khi địa chỉ, giá, gia hạn hoặc hồ sơ người dùng thay đổi. Các chứng từ còn lại được tổng hợp từ dữ liệu hiện tại trong cùng giao dịch đọc Repeatable Read. Mỗi PDF ghi thời điểm tạo tệp. Chỉ gia hạn APPROVED được xem là phụ lục. Trạng thái đơn hiện tại luôn hiển thị, kể cả sau khi hủy. Không sửa tài chính hoặc khóa lịch khi xem/xuất hồ sơ.

Frontend tải hồ sơ khi người dùng mở mục chứng từ. Sự kiện `rental.documents.updated` chỉ làm mới hồ sơ đúng đơn. Các sự kiện gia hạn, bàn giao, thanh toán tiếp tục cập nhật phần chứng từ tương ứng.

## Kiểm thử phần 5.7

Bộ kiểm thử ngày 18/12/2026 đạt 164 kiểm thử đơn vị và 65 kiểm thử tích hợp backend. Cả 28 lượt kiểm thử trình duyệt được chọn đều đạt trên Chromium với cấu hình máy tính và di động, gồm kiểm thử tải PDF và hồi quy tranh chấp, đổi xe, phạt nguội. TypeScript, kiểm tra quy tắc mã nguồn và biên dịch cả hai ứng dụng đều đạt.

- `backend/tests/rental-documents.test.ts` kiểm tra mã băm, định dạng mặc định, lựa chọn loại chứng từ, dữ liệu HTML và xác nhận đã đọc.
- `frontend/tests/phase3-realtime.spec.ts` kiểm tra sự kiện chỉ làm mới bộ chứng từ của đơn liên quan.

- `backend/tests/rental-pdf.test.ts` dùng trình đọc PDF độc lập để kiểm tra dấu tiếng Việt, giờ, ngắt trang, tiêu đề, số tiền và phân tách nội dung.
- `backend/tests/integration/critical-flows.integration.test.ts` kiểm tra nghiệp vụ chờ duyệt, sau thanh toán, giao nhận và quyết toán. Hai tác vụ cùng chạy vẫn cho đúng năm tệp. Kiểm tra thêm quyền tải, thay đổi dữ liệu nguồn và hợp đồng sai mã kiểm tra.
- `npm run test:e2e -- --grep phase57` trong frontend kiểm tra tạo đơn, tải PDF thật trên trình duyệt và thử lại sau lỗi bằng phản hồi mô phỏng trong lịch sử đơn.

## Phạm vi tiếp theo

Chưa tích hợp chữ ký số, phát hành hóa đơn điện tử hoặc quy trình hủy/thay thế hợp đồng bằng bản mới. Mẫu hiện tại ghi nhận dữ liệu nghiệp vụ. Không tự thêm danh tính pháp nhân, mã số thuế hoặc điều khoản pháp lý chưa được cấu hình.
