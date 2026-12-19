export function CancellationPolicy() {
  return (
    <ul className="space-y-2 text-sm">
      <li>Đơn chờ thanh toán hoặc còn ít nhất 48 giờ trước khi nhận xe được miễn phí hủy.</li>
      <li>Còn từ 24 đến dưới 48 giờ, phí hủy bằng 30% tiền cọc đặt xe.</li>
      <li>Còn dưới 24 giờ, phí hủy bằng 100% tiền cọc đặt xe.</li>
      <li>Nếu chưa có mức cọc đặt xe, hệ thống dùng 30% giá thuê dự kiến làm căn cứ.</li>
    </ul>
  );
}
