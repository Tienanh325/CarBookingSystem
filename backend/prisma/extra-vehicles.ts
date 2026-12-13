type SeedVehicleTemplate = {
  typeCode: string;
  brand: string;
  model: string;
  imageUrl: string;
  transmission: "AUTO" | "MANUAL";
  fuelType: "GASOLINE" | "DIESEL" | "ELECTRIC" | "HYBRID";
  seats: number;
  supportedModes: "SELF_DRIVE" | "WITH_DRIVER" | "BOTH";
  hourlyRate: number;
  dailyRate: number;
  driverHourlyRate: number;
  driverDailyRate: number;
  securityDepositAmount: number;
  dailyKmLimit: number;
  overageFeePerKm: number;
  lateFeePerHour: number;
  deliveryFeePerKm: number;
  description: string;
  features: string[];
  colors: string[];
  trims: string[];
};

const VEHICLE_TEMPLATES: SeedVehicleTemplate[] = [
  {
    typeCode: "EV_CAR",
    brand: "VinFast",
    model: "VF 8",
    imageUrl: "/vehicles/vinfast-vf8.jpg",
    transmission: "AUTO",
    fuelType: "ELECTRIC",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 175000,
    dailyRate: 1180000,
    driverHourlyRate: 60000,
    driverDailyRate: 420000,
    securityDepositAmount: 5000000,
    dailyKmLimit: 320,
    overageFeePerKm: 4000,
    lateFeePerHour: 120000,
    deliveryFeePerKm: 15000,
    description: "SUV điện thông minh phân khúc D, hỗ trợ lái ADAS và miễn phí sạc trạm V-Green.",
    features: ["Pin 471km", "ADAS cấp 2", "Apple CarPlay", "Cửa sổ trời toàn cảnh"],
    colors: ["Xanh ngọc", "Trắng Brahminy", "Đen Jet", "Xám Bạc"],
    trims: ["Eco", "Plus", "Plus Lux"]
  },
  {
    typeCode: "EV_CAR",
    brand: "VinFast",
    model: "VF 5",
    imageUrl: "/vehicles/vinfast-vf5.jpg",
    transmission: "AUTO",
    fuelType: "ELECTRIC",
    seats: 5,
    supportedModes: "SELF_DRIVE",
    hourlyRate: 115000,
    dailyRate: 760000,
    driverHourlyRate: 0,
    driverDailyRate: 0,
    securityDepositAmount: 3000000,
    dailyKmLimit: 250,
    overageFeePerKm: 3000,
    lateFeePerHour: 80000,
    deliveryFeePerKm: 12000,
    description: "CUV điện đô thị linh hoạt, dễ đỗ xe phố đông, chi phí vận hành tiết kiệm.",
    features: ["Pin 326km", "6 túi khí", "Camera lùi HD", "Trợ lý ảo ViVi"],
    colors: ["Trắng", "Cam Nâu", "Xanh Dương", "Đỏ Crimson"],
    trims: ["Plus", "Plus Đô thị", "Eco Smart"]
  },
  {
    typeCode: "EV_CAR",
    brand: "VinFast",
    model: "VF 9",
    imageUrl: "/vehicles/vinfast-vf9.jpg",
    transmission: "AUTO",
    fuelType: "ELECTRIC",
    seats: 6,
    supportedModes: "BOTH",
    hourlyRate: 295000,
    dailyRate: 2150000,
    driverHourlyRate: 75000,
    driverDailyRate: 520000,
    securityDepositAmount: 8000000,
    dailyKmLimit: 350,
    overageFeePerKm: 5000,
    lateFeePerHour: 180000,
    deliveryFeePerKm: 20000,
    description: "SUV điện cỡ lớn 6 chỗ ghế cơ trưởng thương gia có sưởi, làm mát và massage.",
    features: ["Ghế cơ trưởng VIP", "Trần kính Panorama", "Pin 626km", "Massage đa điểm"],
    colors: ["Xanh Rêu Deep Ocean", "Đen Satin", "Trắng Ngọc Trai"],
    trims: ["Eco VIP", "Plus Thương gia"]
  },
  {
    typeCode: "LUXURY_SEDAN",
    brand: "Mercedes-Benz",
    model: "C200",
    imageUrl: "/vehicles/mercedes-c200.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 275000,
    dailyRate: 1920000,
    driverHourlyRate: 80000,
    driverDailyRate: 550000,
    securityDepositAmount: 8000000,
    dailyKmLimit: 300,
    overageFeePerKm: 6000,
    lateFeePerHour: 200000,
    deliveryFeePerKm: 20000,
    description: "Sedan hạng sang thiết kế MBUX hiện đại, đèn Digital Light, phù hợp tiếp khách VIP.",
    features: ["MBUX thế hệ 2", "Đèn viền 64 màu", "Loa Burmester 3D", "Cảm biến va chạm"],
    colors: ["Đỏ Hyacinth", "Đen Obsidian", "Trắng Polar", "Xanh Cavansite"],
    trims: ["Avantgarde", "Avantgarde Plus", "AMG Line"]
  },
  {
    typeCode: "SUV",
    brand: "Toyota",
    model: "Corolla Cross",
    imageUrl: "/vehicles/toyota-corolla-cross.jpg",
    transmission: "AUTO",
    fuelType: "HYBRID",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 145000,
    dailyRate: 960000,
    driverHourlyRate: 55000,
    driverDailyRate: 400000,
    securityDepositAmount: 4000000,
    dailyKmLimit: 280,
    overageFeePerKm: 4000,
    lateFeePerHour: 110000,
    deliveryFeePerKm: 15000,
    description: "Crossover 5 chỗ gầm cao máy Hybrid siêu tiết kiệm xăng, có gói Toyota Safety Sense.",
    features: ["Hybrid 4.2L/100km", "Camera 360", "Toyota Safety Sense", "Cốp điện"],
    colors: ["Xám Bạc", "Trắng Ngọc Trai", "Xanh Nebula"],
    trims: ["1.8 HEV", "1.8V", "1.8 Sport"]
  },
  {
    typeCode: "SUV",
    brand: "Mazda",
    model: "CX-5",
    imageUrl: "/vehicles/mazda-cx5.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 155000,
    dailyRate: 1050000,
    driverHourlyRate: 55000,
    driverDailyRate: 400000,
    securityDepositAmount: 4500000,
    dailyKmLimit: 300,
    overageFeePerKm: 4000,
    lateFeePerHour: 110000,
    deliveryFeePerKm: 15000,
    description: "SUV 5 chỗ KODO sang trọng, loa Bose 10 loa, HUD kính lái và cảnh báo điểm mù.",
    features: ["Loa Bose 10 loa", "HUD kính lái", "Cốp rảnh tay", "Cảnh báo lệch làn"],
    colors: ["Xám Machine", "Đỏ Soul Crystal", "Trắng Tuyết"],
    trims: ["2.0 Premium", "2.0 Exclusive", "2.5 Signature"]
  },
  {
    typeCode: "SUV7",
    brand: "Hyundai",
    model: "Santa Fe",
    imageUrl: "/vehicles/hyundai-santafe.jpg",
    transmission: "AUTO",
    fuelType: "DIESEL",
    seats: 7,
    supportedModes: "BOTH",
    hourlyRate: 220000,
    dailyRate: 1490000,
    driverHourlyRate: 70000,
    driverDailyRate: 460000,
    securityDepositAmount: 6000000,
    dailyKmLimit: 350,
    overageFeePerKm: 5000,
    lateFeePerHour: 150000,
    deliveryFeePerKm: 16000,
    description: "SUV 7 chỗ cỡ lớn dẫn động AWD, ghế da cao cấp làm mát và sưởi, đi xa cực êm.",
    features: ["HTRAC 4 bánh", "Làm mát ghế", "Camera 360", "Cửa sổ trời đôi"],
    colors: ["Trắng Cream", "Đen Phantom", "Xám Kim Loại"],
    trims: ["Calligraphy", "Prestige AWD", "Exclusive"]
  },
  {
    typeCode: "CAR7",
    brand: "Toyota",
    model: "Innova Cross",
    imageUrl: "/vehicles/toyota-innova-cross.jpg",
    transmission: "AUTO",
    fuelType: "HYBRID",
    seats: 7,
    supportedModes: "BOTH",
    hourlyRate: 190000,
    dailyRate: 1320000,
    driverHourlyRate: 60000,
    driverDailyRate: 420000,
    securityDepositAmount: 5000000,
    dailyKmLimit: 320,
    overageFeePerKm: 4000,
    lateFeePerHour: 130000,
    deliveryFeePerKm: 15000,
    description: "MPV 7 chỗ gầm cao máy Hybrid êm ái, khoang hành lý rộng phù hợp gia đình và đón sân bay.",
    features: ["7 chỗ rộng rãi", "Hybrid 2.0", "Apple CarPlay", "Ghế hàng 2 thương gia"],
    colors: ["Bạc Metallic", "Trắng Ngọc", "Đen Ánh Kim"],
    trims: ["HEV", "2.0V"]
  },
  {
    typeCode: "CAR7",
    brand: "Kia",
    model: "Carnival",
    imageUrl: "/vehicles/kia-carnival.jpg",
    transmission: "AUTO",
    fuelType: "DIESEL",
    seats: 7,
    supportedModes: "BOTH",
    hourlyRate: 260000,
    dailyRate: 1820000,
    driverHourlyRate: 75000,
    driverDailyRate: 500000,
    securityDepositAmount: 6000000,
    dailyKmLimit: 350,
    overageFeePerKm: 5000,
    lateFeePerHour: 160000,
    deliveryFeePerKm: 18000,
    description: "MPV hạng thương gia cửa lùa điện thông minh, hàng ghế giữa ngả Ottoman cực êm.",
    features: ["Cửa lùa điện", "Ghế ngả Ottoman", "Loa Bose 12 loa", "Camera điểm mù BVM"],
    colors: ["Đen Gravity", "Trắng Ngọc Trai", "Xám Xanh"],
    trims: ["Signature 7 ghế", "Luxury 8 ghế"]
  },
  {
    typeCode: "CAR7",
    brand: "Mitsubishi",
    model: "Xpander",
    imageUrl: "/vehicles/mitsubishi-xpander.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 7,
    supportedModes: "BOTH",
    hourlyRate: 120000,
    dailyRate: 790000,
    driverHourlyRate: 50000,
    driverDailyRate: 380000,
    securityDepositAmount: 3500000,
    dailyKmLimit: 280,
    overageFeePerKm: 3500,
    lateFeePerHour: 95000,
    deliveryFeePerKm: 12000,
    description: "MPV 7 chỗ thực dụng gầm cao 225mm, điều hòa 2 dàn lạnh sâu cho cả 3 hàng ghế.",
    features: ["Gầm cao 225mm", "Điều hòa 2 dàn lạnh", "Cruise Control", "Camera 360"],
    colors: ["Bạc Titan", "Trắng", "Đen"],
    trims: ["Premium", "Cross AT"]
  },
  {
    typeCode: "CAR4",
    brand: "Honda",
    model: "City",
    imageUrl: "/vehicles/honda-city.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 115000,
    dailyRate: 740000,
    driverHourlyRate: 50000,
    driverDailyRate: 360000,
    securityDepositAmount: 3000000,
    dailyKmLimit: 250,
    overageFeePerKm: 3500,
    lateFeePerHour: 90000,
    deliveryFeePerKm: 12000,
    description: "Sedan 5 chỗ thể thao trang bị gói Honda Sensing, máy 1.5L i-VTEC bốc và tiết kiệm.",
    features: ["Honda Sensing", "Lẫy chuyển số", "Cửa gió hàng sau", "Cruise Control thích ứng"],
    colors: ["Trắng Ngà", "Đỏ Cá Tính", "Xám Titan"],
    trims: ["RS", "L Sensing"]
  },
  {
    typeCode: "CAR4",
    brand: "Toyota",
    model: "Vios",
    imageUrl: "/vehicles/toyota-vios.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 100000,
    dailyRate: 640000,
    driverHourlyRate: 50000,
    driverDailyRate: 350000,
    securityDepositAmount: 2500000,
    dailyKmLimit: 250,
    overageFeePerKm: 3000,
    lateFeePerHour: 80000,
    deliveryFeePerKm: 12000,
    description: "Sedan quốc dân bền bỉ, điều hòa mát sâu, 7 túi khí an toàn, phù hợp đi công tác.",
    features: ["7 túi khí", "Hộp số CVT êm", "Apple CarPlay", "Tiết kiệm 5.7L/100km"],
    colors: ["Xám Ghi", "Bạc", "Trắng"],
    trims: ["1.5G CVT", "1.5E CVT"]
  },
  {
    typeCode: "PICKUP",
    brand: "Ford",
    model: "Ranger",
    imageUrl: "/vehicles/ford-ranger.jpg",
    transmission: "AUTO",
    fuelType: "DIESEL",
    seats: 5,
    supportedModes: "BOTH",
    hourlyRate: 165000,
    dailyRate: 1180000,
    driverHourlyRate: 60000,
    driverDailyRate: 420000,
    securityDepositAmount: 5000000,
    dailyKmLimit: 320,
    overageFeePerKm: 4000,
    lateFeePerHour: 120000,
    deliveryFeePerKm: 15000,
    description: "Bán tải 2 cầu Bi-Turbo mạnh mẽ chinh phục địa hình, màn hình SYNC 4A 12 inch.",
    features: ["Bi-Turbo 4x4", "Nắp thùng cuộn điện", "Camera 360 độ", "SYNC 4A 12 inch"],
    colors: ["Cam Luxe", "Xám Meteor", "Trắng"],
    trims: ["Wildtrak 4x4", "Sport 4x4"]
  },
  {
    typeCode: "MOTORBIKE",
    brand: "Honda",
    model: "SH 160i",
    imageUrl: "/vehicles/honda-sh160i.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 2,
    supportedModes: "SELF_DRIVE",
    hourlyRate: 45000,
    dailyRate: 210000,
    driverHourlyRate: 0,
    driverDailyRate: 0,
    securityDepositAmount: 1500000,
    dailyKmLimit: 150,
    overageFeePerKm: 2000,
    lateFeePerHour: 35000,
    deliveryFeePerKm: 10000,
    description: "Xe tay ga cao cấp 160cc phanh ABS 2 kênh, Smartkey chống trộm và cốp rộng.",
    features: ["Phanh ABS 2 kênh", "Smartkey", "Sạc USB-C", "Động cơ eSP+"],
    colors: ["Trắng Đen", "Đen Nhám", "Xám Xi Măng"],
    trims: ["ABS Đặc biệt", "ABS Thể thao"]
  },
  {
    typeCode: "MOTORBIKE",
    brand: "Yamaha",
    model: "NVX 155",
    imageUrl: "/vehicles/yamaha-nvx155.jpg",
    transmission: "AUTO",
    fuelType: "GASOLINE",
    seats: 2,
    supportedModes: "SELF_DRIVE",
    hourlyRate: 35000,
    dailyRate: 165000,
    driverHourlyRate: 0,
    driverDailyRate: 0,
    securityDepositAmount: 1500000,
    dailyKmLimit: 150,
    overageFeePerKm: 2000,
    lateFeePerHour: 30000,
    deliveryFeePerKm: 10000,
    description: "Tay ga thể thao van biến thiên VVA bốc máy, phanh ABS bánh trước và phuộc bình dầu.",
    features: ["Động cơ VVA 155cc", "Phanh ABS", "Phuộc bình dầu", "Smartkey Y-Connect"],
    colors: ["Đen Đỏ GP", "Xanh GP", "Xám Nhám"],
    trims: ["VVA ABS", "SP Racing"]
  },
  {
    typeCode: "MOTO_EV",
    brand: "VinFast",
    model: "Feliz S",
    imageUrl: "/vehicles/vinfast-feliz.jpg",
    transmission: "AUTO",
    fuelType: "ELECTRIC",
    seats: 2,
    supportedModes: "SELF_DRIVE",
    hourlyRate: 30000,
    dailyRate: 135000,
    driverHourlyRate: 0,
    driverDailyRate: 0,
    securityDepositAmount: 1000000,
    dailyKmLimit: 140,
    overageFeePerKm: 1500,
    lateFeePerHour: 25000,
    deliveryFeePerKm: 8000,
    description: "Xe máy điện pin LFP đi được gần 198km/lần sạc, chống nước IP67 an toàn.",
    features: ["Pin LFP 198km", "Chống nước IP67", "Cốp 25L", "Kèm sạc nhanh"],
    colors: ["Xanh Rêu", "Trắng Ngọc", "Đen Nhám"],
    trims: ["LFP Smart", "City EV"]
  },
  {
    typeCode: "MOTO_EV",
    brand: "VinFast",
    model: "Evo200",
    imageUrl: "/vehicles/vinfast-evo200.jpg",
    transmission: "AUTO",
    fuelType: "ELECTRIC",
    seats: 2,
    supportedModes: "SELF_DRIVE",
    hourlyRate: 25000,
    dailyRate: 115000,
    driverHourlyRate: 0,
    driverDailyRate: 0,
    securityDepositAmount: 1000000,
    dailyKmLimit: 130,
    overageFeePerKm: 1500,
    lateFeePerHour: 20000,
    deliveryFeePerKm: 8000,
    description: "Xe máy điện gọn nhẹ dễ lái trong phố, đi xa tới 203km/sạc.",
    features: ["Pin LFP 203km", "Không cần bằng A1 bản Lite", "Cốp 22L", "Định vị GPS"],
    colors: ["Xám Bạc", "Vàng Năng Động", "Trắng Ngà"],
    trims: ["Lite", "Standard"]
  },
  {
    typeCode: "MOTO_MANUAL",
    brand: "Honda",
    model: "CB500X",
    imageUrl: "/vehicles/honda-cb500x.jpg",
    transmission: "MANUAL",
    fuelType: "GASOLINE",
    seats: 2,
    supportedModes: "SELF_DRIVE",
    hourlyRate: 85000,
    dailyRate: 460000,
    driverHourlyRate: 0,
    driverDailyRate: 0,
    securityDepositAmount: 3500000,
    dailyKmLimit: 260,
    overageFeePerKm: 3000,
    lateFeePerHour: 60000,
    deliveryFeePerKm: 15000,
    description: "Mô tô Adventure touring 2 xy-lanh 471cc, phuộc hành trình ngược Showa, phanh ABS 2 kênh.",
    features: ["471cc 2 xy-lanh", "Côn tay 6 cấp", "Phanh ABS đôi", "Bộ thùng touring"],
    colors: ["Xanh Lính Đen", "Đỏ Đen", "Đen Nhám"],
    trims: ["ABS Touring", "Adventure Pack"]
  }
];

