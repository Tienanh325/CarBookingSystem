# Phần 5.6 · Phạt nguội và truy thu sau chuyến

## Phạm vi

Hồ sơ gắn với một đơn thuê xe đã hoàn tất, có giờ nhận và trả xe thực tế. Hiện hỗ trợ thuê xe tự lái hoặc có tài xế. Đơn thuê tài xế lái xe riêng của khách nằm ngoài phạm vi này. Hồ sơ được theo dõi riêng, giữ nguyên trạng thái đơn, giá thuê, hóa đơn, các khoản cọc và quyết toán từng chặng.

Máy khác cần áp dụng bản cập nhật `20261218010000_post_trip_fines` bằng `npm run prisma:deploy` và chạy `npm run prisma:generate` trong thư mục `backend`. Cần cấu hình kho tệp riêng tư theo [hướng dẫn tích hợp](15_KIEM_TRA_TICH_HOP.md).

## Quy trình theo vai trò

1. **Chủ xe hoặc điều hành** mở **Lịch sử đơn thuê → Phạt nguội** hoặc **Quản trị → Đơn thuê xe → Chi tiết đơn**. Chọn **Tiếp nhận thông báo phạt nguội**. Nhập số và đơn vị phát hành, biển số, địa điểm, giờ Việt Nam, hành vi, tiền phạt và đính kèm bản gốc. Khoản này chưa được yêu cầu thanh toán.
2. **Điều hành** vào **Quản trị → Phạt nguội và truy thu → Chờ xác minh**. Mở chứng từ, đối chiếu người điều khiển, thời điểm, xe, biên bản giao nhận và các khoản đã thu. Khi đơn đã ghi nhận phụ phí cầu đường hoặc tiền phạt, ghi rõ căn cứ khoản mới chưa thu. Nếu khoản này đã thu hoặc hồ sơ sai, chọn **Đóng hồ sơ, không truy thu** và giải thích.
3. Khi đủ căn cứ, điều hành chọn một bên chịu trách nhiệm thuộc chuyến, số tiền nguyên đồng không vượt thông báo và nơi nhận tiền. Trường hợp chủ xe hoặc GoRent đã ứng trước, đính kèm chứng từ nộp thay. Với nộp trực tiếp cho đơn vị xử phạt, xác minh nơi nộp theo chứng từ gốc. Khách thuê, chủ xe và tài xế liên quan nhận thông báo trong hệ thống. Gửi thông báo đẩy phụ thuộc cấu hình và thiết bị đã đăng ký.
4. **Bên được đề nghị nộp** mở **Lịch sử đơn thuê → Phạt nguội sau chuyến**. Có thể xác nhận hoặc gửi khiếu nại kèm giải trình và tệp tùy chọn. Xác nhận trách nhiệm chưa trừ tiền. Có thể khiếu nại khi đang chờ thanh toán. Trong lúc khiếu nại, hệ thống khóa cả thanh toán ví và gửi biên lai.
5. **Điều hành** xem lại căn cứ, gửi kết luận mới hoặc đóng hồ sơ. Khi kết luận thay đổi hoặc được giữ nguyên, bên chịu trách nhiệm cần xác nhận lại. Thông tin cũ vẫn nằm trong lịch sử.
6. **Bên chịu trách nhiệm** chọn cách thanh toán phù hợp ở bảng dưới. Khi đã gửi biên lai, chờ kết quả đối soát. Nếu biên lai bị trả lại, xem lý do và bổ sung chứng từ của khoản đã nộp. Tránh chuyển tiền lần thứ hai.
7. **Tài chính** chọn **Chờ đối soát**, mở biên lai và đối chiếu bên nhận, mã và số tiền với chứng từ thực tế. Khi khớp, xác nhận đã nộp. Khi sai, nhập mã và số tiền đang khai báo để xác định biên lai cần trả lại và ghi rõ sai lệch. Kiểm tra tổng tiền theo bộ lọc và lịch sử từng lần xử lý.

