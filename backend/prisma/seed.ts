import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { buildExtraSeedVehicles } from "./extra-vehicles";

const prisma = new PrismaClient();

const permissionCatalog = [
  ["dashboard.view", "Xem dashboard"],
  ["rentals.view", "Xem đơn thuê xe"],
  ["rentals.manage", "Điều phối & xử lý đơn thuê"],
  ["owners.view", "Xem chủ xe đối tác"],
  ["owners.review", "Duyệt chủ xe đối tác"],
  ["drivers.view", "Xem tài xế"],
  ["drivers.review", "Duyệt tài xế"],
  ["kyc.view", "Xem hồ sơ KYC khách thuê"],
  ["kyc.review", "Duyệt hồ sơ KYC khách thuê"],
  ["documents.view", "Xem tài liệu"],
  ["documents.review", "Duyệt tài liệu"],
  ["vehicles.view", "Xem phương tiện"],
  ["vehicles.review", "Duyệt phương tiện"],
  ["finance.view", "Xem tài chính"],
  ["finance.manage", "Quản lý tài chính"],
  ["taxes.manage", "Quản lý cấu hình thuế"],
  ["expenses.manage", "Quản lý chi phí vận hành"],
  ["support.manage", "Xử lý hỗ trợ"],
  ["safety.manage", "Xử lý SOS"],
  ["users.view", "Xem người dùng"],
  ["users.manage", "Quản lý người dùng"],
  ["pricing.manage", "Quản lý giá, phụ phí và khuyến mãi"],
  ["access.manage", "Quản lý phân quyền"],
  ["audit.view", "Xem audit log"]
] as const;

const defaultRolePermissions: Record<string, readonly string[]> = {
  ADMIN: permissionCatalog.map(([key]) => key)
};

async function ensureRole(userId: string, roleName: string) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId, roleId: role.id } },
    update: {},
    create: { userId, roleId: role.id }
  });
}