type CityHub = {
  city: string;
  carPrefix: string;
  motoPrefix: string;
  blockOffset: number;
  count: number;
  hubs: { address: string; lat: number; lng: number }[];
};

const CITY_HUBS: CityHub[] = [
  {
    city: "Hà Nội",
    carPrefix: "30K",
    motoPrefix: "29P1",
    blockOffset: 100,
    count: 36,
    hubs: [
      { address: "Bãi xe GoRent Hoàn Kiếm - 18 Lý Thường Kiệt, Hà Nội", lat: 21.0245, lng: 105.8548 },
      { address: "Trạm GoRent Cầu Giấy - 110 Trần Duy Hưng, Hà Nội", lat: 21.0112, lng: 105.7985 },
      { address: "Trạm GoRent Tây Hồ - 68 Lạc Long Quân, Hà Nội", lat: 21.0648, lng: 105.8124 },
      { address: "Điểm giao nhận Sân bay Nội Bài - Sóc Sơn, Hà Nội", lat: 21.2187, lng: 105.8042 },
      { address: "Trạm GoRent Nam Từ Liêm - KĐT Vinhomes Smart City, Hà Nội", lat: 21.0054, lng: 105.7448 },
      { address: "Bãi xe GoRent Long Biên - KĐT Vinhomes Riverside, Hà Nội", lat: 21.0528, lng: 105.9135 }
    ]
  },
  {
    city: "TP.HCM",
    carPrefix: "51L",
    motoPrefix: "59X3",
    blockOffset: 200,
    count: 30,
    hubs: [
      { address: "Bãi xe GoRent Quận 1 - 72 Lê Thánh Tôn, TP.HCM", lat: 10.7785, lng: 106.7019 },
      { address: "Khu biệt thự Thảo Điền, TP. Thủ Đức, TP.HCM", lat: 10.8045, lng: 106.7342 },
      { address: "Khu đô thị Phú Mỹ Hưng, Quận 7, TP.HCM", lat: 10.7289, lng: 106.7186 },
      { address: "Bãi xe GoRent Tân Bình - Sân bay Tân Sơn Nhất, TP.HCM", lat: 10.8142, lng: 106.6638 },
      { address: "Trạm GoRent Bình Thạnh - 195 Điện Biên Phủ, TP.HCM", lat: 10.7998, lng: 106.7118 },
      { address: "Trạm GoRent Quận 3 - 210 Võ Thị Sáu, TP.HCM", lat: 10.7851, lng: 106.6879 }
    ]
  },
  {
    city: "Đà Nẵng",
    carPrefix: "43A",
    motoPrefix: "43D1",
    blockOffset: 300,
    count: 18,
    hubs: [
      { address: "Bãi xe GoRent Hải Châu - 45 Bạch Đằng, Đà Nẵng", lat: 16.0695, lng: 108.2248 },
      { address: "Trạm GoRent Sơn Trà - 120 Võ Nguyên Giáp, Đà Nẵng", lat: 16.0618, lng: 108.2465 },
      { address: "Điểm đón Sân bay Quốc tế Đà Nẵng - Thanh Khê, Đà Nẵng", lat: 16.0544, lng: 108.1995 },
      { address: "Trạm GoRent Ngũ Hành Sơn - 88 Trường Sa, Đà Nẵng", lat: 16.0124, lng: 108.2612 }
    ]
  },
  {
    city: "Nha Trang",
    carPrefix: "79A",
    motoPrefix: "79N2",
    blockOffset: 400,
    count: 12,
    hubs: [
      { address: "Trạm GoRent Trần Phú - 62 Trần Phú, Lộc Thọ, Nha Trang", lat: 12.2388, lng: 109.1967 },
      { address: "Bãi xe GoRent Vĩnh Hải - 15 Phạm Văn Đồng, Nha Trang", lat: 12.2734, lng: 109.2014 },
      { address: "Điểm đón Sân bay Cam Ranh - Khánh Hòa, Nha Trang", lat: 11.9982, lng: 109.2194 }
    ]
  },
  {
    city: "Phú Quốc",
    carPrefix: "68A",
    motoPrefix: "68P1",
    blockOffset: 500,
    count: 12,
    hubs: [
      { address: "Trạm GoRent Dương Đông - 90 Trần Hưng Đạo, Phú Quốc", lat: 10.2055, lng: 103.9635 },
      { address: "Điểm đón Bãi Trường - Dương Tơ, Phú Quốc", lat: 10.1456, lng: 103.9722 },
      { address: "Trạm GoRent Sunset Town - An Thới, Phú Quốc", lat: 10.0298, lng: 104.0045 }
    ]
  }
];

