export type User = {
  id: string;
  username?: string | null;
  phone: string;
  fullName: string;
  email?: string | null;
  avatarUrl?: string | null;
  status?: string;
  createdAt?: string;
  lastLoginAt?: string | null;
  roles: string[];
  permissions?: string[];
};

export type UserProfileDetails = User & {
  customerProfile?: { id: string; ratingAvg: string | number; createdAt: string } | null;
  ownerProfile?: {
    id: string;
    businessName?: string | null;
    identityNumber: string;
    taxCode?: string | null;
    taxProfileType: "INDIVIDUAL" | "BUSINESS";
    verificationStatus: string;
    ratingCount?: number;
    ratingAvg: string | number;
    totalRentals: number;
  } | null;
  driverProfile?: {
    id: string;
    licenseNumber?: string | null;
    licenseClass?: string | null;
    identityNumber?: string | null;
    employmentType: "COMPANY_STAFF" | "FREELANCE_PARTNER";
    verificationStatus: string;
    onlineStatus: string;
    ratingCount?: number;
    ratingAvg: string | number;
    totalRentals: number;
  } | null;
};

export type AuthResult = {
  user: User;
  tokens: { accessToken: string; refreshToken: string };
};

export type Point = { address: string; lat?: number; lng?: number };

export type VehicleType = {
  id: string;
  code: string;
  name: string;
  category: "MOTORBIKE" | "CAR";
  capacity: number;
  requiredLicenseClass: string;
  defaultHourlyRate: string | number;
  defaultDailyRate: string | number;
  defaultDeposit: string | number;
  isActive: boolean;
};

export type VehicleDocument = {
  id: string;
  type: string;
  createdAt: string;
  objectKey?: string | null;
  status: string;
  expiresAt?: string | null;
  rejectionReason?: string | null;
  originalName?: string | null;
};
export type VehicleImage = {
  objectKey?: string | null;
  id: string;
  angle: string;
  imageUrl: string;
  sortOrder: number;
};

export type VehicleAvailabilityBlock = {
  id: string;
  vehicleId: string;
  startAt: string;
  endAt: string;
  reason: string;
  note?: string | null;
};

export type Vehicle = {
  _count?: { ratings: number };
  ratings?: { id: string; vehicleScore: number; comment?: string | null; createdAt: string }[];
  id: string;
  ownershipType: "PLATFORM" | "PARTNER";
  ownerId?: string | null;
  vehicleTypeId: string;
  vehicleType: VehicleType;
  plateNumber: string;
  brand: string;
  model: string;
  year: number;
  color?: string | null;
  transmission: "AUTO" | "MANUAL";
  fuelType: "GASOLINE" | "DIESEL" | "ELECTRIC" | "HYBRID";
  seats: number;
  supportedModes: "SELF_DRIVE" | "WITH_DRIVER" | "BOTH";
  supportsDelivery: boolean;
  hourlyRate: string | number;
  dailyRate: string | number;
  driverHourlyRate: string | number;
  driverDailyRate: string | number;
  bookingDepositRate: string | number;
  securityDepositAmount: string | number;
  dailyKmLimit?: number | null;
  overageFeePerKm: string | number;
  lateFeePerHour: string | number;
  deliveryFeePerKm: string | number;
  bufferMinutes: number;
  pickupAddress: string;
  pickupLat: string | number;
  pickupLng: string | number;
  description?: string | null;
  features?: string[] | null;
  registrationStatus: string;
  vehicleRejectionReason?: string | null;
  isActive: boolean;
  ratingCount?: number;
  ratingAvg: string | number;
  totalRentals: number;
  images?: VehicleImage[];
  documents?: VehicleDocument[];
  owner?: {
    id: string;
    ratingAvg?: number | string;
    ratingCount?: number;
    businessName?: string | null;
    user?: { id: string; fullName: string };
  } | null;
  busyIntervals?: { startAt: string; endAt: string; source: string }[];
};

