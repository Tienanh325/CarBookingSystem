import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const apiUrl = `http://127.0.0.1:${process.env.PLAYWRIGHT_API_PORT ?? 4000}/api`;
const password = "Playwright@123";

test("phase4.4 admin filters vehicle performance and exports the selected month", async ({ page }) => {
  await login(page, "0900000000", "Admin@123456");
  await page.getByLabel("Tìm kiếm chức năng").fill("Báo cáo CSV");
  await page.getByRole("button", { name: "Báo cáo CSV", exact: true }).click();
  const panel = page.getByRole("region", { name: "Hiệu quả kinh doanh từng xe" });
  await panel.getByLabel("Thời gian báo cáo xe").fill("2033-02");
  await panel.getByLabel("Nguồn xe").selectOption("PLATFORM");
  const plate = await panel
    .locator("tbody tr")
    .first()
    .locator("th")
    .evaluate((el) => el.firstChild?.textContent);
  expect(plate).toBeTruthy();
  await panel.getByLabel("Tìm xe trong báo cáo").fill(plate!);
  await expect(panel.locator("tbody tr")).toHaveCount(1);
  const pending = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Xuất CSV theo xe" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("gorent-vehicles-2033-02.csv");
  const csv = await readFile((await download.path())!, "utf8");
  expect(csv).toContain(plate);
  expect(csv.trim().split("\r\n")).toHaveLength(2);
  await panel.getByLabel("Tìm xe trong báo cáo").fill("no-match-44-xxxxxx");
  await expect(panel.getByText("Không tìm thấy xe phù hợp.")).toBeVisible();
});