export function buildExtraSeedVehicles(typeMap: Map<string, string>, partnerOwnerIds: string[]) {
  const result = [];

  for (const region of CITY_HUBS) {
    for (let i = 0; i < region.count; i += 1) {
      const template =
        VEHICLE_TEMPLATES[(i + Math.floor(region.blockOffset / 50)) % VEHICLE_TEMPLATES.length];
      const hub = region.hubs[i % region.hubs.length];
      const isMoto =
        template.typeCode === "MOTORBIKE" ||
        template.typeCode === "MOTO_EV" ||
        template.typeCode === "MOTO_MANUAL";
      const prefix = isMoto ? region.motoPrefix : region.carPrefix;
      const serial = region.blockOffset + 100 + i;
      const suffix = String(((i * 7 + 11) % 90) + 10).padStart(2, "0");
      const plateNumber = `${prefix}-${serial}.${suffix}`;

      const isPartner = i % 3 !== 0 && partnerOwnerIds.length > 0;
      const ownerId = isPartner ? partnerOwnerIds[i % partnerOwnerIds.length] : null;
      const trim = template.trims[i % template.trims.length];
      const color = template.colors[i % template.colors.length];
      const year = 2023 + (i % 3);
      const rateAdjust = (i % 4) * (isMoto ? 5000 : 30000);
      const ratingAvg = Number((4.82 + ((i * 3) % 18) * 0.01).toFixed(2));
      const totalRentals = 12 + ((i * 9 + region.blockOffset) % 64);

      result.push({
        plateNumber,
        ownershipType: isPartner ? ("PARTNER" as const) : ("PLATFORM" as const),
        ownerId,
        vehicleTypeId: typeMap.get(template.typeCode)!,
        brand: template.brand,
        model: `${template.model} ${trim}`,
        year,
        color,
        transmission: template.transmission,
        fuelType: template.fuelType,
        seats: template.seats,
        supportedModes: "BOTH" as const,
        supportsDelivery: true,
        hourlyRate: template.hourlyRate + Math.round(rateAdjust / 4),
        dailyRate: template.dailyRate + rateAdjust,
        driverHourlyRate: template.driverHourlyRate > 0 ? template.driverHourlyRate : isMoto ? 45000 : 65000,
        driverDailyRate: template.driverDailyRate > 0 ? template.driverDailyRate : isMoto ? 300000 : 450000,
        bookingDepositRate: 0.3,
        securityDepositAmount: template.securityDepositAmount,
        dailyKmLimit: template.dailyKmLimit,
        overageFeePerKm: template.overageFeePerKm,
        lateFeePerHour: template.lateFeePerHour,
        deliveryFeePerKm: template.deliveryFeePerKm,
        pickupAddress: hub.address,
        pickupLat: Number((hub.lat + ((i % 5) - 2) * 0.0025).toFixed(4)),
        pickupLng: Number((hub.lng + ((i % 5) - 2) * 0.0025).toFixed(4)),
        description: `${template.description} Giao xe nhanh tại khu vực ${region.city}.`,
        features: template.features,
        registrationStatus: "APPROVED" as const,
        isActive: true,
        ratingAvg,
        totalRentals,
        imageUrl: template.imageUrl
      });
    }
  }

  return result;
}