export type CustomerDocument = {
  id: string;
  userId: string;
  type: "IDENTITY" | "DRIVER_LICENSE" | string;
  documentNumber: string;
  licenseClass?: string | null;
  fileUrl: string;
  originalName?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  expiresAt?: string | null;
  rejectionReason?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  user?: User;
};

export type VietQr = {
  provider: string;
  reference: string;
  amount: number;
  bankBin: string;
  accountNumber: string;
  accountName: string;
  qrUrl: string;
  expiresAt: string;
};

export type Payment = {
  id: string;
  rentalId: string;
  purpose: string;
  status: string;
  amount: string | number;
  rentalComponentAmount: string | number;
  depositHoldAmount: string | number;
  authorizedAmount?: string | number;
  capturedAmount?: string | number;
  refundedAmount?: string | number;
  method: string;
  paymentReference?: string | null;
  expiresAt?: string | null;
  createdAt?: string;
  vietQr?: VietQr | null;
};

export type RentalInspection = {
  id: string;
  type: "CHECK_IN" | "CHECK_OUT";
  odometerKm: number;
  fuelLevelPct: number;
  conditionNotes?: string | null;
  customerConfirmedAt?: string | null;
  createdAt: string;
  inspector?: { id: string; fullName: string };
  photos?: { id: string; angle: string; fileUrl: string; objectKey?: string | null }[];
};

export type RentalExtraCharge = {
  id: string;
  category: string;
  description: string;
  quantity: string | number;
  unitPrice: string | number;
  amount: string | number;
  taxable: boolean;
  vatAmount: string | number;
  beneficiary: string;
  status: string;
  resolutionNote?: string | null;
};

export type RentalExtension = {
  id: string;
  previousReturnAt: string;
  newReturnAt: string;
  totalAmount: string | number;
  status: string;
  note?: string | null;
  createdAt: string;
};

export type RentalInvoice = {
  id: string;
  invoiceNumber: string;
  subtotal: string | number;
  surchargeAmount: string | number;
  driverFee: string | number;
  deliveryFee: string | number;
  platformServiceFee: string | number;
  tripInsuranceFee: string | number;
  extraChargesTotal: string | number;
  discountAmount: string | number;
  vatAmount: string | number;
  total: string | number;
  currency: string;
  issuedAt: string;
};

export type OwnerProfile = {
  id: string;
  userId: string;
  businessName?: string | null;
  identityNumber: string;
  taxCode?: string | null;
  taxProfileType: "INDIVIDUAL" | "BUSINESS";
  commissionRate?: string | number | null;
  verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  totalRentals: number;
  ratingCount?: number;
  ratingAvg: string | number;
  approvedAt?: string | null;
  user?: User;
};

export type Driver = {
  id: string;
  userId: string;
  user: User;
  licenseNumber?: string | null;
  licenseClass?: string | null;
  identityNumber?: string | null;
  employmentType: "COMPANY_STAFF" | "FREELANCE_PARTNER";
  verificationStatus: string;
  onlineStatus: string;
  ratingCount?: number;
  ratingAvg: string | number;
  totalRentals: number;
  experienceYears?: number;
  bio?: string | null;
  languages?: string | null;
  supportsPrivateDriver?: boolean;
  transmissionSupported?: "AUTO" | "MANUAL" | "BOTH" | string;
  privateHourlyRate?: string | number;
  privateDailyRate?: string | number;
  privateIntercityRate?: string | number;
  location?: { lat: string | number; lng: string | number; updatedAt: string } | null;
  wallet?: {
    availableBalance: string | number;
    heldBalance: string | number;
    pendingSettlement: string | number;
  } | null;
};

export type CustomerVehicleInfo = {
  transmission: "AUTO" | "MANUAL";
  modelName: string;
  segment?: string;
  licensePlate: string;
  color?: string;
};

