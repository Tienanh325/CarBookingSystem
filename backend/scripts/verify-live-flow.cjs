require("dotenv/config");

const assert = require("node:assert/strict");
const { createHmac } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { io } = require("socket.io-client");

const baseUrl = process.env.E2E_BASE_URL || "http://127.0.0.1:4000";
const prisma = new PrismaClient();
const createdUserIds = [];
const createdVehicleIds = [];
const createdRentalIds = [];
const webhookTransactionIds = [];
const sockets = [];

async function request(path, { token, method = "GET", body } = {}) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const detail = payload?.error ? `${payload.error.code}: ${payload.error.message}` : `HTTP ${response.status}`;
    throw new Error(`${method} ${path} failed - ${detail}`);
  }
  return payload.data;
}

function signedIpn(transactionId, reference, amount, paidAt = new Date().toISOString()) {
  const payload = `${transactionId}|${reference}|${amount}|${paidAt}`;
  const signature = createHmac("sha256", process.env.VIETQR_WEBHOOK_SECRET || "dev-vietqr-secret-change-me")
    .update(payload)
    .digest("hex");
  return { transactionId, reference, amount, paidAt, signature };
}

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for Socket.IO event ${event}`));
    }, timeoutMs);
    const handler = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

function connectSocket(accessToken) {
  return new Promise((resolve, reject) => {
    const socket = io(baseUrl, {
      auth: { token: accessToken },
      forceNew: true,
      transports: ["websocket", "polling"]
    });
    sockets.push(socket);
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error("Socket.IO connection timed out"));
    }, 6000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function joinRental(socket, rentalId) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("join:rental acknowledgement timed out")), 4000);
    socket.emit("join:rental", rentalId, (result) => {
      clearTimeout(timer);
      result?.success ? resolve() : reject(new Error("join:rental was denied"));
    });
  });
}

async function cleanup() {
  sockets.forEach((socket) => socket.disconnect());
  if (webhookTransactionIds.length) {
    await prisma.paymentWebhookEvent.deleteMany({ where: { providerTransactionId: { in: webhookTransactionIds } } });
  }
  if (createdRentalIds.length) {
    const inIds = { in: createdRentalIds };
    await prisma.taxWithholding.deleteMany({ where: { rentalId: inIds } });
    await prisma.operatingExpense.deleteMany({ where: { rentalId: inIds } });
    await prisma.walletTransaction.deleteMany({ where: { rentalId: inIds } });
    await prisma.ownerWalletTransaction.deleteMany({ where: { rentalId: inIds } });
    await prisma.payment.deleteMany({ where: { rentalId: inIds } });
    await prisma.invoice.deleteMany({ where: { rentalId: inIds } });
    await prisma.rating.deleteMany({ where: { rentalId: inIds } });
    await prisma.promotionUsage.deleteMany({ where: { rentalId: inIds } });
    await prisma.rentalExtension.deleteMany({ where: { rentalId: inIds } });
    await prisma.rentalExtraCharge.deleteMany({ where: { rentalId: inIds } });
    const insp = await prisma.rentalInspection.findMany({ where: { rentalId: inIds }, select: { id: true } });
    await prisma.rentalInspectionPhoto.deleteMany({ where: { inspectionId: { in: insp.map((i) => i.id) } } });
    await prisma.rentalInspection.deleteMany({ where: { rentalId: inIds } });
    await prisma.rentalStatusLog.deleteMany({ where: { rentalId: inIds } });
    await prisma.rentalBooking.deleteMany({ where: { id: inIds } });
  }
  if (createdVehicleIds.length) {
    await prisma.vehicleAvailabilityBlock.deleteMany({ where: { vehicleId: { in: createdVehicleIds } } });
    await prisma.vehicleDocument.deleteMany({ where: { vehicleId: { in: createdVehicleIds } } });
    await prisma.vehicleImage.deleteMany({ where: { vehicleId: { in: createdVehicleIds } } });
    await prisma.vehicle.deleteMany({ where: { id: { in: createdVehicleIds } } });
  }
  if (createdUserIds.length) {
    const owners = await prisma.ownerProfile.findMany({ where: { userId: { in: createdUserIds } }, select: { id: true } });
    if (owners.length) {
      const oIds = owners.map((o) => o.id);
      const oWallets = await prisma.ownerWallet.findMany({ where: { ownerId: { in: oIds } }, select: { id: true } });
      if (oWallets.length) await prisma.ownerWalletTransaction.deleteMany({ where: { walletId: { in: oWallets.map((w) => w.id) } } });
      await prisma.ownerWallet.deleteMany({ where: { ownerId: { in: oIds } } });
      await prisma.ownerProfile.deleteMany({ where: { id: { in: oIds } } });
    }
    const cWallets = await prisma.customerWallet.findMany({ where: { userId: { in: createdUserIds } }, select: { id: true } });
    if (cWallets.length) {
      await prisma.customerWalletTransaction.deleteMany({ where: { walletId: { in: cWallets.map((w) => w.id) } } });
    }
    await prisma.walletTopUp.deleteMany({ where: { customerId: { in: createdUserIds } } });
    await prisma.customerDocument.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.authSession.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
}

async function main() {
  const suffix = String(Date.now() % 100000000).padStart(8, "0");
  const password = "E2e@123456";
  const ownerPhone = `07${suffix}`;
  const customerPhone = `09${suffix}`;

  console.log("1/10 Checking API and MySQL readiness");
  const ready = await request("/ready");
  assert.equal(ready.database, "ready");

  console.log("2/10 Logging in seeded Admin");
  const adminLogin = await request("/api/auth/login", {
    method: "POST",
    body: {
      phone: process.env.DEFAULT_ADMIN_PHONE || "0900000000",
      password: process.env.DEFAULT_ADMIN_PASSWORD || "Admin@123456"
    }
  });
  const adminToken = adminLogin.tokens.accessToken;

  console.log("3/10 Registering fresh Owner and Customer and approving KYC");
  const ownerAuth = await request("/api/auth/register", {
    method: "POST",
    body: { fullName: `E2E Owner ${suffix}`, phone: ownerPhone, password, role: "CUSTOMER" }
  });
  createdUserIds.push(ownerAuth.user.id);

  await request("/api/owners/register", {
    method: "POST",
    token: ownerAuth.tokens.accessToken,
    body: {
      businessName: `Garage ${suffix}`,
      identityNumber: `0792${suffix}`,
      taxProfileType: "INDIVIDUAL"
    }
  });
  const ownerLogin = await request("/api/auth/login", {
    method: "POST",
    body: { phone: ownerPhone, password }
  });
  const ownerToken = ownerLogin.tokens.accessToken;
  const ownerMe = await request("/api/owners/me", { token: ownerToken });
  await request(`/api/admin/owners/${ownerMe.id}/approve`, { method: "POST", token: adminToken });

  const customerAuth = await request("/api/auth/register", {
    method: "POST",
    body: { fullName: `E2E Customer ${suffix}`, phone: customerPhone, password, role: "CUSTOMER" }
  });
  createdUserIds.push(customerAuth.user.id);
  const customerToken = customerAuth.tokens.accessToken;

  const docId = await request("/api/customers/me/documents", {
    method: "POST",
    token: customerToken,
    body: { type: "IDENTITY", documentNumber: `CCCD${suffix}` }
  });
  const docDl = await request("/api/customers/me/documents", {
    method: "POST",
    token: customerToken,
    body: { type: "DRIVER_LICENSE", documentNumber: `GPLX${suffix}`, licenseClass: "B2" }
  });
  await request(`/api/admin/kyc/${docId.id}/review`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "APPROVED" }
  });
  await request(`/api/admin/kyc/${docDl.id}/review`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "APPROVED" }
  });

  console.log("4/10 Listing Vehicle Types and creating & approving Partner Vehicle");
  const vehicleTypes = await request("/api/vehicle-types");
  const sedan = vehicleTypes.find((t) => t.code === "CAR4") || vehicleTypes[0];
  const vehicle = await request("/api/owners/me/vehicles", {
    method: "POST",
    token: ownerToken,
    body: {
      vehicleTypeId: sedan.id,
      plateNumber: `51K-${suffix.slice(-5)}`,
      brand: "Mazda",
      model: "Mazda3",
      year: 2024,
      transmission: "AUTO",
      fuelType: "GASOLINE",
      seats: 5,
      supportedModes: "BOTH",
      supportsDelivery: true,
      hourlyRate: 140000,
      dailyRate: 900000,
      securityDepositAmount: 5000000,
      pickupAddress: "123 Pasteur, Quan 3, TP.HCM",
      pickupLat: 10.781,
      pickupLng: 106.695
    }
  });
  createdVehicleIds.push(vehicle.id);
  await request(`/api/admin/vehicles/${vehicle.id}/review`, {
    method: "PATCH",
    token: adminToken,
    body: { status: "APPROVED" }
  });

  console.log("5/10 Topping up Customer wallet via VietQR IPN");
  const topUp = await request("/api/customers/me/wallet/top-ups", {
    method: "POST",
    token: customerToken,
    body: { amount: 8000000 }
  });
  const topUpTxId = `LIVE-TOPUP-${suffix}`;
  webhookTransactionIds.push(topUpTxId);
  await request("/api/payments/vietqr/ipn", {
    method: "POST",
    body: signedIpn(topUpTxId, topUp.paymentReference, 8000000)
  });

  console.log("6/10 Estimating and creating SELF_DRIVE Rental with Socket.IO live sync");
  const pickupAt = new Date(Date.now() + 2 * 86400000).toISOString();
  const returnAt = new Date(Date.now() + 3 * 86400000).toISOString();
  const quote = await request("/api/rentals/estimate", {
    method: "POST",
    token: customerToken,
    body: {
      vehicleId: vehicle.id,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "SELF_PICKUP",
      includeTripInsurance: true
    }
  });
  assert(quote.estimatedRentalTotal > 0);
  assert.equal(quote.securityDepositAmount, 5000000);

  const rental = await request("/api/rentals", {
    method: "POST",
    token: customerToken,
    body: {
      vehicleId: vehicle.id,
      pickupAt,
      returnAt,
      rentalMode: "SELF_DRIVE",
      pickupMethod: "SELF_PICKUP",
      includeTripInsurance: true,
      paymentMethod: "WALLET"
    }
  });
  createdRentalIds.push(rental.id);
  assert.equal(rental.status, "PENDING_CONFIRMATION");

  const customerSocket = await connectSocket(customerToken);
  const ownerSocket = await connectSocket(ownerToken);
  await joinRental(customerSocket, rental.id);
  await joinRental(ownerSocket, rental.id);

  console.log("7/10 Owner confirms and submits Check-in; Customer confirms with PIN");
  const confirmEvent = waitForEvent(customerSocket, "rental.status.changed");
  await request(`/api/owners/rentals/${rental.id}/confirm`, {
    method: "POST",
    token: ownerToken,
    body: { approve: true }
  });
  await confirmEvent;

  await request(`/api/owners/rentals/${rental.id}/check-in`, {
    method: "POST",
    token: ownerToken,
    body: { odometerKm: 25000, fuelLevelPct: 100, conditionNotes: "Moi", photos: [] }
  });
  const active = await request(`/api/rentals/${rental.id}/confirm-checkin`, {
    method: "POST",
    token: customerToken,
    body: { pin: rental.startPin }
  });
  assert.equal(active.status, "IN_RENTAL");

  console.log("8/10 Owner checks out with Cleaning + Toll fee; Customer confirms return");
  await request(`/api/owners/rentals/${rental.id}/check-out`, {
    method: "POST",
    token: ownerToken,
    body: {
      odometerKm: 25150,
      fuelLevelPct: 95,
      extraCharges: [
        { category: "CLEANING_FEE", description: "Rua xe", quantity: 1, unitPrice: 120000, taxable: true, beneficiary: "OWNER" },
        { category: "TOLL_AND_FINE", description: "Phi VETC", quantity: 1, unitPrice: 80000, taxable: false, beneficiary: "OWNER" }
      ]
    }
  });
  const settled = await request(`/api/rentals/${rental.id}/confirm-return`, {
    method: "POST",
    token: customerToken
  });
  assert.equal(settled.status, "COMPLETED");
  assert.equal(Number(settled.depositDeductedAmount), 275000);
  assert.equal(Number(settled.depositRefundedAmount), 4725000);

  console.log("9/10 Checking Invoice and Owner settlement");
  const invoice = await request(`/api/rentals/${rental.id}/invoice`, { token: customerToken });
  assert(invoice.invoiceNumber.startsWith("GRT"));
  const ownerWallet = await request("/api/owners/me/wallet", { token: ownerToken });
  assert(Number(ownerWallet.pendingSettlement) > 0 || Number(ownerWallet.availableBalance) > 0);

  console.log("10/10 Checking Admin dashboard financial summary and CSV export");
  const dash = await request("/api/admin/dashboard", { token: adminToken });
  assert(Number(dash.platformGrossRevenue) >= 0);
  assert("netOperatingProfit" in dash);
  const day = new Date(Date.parse(settled.completedAt) + 7 * 3600000).toISOString().slice(0,10);
  const query = new URLSearchParams({period:"day",date:day,search:vehicle.plateNumber});
  const report = await request("/api/admin/reports/vehicles?" + query, {token: adminToken});
  assert.equal(report.total, 1);
  assert.equal(report.items[0].id, vehicle.id);
  assert.equal(report.summary.trips, 1);
  assert.equal(report.summary.revenue, Number(settled.platformNetRevenue));
  const csv = await fetch(baseUrl + "/api/admin/reports/vehicles?" + query + "&format=csv", {
    headers: {Authorization: "Bearer " + adminToken}
  });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type") || "", /text\/csv/);
  assert((await csv.text()).includes(vehicle.plateNumber));
  console.log("LIVE VERIFICATION PASSED (local signed IPN, no bank transfer)");
}

main()
  .catch((error) => {
    console.error("LIVE VERIFICATION FAILED:", error);
    process.exitCode = 1;
  })
  .finally(cleanup);