| Cách nộp | Áp dụng | Dấu hiệu hoàn tất |
|---|---|---|
| Ví GoRent | Khách hoàn cho chủ xe hoặc GoRent đã ứng trước | Có mã ghi sổ trừ ví khách. Nếu chủ xe đã ứng trước thì đồng thời có giao dịch ghi có ví chủ xe. |
| Ngoài ví | Các bên nộp trực tiếp hoặc đã hoàn ứng bên ngoài | Có biên lai, mã giao dịch và xác nhận của tài chính. Số dư ví không đổi. |

## Kiểm tra và giới hạn

- Giờ nhận được tính vào chuyến, giờ trả cuối nằm ngoài chuyến. Nếu có đổi xe, thời điểm bàn giao thuộc chặng mới. Với đơn không đổi xe, hệ thống đối chiếu biển số trong hồ sơ xe của đơn. Cần kiểm tra chứng từ gốc nếu biển số đã đổi.
- Mỗi lần gửi nhận một tệp JPEG, PNG hoặc PDF tối đa 5 MB. Che dữ liệu riêng tư không liên quan. Khi hồ sơ qua bước xác minh, các bên trong chuyến có thể xem thông báo, chứng từ nộp thay và bằng chứng khiếu nại. Biên lai thanh toán chỉ dành cho người gửi và nhân sự có quyền.
- Điều hành cần quyền `rentals.manage`, tài chính cần `finance.manage`. Người tham gia đơn không được dùng quyền quản trị để kết luận hay đối soát chính đơn đó.
- Khi hai người thao tác cùng lúc, chỉ yêu cầu đúng phiên bản hiện tại được ghi nhận. Kiểm tra số thông báo, hành vi cùng thời điểm, mã giao dịch và mã tệp đã dùng. Các khoản gần giống nhưng khác dữ liệu vẫn cần người xác minh đối chiếu.
- Hồ sơ đã đối soát hoặc đã đóng không mở lại trong luồng này. Chưa tự động tra cứu cơ quan xử phạt, xác minh sao kê ngân hàng, chia nhỏ khoản thu, thu theo hạn hay tự hoàn ngược giao dịch đã chốt.

## Kịch bản kiểm thử

Dùng đơn và chứng từ thử nghiệm, không chuyển tiền thật.

| Thao tác | Kết quả cần thấy |
|---|---|
| Gửi sai xe, ngoài chuyến, dùng tệp của đơn khác hoặc gửi trùng | Từ chối yêu cầu sai. Chỉ có một hồ sơ hợp lệ. |
| Thông báo 800.000 đồng, khiếu nại rồi giảm còn 600.000 đồng, hoàn cho chủ xe đã nộp thay | Trong khiếu nại không có giao dịch. Sau xác nhận, hai lần bấm thanh toán chỉ trừ 600.000 đồng một lần và ghi có đúng 600.000 đồng. |
| Ví thiếu tiền, gửi khiếu nại và đổi kết luận sang tài xế | Không phát sinh công nợ hay giao dịch ví. Khách không thể xác nhận thay tài xế. |
| Nộp trực tiếp, trả biên lai mờ, gửi lại và xác nhận hai lần | Một lần đối soát thành công. Không cộng tiền vào ví. Mã giao dịch đã duyệt không dùng lại ở hồ sơ khác. |
| Xem **Hồ sơ** của đơn, **Nhật ký hệ thống** và danh sách theo trạng thái | Có kết quả, phương thức và lịch sử tương ứng. Tiền cọc, hóa đơn thuê, giá các chặng không thay đổi. |

[Quy tắc nghiệp vụ](../backend/tests/fine-policy.test.ts) · [Kiểm thử với cơ sở dữ liệu](../backend/tests/integration/critical-flows.integration.test.ts) · [Giao diện máy tính và di động](../frontend/tests/portal-smoke.spec.ts) · [Cập nhật tức thời](../frontend/tests/phase3-realtime.spec.ts)

Chạy `npm test` trong `backend`. Bật các dịch vụ kiểm thử cục bộ trước khi chạy `npm run test:integration` với `TEST_LOCAL_INTEGRATIONS=1`. Trong `frontend`, chạy `npm run test:e2e -- --grep phase56`. Các bài trình duyệt mô phỏng phản hồi của hồ sơ để không phát sinh khoản thu thật. Bộ kiểm thử tích hợp gọi trực tiếp các API với dữ liệu thử trong MySQL và kho tệp cục bộ.