test("phase4.3 admin proposes replacement, customer consents, and no-show is guarded before pickup", async ({
  page,
  request,
  browser,
  baseURL
}) => {
  test.setTimeout(60000);
  const admin = await adminAuth(request);
  const phone = `09${Date.now().toString().slice(-8)}`;
  const customer = await registerFreshUser(request, phone, "Khách đổi xe E2E");
  const types = await apiData<{ id: string }[]>(await request.get(`${apiUrl}/vehicle-types`));
  const vehicles: { id: string; plateNumber: string }[] = [];
  let rental: { id: string; bookingCode: string } | undefined;
  const customerContext = await browser.newContext({ baseURL });
  try {
    for (let i = 0; i < 2; i++)
      vehicles.push(
        await apiData(
          await request.post(`${apiUrl}/admin/vehicles`, {
            headers: headers(admin),
            data: {
              vehicleTypeId: types[0].id,
              plateNumber: `E43-${Date.now().toString().slice(-9)}-${i}`,
              brand: "E2E",
              model: `Đổi xe ${i}`,
              hourlyRate: 100000,
              dailyRate: 800000,
              pickupAddress: "Quận 1, TP. Hồ Chí Minh",
              pickupLat: 10.7769,
              pickupLng: 106.7009,
              ownershipType: "PLATFORM",
              registrationStatus: "APPROVED"
            }
          })
        )
      );
    const day = new Date(Date.now() + 280 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
    rental = await apiData(
      await request.post(`${apiUrl}/rentals`, {
        headers: headers(customer),
        data: {
          vehicleId: vehicles[0].id,
          rentalMode: "WITH_DRIVER",
          paymentMethod: "CASH",
          pickupAt: `${day}T08:00:00+07:00`,
          returnAt: `${day}T11:00:00+07:00`
        }
      })
    );
    await login(page, "0900000000", "Admin@123456");
    await page.getByRole("textbox", { name: "Tìm kiếm chức năng" }).fill("Lịch vận hành tập trung");
    await page.getByRole("button", { name: "Lịch vận hành tập trung", exact: true }).click();
    await expect(page.getByRole("region", { name: "Hàng chờ ngoại lệ" })).toBeVisible();
    await page.getByLabel("Ngày bắt đầu", { exact: true }).fill(day);
    await page
      .getByRole("region", { name: "Lịch vận hành tập trung", exact: true })
      .getByRole("button")
      .filter({ hasText: rental.bookingCode })
      .click();
    const operations = page.getByRole("region", { name: "Xử lý ngoại lệ đơn thuê" });
    await operations.getByLabel("Lý do xử lý ngoại lệ").fill("Xe cũ cần kiểm tra kỹ thuật trước khi giao");
    await expect(operations.getByRole("button", { name: "Xác nhận không đến và hủy đơn" })).toBeDisabled();
    await operations.getByRole("checkbox").check();
    await operations.getByRole("button", { name: "Xác nhận không đến và hủy đơn" }).click();
    await expect(operations.getByRole("alert")).toContainText("Chưa quá 60 phút");
    await operations.getByLabel("Tìm xe đề nghị thay thế").fill(vehicles[1].plateNumber);
    await operations.getByLabel("Xe đề nghị thay thế", { exact: true }).selectOption(vehicles[1].id);
    await operations.getByRole("button", { name: "Gửi đề nghị đổi xe" }).click();
    await expect(operations.getByText("Đề nghị đổi xe — Chờ xử lý", { exact: true })).toBeVisible();
    const customerPage = await customerContext.newPage();
    await login(customerPage, phone);
    await customerPage.getByRole("button", { name: /Chuyến đi của tôi/ }).click();
    const customerOperations = customerPage.getByRole("region", { name: "Xử lý ngoại lệ đơn thuê" });
    await expect(customerOperations.getByText(new RegExp(vehicles[1].plateNumber))).toBeVisible();
    await customerOperations.getByRole("button", { name: "Đồng ý đổi xe" }).click();
    await expect(customerOperations.getByText("Đề nghị đổi xe — Đã đồng ý", { exact: true })).toBeVisible();
    const saved = await apiData<{ vehicleId: string }>(
      await request.get(`${apiUrl}/rentals/${rental.id}`, { headers: headers(customer) })
    );
    expect(saved.vehicleId).toBe(vehicles[1].id);
  } finally {
    await customerContext.close();
    if (rental)
      await request.post(`${apiUrl}/rentals/${rental.id}/cancel`, {
        headers: headers(customer),
        data: { reason: "Kết thúc kiểm thử đổi xe" }
      });
    for (const vehicle of vehicles)
      await request.patch(`${apiUrl}/admin/vehicles/${vehicle.id}`, {
        headers: headers(admin),
        data: { isActive: false }
      });
  }
});

test("phase4.2 admin creates, checks, edits and removes maintenance on the calendar", async ({
  page,
  request
}) => {
  const admin = await adminAuth(request);
  const resources = await apiData<{ items: { id: string; label: string }[] }>(
    await request.get(`${apiUrl}/admin/operations/resources?kind=vehicle`, { headers: headers(admin) })
  );
  const vehicle = resources.items[0];
  expect(vehicle).toBeTruthy();
  const day = new Date(Date.now() + 260 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
  const maintenanceNote = `E2E lịch ${Date.now()}`;
  const query = new URLSearchParams({
    startAt: `${day}T00:00:00+07:00`,
    endAt: `${day}T23:59:59+07:00`,
    vehicleId: vehicle.id
  });
  let blockId: string | undefined;
  try {
    await login(page, "0900000000", "Admin@123456");
    await page.getByRole("textbox", { name: "Tìm kiếm chức năng" }).fill("Lịch vận hành tập trung");
    await page.getByRole("button", { name: "Lịch vận hành tập trung", exact: true }).click();
    await page.getByLabel("Ngày bắt đầu", { exact: true }).fill(day);
    await page.getByLabel("Xe bảo dưỡng", { exact: true }).selectOption(vehicle.id);
    await page.getByLabel("Bắt đầu bảo dưỡng", { exact: true }).fill(`${day}T08:00`);
    await page.getByLabel("Kết thúc bảo dưỡng", { exact: true }).fill(`${day}T10:00`);
    await page.getByLabel("Ghi chú", { exact: true }).fill(maintenanceNote);
    await page.getByRole("button", { name: "Kiểm tra lịch xe", exact: true }).click();
    await expect(
      page
        .getByRole("region", { name: "Kết quả kiểm tra lịch" })
        .getByText("Khoảng thời gian không trùng lịch", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Lưu lịch bảo dưỡng", exact: true }).click();
    await expect(page.getByText("Đã lưu lịch bảo dưỡng/chặn xe.", { exact: true })).toBeVisible();
    const saved = await apiData<{ events: { recordId: string; kind: string; note?: string }[] }>(
      await request.get(`${apiUrl}/admin/operations/calendar?${query}`, { headers: headers(admin) })
    );
    blockId = saved.events.find(
      (event) => event.kind === "BLOCK" && event.note === maintenanceNote
    )?.recordId;
    expect(blockId).toBeTruthy();
    await page.getByRole("button", { name: "Kiểm tra lịch xe", exact: true }).click();
    await expect(
      page
        .getByRole("region", { name: "Kết quả kiểm tra lịch" })
        .getByText("Có xung đột lịch", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Lưu lịch bảo dưỡng", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Trùng lịch bảo dưỡng" })).toBeVisible();
    const calendar = page.getByRole("region", { name: "Lịch vận hành tập trung", exact: true });
    await calendar.getByRole("button").filter({ hasText: vehicle.label }).click();
    await page.getByLabel("Kết thúc bảo dưỡng", { exact: true }).fill(`${day}T11:00`);
    await page.getByRole("button", { name: "Lưu lịch bảo dưỡng", exact: true }).click();
    await expect(page.getByText("Đã lưu lịch bảo dưỡng/chặn xe.", { exact: true })).toBeVisible();
    await calendar.getByRole("button").filter({ hasText: vehicle.label }).click();
    await page.getByRole("checkbox", { name: "Xác nhận xóa lịch chặn đang chọn" }).check();
    await page.getByRole("button", { name: "Xóa lịch chặn", exact: true }).click();
    await expect(page.getByText("Đã xóa lịch chặn.", { exact: true })).toBeVisible();
    await expect(calendar.getByRole("button").filter({ hasText: vehicle.label })).toHaveCount(0);
  } finally {
    if (!blockId) {
      const remaining = await apiData<{ events: { recordId: string; note?: string }[] }>(
        await request.get(`${apiUrl}/admin/operations/calendar?${query}`, { headers: headers(admin) })
      );
      blockId = remaining.events.find((event) => event.note === maintenanceNote)?.recordId;
    }
    if (blockId)
      await request.delete(`${apiUrl}/admin/operations/maintenance/${blockId}`, { headers: headers(admin) });
  }
});

test("phase4.2 calendar assigns drivers and rejects overlapping driver-only rentals", async ({
  page,
  request
}) => {
  const suffix = Date.now().toString().slice(-8);
  const driverAuth = await ensureDriver(request, `08${suffix}`, `calendar-${suffix}`);
  const profile = await apiData<{ id: string }>(
    await request.get(`${apiUrl}/drivers/me`, { headers: headers(driverAuth) })
  );
  const customer = await registerFreshUser(request, `09${suffix}`, "Khách điều phối lịch");
  const day = new Date(Date.now() + 270 * 86400000 + 7 * 3600000).toISOString().slice(0, 10);
  const rentals: { id: string; bookingCode: string }[] = [];
  try {
    for (let index = 0; index < 2; index++)
      rentals.push(
        await apiData(
          await request.post(`${apiUrl}/rentals`, {
            headers: headers(customer),
            data: {
              rentalMode: "DRIVER_ONLY",
              paymentMethod: "CASH",
              pickupAt: `${day}T08:00:00+07:00`,
              returnAt: `${day}T11:00:00+07:00`,
              deliveryPoint: { address: "Quận 1, TP. Hồ Chí Minh", lat: 10.7769, lng: 106.7009 },
              customerVehicleInfo: {
                modelName: "Xe kiểm thử điều phối",
                licensePlate: `OPS-${index}`,
                transmission: "AUTO"
              }
            }
          })
        )
      );
    await login(page, "0900000000", "Admin@123456");
    await page.getByRole("textbox", { name: "Tìm kiếm chức năng" }).fill("Lịch vận hành tập trung");
    await page.getByRole("button", { name: "Lịch vận hành tập trung", exact: true }).click();
    await page.getByLabel("Ngày bắt đầu", { exact: true }).fill(day);
    const calendar = page.getByRole("region", { name: "Lịch vận hành tập trung", exact: true });
    await calendar.getByRole("button").filter({ hasText: rentals[0].bookingCode }).click();
    await page.getByLabel("Tìm tài xế phân công", { exact: true }).fill(`Tài xế UI calendar-${suffix}`);
    await page.getByLabel("Tài xế phân công", { exact: true }).selectOption(profile.id);
    await page.getByRole("button", { name: "Phân công tài xế", exact: true }).click();
    await expect(page.getByText("Đã phân công tài xế.", { exact: true })).toBeVisible();
    await calendar.getByRole("button").filter({ hasText: rentals[1].bookingCode }).click();
    await page.getByRole("button", { name: "Kiểm tra lịch tài xế", exact: true }).click();
    await expect(
      page
        .getByRole("region", { name: "Kết quả kiểm tra lịch" })
        .getByText("Có xung đột lịch", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Phân công tài xế", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Tai xe da co lich don" })).toBeVisible();
  } finally {
    for (const rental of rentals)
      await request.post(`${apiUrl}/rentals/${rental.id}/cancel`, {
        headers: headers(customer),
        data: { reason: "Kết thúc kiểm thử điều phối" }
      });
  }
});

test("phase4 customer issues, acknowledges and downloads a real rental dossier", async ({
  page,
  request
}) => {
  const phone = `09${Date.now().toString().slice(-8)}`;
  const auth = await registerFreshUser(request, phone, "Khách hồ sơ hợp đồng");
  const pickupAt = new Date(Date.now() + 43 * 86400000);
  const rental = await apiData<{ id: string; bookingCode: string }>(
    await request.post(`${apiUrl}/rentals`, {
      headers: headers(auth),
      data: {
        rentalMode: "DRIVER_ONLY",
        privateDriverPackage: "HOURLY",
        paymentMethod: "CASH",
        pickupAt: pickupAt.toISOString(),
        returnAt: new Date(pickupAt.getTime() + 3 * 3600000).toISOString(),
        deliveryPoint: { address: "Quận 1, TP. Hồ Chí Minh", lat: 10.7769, lng: 106.7009 },
        customerVehicleInfo: {
          modelName: "Xe kiểm thử hồ sơ",
          licensePlate: "TEST-401",
          transmission: "AUTO"
        }
      }
    })
  );
  try {
    await login(page, phone);
    await page.getByRole("button", { name: /Chuyến đi của tôi/ }).click();
    const documents = page.getByRole("region", { name: "Hợp đồng và chứng từ", exact: true });
    await documents.getByRole("button", { name: "Hợp đồng và chứng từ", exact: true }).click();
    await documents.getByRole("button", { name: "Lập bản hợp đồng", exact: true }).click();
    const acknowledgement = documents.getByRole("button", { name: "Xác nhận đã đọc hợp đồng", exact: true });
    await expect(acknowledgement).toBeDisabled();
    await expect(documents.getByText("Xe kiểm thử hồ sơ – TEST-401", { exact: true })).toBeVisible();
    await documents.getByRole("checkbox", { name: "Tôi đã đọc bản hợp đồng được hiển thị ở trên." }).check();
    await acknowledgement.click();
    await expect(documents.getByText("Đã ghi nhận xác nhận đọc hợp đồng.", { exact: true })).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await documents.getByRole("button", { name: "Tải hồ sơ để in", exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`GoRent-${rental.bookingCode}.html`);
    const html = await readFile((await download.path())!, "utf8");
    expect(html).toContain(rental.bookingCode);
    expect(html).toContain("Xe kiểm thử hồ sơ");
    expect(html).toContain("không phải chữ ký số");
    await page.reload();
    await page.getByRole("button", { name: /Chuyến đi của tôi/ }).click();
    await documents.getByRole("button", { name: "Hợp đồng và chứng từ", exact: true }).click();
    await expect(documents.getByText("Đã ghi nhận xác nhận đọc hợp đồng.", { exact: true })).toBeVisible();
  } finally {
    await request.post(`${apiUrl}/rentals/${rental.id}/cancel`, {
      headers: headers(auth),
      data: { reason: "Kết thúc kiểm thử hồ sơ" }
    });
  }
});

test("phase3 split customer screens show empty rental and wallet history", async ({ page, request }) => {
  const phone = `09${Date.now().toString().slice(-8)}`;
  await registerFreshUser(request, phone, "History pagination test");
  await login(page, phone);
  await page.getByRole("button", { name: /Chuyến đi của tôi/ }).click();
  const rentals = page.getByRole("region", { name: "Lịch sử đơn thuê", exact: true });
  await expect(rentals.getByText("Chưa có đơn thuê.")).toBeVisible();
  await expect(rentals.getByRole("button", { name: "Sau", exact: true })).toBeDisabled();
  await page
    .getByRole("banner")
    .getByRole("button", { name: /KYC & Ví/ })
    .click();
  const wallet = page.getByRole("region", { name: "Lịch sử giao dịch", exact: true });
  await expect(wallet.getByText("Chưa có giao dịch.")).toBeVisible();
  await expect(wallet.getByRole("button", { name: "Trước", exact: true })).toBeDisabled();
});

test("phase3 split admin screens remain reachable", async ({ page }) => {
  await login(page, "0900000000", "Admin@123456");
  await expect(page).toHaveURL(/\/admin/);
  for (const name of [
    "Đơn thuê xe",
    "Chủ xe đối tác",
    "Tài xế",
    "Ticket hỗ trợ",
    "Hoàn tiền & Hoàn cọc",
    "Phụ phí lễ/cuối tuần"
  ]) {
    await page.getByRole("textbox", { name: "Tìm kiếm chức năng" }).fill(name);
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByRole("heading", { name, exact: true, level: 1 })).toBeVisible();
    await expect(page.getByText("Đã xảy ra lỗi giao diện", { exact: true })).toHaveCount(0);
    await expect(page.locator("main")).toBeVisible();
  }
});

test("phase3 history controls request the next and previous page", async ({ page, request }) => {
  const phone = `09${Date.now().toString().slice(-8)}`;
  await registerFreshUser(request, phone, "History controls test");
  await page.route("**/api/customers/me/wallet/transactions?*", async (route) => {
    const current = Number(new URL(route.request().url()).searchParams.get("page"));
    await route.fulfill({
      json: {
        success: true,
        data: {
          items: [
            {
              id: `tx-${current}`,
              createdAt: "2026-12-15T00:00:00Z",
              type: "TOP_UP",
              amount: 10000,
              description: `Giao dịch trang ${current}`
            }
          ],
          total: 11,
          page: current,
          limit: 10
        }
      }
    });
  });
  await login(page, phone);
  await page
    .getByRole("banner")
    .getByRole("button", { name: /KYC & Ví/ })
    .click();
  const history = page.getByRole("region", { name: "Lịch sử giao dịch", exact: true });
  await expect(history.getByText("Giao dịch trang 1", { exact: true })).toBeVisible();
  await history.getByRole("button", { name: "Sau", exact: true }).click();
  await expect(history.getByText("Giao dịch trang 2", { exact: true })).toBeVisible();
  await expect(history.getByText("Giao dịch trang 1", { exact: true })).toHaveCount(0);
  await expect(history.getByRole("button", { name: "Sau", exact: true })).toBeDisabled();
  await history.getByRole("button", { name: "Trước", exact: true }).click();
  await expect(history.getByText("Giao dịch trang 1", { exact: true })).toBeVisible();
});

test("password change signs out the browser and all old sessions", async ({ page, request }) => {
  const phone = `09${Date.now().toString().slice(-8)}`;
  const auth = await registerFreshUser(request, phone, "Password change test");
  await login(page, phone);
  await expect(page).toHaveURL(/\/customer/);
  await page.goto("/profile");
  await page.getByLabel("Mật khẩu hiện tại", { exact: true }).fill(password);
  await page.getByLabel("Mật khẩu mới", { exact: true }).fill("Changed@12345");
  await page.getByLabel("Xác nhận mật khẩu mới", { exact: true }).fill("Changed@12345");
  await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?passwordChanged=1/);
  await expect(
    page.getByText("Đã đổi mật khẩu và đăng xuất tất cả phiên. Vui lòng đăng nhập lại.")
  ).toBeVisible();
  expect((await request.get(`${apiUrl}/auth/me`, { headers: headers(auth) })).status()).toBe(401);
  expect(
    (
      await request.post(`${apiUrl}/auth/refresh-token`, { data: { refreshToken: auth.tokens.refreshToken } })
    ).status()
  ).toBe(401);
  await login(page, phone, "Changed@12345");
  await expect(page).toHaveURL(/\/customer/);
});

type AuthResult = {
  user: { id: string; roles: string[] };
  tokens: { accessToken: string; refreshToken: string };
};

async function apiData<T>(response: import("@playwright/test").APIResponse): Promise<T> {
  const payload = await response.json();
  expect(response.ok(), JSON.stringify(payload)).toBeTruthy();
  expect(payload.success, JSON.stringify(payload)).toBeTruthy();
  return payload.data as T;
}

async function ensureUser(request: APIRequestContext, phone: string, fullName: string) {
  const loggedIn = await request.post(`${apiUrl}/auth/login`, { data: { phone, password } });
  if (loggedIn.ok()) return apiData<AuthResult>(loggedIn);
  return registerFreshUser(request, phone, fullName);
}

async function registerFreshUser(request: APIRequestContext, phone: string, fullName: string) {
  return apiData<AuthResult>(
    await request.post(`${apiUrl}/auth/register`, {
      data: { phone, fullName, password }
    })
  );
}

async function adminAuth(request: APIRequestContext) {
  return apiData<AuthResult>(
    await request.post(`${apiUrl}/auth/login`, {
      data: { phone: "0900000000", password: "Admin@123456" }
    })
  );
}

function headers(auth: AuthResult) {
  return { Authorization: `Bearer ${auth.tokens.accessToken}` };
}

async function ensureDriver(request: APIRequestContext, phone: string, suffix: string) {
  let auth = await ensureUser(request, phone, `Tài xế UI ${suffix}`);
  let profileResponse = await request.get(`${apiUrl}/drivers/me`, { headers: headers(auth) });

  if (profileResponse.status() === 403 || profileResponse.status() === 404) {
    profileResponse = await request.post(`${apiUrl}/drivers/register`, {
      headers: headers(auth),
      data: {
        licenseNumber: `GPLX-${suffix}`,
        licenseClass: "B2",
        identityNumber: `CCCD-${suffix}`,
        employmentType: "FREELANCE_PARTNER"
      }
    });
  }

  const profile = await apiData<{ id: string }>(profileResponse);
  const admin = await adminAuth(request);
  await apiData(
    await request.post(`${apiUrl}/admin/drivers/${profile.id}/approve`, {
      headers: headers(admin),
      data: {}
    })
  );
  auth = await apiData<AuthResult>(await request.post(`${apiUrl}/auth/login`, { data: { phone, password } }));
  await apiData(
    await request.post(`${apiUrl}/drivers/me/location`, {
      headers: headers(auth),
      data: { lat: 10.775, lng: 106.701, speed: 0 }
    })
  );
  await apiData(
    await request.post(`${apiUrl}/drivers/me/offline`, {
      headers: headers(auth),
      data: {}
    })
  );
  return auth;
}

async function login(page: Page, phone: string, loginPassword = password) {
  await page.goto("/login");
  await page.getByLabel("Số điện thoại").fill(phone);
  await page.getByLabel("Mật khẩu").fill(loginPassword);
  await page.locator('form button[type="submit"]').click();
}

async function ensureSidebarOpen(page: Page) {
  const menuBtn = page.locator("header button").filter({ hasText: /^menu$/ });
  if (!(await menuBtn.isVisible())) return;
  const isOpen = await page
    .locator("aside")
    .first()
    .evaluate((el) => el.getBoundingClientRect().left >= 0);
  if (!isOpen) {
    await menuBtn.click();
    await expect
      .poll(() =>
        page
          .locator("aside")
          .first()
          .evaluate((el) => Math.round(el.getBoundingClientRect().left))
      )
      .toBe(0);
  }
}

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content, JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.viewport + 1);
}