export type DriverPreferences = {
  vipAttire?: boolean;
  nonSmoking?: boolean;
  englishSpeaking?: boolean;
  ndaRequired?: boolean;
  notes?: string;
};

export type AvailableDriver = {
  id: string;
  licenseClass?: string | null;
  employmentType: "COMPANY_STAFF" | "FREELANCE_PARTNER";
  onlineStatus: string;
  ratingCount?: number;
  ratingAvg: string | number;
  totalRentals: number;
  experienceYears: number;
  bio?: string | null;
  languages?: string | null;
  transmissionSupported: string;
  privateHourlyRate: string | number;
  privateDailyRate: string | number;
  privateIntercityRate: string | number;
  user: { id: string; fullName: string; avatarUrl?: string | null };
};

export type TripRating = {
  id: string;
  vehicleScore?: number | null;
  ownerScore?: number | null;
  driverScore?: number | null;
  comment?: string | null;
  ownerComment?: string | null;
  driverComment?: string | null;
  feedback?: { ticketNo: string; status: string; resolution?: string | null } | null;
};
export function ratingText(profile?: { ratingAvg?: string | number; ratingCount?: number } | null) {
  return profile?.ratingCount && Number(profile.ratingAvg) > 0
    ? Number(profile.ratingAvg).toFixed(2) + "/5 · " + profile.ratingCount + " lượt đánh giá"
    : "Chưa có đánh giá";
}
export type RentalBooking = {
  legs?: import("./components/RentalLegs").Leg[];
  paymentExpiresAt?: string | null;
  id: string;
  bookingCode: string;
  customerId: string;
  vehicleId?: string | null;
  ownerId?: string | null;
  driverId?: string | null;
  rentalMode: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
  privateDriverPackage?: "HOURLY" | "DAILY" | "INTERCITY" | null;
  customerVehicleInfo?: CustomerVehicleInfo | null;
  driverPreferences?: DriverPreferences | null;
  pickupMethod: "SELF_PICKUP" | "DELIVERY";
  pickupAddress: string;
  pickupLat: string | number;
  pickupLng: string | number;
  returnAddress: string;
  returnLat: string | number;
  returnLng: string | number;
  pickupAt: string;
  returnAt: string;
  actualStartAt?: string | null;
  actualReturnAt?: string | null;
  baseRentalFee: string | number;
  surchargeAmount: string | number;
  surchargeBreakdown?: { ruleId: string; name: string; type: string; amount: number }[] | null;
  driverFee: string | number;
  deliveryFee: string | number;
  platformServiceFee: string | number;
  tripInsuranceFee: string | number;
  discountAmount: string | number;
  promoPlatformCost: string | number;
  promoPartnerCost: string | number;
  subtotalBeforeTax: string | number;
  vatRate: string | number;
  vatAmount: string | number;
  estimatedRentalTotal: string | number;
  bookingDepositAmount: string | number;
  securityDepositAmount: string | number;
  depositHeldAmount: string | number;
  extraChargesTotal: string | number;
  extraTaxableTotal: string | number;
  extraVatAmount: string | number;
  extraPassthroughTotal: string | number;
  cancellationFeePreview?: number;
  cancellationFee: string | number;
  finalTotal?: string | number | null;
  depositDeductedAmount: string | number;
  depositRefundedAmount: string | number;
  platformGrossRevenue: string | number;
  platformNetRevenue: string | number;
  platformCommissionAmount: string | number;
  partnerNetAmount: string | number;
  driverNetAmount: string | number;
  withholdingTaxAmount: string | number;
  startPin?: string;
  paymentMethod: string;
  status: string;
  createdAt: string;
  customer: User;
  vehicle?: Vehicle | null;
  owner?: OwnerProfile | null;
  driver?: Driver | null;
  payments?: Payment[];
  invoice?: RentalInvoice | null;
  rating?: TripRating | null;
  inspections?: RentalInspection[];
  extraCharges?: RentalExtraCharge[];
  extensions?: RentalExtension[];
  statusLogs?: {
    id: string;
    fromStatus?: string;
    toStatus: string;
    note?: string | null;
    createdAt: string;
  }[];
};