async function main() {
  const roles = [
    ["CUSTOMER", "Khách hàng"],
    ["OWNER", "Chủ xe đối tác"],
    ["DRIVER", "Tài xế / Giao nhận"],
    ["ADMIN", "Quản trị viên"]
  ] as const;

  for (const [name, label] of roles) {
    await prisma.role.upsert({
      where: { name },
      update: { label },
      create: { name, label }
    });
  }

  for (const deprecatedRoleName of ["ACCOUNTANT", "OPERATOR", "SUPPORT"]) {
    const deprecatedRole = await prisma.role.findUnique({
      where: { name: deprecatedRoleName },
      include: { users: { select: { userId: true } } }
    });
    if (deprecatedRole) {
      for (const { userId } of deprecatedRole.users) {
        await ensureRole(userId, "ADMIN");
      }
      await prisma.role.delete({ where: { id: deprecatedRole.id } });
    }
  }

  for (const [key, label] of permissionCatalog) {
    await prisma.permission.upsert({
      where: { key },
      update: { label },
      create: { key, label }
    });
  }

  const allRoles = await prisma.role.findMany();
  const allPerms = await prisma.permission.findMany();
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));
  for (const role of allRoles) {
    const keys = defaultRolePermissions[role.name];
    if (!keys) continue;
    for (const key of keys) {
      const permissionId = permByKey.get(key);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId }
      });
    }
  }

  const vehicleTypes = [
    {
      code: "MOTORBIKE",
      name: "Xe máy tay ga",
      category: "MOTORBIKE" as const,
      capacity: 2,
      requiredLicenseClass: "A1",
      defaultHourlyRate: 35000,
      defaultDailyRate: 150000,
      defaultDeposit: 1000000
    },
    {
      code: "CAR4",
      name: "Ô tô 4-5 chỗ",
      category: "CAR" as const,
      capacity: 5,
      requiredLicenseClass: "B1",
      defaultHourlyRate: 120000,
      defaultDailyRate: 750000,
      defaultDeposit: 3000000
    },
    {
      code: "SUV",
      name: "SUV 5 chỗ gầm cao",
      category: "CAR" as const,
      capacity: 5,
      requiredLicenseClass: "B1",
      defaultHourlyRate: 160000,
      defaultDailyRate: 1100000,
      defaultDeposit: 5000000
    },
    {
      code: "CAR7",
      name: "Ô tô 7 chỗ MPV",
      category: "CAR" as const,
      capacity: 7,
      requiredLicenseClass: "B1",
      defaultHourlyRate: 180000,
      defaultDailyRate: 1300000,
      defaultDeposit: 5000000
    },
    {
      code: "EV_CAR",
      name: "Ô tô điện thông minh",
      category: "CAR" as const,
      capacity: 5,
      requiredLicenseClass: "B1",
      defaultHourlyRate: 150000,
      defaultDailyRate: 950000,
      defaultDeposit: 4000000
    },
    {
      code: "PICKUP",
      name: "Xe bán tải",
      category: "CAR" as const,
      capacity: 5,
      requiredLicenseClass: "B2",
      defaultHourlyRate: 170000,
      defaultDailyRate: 1200000,
      defaultDeposit: 5000000
    },
    {
      code: "MOTO_MANUAL",
      name: "Mô tô côn tay & Phân khối lớn",
      category: "MOTORBIKE" as const,
      capacity: 2,
      requiredLicenseClass: "A2",
      defaultHourlyRate: 80000,
      defaultDailyRate: 450000,
      defaultDeposit: 3500000
    },
    {
      code: "MOTO_EV",
      name: "Xe máy điện thông minh",
      category: "MOTORBIKE" as const,
      capacity: 2,
      requiredLicenseClass: "A1",
      defaultHourlyRate: 25000,
      defaultDailyRate: 120000,
      defaultDeposit: 1000000
    },
    {
      code: "LUXURY_SEDAN",
      name: "Sedan hạng sang cao cấp",
      category: "CAR" as const,
      capacity: 5,
      requiredLicenseClass: "B1",
      defaultHourlyRate: 280000,
      defaultDailyRate: 1950000,
      defaultDeposit: 8000000
    },
    {
      code: "SUV7",
      name: "SUV 7 chỗ cỡ lớn cao cấp",
      category: "CAR" as const,
      capacity: 7,
      requiredLicenseClass: "B1",
      defaultHourlyRate: 230000,
      defaultDailyRate: 1550000,
      defaultDeposit: 6000000
    }
  ];

  const typeMap = new Map<string, string>();
  for (const item of vehicleTypes) {
    const vt = await prisma.vehicleType.upsert({
      where: { code: item.code },
      update: item,
      create: item
    });
    typeMap.set(item.code, vt.id);
  }

  await prisma.pricingContext.upsert({
    where: { id: "GLOBAL" },
    create: { id: "GLOBAL", weatherCondition: "NORMAL" },
    update: {}
  });

  const taxRules = [
    {
      code: "VAT_OUTPUT_STD",
      name: "Thuế GTGT đầu ra (10%)",
      taxType: "OUTPUT_VAT" as const,
      rate: 0.1,
      appliesTo: "PLATFORM_REVENUE",
      taxInclusive: true
    },
    {
      code: "PARTNER_VAT_INDIVIDUAL",
      name: "Thuế GTGT khấu trừ hộ chủ xe cá nhân (5%)",
      taxType: "PARTNER_VAT_WITHHOLD" as const,
      rate: 0.05,
      appliesTo: "INDIVIDUAL_PARTNER",
      taxInclusive: false
    },
    {
      code: "PARTNER_PIT_INDIVIDUAL",
      name: "Thuế TNCN khấu trừ hộ chủ xe cá nhân (5%)",
      taxType: "PARTNER_PIT_WITHHOLD" as const,
      rate: 0.05,
      appliesTo: "INDIVIDUAL_PARTNER",
      taxInclusive: false
    },
    {
      code: "DRIVER_WITHHOLD_FREELANCE",
      name: "Thuế khấu trừ hộ tài xế tự do (4.5%)",
      taxType: "DRIVER_WITHHOLDING" as const,
      rate: 0.045,
      appliesTo: "FREELANCE_DRIVER",
      taxInclusive: false
    }
  ];
  for (const rule of taxRules) {
    await prisma.taxRule.upsert({
      where: { code: rule.code },
      update: rule,
      create: rule
    });
  }

  const surchargeRules = [
    {
      name: "Phụ phí cuối tuần",
      type: "WEEKEND" as const,
      multiplier: 1.15,
      fixedAmount: 0,
      daysOfWeek: "0,6"
    },
    {
      name: "Giao nhận xe ngoài giờ (22h-06h)",
      type: "OUT_OF_HOURS" as const,
      multiplier: 1,
      fixedAmount: 50000,
      startMinute: 22 * 60,
      endMinute: 6 * 60
    },
    {
      name: "Phụ phí thời tiết mưa lớn",
      type: "WEATHER" as const,
      multiplier: 1.05,
      fixedAmount: 0,
      weatherConditions: "RAIN,HEAVY_RAIN,FLOOD"
    }
  ];
  for (const rule of surchargeRules) {
    const existing = await prisma.surchargeRule.findFirst({
      where: { name: rule.name, vehicleTypeId: null }
    });
    if (existing) await prisma.surchargeRule.update({ where: { id: existing.id }, data: rule });
    else await prisma.surchargeRule.create({ data: rule });
  }

  const adminPhone = process.env.DEFAULT_ADMIN_PHONE ?? "0900000000";
  const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD ?? "Admin@123456";
  const adminHash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { phone: adminPhone },
    update: { username: "admin", passwordHash: adminHash, fullName: "Quản trị viên GoRent" },
    create: {
      username: "admin",
      phone: adminPhone,
      email: "admin@gorent.local",
      passwordHash: adminHash,
      fullName: "Quản trị viên GoRent"
    }
  });
  await ensureRole(admin.id, "ADMIN");

  const customerHash = await bcrypt.hash("Customer@123", 12);
  const demoCustomer = await prisma.user.upsert({
    where: { phone: "0911111111" },
    update: { username: "khachhang", passwordHash: customerHash, fullName: "Nguyễn Minh Khách" },
    create: {
      username: "khachhang",
      phone: "0911111111",
      email: "khachhang@gorent.local",
      passwordHash: customerHash,
      fullName: "Nguyễn Minh Khách"
    }
  });
  await ensureRole(demoCustomer.id, "CUSTOMER");
  await prisma.customerProfile.upsert({
    where: { userId: demoCustomer.id },
    update: {},
    create: { userId: demoCustomer.id }
  });
  await prisma.customerWallet.upsert({
    where: { userId: demoCustomer.id },
    update: {},
    create: { userId: demoCustomer.id, availableBalance: 15000000 }
  });
  const existingKyc = await prisma.customerDocument.findFirst({
    where: { userId: demoCustomer.id, type: "DRIVER_LICENSE" }
  });
  if (!existingKyc) {
    await prisma.customerDocument.createMany({
      data: [
        {
          userId: demoCustomer.id,
          type: "IDENTITY",
          documentNumber: "079095001234",
          fileUrl: "https://placehold.co/600x360/png?text=CCCD+Verified",
          status: "APPROVED",
          reviewedById: admin.id,
          reviewedAt: new Date(),
          verifiedAt: new Date()
        },
        {
          userId: demoCustomer.id,
          type: "DRIVER_LICENSE",
          documentNumber: "790123456789",
          licenseClass: "B2",
          fileUrl: "https://placehold.co/600x360/png?text=GPLX+B2+Verified",
          status: "APPROVED",
          expiresAt: new Date("2032-12-31T00:00:00Z"),
          reviewedById: admin.id,
          reviewedAt: new Date(),
          verifiedAt: new Date()
        }
      ]
    });
  }

  const ownerHash = await bcrypt.hash("Owner@123", 12);
  const demoOwnerUser = await prisma.user.upsert({
    where: { phone: "0922222222" },
    update: { username: "chuxe", passwordHash: ownerHash, fullName: "Trần Anh Chủ Xe" },
    create: {
      username: "chuxe",
      phone: "0922222222",
      email: "chuxe@gorent.local",
      passwordHash: ownerHash,
      fullName: "Trần Anh Chủ Xe"
    }
  });
  await ensureRole(demoOwnerUser.id, "CUSTOMER");
  await ensureRole(demoOwnerUser.id, "OWNER");
  await prisma.customerProfile.upsert({
    where: { userId: demoOwnerUser.id },
    update: {},
    create: { userId: demoOwnerUser.id }
  });
  const demoOwner = await prisma.ownerProfile.upsert({
    where: { userId: demoOwnerUser.id },
    update: { verificationStatus: "APPROVED" },
    create: {
      userId: demoOwnerUser.id,
      businessName: "Minh Anh Auto Partner",
      identityNumber: "079088009999",
      taxCode: "8492019283",
      taxProfileType: "INDIVIDUAL",
      commissionRate: 0.15,
      verificationStatus: "APPROVED",
      approvedAt: new Date()
    }
  });
  await prisma.ownerWallet.upsert({
    where: { ownerId: demoOwner.id },
    update: {},
    create: { ownerId: demoOwner.id }
  });

  const partner2User = await prisma.user.upsert({
    where: { phone: "0944444444" },
    update: { passwordHash: ownerHash, fullName: "Hoàng Quốc Phát" },
    create: {
      phone: "0944444444",
      email: "hoangphat@gorent.local",
      passwordHash: ownerHash,
      fullName: "Hoàng Quốc Phát"
    }
  });
  await ensureRole(partner2User.id, "CUSTOMER");
  await ensureRole(partner2User.id, "OWNER");
  await prisma.customerProfile.upsert({
    where: { userId: partner2User.id },
    update: {},
    create: { userId: partner2User.id }
  });
  const partnerHoangPhat = await prisma.ownerProfile.upsert({
    where: { userId: partner2User.id },
    update: { verificationStatus: "APPROVED" },
    create: {
      userId: partner2User.id,
      businessName: "Hoàng Phát Mobility Solutions",
      identityNumber: "079088007777",
      taxCode: "8492019284",
      taxProfileType: "INDIVIDUAL",
      commissionRate: 0.12,
      verificationStatus: "APPROVED",
      approvedAt: new Date()
    }
  });
  await prisma.ownerWallet.upsert({
    where: { ownerId: partnerHoangPhat.id },
    update: {},
    create: { ownerId: partnerHoangPhat.id }
  });

  const partner3User = await prisma.user.upsert({
    where: { phone: "0955555555" },
    update: { passwordHash: ownerHash, fullName: "Võ Thị Bích Thuận" },
    create: {
      phone: "0955555555",
      email: "thuanphat@gorent.local",
      passwordHash: ownerHash,
      fullName: "Võ Thị Bích Thuận"
    }
  });
  await ensureRole(partner3User.id, "CUSTOMER");
  await ensureRole(partner3User.id, "OWNER");
  await prisma.customerProfile.upsert({
    where: { userId: partner3User.id },
    update: {},
    create: { userId: partner3User.id }
  });
  const partnerThuanPhat = await prisma.ownerProfile.upsert({
    where: { userId: partner3User.id },
    update: { verificationStatus: "APPROVED" },
    create: {
      userId: partner3User.id,
      businessName: "Thuận Phát Moto & Car Rental",
      identityNumber: "079088006666",
      taxCode: "8492019285",
      taxProfileType: "INDIVIDUAL",
      commissionRate: 0.15,
      verificationStatus: "APPROVED",
      approvedAt: new Date()
    }
  });
  await prisma.ownerWallet.upsert({
    where: { ownerId: partnerThuanPhat.id },
    update: {},
    create: { ownerId: partnerThuanPhat.id }
  });

  const driverHash = await bcrypt.hash("Driver@123", 12);
  const staffDriverUser = await prisma.user.upsert({
    where: { phone: "0933333333" },
    update: { username: "taixe", passwordHash: driverHash, fullName: "Lê Văn Tài Xế" },
    create: {
      username: "taixe",
      phone: "0933333333",
      email: "taixe@gorent.local",
      passwordHash: driverHash,
      fullName: "Lê Văn Tài Xế"
    }
  });
  await ensureRole(staffDriverUser.id, "CUSTOMER");
  await ensureRole(staffDriverUser.id, "DRIVER");
  await prisma.customerProfile.upsert({
    where: { userId: staffDriverUser.id },
    update: {},
    create: { userId: staffDriverUser.id }
  });
  const staffDriver = await prisma.driverProfile.upsert({
    where: { userId: staffDriverUser.id },
    update: {
      verificationStatus: "APPROVED",
      onlineStatus: "ONLINE",
      experienceYears: 6,
      bio: "Tài xế công ty chuyên phục vụ đưa đón sân bay, đi tỉnh & giao nhận xe chuẩn 5 sao.",
      languages: "Tiếng Việt, Tiếng Anh cơ bản",
      supportsPrivateDriver: true,
      transmissionSupported: "BOTH",
      privateHourlyRate: 150000,
      privateDailyRate: 1200000,
      privateIntercityRate: 1500000
    },
    create: {
      userId: staffDriverUser.id,
      licenseNumber: "790998877665",
      licenseClass: "D",
      identityNumber: "079090005555",
      employmentType: "COMPANY_STAFF",
      verificationStatus: "APPROVED",
      onlineStatus: "ONLINE",
      ratingAvg: 4.92,
      totalRentals: 145,
      experienceYears: 6,
      bio: "Tài xế công ty chuyên phục vụ đưa đón sân bay, đi tỉnh & giao nhận xe chuẩn 5 sao.",
      languages: "Tiếng Việt, Tiếng Anh cơ bản",
      supportsPrivateDriver: true,
      transmissionSupported: "BOTH",
      privateHourlyRate: 150000,
      privateDailyRate: 1200000,
      privateIntercityRate: 1500000,
      approvedAt: new Date()
    }
  });
  await prisma.driverWallet.upsert({
    where: { driverId: staffDriver.id },
    update: {},
    create: { driverId: staffDriver.id }
  });
  await prisma.driverLocation.upsert({
    where: { driverId: staffDriver.id },
    update: { lat: 10.7769, lng: 106.7009 },
    create: { driverId: staffDriver.id, lat: 10.7769, lng: 106.7009 }
  });

  const vipDriverUser = await prisma.user.upsert({
    where: { phone: "0933333334" },
    update: { passwordHash: driverHash, fullName: "Nguyễn Văn Hùng" },
    create: {
      phone: "0933333334",
      email: "vipdriver@gorent.local",
      passwordHash: driverHash,
      fullName: "Nguyễn Văn Hùng"
    }
  });
  await ensureRole(vipDriverUser.id, "CUSTOMER");
  await ensureRole(vipDriverUser.id, "DRIVER");
  await prisma.customerProfile.upsert({
    where: { userId: vipDriverUser.id },
    update: {},
    create: { userId: vipDriverUser.id }
  });
  const vipDriver = await prisma.driverProfile.upsert({
    where: { userId: vipDriverUser.id },
    update: {
      verificationStatus: "APPROVED",
      onlineStatus: "ONLINE",
      experienceYears: 8,
      bio: "8 năm cầm lái Mercedes, Porsche, Land Rover; tác phong Vest VIP, thông thạo tiếng Anh & ký NDA.",
      languages: "Tiếng Việt, Tiếng Anh",
      supportsPrivateDriver: true,
      transmissionSupported: "BOTH",
      privateHourlyRate: 150000,
      privateDailyRate: 1200000,
      privateIntercityRate: 1500000
    },
    create: {
      userId: vipDriverUser.id,
      licenseNumber: "790887766554",
      licenseClass: "D",
      identityNumber: "079088004444",
      employmentType: "FREELANCE_PARTNER",
      verificationStatus: "APPROVED",
      onlineStatus: "ONLINE",
      ratingAvg: 4.98,
      totalRentals: 280,
      experienceYears: 8,
      bio: "8 năm cầm lái Mercedes, Porsche, Land Rover; tác phong Vest VIP, thông thạo tiếng Anh & ký NDA.",
      languages: "Tiếng Việt, Tiếng Anh",
      supportsPrivateDriver: true,
      transmissionSupported: "BOTH",
      privateHourlyRate: 150000,
      privateDailyRate: 1200000,
      privateIntercityRate: 1500000,
      approvedAt: new Date()
    }
  });
  await prisma.driverWallet.upsert({
    where: { driverId: vipDriver.id },
    update: {},
    create: { driverId: vipDriver.id }
  });
  await prisma.driverLocation.upsert({
    where: { driverId: vipDriver.id },
    update: { lat: 10.7952, lng: 106.7218 },
    create: { driverId: vipDriver.id, lat: 10.7952, lng: 106.7218 }
  });

  const seedVehicles = [
    {
      plateNumber: "51K-888.01",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("EV_CAR")!,
      brand: "VinFast",
      model: "VF 8 Plus",
      year: 2025,
      color: "Xanh ngọc",
      transmission: "AUTO" as const,
      fuelType: "ELECTRIC" as const,
      seats: 5,
      supportedModes: "BOTH" as const,
      supportsDelivery: true,
      hourlyRate: 180000,
      dailyRate: 1150000,
      driverHourlyRate: 60000,
      driverDailyRate: 400000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 5000000,
      dailyKmLimit: 300,
      overageFeePerKm: 4000,
      lateFeePerHour: 120000,
      deliveryFeePerKm: 15000,
      pickupAddress: "Bãi xe GoRent Quận 1 - 72 Lê Thánh Tôn, TP.HCM",
      pickupLat: 10.7782,
      pickupLng: 106.7018,
      description:
        "Xe điện VF 8 đội xe GoRent, pin 87.7kWh quãng đường 471km, hỗ trợ tự lái hoặc có tài xế, giao xe tận nơi.",
      features: ["Pin 87.7kWh", "Camera 360", "ADAS", "Sạc nhanh 250kW", "VETC"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.96,
      totalRentals: 58,
      imageUrl: "/vehicles/vinfast-vf8.jpg"
    },
    {
      plateNumber: "51K-345.12",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("EV_CAR")!,
      brand: "VinFast",
      model: "VF 5 Plus",
      year: 2024,
      color: "Trắng nóc xanh",
      transmission: "AUTO" as const,
      fuelType: "ELECTRIC" as const,
      seats: 5,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 95000,
      dailyRate: 650000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 3000000,
      dailyKmLimit: 250,
      overageFeePerKm: 3000,
      lateFeePerHour: 80000,
      deliveryFeePerKm: 12000,
      pickupAddress: "Bãi xe GoRent Quận 1 - 72 Lê Thánh Tôn, TP.HCM",
      pickupLat: 10.7782,
      pickupLng: 106.7018,
      description:
        "Xe điện đô thị nhỏ gọn, tiết kiệm chi phí, pin 37.23kWh di chuyển 326km/lần sạc, lướt êm và dễ đỗ xe.",
      features: ["Pin 37.23kWh", "Quãng đường 326km", "Cảm biến lùi", "Cruise Control", "Apple CarPlay"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.89,
      totalRentals: 42,
      imageUrl: "/vehicles/vinfast-vf5.jpg"
    },
    {
      plateNumber: "51K-777.02",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("CAR7")!,
      brand: "Toyota",
      model: "Innova Cross Hybrid",
      year: 2025,
      color: "Trắng ngọc trai",
      transmission: "AUTO" as const,
      fuelType: "HYBRID" as const,
      seats: 7,
      supportedModes: "BOTH" as const,
      supportsDelivery: true,
      hourlyRate: 190000,
      dailyRate: 1250000,
      driverHourlyRate: 60000,
      driverDailyRate: 420000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 5000000,
      dailyKmLimit: 300,
      overageFeePerKm: 4000,
      lateFeePerHour: 130000,
      deliveryFeePerKm: 15000,
      pickupAddress: "Bãi xe GoRent Tân Bình - Gần Sân bay Tân Sơn Nhất",
      pickupLat: 10.8135,
      pickupLng: 106.6634,
      description:
        "MPV 7 chỗ thế hệ mới động cơ Hybrid 2.0L siêu êm, tiêu thụ chỉ 4.35L/100km, cốp rộng rãi đón khách sân bay.",
      features: ["7 chỗ", "Hybrid", "Cửa sổ trời", "Apple CarPlay", "Camera lùi"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.95,
      totalRentals: 63,
      imageUrl: "/vehicles/toyota-innova-cross.jpg"
    },
    {
      plateNumber: "51K-678.90",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("SUV7")!,
      brand: "Hyundai",
      model: "Santa Fe Calligraphy",
      year: 2024,
      color: "Đen Phantom",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 7,
      supportedModes: "BOTH" as const,
      supportsDelivery: true,
      hourlyRate: 230000,
      dailyRate: 1550000,
      driverHourlyRate: 70000,
      driverDailyRate: 480000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 6000000,
      dailyKmLimit: 350,
      overageFeePerKm: 5000,
      lateFeePerHour: 150000,
      deliveryFeePerKm: 16000,
      pickupAddress: "Bãi xe GoRent Tân Bình - Gần Sân bay Tân Sơn Nhất",
      pickupLat: 10.8135,
      pickupLng: 106.6634,
      description:
        "SUV 7 chỗ cỡ lớn phiên bản Calligraphy cao cấp nhất, dẫn động 4 bánh HTRAC, ghế da Nappa làm mát và sưởi.",
      features: [
        "HTRAC 4 bánh",
        "Gói an toàn SmartSense",
        "Ghế da Nappa làm mát",
        "Âm thanh Bose 12 loa",
        "Cần số điện tử"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.94,
      totalRentals: 31,
      imageUrl: "/vehicles/hyundai-santafe.jpg"
    },
    {
      plateNumber: "51K-567.89",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("SUV")!,
      brand: "Mazda",
      model: "CX-5 2.0L Premium",
      year: 2024,
      color: "Đỏ Soul Red",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 5,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 140000,
      dailyRate: 950000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 4000000,
      dailyKmLimit: 300,
      overageFeePerKm: 3500,
      lateFeePerHour: 100000,
      deliveryFeePerKm: 12000,
      pickupAddress: "Trạm GoRent Bình Thạnh - 195 Điện Biên Phủ, TP.HCM",
      pickupLat: 10.7981,
      pickupLng: 106.7042,
      description:
        "Crossover 5 chỗ thể thao thiết kế KODO sang trọng, gói an toàn cao cấp i-Activsense, cách âm vượt trội.",
      features: [
        "i-Activsense",
        "Cửa sổ trời",
        "Hiển thị kính lái HUD",
        "Cốp điện rảnh tay",
        "Apple CarPlay"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.93,
      totalRentals: 47,
      imageUrl: "/vehicles/mazda-cx5.jpg"
    },
    {
      plateNumber: "59T1-555.03",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("MOTORBIKE")!,
      brand: "Honda",
      model: "SH 160i ABS",
      year: 2024,
      color: "Đen nhám",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 2,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 40000,
      dailyRate: 180000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 1500000,
      dailyKmLimit: 150,
      overageFeePerKm: 2000,
      lateFeePerHour: 30000,
      deliveryFeePerKm: 10000,
      pickupAddress: "Trạm xe máy GoRent Quận 3 - 210 Võ Thị Sáu, TP.HCM",
      pickupLat: 10.7848,
      pickupLng: 106.6875,
      description:
        "Xe máy tay ga cao cấp phanh ABS 2 kênh, động cơ 4 van eSP+ mạnh mẽ, kèm 2 mũ bảo hiểm chuẩn.",
      features: ["ABS", "Smartkey", "2 Mũ bảo hiểm", "Cổng sạc USB"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.98,
      totalRentals: 72,
      imageUrl: "/vehicles/honda-sh160i.jpg"
    },
    {
      plateNumber: "59M2-123.45",
      ownershipType: "PLATFORM" as const,
      ownerId: null,
      vehicleTypeId: typeMap.get("MOTO_EV")!,
      brand: "VinFast",
      model: "Evo 200 Lite",
      year: 2024,
      color: "Vàng đồng",
      transmission: "AUTO" as const,
      fuelType: "ELECTRIC" as const,
      seats: 2,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 25000,
      dailyRate: 120000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 1000000,
      dailyKmLimit: 120,
      overageFeePerKm: 1500,
      lateFeePerHour: 20000,
      deliveryFeePerKm: 10000,
      pickupAddress: "Trạm xe máy GoRent Quận 3 - 210 Võ Thị Sáu, TP.HCM",
      pickupLat: 10.7848,
      pickupLng: 106.6875,
      description:
        "Xe máy điện thông minh pin LFP an toàn chống cháy nổ, di chuyển tới 205km mỗi lần sạc đầy, vận hành êm ái.",
      features: [
        "Pin LFP chống cháy nổ",
        "Quãng đường 205km",
        "Chống nước chuẩn IP67",
        "Định vị GPS qua App",
        "Kèm sạc chính hãng"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.88,
      totalRentals: 39,
      imageUrl: "/vehicles/vinfast-evo200.jpg"
    },
    {
      plateNumber: "51H-666.04",
      ownershipType: "PARTNER" as const,
      ownerId: demoOwner.id,
      vehicleTypeId: typeMap.get("CAR4")!,
      brand: "Honda",
      model: "City RS",
      year: 2024,
      color: "Đỏ",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 5,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 120000,
      dailyRate: 780000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 3000000,
      dailyKmLimit: 250,
      overageFeePerKm: 3000,
      lateFeePerHour: 90000,
      deliveryFeePerKm: 12000,
      pickupAddress: "Thảo Điền, TP. Thủ Đức, TP.HCM",
      pickupLat: 10.8042,
      pickupLng: 106.7351,
      description: "Xe gia đình chủ xe giữ kỹ, sạch sẽ, giao nhận linh hoạt khu vực Thủ Đức & Quận 2.",
      features: ["Honda Sensing", "Camera hành trình", "Cruise Control", "Bluetooth"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.9,
      totalRentals: 46,
      imageUrl: "/vehicles/honda-city.jpg"
    },
    {
      plateNumber: "51C-999.05",
      ownershipType: "PARTNER" as const,
      ownerId: demoOwner.id,
      vehicleTypeId: typeMap.get("PICKUP")!,
      brand: "Ford",
      model: "Ranger Wildtrak",
      year: 2024,
      color: "Vàng cam",
      transmission: "AUTO" as const,
      fuelType: "DIESEL" as const,
      seats: 5,
      supportedModes: "BOTH" as const,
      supportsDelivery: false,
      hourlyRate: 170000,
      dailyRate: 1200000,
      driverHourlyRate: 65000,
      driverDailyRate: 450000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 5000000,
      dailyKmLimit: 350,
      overageFeePerKm: 4500,
      lateFeePerHour: 120000,
      deliveryFeePerKm: 0,
      pickupAddress: "Khu đô thị Phú Mỹ Hưng, Quận 7, TP.HCM",
      pickupLat: 10.7292,
      pickupLng: 106.7219,
      description: "Bán tải 2 cầu mạnh mẽ đi công tác/du lịch địa hình, yêu cầu bằng B2 trở lên nếu tự lái.",
      features: ["4x4", "Nắp thùng cuộn", "Camera 360", "Cảm biến va chạm"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.95,
      totalRentals: 36,
      imageUrl: "/vehicles/ford-ranger.jpg"
    },
    {
      plateNumber: "51K-912.34",
      ownershipType: "PARTNER" as const,
      ownerId: demoOwner.id,
      vehicleTypeId: typeMap.get("CAR7")!,
      brand: "Kia",
      model: "Carnival Signature 7 chỗ",
      year: 2024,
      color: "Trắng ngọc",
      transmission: "AUTO" as const,
      fuelType: "DIESEL" as const,
      seats: 7,
      supportedModes: "BOTH" as const,
      supportsDelivery: true,
      hourlyRate: 260000,
      dailyRate: 1850000,
      driverHourlyRate: 75000,
      driverDailyRate: 500000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 6000000,
      dailyKmLimit: 350,
      overageFeePerKm: 5000,
      lateFeePerHour: 160000,
      deliveryFeePerKm: 18000,
      pickupAddress: "Khu đô thị Phú Mỹ Hưng, Quận 7, TP.HCM",
      pickupLat: 10.7292,
      pickupLng: 106.7219,
      description:
        "Chuyên cơ mặt đất 7 chỗ VIP, hàng ghế 2 chỉnh điện sưởi/làm mát đệm đỡ bắp chân, cửa lùa điện chống kẹt.",
      features: [
        "Cửa lùa điện",
        "Ghế VIP đệm chân",
        "Động cơ Smartstream D2.2",
        "Cửa sổ trời kép",
        "Âm thanh Bose"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.97,
      totalRentals: 29,
      imageUrl: "/vehicles/kia-carnival.jpg"
    },
    {
      plateNumber: "51K-456.78",
      ownershipType: "PARTNER" as const,
      ownerId: demoOwner.id,
      vehicleTypeId: typeMap.get("CAR7")!,
      brand: "Mitsubishi",
      model: "Xpander Premium",
      year: 2024,
      color: "Nâu rêu",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 7,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 120000,
      dailyRate: 800000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 3500000,
      dailyKmLimit: 280,
      overageFeePerKm: 3000,
      lateFeePerHour: 90000,
      deliveryFeePerKm: 12000,
      pickupAddress: "Nguyễn Thị Thập, Quận 7, TP.HCM",
      pickupLat: 10.735,
      pickupLng: 106.715,
      description:
        "Xe 7 chỗ quốc dân rộng rãi, gầm cao 225mm vượt ngập tốt, tiết kiệm xăng cho cả gia đình về quê cuối tuần.",
      features: ["7 chỗ gầm cao 225mm", "Phanh tay điện tử Auto Hold", "Apple CarPlay", "Camera lùi"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.88,
      totalRentals: 51,
      imageUrl: "/vehicles/mitsubishi-xpander.jpg"
    },
    {
      plateNumber: "51K-789.01",
      ownershipType: "PARTNER" as const,
      ownerId: partnerHoangPhat.id,
      vehicleTypeId: typeMap.get("LUXURY_SEDAN")!,
      brand: "Mercedes-Benz",
      model: "C200 Avantgarde Plus",
      year: 2024,
      color: "Xám Selenite",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 5,
      supportedModes: "BOTH" as const,
      supportsDelivery: true,
      hourlyRate: 280000,
      dailyRate: 1950000,
      driverHourlyRate: 80000,
      driverDailyRate: 550000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 8000000,
      dailyKmLimit: 250,
      overageFeePerKm: 6000,
      lateFeePerHour: 200000,
      deliveryFeePerKm: 20000,
      pickupAddress: "Khu biệt thự Thảo Điền, TP. Thủ Đức, TP.HCM",
      pickupLat: 10.8015,
      pickupLng: 106.7412,
      description:
        "Sedan hạng sang công nghệ Mild-Hybrid EQ Boost, màn hình cảm ứng trung tâm 11.9 inch, hệ thống âm thanh Burmester 3D.",
      features: [
        "Mild-Hybrid EQ Boost",
        "Màn hình OLED 11.9 inch",
        "Đèn Digital Light",
        "Burmester 3D",
        "Đỗ xe chủ động"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 5.0,
      totalRentals: 24,
      imageUrl: "/vehicles/mercedes-c200.jpg"
    },
    {
      plateNumber: "51K-999.88",
      ownershipType: "PARTNER" as const,
      ownerId: partnerHoangPhat.id,
      vehicleTypeId: typeMap.get("EV_CAR")!,
      brand: "VinFast",
      model: "VF 9 Eco (6 chỗ VIP)",
      year: 2025,
      color: "Đen bóng",
      transmission: "AUTO" as const,
      fuelType: "ELECTRIC" as const,
      seats: 6,
      supportedModes: "BOTH" as const,
      supportsDelivery: true,
      hourlyRate: 320000,
      dailyRate: 2200000,
      driverHourlyRate: 85000,
      driverDailyRate: 600000,
      bookingDepositRate: 0.3,
      securityDepositAmount: 8000000,
      dailyKmLimit: 350,
      overageFeePerKm: 6000,
      lateFeePerHour: 200000,
      deliveryFeePerKm: 20000,
      pickupAddress: "Khu biệt thự Thảo Điền, TP. Thủ Đức, TP.HCM",
      pickupLat: 10.8015,
      pickupLng: 106.7412,
      description:
        "E-SUV cỡ lớn đỉnh cao công nghệ, pin 123kWh CATL di chuyển 594km, hàng ghế cơ trưởng massage, cách âm kính 2 lớp.",
      features: [
        "Pin 123kWh CATL",
        "Ghế cơ trưởng massage",
        "ADAS L2+",
        "Màn hình 15.6 inch",
        "Camera 360 3D"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 5.0,
      totalRentals: 21,
      imageUrl: "/vehicles/vinfast-vf9.jpg"
    },
    {
      plateNumber: "51K-234.56",
      ownershipType: "PARTNER" as const,
      ownerId: partnerHoangPhat.id,
      vehicleTypeId: typeMap.get("SUV")!,
      brand: "Toyota",
      model: "Corolla Cross 1.8 HEV",
      year: 2024,
      color: "Xanh Celestite",
      transmission: "AUTO" as const,
      fuelType: "HYBRID" as const,
      seats: 5,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 140000,
      dailyRate: 980000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 4000000,
      dailyKmLimit: 300,
      overageFeePerKm: 3500,
      lateFeePerHour: 100000,
      deliveryFeePerKm: 12000,
      pickupAddress: "Khu K300, Phường 12, Quận Tân Bình, TP.HCM",
      pickupLat: 10.808,
      pickupLng: 106.662,
      description:
        "SUV đô thị Hybrid tiết kiệm xăng chỉ 4.2L/100km, trang bị gói Toyota Safety Sense thế hệ mới và cửa sổ trời.",
      features: [
        "Động cơ Hybrid 1.8L",
        "Toyota Safety Sense",
        "Cửa sổ trời",
        "Camera 360",
        "Cảnh báo điểm mù BSM"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.92,
      totalRentals: 37,
      imageUrl: "/vehicles/toyota-corolla-cross.jpg"
    },
    {
      plateNumber: "51K-112.23",
      ownershipType: "PARTNER" as const,
      ownerId: partnerThuanPhat.id,
      vehicleTypeId: typeMap.get("CAR4")!,
      brand: "Toyota",
      model: "Vios 1.5G CVT",
      year: 2024,
      color: "Bạc Ánh Kim",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 5,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 95000,
      dailyRate: 650000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 2500000,
      dailyKmLimit: 250,
      overageFeePerKm: 3000,
      lateFeePerHour: 80000,
      deliveryFeePerKm: 10000,
      pickupAddress: "Bạch Đằng, Phường 24, Quận Bình Thạnh, TP.HCM",
      pickupLat: 10.8021,
      pickupLng: 106.6912,
      description:
        "Sedan lành tính, vận hành bền bỉ, 7 túi khí an toàn cao nhất phân khúc, thích hợp đi nội thành hoặc công tác.",
      features: [
        "7 túi khí",
        "Cảnh báo tiền va chạm",
        "Cảnh báo lệch làn",
        "Màn hình 9 inch",
        "Cruise Control"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.86,
      totalRentals: 53,
      imageUrl: "/vehicles/toyota-vios.jpg"
    },
    {
      plateNumber: "59T2-456.78",
      ownershipType: "PARTNER" as const,
      ownerId: partnerThuanPhat.id,
      vehicleTypeId: typeMap.get("MOTO_EV")!,
      brand: "VinFast",
      model: "Feliz S",
      year: 2024,
      color: "Trắng ngọc trai",
      transmission: "AUTO" as const,
      fuelType: "ELECTRIC" as const,
      seats: 2,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 28000,
      dailyRate: 130000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 1000000,
      dailyKmLimit: 130,
      overageFeePerKm: 1500,
      lateFeePerHour: 25000,
      deliveryFeePerKm: 10000,
      pickupAddress: "Bạch Đằng, Phường 24, Quận Bình Thạnh, TP.HCM",
      pickupLat: 10.8021,
      pickupLng: 106.6912,
      description:
        "Xe máy điện thời trang thế hệ mới, pin LFP 3.5kWh đi được 198km, tốc độ tối đa 78km/h, cốp rộng để vừa 2 mũ bảo hiểm.",
      features: ["Pin LFP 3.5kWh", "Vận tốc 78km/h", "Chống nước IP67", "Đèn full LED", "Cốp 25L"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.91,
      totalRentals: 32,
      imageUrl: "/vehicles/vinfast-feliz.jpg"
    },
    {
      plateNumber: "59P2-789.12",
      ownershipType: "PARTNER" as const,
      ownerId: partnerThuanPhat.id,
      vehicleTypeId: typeMap.get("MOTORBIKE")!,
      brand: "Yamaha",
      model: "NVX 155 VVA",
      year: 2024,
      color: "Xanh Monster",
      transmission: "AUTO" as const,
      fuelType: "GASOLINE" as const,
      seats: 2,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 35000,
      dailyRate: 160000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 1500000,
      dailyKmLimit: 180,
      overageFeePerKm: 2000,
      lateFeePerHour: 30000,
      deliveryFeePerKm: 10000,
      pickupAddress: "Phan Xích Long, Phường 2, Quận Phú Nhuận, TP.HCM",
      pickupLat: 10.796,
      pickupLng: 106.685,
      description:
        "Tay ga thể thao động cơ 155cc van biến thiên VVA bốc khỏe, phanh ABS trước, kết nối điện thoại Y-Connect thông minh.",
      features: ["Động cơ 155cc VVA", "Phanh ABS", "Kết nối Y-Connect", "Khóa Smartkey", "Cổng sạc"],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 4.9,
      totalRentals: 40,
      imageUrl: "/vehicles/yamaha-nvx155.jpg"
    },
    {
      plateNumber: "59A3-012.34",
      ownershipType: "PARTNER" as const,
      ownerId: partnerThuanPhat.id,
      vehicleTypeId: typeMap.get("MOTO_MANUAL")!,
      brand: "Honda",
      model: "CB500X ABS Touring",
      year: 2024,
      color: "Đỏ đen Adventure",
      transmission: "MANUAL" as const,
      fuelType: "GASOLINE" as const,
      seats: 2,
      supportedModes: "SELF_DRIVE" as const,
      supportsDelivery: true,
      hourlyRate: 80000,
      dailyRate: 450000,
      driverHourlyRate: 0,
      driverDailyRate: 0,
      bookingDepositRate: 0.3,
      securityDepositAmount: 3500000,
      dailyKmLimit: 250,
      overageFeePerKm: 3000,
      lateFeePerHour: 60000,
      deliveryFeePerKm: 15000,
      pickupAddress: "Phan Xích Long, Phường 2, Quận Phú Nhuận, TP.HCM",
      pickupLat: 10.796,
      pickupLng: 106.685,
      description:
        "Mô tô Adventure touring 2 xy-lanh 471cc côn tay 6 cấp, phanh đĩa đôi ABS 2 kênh, kính chắn gió và bộ thùng nhôm touring. Yêu cầu bằng A2.",
      features: [
        "Động cơ 471cc 2 xy-lanh",
        "Côn tay 6 cấp",
        "Phanh ABS 2 kênh",
        "Kính chắn gió",
        "Thùng nhôm Givi"
      ],
      registrationStatus: "APPROVED" as const,
      isActive: true,
      ratingAvg: 5.0,
      totalRentals: 25,
      imageUrl: "/vehicles/honda-cb500x.jpg"
    },
    ...buildExtraSeedVehicles(typeMap, [demoOwner.id, partnerHoangPhat.id, partnerThuanPhat.id])
  ];

  let platformVehicleId: string | undefined;
  for (const item of seedVehicles) {
    const { imageUrl, ...raw } = item;
    const isMoto = raw.seats <= 2;
    const data = {
      ...raw,
      supportedModes: "BOTH" as const,
      driverHourlyRate: raw.driverHourlyRate > 0 ? raw.driverHourlyRate : isMoto ? 45000 : 65000,
      driverDailyRate: raw.driverDailyRate > 0 ? raw.driverDailyRate : isMoto ? 300000 : 450000
    };
    const v = await prisma.vehicle.upsert({
      where: { plateNumber: item.plateNumber },
      update: data,
      create: data
    });
    if (item.ownershipType === "PLATFORM" && !platformVehicleId) platformVehicleId = v.id;
    const existingImg = await prisma.vehicleImage.findFirst({ where: { vehicleId: v.id, sortOrder: 0 } });
    if (!existingImg) {
      await prisma.vehicleImage.create({
        data: { vehicleId: v.id, angle: "EXTERIOR", imageUrl, sortOrder: 0 }
      });
    } else if (imageUrl && existingImg.imageUrl !== imageUrl) {
      await prisma.vehicleImage.update({
        where: { id: existingImg.id },
        data: { imageUrl }
      });
    }
  }

  const now = new Date();
  const nextYear = new Date(now.getTime() + 365 * 86_400_000);
  await prisma.promotion.upsert({
    where: { code: "RENT10" },
    update: {},
    create: {
      code: "RENT10",
      name: "Giảm 10% tối đa 200k (Sàn tài trợ)",
      type: "PERCENTAGE",
      sponsorType: "PLATFORM",
      platformShareRate: 1,
      value: 10,
      maxDiscount: 200000,
      minOrderAmount: 300000,
      startsAt: new Date(now.getTime() - 86_400_000),
      endsAt: nextYear,
      isActive: true
    }
  });
  await prisma.promotion.upsert({
    where: { code: "PARTNER50K" },
    update: {},
    create: {
      code: "PARTNER50K",
      name: "Giảm 50.000đ (Chia 50/50 Sàn & Chủ xe)",
      type: "FIXED_AMOUNT",
      sponsorType: "SPLIT",
      platformShareRate: 0.5,
      value: 50000,
      minOrderAmount: 500000,
      startsAt: new Date(now.getTime() - 86_400_000),
      endsAt: nextYear,
      isActive: true
    }
  });

  if (platformVehicleId && (await prisma.operatingExpense.count()) === 0) {
    await prisma.operatingExpense.create({
      data: {
        vehicleId: platformVehicleId,
        category: "VEHICLE_MAINTENANCE",
        amount: 1200000,
        description: "Bảo dưỡng định kỳ & kiểm tra lốp đội xe GoRent",
        recordedById: admin.id
      }
    });
  }

  const defaultFuelPrices = [
    {
      fuelType: "GASOLINE" as const,
      label: "Xăng RON 95-III",
      unit: "Lít",
      marketUnitPrice: 21500,
      shortageFeePerPctCar: 15000,
      shortageFeePerPctMotorbike: 3000,
      note: "Giá chuẩn cập nhật theo kỳ điều hành Petrolimex",
      isActive: true,
      updatedById: admin.id
    },
    {
      fuelType: "DIESEL" as const,
      label: "Dầu Diesel 0.05S",
      unit: "Lít",
      marketUnitPrice: 19200,
      shortageFeePerPctCar: 16000,
      shortageFeePerPctMotorbike: 3000,
      note: "Áp dụng cho SUV / bán tải máy dầu",
      isActive: true,
      updatedById: admin.id
    },
    {
      fuelType: "ELECTRIC" as const,
      label: "Điện sạc trạm nhanh DC",
      unit: "kWh",
      marketUnitPrice: 3858,
      shortageFeePerPctCar: 12000,
      shortageFeePerPctMotorbike: 2500,
      note: "Đơn giá sạc công cộng V-GREEN / Depot",
      isActive: true,
      updatedById: admin.id
    },
    {
      fuelType: "HYBRID" as const,
      label: "Nhiên liệu Hybrid (Xăng + Pin)",
      unit: "Lít",
      marketUnitPrice: 21500,
      shortageFeePerPctCar: 15000,
      shortageFeePerPctMotorbike: 3000,
      note: "Áp dụng cho xe Hybrid tự sạc / PHEV",
      isActive: true,
      updatedById: admin.id
    }
  ];

  for (const fp of defaultFuelPrices) {
    await prisma.fuelPrice.upsert({
      where: { fuelType: fp.fuelType },
      update: {},
      create: fp
    });
  }

  if (platformVehicleId && (await prisma.supplyEntry.count()) === 0) {
    const expFuel = await prisma.operatingExpense.create({
      data: {
        vehicleId: platformVehicleId,
        category: "FUEL_AND_ENERGY",
        amount: 462960,
        description: "Nhập nhiên/nguyên liệu: Sạc pin nhanh Depot Q1 (120 kWh × 3.858đ)",
        recordedById: admin.id
      }
    });
    await prisma.supplyEntry.createMany({
      data: [
        {
          vehicleId: platformVehicleId,
          operatingExpenseId: expFuel.id,
          category: "ELECTRIC_CHARGING",
          fuelType: "ELECTRIC",
          itemName: "Sạc pin nhanh DC Depot Quận 1",
          unit: "kWh",
          quantity: 120,
          unitPrice: 3858,
          totalCost: 462960,
          supplier: "Trạm sạc V-GREEN Quận 1",
          note: "Nạp đầy pin đội xe điện trước cao điểm cuối tuần",
          recordedById: admin.id
        },
        {
          vehicleId: null,
          operatingExpenseId: null,
          category: "FUEL",
          fuelType: "GASOLINE",
          itemName: "Xăng RON 95-III dự phòng",
          unit: "Lít",
          quantity: 80,
          unitPrice: 21500,
          totalCost: 1720000,
          supplier: "Cửa hàng Petrolimex số 01",
          note: "Phiếu nhập nhiên liệu định kỳ bãi xe",
          recordedById: admin.id
        }
      ]
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