test("customer searches available vehicles, sees quote + deposit breakdown, private driver, and checks wallet", async ({
  page,
  request
}, testInfo) => {
  const suffix = testInfo.project.name.includes("mobile") ? "10000001" : "10000002";
  const phone = `07${suffix}`;
  await ensureUser(request, phone, `Khách hàng UI ${suffix}`);
  await login(page, phone);

  // Stitch Customer Landing Hero
  await expect(page.getByRole("heading", { name: /Hành trình đẳng cấp/ })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByRole("button", { name: /Tìm xe ngay/ })).toBeVisible();

  // Navigate to catalog view
  await page.getByRole("button", { name: /Tìm xe ngay/ }).click();
  await expect(page.getByRole("heading", { name: "Bộ lọc nâng cao" })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByRole("button", { name: "Xem chi tiết" }).first()).toBeVisible({ timeout: 8_000 });

  // Open Stitch Vehicle Detail & sticky pricing breakdown
  await page.getByRole("button", { name: "Xem chi tiết" }).first().click();
  await expect(page.getByRole("heading", { name: "Thông số kỹ thuật vận hành" })).toBeVisible({
    timeout: 8_000
  });
  await expect(page.getByRole("button", { name: /Đặt xe & Đóng cọc ngay/ })).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: "Tìm kiếm xe" }).click();
  await expect(page.getByRole("heading", { name: "Bộ lọc nâng cao" })).toBeVisible();

  // Test KYC & Wallet tab
  await page.locator("header button:visible").filter({ hasText: "KYC & Ví" }).first().click();
  await expect(page.getByText(/Hệ thống bảo mật GoRent Shield/)).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText("Số dư khả dụng")).toBeVisible({ timeout: 8_000 });

  // Test Private Driver booking tab (Thuê tài xế riêng - DRIVER_ONLY)
  await page.locator("header button:visible").filter({ hasText: "Tài xế riêng" }).first().click();
  await expect(page.getByRole("heading", { name: /Đặt Tài Xế Riêng Cầm Lái Xe Của Bạn/ })).toBeVisible({
    timeout: 8_000
  });
  await expect(page.getByRole("button", { name: /Xác Nhận Đặt Tài Xế Riêng/ })).toBeVisible({
    timeout: 8_000
  });

  // Verify Stitch SiteFooter
  await expect(page.locator("footer")).toBeVisible();
  await expect(page.locator("footer").getByText(/GoRent Prestige Mobility Corporation/)).toBeVisible();

  await expectNoHorizontalOverflow(page);
});