export type RentalQuote = {
  vehicle?: Vehicle | null;
  rentalMode: "SELF_DRIVE" | "WITH_DRIVER" | "DRIVER_ONLY";
  pickupMethod: "SELF_PICKUP" | "DELIVERY";
  deliveryDistanceKm: number;
  duration: { totalHours: number; fullDays: number; remainingHours: number; billableDays: number };
  baseRentalFee: number;
  surchargeAmount: number;
  surchargeBreakdown: { ruleId: string; name: string; type: string; amount: number }[];
  driverFee: number;
  deliveryFee: number;
  platformServiceFee: number;
  tripInsuranceFee: number;
  grossSubtotal: number;
  discountAmount: number;
  promoPlatformCost: number;
  promoPartnerCost: number;
  subtotalBeforeTax: number;
  vatRate: number;
  vatAmount: number;
  estimatedRentalTotal: number;
  bookingDepositAmount: number;
  securityDepositAmount: number;
  kycStatus?: { ok: boolean; reason?: string };
};

export type WalletEntry = {
  id: string;
  amount: string;
  availableDelta?: string;
  heldDelta?: string;
  pendingSettlementDelta?: string;
  platformReceivableDelta?: string;
  type: string;
  description?: string | null;
  createdAt: string;
};

export type CustomerWallet = {
  id: string;
  balance: number;
  availableBalance: number;
  heldBalance: number;
  pendingSettlement: number;
  platformReceivable: number;
  currency: string;
  transactions: WalletEntry[];
  pendingTopUps: { id: string; amount: string; paymentReference: string; expiresAt: string }[];
};

export type OwnerWallet = {
  id: string;
  availableBalance: number;
  heldBalance: number;
  pendingSettlement: number;
  platformReceivable: number;
  currency: string;
  transactions: WalletEntry[];
  withdrawals: Withdrawal[];
};

export type DriverWallet = {
  id: string;
  balance: number;
  pendingBalance: number;
  availableBalance: number;
  heldBalance: number;
  pendingSettlement: number;
  platformReceivable: number;
  currency: string;
  completedRentals: number;
  summary: Record<string, number>;
  transactions: WalletEntry[];
  withdrawals: Withdrawal[];
};

export type Withdrawal = {
  id: string;
  payeeType: "DRIVER" | "OWNER";
  amount: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  status: string;
  rejectionReason?: string | null;
  createdAt: string;
  driver?: Driver | null;
  owner?: OwnerProfile | null;
};

export type RefundRequest = {
  id: string;
  amount: string;
  reason: string;
  status: string;
  rejectionReason?: string | null;
  createdAt: string;
  payment: Payment & { customer: User; rental: RentalBooking };
};

export type ReconciliationItem = {
  id: string;
  providerTransactionId: string;
  paymentReference: string;
  amount: string;
  expectedAmount?: string | null;
  classification: string;
  reconciliationStatus: string;
  source: string;
  duplicateCount: number;
  paidAt?: string | null;
  createdAt: string;
};

export type ReconciliationRun = {
  id: string;
  status: string;
  fetchedCount: number;
  exactCount: number;
  exceptionCount: number;
  duplicateCount: number;
  startedAt: string;
  finishedAt?: string | null;
};

export type TaxRule = {
  id: string;
  code: string;
  name: string;
  taxType: "OUTPUT_VAT" | "PARTNER_VAT_WITHHOLD" | "PARTNER_PIT_WITHHOLD" | "DRIVER_WITHHOLDING";
  appliesTo: string;
  rate: string | number;
  taxInclusive: boolean;
  isActive: boolean;
  effectiveFrom: string;
};

