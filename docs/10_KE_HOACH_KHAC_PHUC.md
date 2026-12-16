# Tiến độ khắc phục sau rà soát

Cập nhật: 16/12/2026.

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

- [x] Tách cập nhật GPS khỏi tải lại toàn bộ dữ liệu realtime.
- [x] Phân trang lịch sử đơn và giao dịch.
- [x] Tách các màn hình frontend lớn theo chức năng.

### Thay đổi phần 3

- Realtime đăng ký theo tài nguyên: GPS cập nhật trực tiếp vị trí của chuyến đang mở, bỏ qua tọa độ cũ; chat, thông báo, ví và đơn chỉ cập nhật các tài nguyên liên quan. Gom sự kiện trong 250 ms; hủy request cũ và timer khi đổi trang hoặc rời màn hình. Chi tiết chuyến và chat dùng chung đăng ký room, tự đăng ký lại sau reconnect.
- Khi mất socket, kiểm tra lại mỗi 60 giây; khi đang kết nối, đối chiếu bổ sung mỗi 5 phút để bao phủ thay đổi quản trị chưa phát sự kiện riêng. Không còn tải lại toàn bộ mỗi 30 giây. Sự kiện quản trị `data.changed` vẫn cập nhật các tài nguyên `/admin/` đang mở.
- API mới: `GET /rentals/history?as=customer|owner|driver&page=1&limit=10` và `GET /customers|owners|drivers/me/wallet/transactions`. Mỗi trang trả `{items,total,page,limit}`, giới hạn tối đa 100, sắp xếp `createdAt DESC, id DESC`, đếm và đọc trong cùng snapshot. Trang vượt cuối được đưa về trang cuối. Quyền truy cập lấy từ người đăng nhập, không lấy walletId từ client.
- Ba cổng có bảng lịch sử và điều khiển Trước/Sau. API ví tổng quan chỉ kèm 10 giao dịch gần nhất; toàn bộ lịch sử xem qua API phân trang. API danh sách vận hành cũ được giữ tương thích. Phân trang offset có thể dịch vị trí bản ghi nếu dữ liệu mới được thêm giữa hai lần chuyển trang.
- Tách quản trị thành 7 module chức năng trong `frontend/src/components/admin/`; tách chuyến đi và KYC vào `components/customer/`; dùng chung `HistoryPanels`. Tải các trang theo yêu cầu với `React.lazy`/`Suspense`. Gói JS khởi động khoảng 313 KB (gzip khoảng 100 KB), không còn cảnh báo chunk trên 500 KB trong build đã kiểm tra.
- Kiểm thử: 82 unit backend; 25 integration trên MySQL riêng (gồm hơn 100 đơn/giao dịch, trang cuối, thứ tự ổn định và cách ly tài khoản); 5 kiểm thử logic realtime và 4 E2E desktop Chromium cho lịch sử, màn hình tách và đổi mật khẩu. Toàn bộ đã đạt. Chưa chạy bộ giao diện mobile cho phần 3.

Chạy lại: `npm test` và `npm run test:integration` trong backend (cấu hình database test theo README); trong frontend chạy `npx playwright test --grep "phase3|resource-specific|password change" --project desktop-chromium`. Phần 3 không bổ sung migration.

## Phần 4 — Phát triển nghiệp vụ

- [x] 4.1 — Hợp đồng và bộ chứng từ theo đơn: bản lưu cố định, xác nhận đã đọc, tải hồ sơ HTML/JSON.
- [x] 4.2 — Lịch vận hành xe, tài xế và bảo dưỡng tập trung; kiểm tra xung đột khi lưu.
- [x] 4.3 — Xử lý không đến nhận xe, đổi xe trước bàn giao và quá hạn phản hồi.
- [x] 4.4.1 — Báo cáo hiệu quả từng xe theo ngày/tháng và xuất CSV theo bộ lọc.
- [x] 4.4.2 — Kiểm chứng trên máy chủ cục bộ với MySQL, Socket.IO, IPN ký thử, quyết toán và xuất báo cáo.
- [x] 4.4.3 — Kiểm chứng Redis, BullMQ, kho RustFS qua S3 trên máy phát triển và Web Push qua Chrome. Xem [hướng dẫn kiểm tra](15_KIEM_TRA_TICH_HOP.md).
- [ ] 4.4.3 — Tạm gác VietQR/IPN theo yêu cầu.

### Phần 4.1 đã triển khai

