export const stages: Record<string, string> = {
  VERIFY: "Chờ xác minh",
  NOTIFIED: "Chờ phản hồi",
  APPEALED: "Đang khiếu nại",
  ACCEPTED: "Chờ thanh toán",
  PAYMENT_REVIEW: "Chờ đối soát",
  SETTLED: "Đã đối soát",
  DISMISSED: "Không truy thu"
};
export const parties: Record<string, string> = {
  OWNER: "Chủ xe",
  DRIVER: "Tài xế",
  CUSTOMER: "Khách thuê",
  PLATFORM: "GoRent",
  AUTHORITY: "Đơn vị xử phạt",
  OPERATIONS: "Điều hành",
  FINANCE: "Tài chính"
};
export const actions: Record<string, string> = {
  OPEN: "Tiếp nhận thông báo",
  ASSIGN: "Kết luận xác minh",
  DISMISS: "Đóng hồ sơ",
  ACCEPT: "Xác nhận trách nhiệm",
  APPEAL: "Gửi khiếu nại",
  PAY_WALLET: "Thanh toán qua ví",
  SUBMIT_RECEIPT: "Nộp biên lai",
  CONFIRM: "Xác nhận đã thu ngoài ví",
  REJECT: "Trả lại biên lai"
};