export type OperatingExpense = {
  id: string;
  vehicleId?: string | null;
  rentalId?: string | null;
  category: string;
  amount: string | number;
  incurredAt: string;
  description: string;
  receiptUrl?: string | null;
  vehicle?: { id: string; plateNumber: string; brand: string; model: string; ownershipType: string } | null;
  rental?: { id: string; bookingCode: string } | null;
};

export type FuelPrice = {
  id: string;
  fuelType: "GASOLINE" | "DIESEL" | "ELECTRIC" | "HYBRID";
  label: string;
  unit: string;
  marketUnitPrice: string | number;
  shortageFeePerPctCar: string | number;
  shortageFeePerPctMotorbike: string | number;
  note?: string | null;
  isActive: boolean;
  updatedAt: string;
  updatedBy?: { id: string; fullName: string; username?: string | null } | null;
};

export type SupplyEntry = {
  id: string;
  vehicleId?: string | null;
  operatingExpenseId?: string | null;
  category: "FUEL" | "ELECTRIC_CHARGING" | "LUBRICANT" | "SPARE_PARTS" | "CLEANING_SUPPLY" | "OTHER";
  fuelType?: "GASOLINE" | "DIESEL" | "ELECTRIC" | "HYBRID" | null;
  itemName: string;
  unit: string;
  quantity: string | number;
  unitPrice: string | number;
  totalCost: string | number;
  supplier?: string | null;
  importedAt: string;
  note?: string | null;
  vehicle?: { id: string; plateNumber: string; brand: string; model: string; ownershipType: string } | null;
  recordedBy?: { id: string; fullName: string; username?: string | null } | null;
};

export type Promotion = {
  id: string;
  code: string;
  name: string;
  type: string;
  sponsorType: "PLATFORM" | "SPLIT" | "PARTNER";
  platformShareRate: string | number;
  value: string | number;
  usageLimit?: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  maxDiscount?: string | null;
  minOrderAmount?: string | number;
};

export type Page<T> = { items: T[]; total: number; page: number; limit: number };

export const money = (value: string | number | null | undefined) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value ?? 0));

export const date = (value: string) => new Date(value).toLocaleString("vi-VN");