- Bỏ hợp đồng/chữ ký số và thông báo tải PDF giả lập trên màn hình chuyến đi của khách và giao xe của tài xế. Thay bằng hồ sơ thật theo quyền truy cập từng đơn.
- Lập một bản hợp đồng cho đơn đã xác nhận; lưu nội dung, phiên bản mẫu, người lập, thời điểm lập và SHA-256. Gửi đồng thời hoặc gửi lặp trả cùng bản lưu, không phát sinh thanh toán. Thay đổi dữ liệu đơn sau đó không sửa bản hợp đồng.
- Chỉ khách thuê xác nhận đã đọc đúng nội dung/hash đã xem; ghi nhận người xác nhận và thời điểm, không ghi đè khi gửi lặp. Đơn bị hủy vẫn xem được hồ sơ cũ nhưng không xác nhận mới.
- Bộ chứng từ gồm thông tin hợp đồng, đơn giá đã lưu, biên bản giao/nhận cùng tham chiếu ảnh, phụ lục gia hạn được duyệt, thanh toán/hoàn tiền đã ghi nhận, phát sinh và bảng quyết toán nội bộ. Thành phần chưa có được ghi rõ, không dựng số liệu thay thế.
- Có tải HTML để mở/in thành PDF và JSON để lưu dữ liệu; kiểm tra quyền trên cả xem và tải. Nội dung xuất được escape, không nhúng tài nguyên từ xa; cache đặt `private, no-store`.
- Migration mới: `20261215000000_rental_contracts`. Đã áp dụng trên MySQL kiểm thử riêng; database phát triển/triển khai cần chạy `npm run prisma:deploy` và `npm run prisma:generate` trong backend trước khi dùng tính năng.
- Đây là xác nhận đọc trong ứng dụng, chưa phải chữ ký số. Chưa có quy trình thay thế hợp đồng bằng phiên bản mới hoặc tích hợp nhà cung cấp hóa đơn điện tử. Các luồng thuê xe/gia hạn hiện có không bị chặn bởi việc chưa xác nhận hợp đồng.

Chi tiết sử dụng và kiểm thử: [11_HOP_DONG_CHUNG_TU.md](11_HOP_DONG_CHUNG_TU.md).

Chốt kiểm chứng phần 4.1 ngày 16/12/2026: 85 unit backend, 28 integration, 6 kiểm thử logic realtime và 5 E2E desktop Chromium đạt; TypeScript, lint và build đạt. Chưa kiểm thử mobile cho phần này.

### Phần 4.2 đã triển khai

- Thêm lịch vận hành trong cổng quản trị, xem 1/7/31 ngày theo giờ Việt Nam; tìm và lọc xe/tài xế, xem đơn và lịch bảo dưỡng, tổng hợp xung đột.
- Tạo, sửa, xóa lịch bảo dưỡng có phân quyền và nhật ký; chủ xe và quản trị dùng chung kiểm tra và khóa xe với đặt xe/gia hạn. Kiểm tra thời gian chuẩn bị một lần giữa đơn thuê và lịch khác; hai lịch bảo dưỡng tiếp giáp được phép.
- Kiểm tra và phân công tài xế ngay trên lịch, chặn đơn trùng giờ kể cả khác xe hoặc DRIVER_ONLY. Đọc lại giờ thuê sau khi chờ khóa để tránh phân công dựa trên lịch cũ.
- Kiểm tra trước không giữ chỗ; khi lưu luôn kiểm tra lại trong giao dịch. Giới hạn truy vấn lịch có thông báo rõ khi cần thu hẹp bộ lọc; cập nhật realtime sau thay đổi.
- Phần 4.2 không thêm migration. Chưa có lịch nghỉ riêng cho tài xế hoặc dự báo giờ trả của đơn quá hạn; xử lý quá hạn thuộc phần tiếp theo.

Chi tiết sử dụng và quy tắc: [12_LICH_VAN_HANH.md](12_LICH_VAN_HANH.md).

Chốt kiểm chứng phần 4.2 ngày 16/12/2026: 96 unit backend, 33 integration trên MySQL riêng và 13 kiểm thử frontend desktop Chromium (6 logic realtime, 7 E2E) đạt. Trong đó bổ sung 11 unit, 5 integration và 2 E2E cho phần 4.2; đã chạy lại các kiểm thử gia hạn/thu tiền hiện có. TypeScript, lint và build backend/frontend đạt. Chưa kiểm thử giao diện mobile cho phần này.

### Phần 4.3 đã triển khai

- Điều hành xác minh khách không đến sau 60 phút. Khi hủy không thu phí phạt, hệ thống giải phóng tiền giữ hoặc tạo yêu cầu hoàn khoản đã thu một lần.
- Khách quyết định đổi xe trước giờ nhận và trước khi lập biên bản. Kiểm tra lại lịch xe khi đồng ý, giữ nguyên giá và lưu phụ lục riêng.
- Hàng chờ tập trung theo dõi các mốc xác nhận đơn, bàn giao, trả xe và gia hạn. Quá hạn không tự động quyết toán.
- Ngày 16/12/2026 đã sao lưu và áp dụng 5 migration còn thiếu cho database phát triển cục bộ. Đối chiếu Prisma với MySQL sau cập nhật không còn chênh lệch cấu trúc. Endpoint `/ready` kiểm tra thêm các cột dùng trong đăng nhập và xử lý đơn.

Xem [hướng dẫn xử lý ngoại lệ và kiểm thử](13_XU_LY_NGOAI_LE.md).

### Phần 4.4 — Hiệu quả kinh doanh từng xe

Quản trị có quyền tài chính xem báo cáo trong **Báo cáo CSV**. Số liệu lãi vận hành tính theo góc nhìn của sàn. Chi phí chung và đơn không có xe được tách để đối chiếu. Không thêm migration.

Xem [quy tắc tính và kiểm chứng tích hợp](14_HIEU_QUA_XE_VA_TICH_HOP.md).
