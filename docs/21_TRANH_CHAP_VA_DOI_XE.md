# Phần 5.4 và 5.5 · Tranh chấp, đổi xe và quyết toán

## 5.4 · Tranh chấp khi trả xe

1. Khi lập biên bản trả xe, chủ xe, tài xế hoặc quản trị viên có thể đề xuất phí hư hỏng đối với xe thuê. Kèm ảnh hiện trạng. Phí hư hỏng gắn với bên sở hữu xe.
2. Khách kiểm tra phụ phí, chọn khoản muốn khiếu nại và ghi lý do trước khi xác nhận quyết toán. Khoản bỏ chọn được giữ nguyên.
3. Khách, chủ xe và tài xế của chuyến mở **Lịch sử đơn thuê → Gửi bằng chứng**. Mỗi lượt có giải trình và có thể kèm một ảnh JPEG, PNG hoặc tài liệu PDF tối đa 5 MB. Các bên trong đơn đều xem được nội dung này. Không gửi thông tin cá nhân không cần thiết.
4. Vào **Quản trị → Xử lý tranh chấp**. Xem biên bản hai đầu chuyến, phản hồi, chọn giữ nguyên, giảm hoặc miễn từng khoản và xác định trách nhiệm. Nếu thiếu phản hồi đối tác, phải ghi lý do xử lý. Khi phát sinh bằng chứng mới, người xử lý cần xem lại hồ sơ.
5. Kiểm tra số tiền rồi xác nhận. Đơn tiền mặt cần xác nhận đã thu đủ. Hồ sơ, hóa đơn, phiếu hỗ trợ, các bút toán và kết quả được ghi trong cùng giao dịch. Kết luận của quản trị viên được lưu riêng với việc khách ký nhận.
6. Trả cọc dư vào ví đối với đơn dùng ví. Với VietQR, kiểm tra **Hoàn tiền và trả cọc** và duyệt yêu cầu để ghi có vào ví. Không tự chuyển tiền ra ngân hàng. Trường hợp thiếu tiền sau khi thu từ ví, phần còn lại là khoản phải thu.

Quyết định bồi thường giới hạn trong phí đã đề xuất. Hệ thống không tự ghi nợ chủ xe hoặc tài xế khi xác định họ có trách nhiệm. Chỉ mở tranh chấp trong bước chờ xác nhận trả xe. Sau khi hoàn tất, vào lịch sử để xem kết quả.

## 5.5 · Đổi xe giữa chuyến

Cơ sở dữ liệu cần bản cập nhật `20261218000000_rental_legs`. Khi triển khai ở máy khác, chạy `npm run prisma:deploy` và `npm run prisma:generate` trong thư mục backend trước khi chạy ứng dụng. Đơn cũ không đổi xe vẫn theo quy trình ban đầu.

1. Dùng đơn đang thuê, có biên bản nhận và còn thời gian. Chọn **Quản trị → Đơn thuê xe → Chi tiết đơn** hoặc mở đơn từ **Lịch vận hành tập trung**.
2. Nhập lý do, chọn xe cùng chủ và loại, đủ chỗ, hỗ trợ hình thức thuê. Tại nơi bàn giao, nhập địa điểm, số km, mức nhiên liệu hoặc pin và một ảnh cho từng xe. Chọn **Gửi biên bản đổi xe**.
3. Khách mở chuyến, kiểm tra hai ảnh và hai đồng hồ. Chỉ đồng ý khi thực nhận xe. Đề nghị chưa giữ lịch, có hiệu lực tối đa 60 phút và không muộn hơn hạn trả. Khi khách đồng ý, hệ thống kiểm tra lại lịch, hồ sơ xe và giấy phép nếu tự lái. Từ chối hoặc hết hạn giữ nguyên xe cũ. Nếu gia hạn làm thay đổi giờ trả, cần lập đề nghị mới.
4. Mốc khách đồng ý đóng chặng cũ và mở chặng mới. Đơn giữ nguyên chủ xe, tài xế, giá đã chốt, tiền cọc và hợp đồng. Có thể đổi tiếp theo cùng quy trình. Xe vừa trả có thời gian đệm. Nếu cần sửa chữa lâu hơn, quản trị viên lập lịch bảo dưỡng riêng.
5. Khi trả xe cuối, mở đúng đơn đã cập nhật và chụp ảnh mới. Khách xem phụ phí và xác nhận hoặc khiếu nại. Sau quyết toán, xem số tiền dưới **Quyết toán theo chặng** và trong bộ chứng từ của đơn.

### Cách kiểm tra tiền

- Chia tổng giá thuê đã chốt, kể cả tiền gia hạn, theo thời gian thực tế từ khi nhận xe đến lúc trả cuối. Làm tròn trên số tiền lũy kế để bảo toàn tổng tới từng đồng.
- Với mỗi xe, lấy số km cuối trừ số km đầu. Cộng dồn để áp dụng hạn mức một lần. Chặng nào vượt hạn mức thì ghi phần vượt ở chặng đó. Thiếu nhiên liệu tính độc lập theo từng xe. Phí trả muộn và khoản nhập khi trả xe cuối gắn với chặng cuối.
- Ví dụ thuê 1.000.000 đồng trong 5 giờ, đổi xe sau 2 giờ. Hai chặng phân bổ 400.000 và 600.000 đồng. Xe đầu đi từ 9.000 tới 9.040 km, xe sau từ 120 tới 140 km, tổng 60 km. Nếu hạn mức 50 km và đơn giá 2.000 đồng/km, chặng sau chịu thêm 20.000 đồng. Nếu chặng đầu thiếu nhiên liệu 75.000 đồng, tổng là 1.095.000 đồng. Với 500.000 đồng cọc, số dư trả lại là 405.000 đồng.
- Chỉ một hóa đơn và một lần đối soát tiền cọc cho cả đơn. Báo cáo theo xe lấy tiền thuê và phụ phí từng chặng. Doanh thu thuần của nền tảng và chi phí khuyến mãi được phân bổ theo thời lượng. Mỗi xe tham gia tính một lượt trên xe đó. Chi phí không chỉ rõ xe và khoản hoàn gắn chung với đơn vẫn theo xe cuối.

### Phạm vi

Chưa hỗ trợ đổi sang chủ xe khác, chuyển tài xế giữa chuyến, thương lượng lại giá theo xe thay thế hoặc chia điểm đánh giá cho nhiều xe. Đơn chỉ thuê tài xế không có xe của hệ thống để đổi. Đơn quá hạn cần xử lý thời gian thuê trước khi thay xe.