export const labels: Record<string, string> = {
  // Rental status
  PENDING_PAYMENT: "Chờ thanh toán",
  PENDING_CONFIRMATION: "Chờ chủ xe duyệt",
  CONFIRMED: "Đã xác nhận",
  DRIVER_ASSIGNED: "Đã gán tài xế",
  READY_FOR_HANDOVER: "Sẵn sàng bàn giao",
  IN_RENTAL: "Đang trong chuyến thuê",
  OVERDUE: "Quá hạn trả xe",
  RETURN_INSPECTION: "Kiểm tra trả xe",
  DISPUTED: "Đang tranh chấp phí",
  COMPLETED: "Hoàn thành",
  CANCELLED_BY_CUSTOMER: "Khách đã hủy",
  CANCELLED_BY_OWNER: "Chủ xe từ chối",
  CANCELLED_BY_SYSTEM: "Quản trị đã hủy",
  EXPIRED: "Hết hạn thanh toán",
  // Modes & Vehicle attributes
  SELF_DRIVE: "Tự lái",
  WITH_DRIVER: "Xe có tài xế",
  DRIVER_ONLY: "Thuê tài xế riêng",
  HOURLY: "Theo giờ / Đô thị",
  DAILY: "Trọn gói theo ngày",
  INTERCITY: "Đường dài / Đi tỉnh",
  BOTH: "Tự lái & Có tài xế",
  SELF_PICKUP: "Nhận tại bãi/nhà xe",
  DELIVERY: "Giao xe tận nơi",
  PLATFORM: "Xe Công ty",
  PARTNER: "Xe Đối tác",
  MOTORBIKE: "Xe máy",
  CAR: "Ô tô",
  AUTO: "Số tự động",
  MANUAL: "Số sàn",
  GASOLINE: "Xăng",
  DIESEL: "Dầu",
  ELECTRIC: "Xe điện",
  HYBRID: "Xe lai xăng điện",
  INDIVIDUAL: "Cá nhân",
  BUSINESS: "Doanh nghiệp",
  COMPANY_STAFF: "Tài xế công ty",
  FREELANCE_PARTNER: "Tài xế đối tác",
  // Extra charges & Expenses & Tax
  CLEANING_FEE: "Phí vệ sinh",
  DAMAGE_FEE: "Phí hư hỏng / trầy xước",
  TOLL_AND_FINE: "Phí cầu đường / VETC / phạt nguội",
  FUEL_SHORTAGE: "Thiếu nhiên liệu / pin",
  OVERAGE_KM: "Vượt giới hạn km",
  LATE_RETURN: "Trả xe trễ giờ",
  VEHICLE_MAINTENANCE: "Bảo dưỡng định kỳ",
  VEHICLE_INSURANCE: "Bảo hiểm thân vỏ / TNDS",
  VEHICLE_REGISTRATION: "Đăng kiểm & phí đường bộ",
  VEHICLE_REPAIR: "Sửa chữa sự cố",
  VEHICLE_CLEANING: "Rửa xe / dọn nội thất",
  PARKING_FEE: "Phí bến bãi",
  PROMO_SUBSIDY: "Trợ giá khuyến mãi",
  PAYMENT_GATEWAY_FEE: "Phí cổng thanh toán",
  CLAIM_SUPPORT: "Bồi thường / hỗ trợ",
  FUEL_AND_ENERGY: "Nhiên liệu & Năng lượng sạc",
  FUEL: "Nhiên liệu (Xăng / Dầu)",
  ELECTRIC_CHARGING: "Điện sạc xe",
  LUBRICANT: "Dầu nhớt & Dung dịch",
  SPARE_PARTS: "Phụ tùng & Vật tư",
  CLEANING_SUPPLY: "Vật tư vệ sinh",
  OTHER: "Chi phí khác",
  IDENTITY: "CCCD / Hộ chiếu",
  DRIVER_LICENSE: "Giấy phép lái xe",
  OPEN: "Mới tiếp nhận",
  IN_PROGRESS: "Đang xử lý",
  CLOSED: "Đã đóng",
  ACKNOWLEDGED: "Đã tiếp nhận",
  ADMIN: "Quản trị viên",
  CUSTOMER: "Khách thuê",
  OWNER: "Chủ xe",
  DRIVER: "Tài xế",
  CASH: "Tiền mặt",
  CARD: "Thẻ ngân hàng",
  WALLET: "Ví điện tử",
  VIETQR: "Chuyển khoản VietQR",
  RENTAL_INITIAL: "Thanh toán ban đầu",
  EXTENSION: "Gia hạn thuê",
  EXTRA_SETTLEMENT: "Thanh toán phụ phí",
  CRIMINAL_RECORD: "Lý lịch tư pháp",
  HEALTH_CHECK: "Giấy khám sức khỏe",
  OUTPUT_VAT: "Thuế giá trị gia tăng (VAT) đầu ra",
  PARTNER_VAT_WITHHOLD: "Thuế giá trị gia tăng (VAT) khấu trừ hộ",
  PARTNER_PIT_WITHHOLD: "Thuế thu nhập cá nhân khấu trừ hộ",
  DRIVER_PIT_WITHHOLD: "Thuế thu nhập tài xế",
  PLATFORM_REVENUE: "Doanh thu nền tảng",
  INDIVIDUAL_PARTNER: "Chủ xe cá nhân",
  FREELANCE_DRIVER: "Tài xế đối tác",
  PROPOSED: "Chờ xác nhận",
  WAIVED: "Đã miễn phí",
  EXTENSION_FEE: "Phí gia hạn",
  CANCELLATION_FEE: "Phí hủy đơn",
  DRIVER_WITHHOLDING: "Thuế khấu trừ hộ tài xế",
  WEATHER: "Thời tiết",
  LATE_NIGHT: "Đêm khuya",
  WEEKEND: "Cuối tuần",
  HOLIDAY: "Ngày lễ",
  PEAK_HOUR: "Giờ cao điểm",
  OUT_OF_HOURS: "Ngoài giờ",
  DELETED: "Đã xóa",
  // Generic
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  SUSPENDED: "Tạm ngưng",
  ONLINE: "Trực tuyến",
  OFFLINE: "Ngoại tuyến",
  BUSY: "Đang phục vụ",
  AUTHORIZED: "Đã giữ tiền",
  PARTIALLY_PAID: "Thanh toán thiếu",
  PAID: "Đã thanh toán",
  FAILED: "Thất bại",
  VOIDED: "Đã hủy giữ tiền",
  REFUND_PENDING: "Chờ hoàn tiền",
  REFUNDED: "Đã hoàn tiền",
  ACTIVE: "Hoạt động",
  LOCKED: "Đã khóa",
  TOP_UP: "Nạp tiền",
  RENTAL_PAYMENT: "Thanh toán thuê xe",
  DEPOSIT_HOLD: "Giữ tiền cọc",
  DEPOSIT_RELEASE: "Hoàn cọc thế chấp",
  RENTAL_EARNING: "Doanh thu cho thuê",
  DRIVER_EARNING: "Thu nhập tài xế",
  WITHHOLDING_TAX: "Khấu trừ thuế tại nguồn",
  COMMISSION: "Hoa hồng nền tảng",
  CASH_COLLECTION: "Tiền mặt đã thu",
  HOLD: "Tạm giữ",
  CAPTURE: "Quyết toán",
  RELEASE: "Giải phóng",
  SETTLEMENT: "Chờ đối soát",
  RECEIVABLE: "Khoản phải thu",
  REFUND: "Hoàn tiền",
  WITHDRAWAL: "Rút tiền",
  EXACT: "Nhận đúng",
  UNDERPAID: "Nhận thiếu",
  OVERPAID: "Nhận thừa",
  REFERENCE_NOT_FOUND: "Không tìm thấy mã tham chiếu",
  DUPLICATE: "Trùng giao dịch",
  EXPIRED_WEBHOOK: "Giao dịch quá hạn",
  REVIEW_REQUIRED: "Cần đối soát",
  MATCHED: "Đã khớp",
  RESOLVED: "Đã xử lý",
  IGNORED: "Đã bỏ qua"
};