test("seeded partner owner inspects rentals, vehicles, and wallet", async ({ page }) => {
  await login(page, "0922222222", "Owner@123");
  await expect(page.getByRole("heading", { name: /Đơn thuê mới cần duyệt/ })).toBeVisible({
    timeout: 10_000
  });
  await ensureSidebarOpen(page);
  await expect(page.getByText("GoRent Partner")).toBeVisible({ timeout: 8_000 });

  await page.getByRole("button", { name: "Đội xe của tôi" }).click();
  await page.getByRole("button", { name: "Thêm xe mới" }).click();
  await expect(page.getByRole("heading", { name: "Đăng ký xe cho thuê mới" })).toBeVisible();
  await page.getByRole("button", { name: "Đóng" }).first().click();

  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Ví & Đối soát" }).click();
  await expect(page.getByRole("heading", { name: "Rút tiền doanh thu Chủ xe" })).toBeVisible({
    timeout: 8_000
  });
  await expectNoHorizontalOverflow(page);
});

test("approved driver switches online/offline through the real API", async ({ page, request }, testInfo) => {
  const suffix = testInfo.project.name.includes("mobile") ? "20000001" : "20000002";
  const phone = `07${suffix}`;
  await ensureDriver(request, phone, suffix);
  await login(page, phone);

  await expect(page.getByText("VIP Concierge 5★")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Số dư khả dụng")).toBeVisible({ timeout: 8_000 });

  const onlineSwitch = page.getByRole("switch");
  const initialState = await onlineSwitch.getAttribute("aria-checked");
  await onlineSwitch.click();
  await expect(onlineSwitch).toHaveAttribute("aria-checked", initialState === "true" ? "false" : "true", {
    timeout: 8_000
  });
  await onlineSwitch.click();
  await expect(onlineSwitch).toHaveAttribute("aria-checked", initialState ?? "false", { timeout: 8_000 });
  await expectNoHorizontalOverflow(page);
});

test("admin loads all GoRent financial, tax, fleet, and operational screens without ACCOUNTANT role", async ({
  page
}) => {
  test.setTimeout(60_000);
  await login(page, "0900000000", "Admin@123456");
  await expect(page.getByRole("heading", { name: "P&L & Đối soát doanh thu", exact: true })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByText("Doanh Thu Thuần Sàn")).toBeVisible({ timeout: 8_000 });
  await expect(page.locator("footer")).toHaveCount(0);

  // Navigate across Vận hành, Đội xe & Đối tác, Tài chính & Thuế sections
  await ensureSidebarOpen(page);
  for (const groupName of ["Đội xe & Đối tác", "Tài chính & Thuế"]) {
    const toggle = page.getByRole("button", { name: new RegExp(groupName) });
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
  }

  for (const section of [
    "Điều phối & Giám sát GPS",
    "Phân xử & Khấu trừ cọc",
    "Đơn thuê xe",
    "Đội xe & B2C",
    "Loại xe & GPLX",
    "Chủ xe đối tác",
    "Duyệt KYC khách",
    "Thuế VAT & Khấu trừ",
    "Phụ phí lễ/cuối tuần",
    "Chi phí vận hành",
    "Khuyến mãi",
    "Thanh toán & Cọc",
    "Rút tiền Đối tác/Tài xế",
    "Hoàn tiền & Hoàn cọc",
    "Đối soát VietQR",
    "Báo cáo CSV"
  ]) {
    await ensureSidebarOpen(page);
    await page.getByRole("button", { name: section, exact: true }).click();
    await expect(page.locator("h1", { hasText: section })).toBeVisible();
  }

  // Test topbar sidebar search filter + RBAC check (no Kế toán role)
  await page.getByLabel("Tìm kiếm chức năng").fill("RBAC");
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Phân quyền RBAC", exact: true }).click();
  await expect(page.locator("h1", { hasText: "Phân quyền RBAC" })).toBeVisible();
  await expect(page.getByText("Kế toán viên")).toHaveCount(0);
  await expectNoHorizontalOverflow(page);

  // Admin navigates to Personal Profile page via PortalUserMenu and logs out
  await page.getByRole("button", { name: "Tài khoản và chuyển cổng" }).click();
  await page.getByRole("link", { name: /Hồ sơ tài khoản & Mật khẩu/ }).click();
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByRole("heading", { name: "Quyền hạn Vận hành & Quản trị" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập hệ thống" })).toBeVisible({ timeout: 8_000 });
});

test("logged-in user can view, edit personal info, and log out on profile page", async ({
  page,
  request
}, testInfo) => {
  const suffix = testInfo.project.name.includes("mobile") ? "30000001" : "30000002";
  const phone = `07${suffix}`;
  await ensureUser(request, phone, `Hồ Sơ ${suffix}`);
  await login(page, phone);

  await page.getByRole("button", { name: "Tài khoản và chuyển cổng" }).click();
  await page.getByRole("link", { name: /Hồ sơ tài khoản & Mật khẩu/ }).click();
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByLabel("Họ và tên")).not.toHaveValue("", { timeout: 8_000 });
  await expect(page.getByRole("heading", { name: /Hồ sơ Khách thuê/ })).toBeVisible();

  const updatedName = `Nguyễn Cập Nhật ${suffix}-${Date.now().toString().slice(-4)}`;
  await page.getByLabel("Họ và tên").fill(updatedName);
  await page.getByLabel("Email").fill(`profile.${suffix}@gorent.local`);
  await page.getByRole("button", { name: "Lưu thông tin cá nhân" }).click();

  await expect(page.getByText("Đã lưu thông tin cá nhân thành công.")).toBeVisible({ timeout: 8_000 });
  await expect(page.locator("h1").filter({ hasText: updatedName })).toBeVisible();

  await page.reload();
  await expect(page.locator("h1").filter({ hasText: updatedName })).toBeVisible({ timeout: 8_000 });
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập hệ thống" })).toBeVisible({ timeout: 8_000 });
});