export const terminal = (status: string) =>
  status === "COMPLETED" || status.startsWith("CANCELLED") || status === "EXPIRED";

export function rentalVehicleTitle(
  rental: Pick<RentalBooking, "vehicle" | "customerVehicleInfo" | "rentalMode">
) {
  if (rental.vehicle) return `${rental.vehicle.brand} ${rental.vehicle.model}`;
  if (rental.customerVehicleInfo?.modelName) return rental.customerVehicleInfo.modelName;
  return rental.rentalMode === "DRIVER_ONLY" ? "Xe cá nhân khách hàng" : "Phương tiện GoRent";
}

export function rentalVehiclePlate(rental: Pick<RentalBooking, "vehicle" | "customerVehicleInfo">) {
  return rental.vehicle?.plateNumber ?? rental.customerVehicleInfo?.licensePlate ?? "Xe riêng";
}

export function rentalSourceLabel(rental: Pick<RentalBooking, "vehicle" | "rentalMode">) {
  if (rental.vehicle) return labels[rental.vehicle.ownershipType] ?? rental.vehicle.ownershipType;
  return rental.rentalMode === "DRIVER_ONLY" ? "Xe cá nhân của khách" : "GoRent";
}

export const roleNames: Record<string, string> = {
  CUSTOMER: "Khách thuê xe",
  OWNER: "Chủ xe đối tác",
  DRIVER: "Tài xế",
  ADMIN: "Quản trị viên"
};
