import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const apiUrl = `http://127.0.0.1:${process.env.PLAYWRIGHT_API_PORT ?? 4000}/api`;
const password = "Playwright@123";

test("admin checks every section for API and rendering errors", async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (res) => {
    const url = new URL(res.url());
    if (res.status() >= 400 && url.pathname.startsWith("/api/"))
      errors.push(url.pathname + " " + res.status());
  });
  await login(page, "0900000000", "Admin@123456");
  await expect(page.getByRole("heading", { level: 1, name: "Doanh thu và chi phí" })).toBeVisible({
    timeout: 15000
  });
  for (const section of [
    "Doanh thu và chi phí",
    "Điều phối và vị trí tài xế (GPS)",
    "Xử lý tranh chấp",
    "Phạt nguội và truy thu",
    "Lịch vận hành tập trung",
    "Đơn thuê xe",
    "Cảnh báo khẩn cấp (SOS)",
    "Yêu cầu hỗ trợ",
    "Quản lý đội xe",
    "Loại xe và giấy phép lái xe",
    "Chủ xe đối tác",
    "Duyệt xe đối tác",
    "Tài xế",
    "Giấy tờ tài xế",
    "Xác minh khách thuê (KYC)",
    "Thuế giá trị gia tăng (VAT) và khấu trừ",
    "Phụ phí lễ/cuối tuần",
    "Chi phí vận hành",
    "Giá nhiên liệu và nhập vật tư",
    "Khuyến mãi",
    "Thanh toán và tiền cọc",
    "Yêu cầu rút tiền",
    "Hoàn tiền và trả cọc",
    "Đối soát VietQR",
    "Báo cáo CSV",
    "Người dùng",
    "Phân quyền theo vai trò (RBAC)",
    "Nhật ký hệ thống"
  ]) {
    await test.step(section, async () => {
      await page.getByLabel("Tìm kiếm chức năng", { exact: true }).fill(section);
      await ensureSidebarOpen(page);
      await page.getByRole("button", { name: section, exact: true }).click();
      await expect(page.getByRole("heading", { name: section, level: 1, exact: true })).toBeVisible();
      await expect(page.locator("main .loading-line")).toHaveCount(0);
      await expect(page.locator("main .error-line")).toHaveCount(0);
      await expect(page.getByText("Đã xảy ra lỗi giao diện", { exact: true })).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText(
        /Khong tim thay endpoint|GET \/api\/|undefined|NaN/
      );
      const forms: Record<string, string> = {
        "Quản lý đội xe": "Thêm xe công ty",
        "Loại xe và giấy phép lái xe": "Thêm phân khúc",
        "Chủ xe đối tác": "Thêm chủ xe",
        "Duyệt xe đối tác": "Thêm xe đối tác",
        "Tài xế": "Thêm tài xế",
        "Thuế giá trị gia tăng (VAT) và khấu trừ": "Thêm quy tắc thuế",
        "Phụ phí lễ/cuối tuần": "Thêm phụ phí",
        "Chi phí vận hành": "Ghi nhận chi phí",
        "Giá nhiên liệu và nhập vật tư": "Thêm giá nhiên liệu",
        "Khuyến mãi": "Tạo mã khuyến mãi",
        "Người dùng": "Tạo tài khoản"
      };
      if (forms[section]) {
        await page.getByRole("button", { name: forms[section], exact: true }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
      if (process.env.TEST_ADMIN_DEMO === "1") {
        const demo: Record<string, string> = {
          "Điều phối và vị trí tài xế (GPS)": "DEMO-DP-01",
          "Xử lý tranh chấp": "DEMO-TC-08",
          "Cảnh báo khẩn cấp (SOS)": "Diễn tập hỗ trợ",
          "Yêu cầu hỗ trợ": "DEMO-HT-01",
          "Giấy tờ tài xế": "tai-xe.pdf",
          "Xác minh khách thuê (KYC)": "DEMO-CC-01",
          "Giá nhiên liệu và nhập vật tư": "Xăng thử nghiệm",
          "Yêu cầu rút tiền": "Chủ xe mẫu An",
          "Hoàn tiền và trả cọc": "Hoàn phí dịch vụ"
        };
        if (demo[section]) await expect.soft(page.locator("main"), section).toContainText(demo[section]);
        if (section === "Đơn thuê xe") {
          const row = page.getByRole("row").filter({ hasText: "DEMO-TC-08" });
          await row.getByLabel("Chi tiết đơn").click();
          await expect(page.getByRole("dialog")).toContainText("Khách đề nghị xem lại phí vệ sinh");
          await page.keyboard.press("Escape");
        }
        if (section === "Xử lý tranh chấp") {
          await page
            .getByLabel(/Cách xử lý/)
            .first()
            .selectOption("WAIVED");
          await page.getByLabel("Bên chịu trách nhiệm").selectOption("NONE");
          await page.getByLabel("Lý do xử lý").fill("Kiểm tra miễn phí");
          await page.getByRole("button", { name: "Xem lại quyết định" }).click();
          await expect(page.getByText("Xác nhận xử lý tranh chấp")).toBeVisible();
          await page.keyboard.press("Escape");
        }
        if (section === "Yêu cầu rút tiền" || section === "Hoàn tiền và trả cọc") {
          await page.getByRole("button", { name: "Duyệt", exact: true }).first().click();
          await expect(page.getByText("Xác nhận duyệt yêu cầu")).toBeVisible();
          await page.getByRole("button", { name: "Quay lại", exact: true }).click();
        }
      }
      expect.soft(errors.splice(0), section).toEqual([]);
    });
  }
});

test("admin monthly finance download and Vietnamese error feedback", async ({ page }) => {
  await login(page, "0900000000", "Admin@123456");
  await page.getByLabel("Tháng xuất báo cáo").fill("2026-12");
  const button = page.getByRole("button", { name: "Xuất báo cáo tài chính (CSV)" });
  const pending = page.waitForEvent("download");
  await button.click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe("gorent-finance-month-2026-12.csv");
  expect(await readFile((await file.path())!, "utf8")).toContain("NET_PROFIT");
  await expect(page.getByText(/Đã tải báo cáo tài chính tháng 12\/2026/)).toBeVisible();
  await page.route("**/admin/reports/finance.csv?*", (route) =>
    route.fulfill({ status: 404, json: { error: { message: "GET /api/admin/reports/export" } } })
  );
  await button.click();
  await expect(page.getByRole("alert")).toHaveText(
    "Chức năng xuất báo cáo hiện chưa khả dụng. Vui lòng thử lại sau."
  );
  await expect(page.getByText(/GET \/api/)).toHaveCount(0);
});

test("phase4.4 admin filters vehicle performance and exports the selected month", async ({ page }) => {
  await login(page, "0900000000", "Admin@123456");
  await page.getByLabel("Tìm kiếm chức năng", { exact: true }).fill("Báo cáo CSV");
  await ensureSidebarOpen(page);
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
    await ensureSidebarOpen(page);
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
    const bookingId = rental.id;
    let watchingBooking = false;
    let operationUpdates = 0;
    customerPage.on("websocket", (ws) => {
      if (new URL(ws.url()).pathname !== "/socket.io/") return;
      ws.on("framesent", ({ payload }) => {
        if (String(payload) === "42" + JSON.stringify(["join:rental", bookingId])) watchingBooking = true;
      });
      ws.on("framereceived", ({ payload }) => {
        const frame = String(payload);
        if (!frame.startsWith('42["rental.operations.updated",')) return;
        const [, update] = JSON.parse(frame.slice(2));
        if (update.rentalId === bookingId) operationUpdates++;
      });
    });
    await login(customerPage, phone);
    await customerPage.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
    const customerOperations = customerPage.getByRole("region", { name: "Xử lý ngoại lệ đơn thuê" });
    await expect(customerOperations.getByText(new RegExp(vehicles[1].plateNumber))).toBeVisible();
    await expect.poll(() => watchingBooking).toBe(true);
    const accepted = customerPage.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().includes(`/rentals/${rental?.id}/operations/`) &&
        response.url().endsWith("/respond")
    );
    await customerOperations.getByRole("button", { name: "Đồng ý đổi xe" }).click();
    expect((await accepted).status()).toBe(200);
    await expect(customerOperations.getByText("Đề nghị đổi xe — Đã đồng ý", { exact: true })).toBeVisible({
      timeout: 15000
    });
    const saved = await apiData<{ vehicleId: string }>(
      await request.get(`${apiUrl}/rentals/${rental.id}`, { headers: headers(customer) })
    );
    expect(saved.vehicleId).toBe(vehicles[1].id);
    await expect.poll(() => operationUpdates).toBe(1);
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
    await ensureSidebarOpen(page);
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
    await ensureSidebarOpen(page);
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

test("phase4 customer phase57 automatically receives a contract, acknowledges and downloads a real rental dossier", async ({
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
    await page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
    const documents = page.getByRole("region", { name: "Hợp đồng và chứng từ", exact: true });
    await documents.getByRole("button", { name: "Hợp đồng và chứng từ", exact: true }).click();
    await expect(documents.getByText("Tự động khi xác nhận đơn", { exact: true })).toBeVisible();
    await expect(documents.getByRole("button", { name: "Lập bản hợp đồng" })).toHaveCount(0);
    await expect(documents.getByRole("button", { name: /Hóa đơn quyết toán nội bộ/ })).toHaveCount(0);
    await expect(documents.getByRole("button", { name: /Biên bản giao xe/ })).toHaveCount(0);
    const acknowledgement = documents.getByRole("button", { name: "Xác nhận đã đọc hợp đồng", exact: true });
    await expect(acknowledgement).toBeDisabled();
    await expect(documents.getByText("Xe kiểm thử hồ sơ – TEST-401", { exact: true })).toBeVisible();
    await documents.getByRole("checkbox", { name: "Tôi đã đọc bản hợp đồng được hiển thị ở trên." }).check();
    await acknowledgement.click();
    await expect(documents.getByText("Đã ghi nhận xác nhận đọc hợp đồng.", { exact: true })).toBeVisible();
    for (const [name, suffix] of [
      ["Hợp đồng (PDF)", "hop-dong"],
      ["Tải bộ chứng từ (PDF)", "bo-chung-tu"]
    ]) {
      const pending = page.waitForEvent("download");
      await documents.getByRole("button", { name, exact: true }).click();
      const pdf = await pending;
      expect(pdf.suggestedFilename()).toBe(`GoRent-${rental.bookingCode}-${suffix}.pdf`);
      const bytes = await readFile((await pdf.path())!);
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect(bytes.subarray(-10).toString()).toContain("%%EOF");
    }
    const downloadPromise = page.waitForEvent("download");
    await documents.getByRole("button", { name: "Tải bản để in (HTML)", exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`GoRent-${rental.bookingCode}.html`);
    const html = await readFile((await download.path())!, "utf8");
    expect(html).toContain(rental.bookingCode);
    expect(html).toContain("Xe kiểm thử hồ sơ");
    expect(html).toContain("không phải chữ ký số");
    await page.reload();
    await page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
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
  await page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
  const rentals = page.getByRole("region", { name: "Lịch sử đơn thuê", exact: true });
  await expect(rentals.getByText("Chưa có đơn thuê.")).toBeVisible();
  await expect(rentals.getByRole("button", { name: "Sau", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: /Xác minh \(KYC\) và ví|Hồ sơ và ví/ }).click();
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
    "Yêu cầu hỗ trợ",
    "Hoàn tiền và trả cọc",
    "Phụ phí lễ/cuối tuần"
  ]) {
    await page.getByRole("textbox", { name: "Tìm kiếm chức năng" }).fill(name);
    await ensureSidebarOpen(page);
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
  await page.getByRole("button", { name: /Xác minh \(KYC\) và ví|Hồ sơ và ví/ }).click();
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
  await expect(page.getByRole("heading", { name: /Bạn muốn đi đâu/ })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByRole("button", { name: /Tìm xe ngay/ })).toBeVisible();

  // Navigate to catalog view
  await page.getByRole("button", { name: /Tìm xe ngay/ }).click();
  await expect(page.getByText("Bộ lọc nâng cao", { exact: true }).filter({ visible: true })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByRole("button", { name: "Xem chi tiết" }).first()).toBeVisible({ timeout: 8_000 });

  // Open Stitch Vehicle Detail & sticky pricing breakdown
  await page.getByRole("button", { name: "Xem chi tiết" }).first().click();
  await expect(page.getByRole("heading", { name: "Thông số kỹ thuật vận hành" })).toBeVisible({
    timeout: 8_000
  });
  await expect(page.getByRole("button", { name: /Đặt xe & Đóng cọc ngay/ })).toBeVisible({ timeout: 8_000 });
  await page
    .locator("header button:visible, nav[aria-label='Thao tác nhanh'] button:visible")
    .filter({ hasText: /[Tt]ự lái/ })
    .first()
    .click();
  await expect(page.getByText("Bộ lọc nâng cao", { exact: true }).filter({ visible: true })).toBeVisible();

  // Test KYC & Wallet tab
  await page
    .getByRole("button", { name: /Xác minh \(KYC\) và ví|Hồ sơ và ví/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Xác minh danh tính (KYC)" })).toBeVisible({
    timeout: 8_000
  });
  await expect(page.getByText("Số dư khả dụng")).toBeVisible({ timeout: 8_000 });

  // Test Private Driver booking tab (Thuê tài xế riêng - DRIVER_ONLY)
  await page
    .locator("header button:visible, nav[aria-label='Thao tác nhanh'] button:visible")
    .filter({ hasText: "Tài xế riêng" })
    .first()
    .click();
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

  await expect(page.getByRole("switch")).toBeVisible({ timeout: 10_000 });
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
  await expect(page.getByRole("heading", { name: "Doanh thu và chi phí", exact: true })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByText("Doanh thu thuần")).toBeVisible({ timeout: 8_000 });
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
    "Điều phối và vị trí tài xế (GPS)",
    "Xử lý tranh chấp",
    "Đơn thuê xe",
    "Quản lý đội xe",
    "Loại xe và giấy phép lái xe",
    "Chủ xe đối tác",
    "Xác minh khách thuê (KYC)",
    "Thuế giá trị gia tăng (VAT) và khấu trừ",
    "Phụ phí lễ/cuối tuần",
    "Chi phí vận hành",
    "Khuyến mãi",
    "Thanh toán và tiền cọc",
    "Yêu cầu rút tiền",
    "Hoàn tiền và trả cọc",
    "Đối soát VietQR",
    "Báo cáo CSV"
  ]) {
    await ensureSidebarOpen(page);
    await page.getByRole("button", { name: section, exact: true }).click();
    await expect(page.locator("h1", { hasText: section })).toBeVisible();
  }

  // Test topbar sidebar search filter + RBAC check (no Kế toán role)
  await page.getByLabel("Tìm kiếm chức năng", { exact: true }).fill("Phân quyền");
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Phân quyền theo vai trò (RBAC)", exact: true }).click();
  await expect(page.locator("h1", { hasText: "Phân quyền theo vai trò (RBAC)" })).toBeVisible();
  await expect(page.getByText("Kế toán viên")).toHaveCount(0);
  await expectNoHorizontalOverflow(page);

  // Admin navigates to Personal Profile page via PortalUserMenu and logs out
  await page.getByRole("button", { name: "Tài khoản và chuyển cổng" }).click();
  await page.getByRole("link", { name: /Hồ sơ tài khoản & Mật khẩu/ }).click();
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByRole("heading", { name: "Quyền hạn Vận hành & Quản trị" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: /^Đăng nhập/ })).toBeVisible({ timeout: 8000 });
});

test("security regression: private routes respect the session and customer role on direct navigation", async ({
  page
}) => {
  const adminCalls: string[] = [];
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (path.startsWith("/api/admin/")) adminCalls.push(path);
  });
  await page.goto("/admin?tab=rentals");
  await expect(page).toHaveURL(/\/login$/);
  await login(page, "0911111111", "Customer@123");
  await expect(page).toHaveURL(/\/customer$/);
  for (const path of ["/admin?tab=rentals", "/owner", "/driver"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/customer$/);
    await expect(page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ })).toBeVisible();
  }
  expect(adminCalls).toEqual([]);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login$/);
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
  await expect(page.getByRole("heading", { name: "Hồ sơ và xác minh khách thuê (KYC)" })).toBeVisible();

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
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: /^Đăng nhập/ })).toBeVisible({ timeout: 8000 });
});

test("portal SOS opens the active trip and retries a failed alert", async ({ page }) => {
  const id = "6a96d486-cfaa-4d10-8a00-29dfec682315";
  const trip = {
    id,
    bookingCode: "UI-DEMO",
    status: "IN_RENTAL",
    rentalMode: "SELF_DRIVE",
    pickupAt: new Date().toISOString(),
    returnAt: new Date(Date.now() + 86400000).toISOString(),
    vehicle: { brand: "Xe", model: "Thử nghiệm", year: 2025, plateNumber: "TEST" },
    customer: { fullName: "Khách thử nghiệm" },
    pickupAddress: "Điểm nhận",
    returnAddress: "Điểm trả",
    payments: [],
    inspections: [],
    extraCharges: [],
    estimatedRentalTotal: 600000
  };
  const requests: unknown[] = [];
  await page.route("**/api/safety/sos", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    requests.push(route.request().postDataJSON());
    return requests.length === 1
      ? route.fulfill({ status: 409, json: { success: false, error: { message: "Chưa gửi được cảnh báo" } } })
      : route.fulfill({ json: { success: true, data: {} } });
  });
  await page.route("**/api/rentals?as=customer", (route) =>
    route.fulfill({
      json: { success: true, data: [{ ...trip, id: "old", status: "COMPLETED", bookingCode: "OLD" }, trip] }
    })
  );
  await page.route("**/api/rentals/" + id, (route) => route.fulfill({ json: { success: true, data: trip } }));
  await login(page, "0911111111", "Customer@123");
  await page.getByRole("button", { name: /Xem chuyến/ }).click();
  await page
    .getByRole("button", { name: /Cảnh báo khẩn cấp \(SOS\)/ })
    .first()
    .click();
  const send = page.getByRole("button", { name: "Gửi cảnh báo khẩn cấp (SOS)", exact: true });
  await expect(send).toBeDisabled();
  const message = "Cần hỗ trợ tại điểm nhận";
  await page.getByPlaceholder("Vị trí và nội dung cần hỗ trợ").fill(message);
  await send.click();
  await expect(page.getByText("Chưa gửi được cảnh báo")).toBeVisible();
  await send.click();
  await expect(page.getByText(/Đã gửi cảnh báo khẩn cấp/)).toBeVisible();
  expect(requests).toEqual(Array(2).fill({ rentalId: id, message }));
  await expectNoHorizontalOverflow(page);
});

for (const [role, phone, secret] of [
  ["driver", "0933333333", "Driver@123"],
  ["owner", "0922222222", "Owner@123"],
  ["customer", "0911111111", "Customer@123"]
]) {
  test("portal shortcuts " + role, async ({ page, isMobile }) => {
    await login(page, phone, secret);
    if (!isMobile) {
      const menu = page.locator(role === "customer" ? "header nav" : "aside nav").first();
      await expect(menu).toBeVisible();
      const buttons =
        role === "customer"
          ? page.locator("header nav button, header nav + div > button")
          : menu.getByRole("button");
      await expect(buttons).toHaveCount(role === "owner" ? 6 : 5);
      for (let i = 0; i < (await buttons.count()); i++) {
        await buttons.nth(i).click();
        await expect(page.getByText("Đã xảy ra lỗi giao diện")).toHaveCount(0);
        await expectNoHorizontalOverflow(page);
      }
      return;
    }
    const links = page.getByRole("navigation", { name: "Thao tác nhanh" }).getByRole("button");
    await expect(links).toHaveCount(5);
    for (let i = 0; i < 5; i++) {
      await links.nth(i).click();
      await expect(links.nth(i)).toHaveAttribute("aria-current", "page");
      await expect(page.getByText("Đã xảy ra lỗi giao diện")).toHaveCount(0);
      await expect
        .poll(() =>
          page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        )
        .toBeLessThanOrEqual(1);
    }
  });
}

async function openWorkflow(page: Page, status: string, owner = false, operations?: () => unknown) {
  const id = "5166f107-4276-4432-b3f5-2a8d63a368a2";
  const end = new Date(Date.now() + 86400000).toISOString();
  const trip = {
    id,
    status,
    bookingCode: "TEST-FLOW",
    rentalMode: "SELF_DRIVE",
    pickupAt: new Date().toISOString(),
    returnAt: end,
    vehicle: {
      brand: "Xe",
      model: "Demo",
      year: 2025,
      vehicleType: { name: "Xe thử nghiệm" },
      plateNumber: "TEST"
    },
    customer: { fullName: "Khách thử nghiệm" },
    estimatedRentalTotal: 500000,
    cancellationFeePreview: 30000,
    inspections: ["READY_FOR_HANDOVER", "RETURN_INSPECTION"].includes(status)
      ? [
          {
            id: "report",
            type: status === "READY_FOR_HANDOVER" ? "CHECK_IN" : "CHECK_OUT",
            odometerKm: 400,
            fuelLevelPct: 50,
            photos:
              status === "READY_FOR_HANDOVER"
                ? [{ id: "testPhoto", objectKey: "rentals/test/CHECK_IN/test" }]
                : []
          }
        ]
      : [],
    extraCharges:
      status === "RETURN_INSPECTION"
        ? [{ id: "fee", status: "PROPOSED", description: "Vệ sinh nội thất", amount: 75000 }]
        : [],
    extensions:
      status === "IN_RENTAL"
        ? [
            {
              id: "extension",
              previousReturnAt: end,
              newReturnAt: new Date(Date.now() + 172800000).toISOString(),
              totalAmount: 123000,
              status: "PENDING"
            }
          ]
        : [],
    payments: [],
    paymentExpiresAt: new Date(Date.now() - 1000).toISOString()
  };
  const writes: unknown[] = [];
  let reads = 0;
  await page.route("**/api/rentals?as=" + (owner ? "owner" : "customer"), (route) =>
    route.fulfill({ json: { success: true, data: [trip] } })
  );
  await page.route("**/api/rentals/" + id, (route) => {
    reads++;
    return route.fulfill({ json: { success: true, data: trip } });
  });
  await page.route(new RegExp("/api/(rentals/" + id + "|owners/extensions/extension)/"), (route) => {
    if (operations && route.request().url().endsWith("/operations"))
      return route.fulfill({ json: { success: true, data: operations() } });
    if (
      route.request().url().endsWith("/photos/testPhoto") ||
      route.request().url().includes("/photos/swap-")
    )
      return route.fulfill({
        json: {
          success: true,
          data: {
            url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
          }
        }
      });
    if (route.request().method() !== "POST") return route.continue();
    writes.push([new URL(route.request().url()).pathname.split("/").pop(), route.request().postDataJSON()]);
    return route.fulfill({ json: { success: true, data: {} } });
  });
  if (owner) {
    await login(page, "0922222222", "Owner@123");
    if (status === "CONFIRMED") {
      await expect(page.getByRole("heading", { name: /Đơn thuê mới cần duyệt/ })).toBeVisible();
      await ensureSidebarOpen(page);
      await page.getByRole("button", { name: /Đơn thuê xe/ }).click();
    } else await page.getByRole("button", { name: /TEST-FLOW.*Đến/ }).click();
  } else {
    await login(page, "0911111111", "Customer@123");
    await page.getByRole("button", { name: /Xem chuyến/ }).click();
    await expect(page.getByRole("heading", { name: /Mã đơn.*TEST-FLOW/ })).toBeVisible();
  }
  return { writes, reads: () => reads };
}

test("workflow receives a car through the check-in endpoint", async ({ page }) => {
  const { writes } = await openWorkflow(page, "READY_FOR_HANDOVER");
  await page.getByRole("button", { name: "Xác nhận đã nhận xe" }).click();
  expect(writes).toHaveLength(0);
  await page.getByLabel("Mã bàn giao 4 số").fill("0012");
  await page.getByRole("button", { name: "Xác nhận đã nhận xe" }).click();
  await expect.poll(() => writes).toEqual([["confirm-checkin", { pin: "0012" }]]);
});

for (const dispute of [false, true])
  test(
    "workflow reviews proposed charges before " + (dispute ? "dispute" : "settlement"),
    async ({ page }) => {
      const { writes } = await openWorkflow(page, "RETURN_INSPECTION");
      await expect(page.getByText("Vệ sinh nội thất", { exact: true })).toBeVisible();
      const confirm = page.getByRole("button", { name: "Xác nhận trả xe và quyết toán" });
      await expect(confirm).toBeDisabled();
      if (dispute) {
        const reason = "Kiểm tra lại khoản vệ sinh";
        await page.getByLabel("Lý do khiếu nại").fill(reason);
        await expect(confirm).toBeDisabled();
        await page.getByRole("button", { name: "Gửi khiếu nại" }).click();
        await expect.poll(() => writes).toEqual([["dispute", { reason }]]);
      } else {
        await page.getByRole("checkbox", { name: /Tôi đồng ý với biên bản/ }).check();
        await confirm.click();
        await expect.poll(() => writes).toEqual([["confirm-return", {}]]);
      }
    }
  );

test("workflow confirms server cancellation quote", async ({ page }) => {
  const { writes } = await openWorkflow(page, "CONFIRMED");
  await page.getByRole("button", { name: /Hủy đơn thuê/ }).click();
  await expect(page.getByText(/Phí hủy hiện tại/)).toContainText("30.000");
  await page.getByRole("button", { name: "Xác nhận hủy đơn" }).click();
  await expect.poll(() => writes).toEqual([["cancel", expect.objectContaining({ expectedFee: 30000 })]]);
});

test("workflow expired payment only refreshes status", async ({ page }) => {
  const { reads, writes } = await openWorkflow(page, "PENDING_PAYMENT");
  await expect(page.getByText(/Đã hết thời gian giữ chỗ/)).toBeVisible();
  await expect.poll(reads).toBeGreaterThan(0);
  const before = reads();
  await page.getByRole("button", { name: "Kiểm tra trạng thái thanh toán" }).click();
  await expect.poll(reads).toBeGreaterThan(before);
  expect(writes).toEqual([]);
});

test("workflow blocks duplicate pending extension", async ({ page }) => {
  await openWorkflow(page, "IN_RENTAL");
  await expect(page.getByText(/Gia hạn đến.*Chờ chủ xe duyệt/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Gia hạn thêm ngày thuê/ })).toHaveCount(0);
});

for (const approve of [false, true])
  test("workflow owner reviews extension " + approve, async ({ page }) => {
    const { writes } = await openWorkflow(page, "IN_RENTAL", true);
    await page
      .getByRole("button", { name: approve ? "Duyệt gia hạn" : "Từ chối gia hạn", exact: true })
      .click();
    await expect.poll(() => writes).toEqual([["review", { approve }]]);
  });
test("workflow checks document fields and wallet top-up without sending money", async ({ page }) => {
  const pending: { id: string; amount: string; paymentReference: string; expiresAt: string }[] = [];
  const requests: unknown[] = [];
  await page.route("**/api/customers/me/wallet", (route) =>
    route.fulfill({
      json: { success: true, data: { availableBalance: 40000, heldBalance: 0, pendingTopUps: pending } }
    })
  );
  await page.route("**/api/customers/me/wallet/top-ups", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    requests.push(route.request().postDataJSON());
    const expiresAt = new Date(Date.now() + 600000).toISOString();
    pending.push({ id: "test", amount: "10000", paymentReference: "TEST-NAP", expiresAt });
    return route.fulfill({
      json: { success: true, data: { id: "test", vietQr: { reference: "TEST-NAP", expiresAt } } }
    });
  });
  await login(page, "0911111111", "Customer@123");
  await page
    .getByRole("button", { name: /Xác minh \(KYC\) và ví|Hồ sơ và ví/ })
    .first()
    .click();
  await page.getByRole("button", { name: /Căn cước công dân/ }).click();
  await expect(page.getByLabel("Số giấy tờ")).toBeVisible();
  await expect(page.locator("input[name=licenseClass]")).toHaveCount(0);
  await page.getByRole("button", { name: /Giấy phép lái xe/ }).click();
  await expect(page.getByLabel("Hạng giấy phép lái xe")).toBeVisible();
  const input = page.getByLabel("Số tiền nạp (đồng)");
  const create = page.getByRole("button", { name: "Tạo yêu cầu nạp tiền" });
  await input.fill("9999");
  await expect(create).toBeDisabled();
  await input.fill("10000");
  await create.click();
  await expect(page.getByText("Nội dung chuyển khoản TEST-NAP")).toBeVisible();
  await expect(create).toHaveCount(0);
  expect(requests).toEqual([{ amount: 10000 }]);
  await expectNoHorizontalOverflow(page);
});
test("phase51 driver submits only valid GPS coordinates", async ({ page }) => {
  await page.addInitScript(() => {
    let attempt = 0;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition(ok: (v: unknown) => void, fail: (v: unknown) => void) {
          attempt++;
          if (attempt <= 3) fail({ code: attempt });
          else ok({ coords: { latitude: attempt === 4 ? 91 : 21.0278, longitude: 105.8342 } });
        }
      }
    });
  });
  const writes: unknown[] = [];
  await page.route("**/api/drivers/me/location", (route) => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({ json: { success: true, data: {} } });
  });
  await login(page, "0933333333", "Driver@123");
  const button = page.getByRole("button", { name: /Cập nhật vị trí/ });
  for (const message of [
    /Chưa được cấp quyền vị trí/,
    /Không xác định được vị trí/,
    /Định vị quá thời gian/,
    /Tọa độ không hợp lệ/
  ]) {
    await button.click();
    await expect(page.getByText(message).first()).toBeVisible();
    expect(writes).toHaveLength(0);
  }
  await page.evaluate(
    () => Object.defineProperty(navigator, "geolocation", { configurable: true, value: undefined }) && true
  );
  await button.click();
  await expect(page.getByText(/chưa hỗ trợ định vị/).first()).toBeVisible();
  expect(writes).toHaveLength(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition(ok: (v: unknown) => void) {
          ok({ coords: { latitude: 21.0278, longitude: 105.8342 } });
        }
      }
    });
  });
  await button.click();
  await expect(page.getByText(/Đã cập nhật vị trí tài xế/).first()).toBeVisible();
  expect(writes).toEqual([{ lat: 21.0278, lng: 105.8342 }]);
});

test("phase51 owner keeps failed form and replaces depot coordinates", async ({ page }) => {
  const writes: unknown[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition(ok: (v: unknown) => void) {
          ok({ coords: { latitude: 21.02, longitude: 105.83 } });
        }
      }
    });
  });
  await page.route("**/api/owners/me/vehicles", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    writes.push(route.request().postDataJSON());
    return writes.length === 1
      ? route.fulfill({ status: 409, json: { success: false, error: { message: "Biển số đã tồn tại" } } })
      : route.fulfill({ json: { success: true, data: {} } });
  });
  await login(page, "0922222222", "Owner@123");
  await expect(page.getByRole("heading", { name: /Đơn thuê mới cần duyệt/ })).toBeVisible();
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Đội xe của tôi" }).click();
  await page.getByRole("button", { name: "Thêm xe mới" }).click();
  const form = page.locator("form").filter({ has: page.locator('[name="plateNumber"]') });
  const field = (name: string) => form.locator('[name="' + name + '"]');
  for (const [name, value] of Object.entries({
    plateNumber: "30A-12345",
    year: "2023",
    brand: "Toyota",
    model: "Vios",
    hourlyRate: "140000",
    dailyRate: "950000",
    securityDepositAmount: "5000000",
    seats: "5",
    pickupAddress: "Hoàn Kiếm, Hà Nội"
  }))
    await field(name).fill(value);
  await field("transmission").selectOption("MANUAL");
  await field("fuelType").selectOption("DIESEL");
  await form.getByText("Lấy vị trí tại bãi xe").click();
  await expect(field("pickupLat")).toHaveValue("21.0200000");
  await field("pickupAddress").fill("Hải Châu, Đà Nẵng");
  await expect(field("pickupLat")).toHaveValue("");
  await expect(field("pickupLng")).toHaveValue("");
  const save = form.getByRole("button", { name: "Đăng xe đối tác" });
  await save.click();
  expect(writes).toHaveLength(0);
  await field("pickupLat").fill("16.05");
  await field("pickupLng").fill("108.2");
  await field("supportsDelivery").uncheck();
  await save.click();
  await expect(form.getByText("Biển số đã tồn tại")).toBeVisible();
  await expect(field("model")).toHaveValue("Vios");
  await expect(field("pickupLng")).toHaveValue("108.2");
  await field("plateNumber").fill("43A-12345");
  await save.click();
  await expect(form).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(writes[1]).toMatchObject({
    plateNumber: "43A-12345",
    transmission: "MANUAL",
    fuelType: "DIESEL",
    seats: 5,
    pickupLat: 16.05,
    pickupLng: 108.2,
    supportsDelivery: false
  });
});

test("phase51 empty reviews and private car form use no sample data", async ({ page }) => {
  await page.route(/\/api\/vehicles\/[^/?]+\?/, async (route) => {
    if (route.request().url().includes("/available?")) return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: { ...body, data: { ...body.data, ratings: [], _count: { ratings: 0 }, totalRentals: 0 } }
    });
  });
  await login(page, "0911111111", "Customer@123");
  await page.getByRole("button", { name: /Tìm xe ngay/ }).click();
  await page.getByRole("button", { name: "Xem chi tiết" }).first().click();
  await expect(page.getByText("Chưa có đánh giá cho xe này.")).toBeVisible();
  await expect(page.getByText(/0 chuyến hoàn tất/)).toBeVisible();
  await page
    .locator("header button:visible, nav[aria-label='Thao tác nhanh'] button:visible")
    .filter({ hasText: "Tài xế riêng" })
    .first()
    .click();
  const submit = page.getByRole("button", { name: /Xác Nhận Đặt Tài Xế Riêng/ });
  await expect(submit).toBeDisabled();
  await expect(page.locator("form input[type=text][required]").first()).toHaveValue("");
  await page.locator("form input[type=date]").first().fill("");
  await expect(submit).toBeDisabled();
  await expect(page.getByText(/Nhập điểm đón và thời gian/)).toBeVisible();
});
test("phase51 admin price edit preserves depot, transmission and year", async ({ page }) => {
  let sent: unknown;
  await page.route("**/api/admin/vehicles/*", (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    sent = route.request().postDataJSON();
    return route.fulfill({
      status: 409,
      json: { success: false, error: { message: "Xe đã được cập nhật ở cửa sổ khác" } }
    });
  });
  await login(page, "0900000000", "Admin@123456");
  await page.getByLabel("Tìm kiếm chức năng", { exact: true }).fill("Quản lý đội xe");
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Quản lý đội xe", exact: true }).click();
  await page.getByRole("button", { name: "Sửa thông tin xe" }).first().click();
  const form = page.locator("form").filter({ has: page.locator('[name="plateNumber"]') });
  const field = (name: string) => form.locator('[name="' + name + '"]');
  const preserved: Record<string, string | number> = {
    transmission: await field("transmission").inputValue()
  };
  for (const name of ["year", "pickupLat", "pickupLng"])
    preserved[name] = Number(await field(name).inputValue());
  await field("dailyRate").fill("888000");
  await form.getByText("Lưu thông tin xe").click();
  await expect(form.getByText("Xe đã được cập nhật ở cửa sổ khác")).toBeVisible();
  expect(sent).toMatchObject({ ...preserved, dailyRate: 888000 });
  await expect(field("dailyRate")).toHaveValue("888000");
});
test("phase51 latest quote wins and a rejected quote prevents booking", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let waiting = false;
  await page.route("**/api/rentals/estimate", async (route) => {
    const code = route.request().postDataJSON().promotionCode;
    if (code === "OLD") {
      waiting = true;
      await pending;
    }
    if (code === "OLD" || code === "INVALID")
      return route.fulfill({
        status: 422,
        json: { success: false, error: { message: "Mã không hợp lệ " + code } }
      });
    return route.continue();
  });
  await page.route(/\/api\/vehicles\/[^/?]+\?/, async (route) => {
    if (route.request().url().includes("/available?")) return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: {
        ...body,
        data: {
          ...body.data,
          images: [],
          ratings: [
            { id: "r1", vehicleScore: 4, comment: "Xe bàn giao đúng hẹn", createdAt: "2026-10-12T10:00:00Z" }
          ],
          _count: { ratings: 1 },
          ratingAvg: 4
        }
      }
    });
  });
  await login(page, "0911111111", "Customer@123");
  await page.getByRole("button", { name: /Tìm xe ngay/ }).click();
  await page.getByRole("button", { name: "Xem chi tiết" }).first().click();
  await expect(page.getByText("Xe bàn giao đúng hẹn")).toBeVisible();
  await expect(page.locator('img[src="/vehicles/no-photo.svg"]').first()).toBeVisible();
  const book = page.getByRole("button", { name: /Đặt xe & Đóng cọc ngay/ });
  const promo = page.getByPlaceholder("Nhập mã ưu đãi");
  await expect(book).toBeEnabled();
  await promo.fill("OLD");
  await expect.poll(() => waiting).toBe(true);
  await expect(book).toBeDisabled();
  await promo.fill("");
  await expect(book).toBeEnabled();
  const oldResponse = page.waitForResponse(
    (r) => r.url().includes("/rentals/estimate") && r.request().postDataJSON()?.promotionCode === "OLD"
  );
  release();
  await (await oldResponse).finished();
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  );
  await expect(book).toBeEnabled();
  await expect(page.getByText("Mã không hợp lệ OLD")).toHaveCount(0);
  await promo.fill("INVALID");
  await expect(page.getByText("Mã không hợp lệ INVALID").first()).toBeVisible();
  await expect(book).toBeDisabled();
  await expect(page.getByText("Mã không hợp lệ OLD")).toHaveCount(0);
});
const evidencePng = {
  name: "xe.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64"
  )
};
for (const returning of [false, true])
  test("phase52 owner uploads inspection photos " + (returning ? "return" : "pickup"), async ({ page }) => {
    const stage = returning ? "CHECK_OUT" : "CHECK_IN";
    let uploads = 0;
    const saved: unknown[] = [];
    await page.route("**/api/owners/rentals/*/photos/" + stage, (route) => {
      uploads++;
      return uploads === 1
        ? route.fulfill({ status: 503, json: { success: false, error: { message: "Không lưu được ảnh" } } })
        : route.fulfill({ json: { success: true, data: { key: stage } } });
    });
    await page.route("**/api/owners/rentals/*/" + (returning ? "check-out" : "check-in"), (route) => {
      saved.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true, data: {} } });
    });
    await openWorkflow(page, returning ? "IN_RENTAL" : "CONFIRMED", true);
    const form = page.locator("form").filter({ has: page.locator('[name="odometerKm"]') });
    await form.locator('input[name="odometerKm"]').fill("1520");
    await form.locator('input[name="fuelLevelPct"]').fill("75");
    const submit = form.locator('button[type="submit"]');
    await submit.click();
    expect(saved).toHaveLength(0);
    const field = form.locator('input[type="file"]');
    await field.setInputFiles(evidencePng);
    await expect(form.getByText("Không lưu được ảnh")).toBeVisible();
    await field.setInputFiles(evidencePng);
    await expect(form.getByText("Đã tải 1 ảnh.")).toBeVisible();
    await submit.click();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toMatchObject({ odometerKm: 1520, fuelLevelPct: 75, photos: [{ key: stage }] });
  });
test("phase52 owner resubmits rejected insurance with expiry", async ({ page }) => {
  await page.route("**/api/owners/me/vehicles", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      response,
      json: {
        ...body,
        data: body.data.map((v: object) => ({
          ...v,
          documents: [
            {
              id: "doc",
              objectKey: "old",
              type: "INSURANCE",
              status: "REJECTED",
              rejectionReason: "Ảnh bị mờ"
            }
          ]
        }))
      }
    });
  });
  let saved: unknown;
  await page.route("**/api/owners/me/vehicles/*/files/INSURANCE", (route) =>
    route.fulfill({ json: { success: true, data: { key: "insurance" } } })
  );
  await page.route("**/api/owners/me/vehicles/*/documents", (route) => {
    saved = route.request().postDataJSON();
    return route.fulfill({
      json: { success: true, data: { type: "INSURANCE", objectKey: "new", status: "PENDING" } }
    });
  });
  await login(page, "0922222222", "Owner@123");
  await expect(page.getByRole("heading", { name: /Đơn thuê mới cần duyệt/ })).toBeVisible();
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Đội xe của tôi" }).click();
  await page.getByRole("button", { name: "Hồ sơ xe", exact: true }).first().click();
  await expect(page.getByText(/Ảnh bị mờ/)).toBeVisible();
  const form = page.locator("form").filter({ hasText: "Chọn bảo hiểm xe" });
  await form.locator("input[type=file]").setInputFiles(evidencePng);
  await form.getByText("Nộp lại").click();
  expect(saved).toBeUndefined();
  await form.locator("input[type=date]").fill("2030-10-01");
  await form.getByText("Nộp lại").click();
  await expect(page.getByText("Đã nộp bảo hiểm xe.")).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  expect(saved).toMatchObject({
    type: "INSURANCE",
    upload: { key: "insurance" },
    expiresAt: "2030-10-01T23:59:59.999+07:00"
  });
});
test("phase52 admin rejects vehicle document with reason", async ({ page }) => {
  const duplicateKeys: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Encountered two children with the same key"))
      duplicateKeys.push(message.text());
  });
  await page.route("**/api/admin/vehicles?*", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.data.items = body.data.items.map((v: object) => ({
      ...v,
      ownershipType: "PARTNER",
      documents: [{ id: "doc", objectKey: "vehicle", type: "INSPECTION", status: "PENDING" }]
    }));
    await route.fulfill({ response, json: body });
  });
  let sent: unknown;
  await page.route("**/api/admin/vehicle-documents/doc/review", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      json: {
        success: true,
        data: { type: "INSPECTION", objectKey: "vehicle", status: "REJECTED", rejectionReason: "Sai biển số" }
      }
    });
  });
  await login(page, "0900000000", "Admin@123456");
  await page.getByLabel("Tìm kiếm chức năng", { exact: true }).fill("Duyệt xe đối tác");
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Duyệt xe đối tác", exact: true }).click();
  await page.getByRole("button", { name: "Sửa & chi tiết xe" }).first().click();
  const area = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Ảnh và giấy tờ xe" }) })
    .last();
  await area.getByRole("button", { name: "Từ chối", exact: true }).click();
  await expect(area.getByText("Gửi lý do")).toBeDisabled();
  await area.getByLabel("Lý do từ chối").fill("Sai biển số");
  await area.getByText("Gửi lý do").click();
  await expect(area.getByText(/Sai biển số/)).toBeVisible();
  await page.unrouteAll({ behavior: "wait" });
  expect(sent).toEqual({ status: "REJECTED", reason: "Sai biển số" });
  expect(duplicateKeys).toEqual([]);
});
for (const privateTrip of [false, true])
  test(
    "phase53 post-trip rating " + (privateTrip ? "private driver only" : "vehicle owner and driver"),
    async ({ page }) => {
      const id = "5166f107-4276-4432-b3f5-2a8d63a368a2";
      const trip = {
        id,
        bookingCode: "DG-TEST",
        status: "COMPLETED",
        rentalMode: privateTrip ? "DRIVER_ONLY" : "WITH_DRIVER",
        driverId: "driver",
        driver: { user: { fullName: "Tài xế Bình" } },
        ...(privateTrip
          ? {}
          : {
              vehicleId: "car",
              ownerId: "owner",
              vehicle: {
                brand: "Toyota",
                model: "Vios",
                vehicleType: { name: "Xe 5 chỗ" },
                plateNumber: "30A-12345"
              },
              owner: { businessName: "Chủ xe An" }
            }),
        pickupAt: new Date().toISOString(),
        returnAt: new Date().toISOString(),
        payments: [],
        inspections: [],
        extraCharges: [],
        extensions: []
      };
      const writes: unknown[] = [];
      let rating: Record<string, unknown> | null = null;
      const respond = (data: unknown) => ({ json: { success: true, data } });
      await page.route("**/api/rentals?as=customer", (route) => route.fulfill(respond([])));
      await page.route("**/api/rentals/history?*", (route) =>
        route.fulfill(respond({ items: [{ ...trip, rating }], total: 1, page: 1, limit: 10 }))
      );
      await page.route("**/api/rentals/" + id, (route) => route.fulfill(respond({ ...trip, rating })));
      await page.route("**/api/rentals/" + id + "/rating", (route) => {
        const body = route.request().postDataJSON();
        writes.push(body);
        if (writes.length === 1)
          return route.fulfill({
            status: 503,
            json: { success: false, error: { message: "Chưa thể lưu đánh giá" } }
          });
        rating = {
          id: "rating",
          ...body,
          feedback: privateTrip ? null : { ticketNo: "DG-100", status: "OPEN" }
        };
        return route.fulfill(respond(rating));
      });
      await login(page, "0911111111", "Customer@123");
      await page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
      await page.getByRole("button", { name: "Đánh giá chuyến", exact: true }).click();
      const panel = page.getByRole("region", { name: "Đánh giá sau chuyến" });
      const send = panel.getByRole("button", { name: "Gửi đánh giá" });
      await expect(send).toBeDisabled();
      if (privateTrip) {
        await expect(panel.getByRole("button", { name: /^(Xe|Chủ xe) / })).toHaveCount(0);
      } else {
        await panel.getByRole("button", { name: "Xe 5 sao", exact: true }).click();
        await panel.getByRole("button", { name: "Chủ xe 2 sao" }).click();
        await expect(panel.getByText(/Điểm từ 3 sao/)).toBeVisible();
        await expect(send).toBeDisabled();
      }
      await panel.getByRole("button", { name: "Tài xế 4 sao" }).click();
      const comment = panel.getByLabel("Nhận xét về tài xế");
      await comment.fill("Đến đúng giờ");
      await send.click();
      await expect(panel.getByText("Chưa thể lưu đánh giá")).toBeVisible();
      await expect(comment).toHaveValue("Đến đúng giờ");
      await send.click();
      await expect(panel.getByRole("heading", { name: "Đánh giá đã gửi" })).toBeVisible();
      expect(writes).toHaveLength(2);
      expect(writes[1]).toEqual({
        driverScore: 4,
        driverComment: "Đến đúng giờ",
        ...(privateTrip ? {} : { vehicleScore: 5, ownerScore: 2 })
      });
      await expect(send).toHaveCount(0);
      if (!privateTrip) await expect(panel.getByText("DG-100")).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  );
test("phase53 staff receive feedback and send a required resolution", async ({ page }) => {
  const ticket = {
    id: "ticket",
    ticketNo: "DG-TEST",
    subject: "Đánh giá cần xử lý · TEST",
    description: "Tài xế 2/5 · Tới muộn",
    priority: "HIGH",
    status: "OPEN",
    resolution: ""
  };
  const changes: unknown[] = [];
  await page.route("**/api/admin/support/tickets?*", (route) =>
    route.fulfill({ json: { success: true, data: { items: [ticket], page: 1, total: 1, limit: 10 } } })
  );
  await page.route("**/api/admin/support/tickets/ticket", (route) => {
    const body = route.request().postDataJSON();
    changes.push(body);
    Object.assign(ticket, body);
    return route.fulfill({ json: { success: true, data: ticket } });
  });
  await login(page, "0900000000", "Admin@123456");
  await page.getByLabel("Tìm kiếm chức năng", { exact: true }).fill("Yêu cầu hỗ trợ");
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Yêu cầu hỗ trợ", exact: true }).click();
  const filtered = page.waitForRequest((r) => r.url().includes("source=rating"));
  await page.getByLabel("Chỉ xem phản hồi sau chuyến").check();
  await filtered;
  await page.getByRole("button", { name: "Tiếp nhận", exact: true }).click();
  await expect(page.getByText("Đang xử lý", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Nhập kết quả" }).click();
  const send = page.getByRole("button", { name: "Gửi kết quả" });
  await expect(send).toBeDisabled();
  await page.getByLabel("Kết quả gửi khách").fill("Đã liên hệ với tài xế.");
  await send.click();
  await expect(page.getByText(/Kết quả xử lý — Đã liên hệ/)).toBeVisible();
  expect(changes).toEqual([
    { status: "IN_PROGRESS" },
    { status: "RESOLVED", resolution: "Đã liên hệ với tài xế." }
  ]);
});
test("phase54 customer submits evidence from history and reads the outcome", async ({ page }) => {
  const id = "5166f107-4276-4432-b3f5-2a8d63a368a2";
  const respond = (data: unknown) => ({ json: { success: true, data } });
  const trip = {
    id,
    status: "DISPUTED",
    bookingCode: "TC-54",
    pickupAt: new Date().toISOString(),
    returnAt: new Date().toISOString()
  };
  let note = "";
  let closed = false;
  await page.route("**/api/rentals?as=customer", (route) => route.fulfill(respond([])));
  await page.route("**/api/rentals/history?*", (route) =>
    route.fulfill(respond({ items: [trip], page: 1, total: 1, limit: 10 }))
  );
  await page.route("**/api/rentals/" + id + "/dispute", (route) =>
    route.fulfill(
      respond({
        version: 1,
        events: [
          { id: "1", role: "OWNER", createdAt: trip.pickupAt, note: "Biên bản của chủ xe" },
          ...(note ? [{ id: "2", role: "CUSTOMER", createdAt: trip.pickupAt, note }] : []),
          ...(closed
            ? [
                {
                  id: "3",
                  action: "RENTAL_DISPUTE_RESOLVED",
                  role: "ADMIN",
                  createdAt: trip.pickupAt,
                  note: "Không có hư hỏng",
                  settlement: {
                    held: 500000,
                    deducted: 0,
                    refundable: 500000,
                    method: "WALLET",
                    extras: 0,
                    total: 700000
                  }
                }
              ]
            : [])
        ],
        refunds: []
      })
    )
  );
  await page.route("**/api/rentals/" + id + "/dispute/evidence", (route) => {
    note = route.request().postDataJSON().note;
    return route.fulfill(respond({ id: "2" }));
  });
  await login(page, "0911111111", "Customer@123");
  await page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
  await page.getByRole("button", { name: "Gửi bằng chứng" }).click();
  await expect(page.getByText("Biên bản của chủ xe")).toBeVisible();
  await page.getByLabel("Giải trình hoặc mô tả bằng chứng").fill("Đề nghị kiểm tra lại ảnh xe");
  await page.getByRole("button", { name: "Gửi giải trình" }).click();
  await expect(page.locator("article").getByText("Đề nghị kiểm tra lại ảnh xe")).toBeVisible();
  closed = true;
  await page.getByRole("button", { name: "Tải lại hồ sơ" }).click();
  await expect(page.getByText(/Cọc đã trả vào ví/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi giải trình" })).toHaveCount(0);
});
test("phase54 admin reviews a reduction and submits the version read", async ({ page }) => {
  const id = "5166f107-4276-4432-b3f5-2a8d63a368a2";
  const trip = {
    id,
    status: "DISPUTED",
    bookingCode: "TC-54",
    ownerId: "owner",
    paymentMethod: "WALLET",
    depositHeldAmount: 100000,
    extraCharges: [
      { id: "fee", category: "CLEANING_FEE", description: "Vệ sinh", amount: 80000, status: "DISPUTED" }
    ]
  };
  const respond = (data: unknown) => ({ json: { success: true, data } });
  let body: unknown;
  await page.route("**/api/admin/rentals?status=DISPUTED*", (r) =>
    r.fulfill(respond({ items: [trip], page: 1, total: 1, limit: 100 }))
  );
  await page.route("**/api/admin/rentals/" + id, (r) => r.fulfill(respond(trip)));
  await page.route("**/api/rentals/" + id + "/dispute", (r) =>
    r.fulfill(
      respond({
        version: 1,
        events: [{ id: "1", role: "OWNER", createdAt: new Date().toISOString(), note: "Ảnh của đối tác" }],
        refunds: []
      })
    )
  );
  await page.route("**/api/admin/rentals/" + id + "/resolve-dispute", (r) => {
    body = r.request().postDataJSON();
    return r.fulfill(respond({}));
  });
  await login(page, "0900000000", "Admin@123456");
  await expect(page.getByRole("heading", { level: 1, name: "Doanh thu và chi phí" })).toBeVisible();
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Xử lý tranh chấp", exact: true }).click();
  await expect(page.getByText("Ảnh của đối tác")).toBeVisible();
  await page.getByLabel(/Cách xử lý/).selectOption("RESOLVED");
  await page.getByLabel("Bên chịu trách nhiệm").selectOption("SHARED");
  await page.getByLabel("Lý do xử lý").fill("Hai bên chia đều");
  const review = page.getByRole("button", { name: "Xem lại quyết định" });
  await expect(review).toBeDisabled();
  await page.getByLabel(/Khách phải trả cho/).fill("40000");
  await expect(page.getByText(/Cọc trả lại/)).toContainText("60.000");
  await review.click();
  await page.getByRole("button", { name: "Xác nhận xử lý", exact: true }).click();
  await expect
    .poll(() => body)
    .toMatchObject({
      version: 1,
      responsibility: "SHARED",
      resolutions: [{ chargeId: "fee", status: "RESOLVED", adjustedAmount: 40000 }]
    });
});
test("phase55 customer checks both meters before consenting and sees the settled legs", async ({ page }) => {
  let accepted = false;
  const at = new Date().toISOString();
  const operations = () => ({
    isCustomer: true,
    items: [
      {
        id: "swap",
        kind: "VEHICLE_CHANGE",
        status: accepted ? "APPROVED" : "PENDING",
        reason: "Xe hỏng giữa chuyến",
        payload: {
          oldVehicle: "Xe A",
          newVehicle: "Xe B",
          handover: {
            location: "Bãi xe trung tâm",
            outgoing: { km: 9040, fuel: 85 },
            incoming: { km: 120, fuel: 40 }
          }
        }
      }
    ],
    legs: accepted
      ? [
          {
            sequence: 1,
            vehicleLabel: "Xe A",
            startAt: at,
            endAt: at,
            startKm: 9000,
            endKm: 9040,
            startFuel: 90,
            endFuel: 85,
            rentalAmount: 400000,
            extraAmount: 75000
          },
          {
            sequence: 2,
            vehicleLabel: "Xe B",
            startAt: at,
            endAt: at,
            startKm: 120,
            endKm: 140,
            startFuel: 40,
            endFuel: 40,
            rentalAmount: 600000,
            extraAmount: 20000
          }
        ]
      : []
  });
  const { writes } = await openWorkflow(page, "IN_RENTAL", false, operations);
  const panel = page.getByRole("region", { name: "Xử lý ngoại lệ đơn thuê" });
  await expect(panel.getByText(/9040 km/)).toBeVisible();
  await expect(panel.getByText(/120 km/)).toBeVisible();
  await expect(panel.getByRole("img")).toHaveCount(2);
  accepted = true;
  await panel.getByRole("button", { name: "Đồng ý đổi xe" }).click();
  await expect.poll(() => writes).toEqual([["respond", { accept: true }]]);
  await expect(panel.getByText(/Tổng các chặng/)).toContainText("1.095.000");
  await expect(panel.getByText(/Đã đi 20 km/)).toBeVisible();
});
test("phase55 admin sends two separate readings and photos", async ({ page }) => {
  const respond = (data: unknown) => ({ json: { success: true, data } });
  const id = "5166f107-4276-4432-b3f5-2a8d63a368a2";
  const prefix = "**/api/admin/rentals/" + id;
  let body: unknown;
  await page.route("**/api/admin/operations/queue?*", (r) =>
    r.fulfill(
      respond({
        total: 1,
        items: [
          {
            id: "queue",
            rentalId: id,
            rental: { bookingCode: "TC-55" },
            kind: "RESPONSE_TIMEOUT",
            reason: "Cần đổi xe"
          }
        ]
      })
    )
  );
  await page.route("**/api/rentals/" + id + "/operations", (r) =>
    r.fulfill(respond({ status: "IN_RENTAL", canReplace: true, items: [], legs: [] }))
  );
  await page.route("**/api/admin/operations/resources?*", (r) =>
    r.fulfill(respond({ items: [{ id: "new", label: "Xe mới" }], total: 1, limit: 10 }))
  );
  await page.route(prefix + "/photos/*", (r) =>
    r.fulfill(respond({ key: r.request().url().split("/").pop() }))
  );
  await page.route(prefix + "/replacement", (r) => {
    body = r.request().postDataJSON();
    return r.fulfill(respond({}));
  });
  await login(page, "0900000000", "Admin@123456");
  await page.getByRole("textbox", { name: "Tìm kiếm chức năng" }).fill("Lịch vận hành tập trung");
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: "Lịch vận hành tập trung", exact: true }).click();
  await page.getByRole("button", { name: /TC-55/ }).click();
  const panel = page.getByRole("region", { name: "Xử lý ngoại lệ đơn thuê" });
  await expect(panel.getByRole("button", { name: /không đến/ })).toHaveCount(0);
  await panel.getByLabel("Lý do xử lý ngoại lệ").fill("Xe cần sửa chữa ngay");
  await panel.getByLabel("Xe đề nghị thay thế", { exact: true }).selectOption("new");
  await panel.getByLabel("Điểm đổi xe").fill("Bãi xe trung tâm");
  for (const [i, km] of ["9040", "120"].entries()) {
    await panel.getByLabel("Đồng hồ (km)").nth(i).fill(km);
    await panel.getByLabel("Nhiên liệu hoặc pin (%)").nth(i).fill("80");
    await panel
      .locator("input[type=file]")
      .nth(i)
      .setInputFiles({ name: "xe.png", mimeType: "image/png", buffer: Buffer.from("preview") });
  }
  await panel.getByRole("button", { name: "Gửi biên bản đổi xe" }).click();
  await expect
    .poll(() => body)
    .toMatchObject({
      vehicleId: "new",
      handover: {
        outgoing: { km: 9040, photo: { key: "SWAP_OUT" } },
        incoming: { km: 120, photo: { key: "SWAP_IN" } }
      }
    });
});
const fineTrip = "5166f107-4276-4432-b3f5-2a8d63a368a2";
const finePath = "**/api/rentals/" + fineTrip + "/fines";
const fineResponse = (data: unknown) => ({ json: { success: true, data } });
const fineBase = {
  id: "fine01",
  rentalId: fineTrip,
  issuer: "Đơn vị thử nghiệm",
  noticeNo: "TB-56",
  plateNumber: "30A-555.55",
  location: "Bãi xe",
  occurredAt: "2026-11-10T03:30:00Z",
  violation: "Sai làn đường",
  amount: 900000,
  dueAmount: 700000,
  responsible: "CUSTOMER",
  payee: "OWNER",
  version: 2,
  status: "NOTIFIED",
  events: [
    { id: "ev1", role: "OPERATIONS", action: "OPEN", createdAt: "2026-11-11T03:30:00Z", hasFile: true }
  ]
};
const fineContext = {
  bookingCode: "ORD-56",
  rentalMode: "SELF_DRIVE",
  plateNumber: "30A-555.55",
  actualStartAt: "2026-11-10T03:00:00Z",
  actualReturnAt: "2026-11-10T06:00:00Z",
  hasOwner: true,
  legs: [],
  priorCharges: []
};
const fineFile = { name: "file.png", mimeType: "image/png", buffer: Buffer.from("preview") };
const fineQueue = (fine: typeof fineBase) =>
  fineResponse({
    items: [{ ...fine, rental: { bookingCode: fineContext.bookingCode } }],
    total: 1,
    limit: 10,
    page: 1,
    summary: []
  });
test("phase56 owner sends a notice with local time from completed rental history", async ({ page }) => {
  const trip = {
    id: fineTrip,
    status: "COMPLETED",
    vehicleId: "car56",
    bookingCode: "ORD-56",
    pickupAt: fineContext.actualStartAt,
    returnAt: fineContext.actualReturnAt
  };
  let sent: unknown;
  await page.route("**/api/rentals/history?*", (r) =>
    r.fulfill(fineResponse({ items: [trip], page: 1, total: 1, limit: 10 }))
  );
  await page.route(finePath + "/files/NOTICE", (r) => r.fulfill(fineResponse({ key: "notice" })));
  await page.route(finePath, (r) => {
    if (r.request().method() === "POST") {
      sent = r.request().postDataJSON();
      return r.fulfill(fineResponse({ status: "VERIFY" }));
    }
    return r.fulfill(fineResponse({ ...fineContext, role: "OWNER", canOpen: true, items: [] }));
  });
  await login(page, "0922222222", "Owner@123");
  await expect(page.getByRole("heading", { name: /Đơn thuê mới cần duyệt/ })).toBeVisible();
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: /Đơn thuê xe/ }).click();
  await page.getByRole("button", { name: "Phạt nguội", exact: true }).click();
  await page.getByRole("button", { name: "Tiếp nhận thông báo phạt nguội" }).click();
  await page.getByLabel("Số thông báo").fill("TB-56");
  await page.getByLabel("Đơn vị phát hành").fill("Đơn vị thử nghiệm");
  await page.getByLabel("Biển số trên thông báo").fill("30A-555.55");
  await page.getByLabel("Thời điểm vi phạm", { exact: false }).fill("2026-11-10T10:30");
  await page.getByLabel("Địa điểm vi phạm").fill("Bãi xe");
  await page.getByLabel("Hành vi vi phạm").fill("Sai làn đường");
  await page.getByLabel("Tiền phạt (đồng)").fill("900000");
  await page.locator('dialog input[type="file"]').setInputFiles(fineFile);
  await page.getByRole("button", { name: "Gửi hồ sơ xác minh" }).click();
  await expect
    .poll(() => sent)
    .toMatchObject({
      noticeNo: "TB-56",
      amount: 900000,
      occurredAt: "2026-11-10T10:30:00+07:00",
      upload: { key: "notice" }
    });
});
for (const scenario of [
  "appeals with proof and collection stops",
  "confirms before wallet payment",
  "submits an external receipt"
])
  test("phase56 customer " + scenario, async ({ page }) => {
    const appeal = scenario.startsWith("appeals");
    const external = scenario.startsWith("submits");
    let fine = { ...fineBase, payee: external ? "AUTHORITY" : "OWNER" };
    const writes: unknown[] = [];
    await page.route("**/api/rentals?as=customer", (r) => r.fulfill(fineResponse([])));
    await page.route("**/api/rentals/fines?*", (r) => r.fulfill(fineQueue(fine)));
    await page.route(finePath, (r) =>
      r.fulfill(fineResponse({ ...fineContext, role: "CUSTOMER", items: [fine] }))
    );
    await page.route(finePath + "/files/PAYMENT", (r) => r.fulfill(fineResponse({ key: "payment" })));
    await page.route(finePath + "/files/APPEAL", (r) => r.fulfill(fineResponse({ key: "proof" })));
    await page.route(finePath + "/fine01/respond", (r) => {
      const body = r.request().postDataJSON();
      writes.push(body);
      fine = {
        ...fine,
        version: fine.version + 1,
        status: appeal
          ? "APPEALED"
          : body.action === "ACCEPT"
            ? "ACCEPTED"
            : external
              ? "PAYMENT_REVIEW"
              : "SETTLED"
      };
      return r.fulfill(fineResponse(fine));
    });
    await login(page, "0911111111", "Customer@123");
    await page.getByRole("button", { name: /Chuyến đi của tôi|Chuyến đi$/ }).click();
    await page.getByRole("button", { name: /Phạt nguội sau chuyến/ }).click();
    await page.getByRole("button", { name: /ORD-56/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Xem thông báo gốc")).toBeVisible();
    await expect(dialog.getByText("Trả bằng ví GoRent")).toHaveCount(0);
    if (appeal) {
      await dialog.getByRole("button", { name: "Khiếu nại" }).click();
      await dialog.getByLabel("Nội dung khiếu nại").fill("Sai thời điểm vi phạm");
      await dialog.locator("input[type=file]").setInputFiles(fineFile);
      await dialog.getByRole("button", { name: "Gửi khiếu nại" }).click();
      await expect(dialog.getByText(/Đang tạm dừng thu tiền/)).toBeVisible();
      await expect(dialog.getByText("Trả bằng ví GoRent")).toHaveCount(0);
      expect(writes).toEqual([
        { action: "APPEAL", version: 2, note: "Sai thời điểm vi phạm", upload: { key: "proof" } }
      ]);
    } else {
      await dialog.getByRole("button", { name: "Đồng ý với kết luận" }).click();
      expect(writes).toHaveLength(0);
      await dialog.getByRole("button", { name: "Xác nhận trách nhiệm" }).click();
      if (external) {
        await dialog.getByRole("button", { name: "Đã nộp ngoài ví" }).click();
        await expect(dialog.getByText("Trả bằng ví GoRent")).toHaveCount(0);
        await dialog.getByLabel("Mã giao dịch trên biên lai").fill("GD-456");
        await dialog.locator("input[type=file]").setInputFiles(fineFile);
        await dialog.getByRole("button", { name: "Gửi biên lai" }).click();
        await expect(dialog.getByText(/Không nộp thêm tiền/)).toBeVisible();
        expect(writes).toEqual([
          { action: "ACCEPT", version: 2, amount: 700000 },
          {
            action: "SUBMIT_RECEIPT",
            version: 3,
            amount: 700000,
            reference: "GD-456",
            upload: { key: "payment" }
          }
        ]);
        return;
      }
      await dialog.getByRole("button", { name: "Trả bằng ví GoRent" }).click();
      await dialog.getByLabel(/Tôi chưa thanh toán/).check();
      await dialog.getByRole("button", { name: "Xác nhận trừ ví" }).click();
      await expect
        .poll(() => writes)
        .toEqual([
          { action: "ACCEPT", version: 2, amount: 700000 },
          { action: "PAY_WALLET", version: 3, amount: 700000 }
        ]);
      await expect(dialog.getByText("Trả bằng ví GoRent")).toHaveCount(0);
    }
  });
for (const review of [true, false])
  test(
    "phase56 staff " + (review ? "checks previous charges before assigning" : "reconciles external receipt"),
    async ({ page }) => {
      const item = { ...fineBase, status: review ? "APPEALED" : "PAYMENT_REVIEW", paymentRef: "GD123" };
      let submitted: unknown;
      await page.route("**/api/admin/fines?*", (r) => r.fulfill(fineQueue(item)));
      await page.route(finePath, (r) =>
        r.fulfill(
          fineResponse({
            ...fineContext,
            manage: true,
            finance: true,
            priorCharges: [{ description: "Phí cầu đường cũ", amount: 50000 }],
            items: [item]
          })
        )
      );
      await page.route(
        "**/api/admin/rentals/" + fineTrip + "/fines/fine01/" + (review ? "review" : "reconcile"),
        (r) => {
          submitted = r.request().postDataJSON();
          return r.fulfill(fineResponse({ status: review ? "NOTIFIED" : "SETTLED" }));
        }
      );
      await login(page, "0900000000", "Admin@123456");
      await expect(page.getByRole("heading", { level: 1, name: "Doanh thu và chi phí" })).toBeVisible();
      await ensureSidebarOpen(page);
      await page.getByRole("button", { name: "Phạt nguội và truy thu", exact: true }).click();
      await page.getByRole("button", { name: /ORD-56/ }).click();
      const dialog = page.getByRole("dialog");
      if (review) {
        await dialog.getByLabel("Kết luận về trách nhiệm").selectOption("CUSTOMER");
        await dialog.getByLabel("Nơi nộp tiền").selectOption("AUTHORITY");
        await dialog.getByLabel("Kết quả xem xét khiếu nại").fill("Có chứng từ đối chiếu");
        await dialog.getByRole("button", { name: "Gửi kết luận cho các bên" }).click();
        expect(submitted).toBeUndefined();
        await dialog.getByLabel(/Vì sao khoản này/).fill("Đã kiểm tra, chỉ có phí cầu đường");
        await dialog.getByLabel(/Đã kiểm tra chứng từ/).check();
        await dialog.getByRole("button", { name: "Gửi kết luận cho các bên" }).click();
        await expect
          .poll(() => submitted)
          .toMatchObject({
            version: 2,
            action: "ASSIGN",
            payee: "AUTHORITY",
            responsible: "CUSTOMER",
            checked: true,
            amount: 700000
          });
      } else {
        await dialog.getByLabel("Mã giao dịch đối chiếu").fill("GD123");
        await dialog.getByLabel("Số tiền đối chiếu (đồng)").fill("700000");
        await dialog.getByLabel("Kết quả đối soát").selectOption("CONFIRM");
        await dialog.getByLabel("Ghi chú đối soát").fill("Khớp biên lai thực tế");
        await dialog.getByRole("button", { name: "Ghi nhận kết quả đối soát" }).click();
        await expect
          .poll(() => submitted)
          .toMatchObject({ version: 2, action: "CONFIRM", reference: "GD123", amount: 700000 });
      }
    }
  );
test("phase57 history opens the dossier, retries failed downloads and exports each available PDF", async ({
  page
}) => {
  const id = "1af0fca6-14d3-4727-81ac-d37873ac593e",
    bookingCode = "ORD-57";
  const ok = (data: unknown) => ({ json: { success: true, data } });
  const trip = {
    id,
    status: "COMPLETED",
    bookingCode,
    vehicleId: "car57",
    pickupAt: "2026-11-10T00:00:00Z",
    returnAt: "2026-11-11T00:00:00Z"
  };
  await page.route("**/api/rentals/history?*", (r) =>
    r.fulfill(ok({ items: [trip], page: 1, total: 1, limit: 10 }))
  );
  const path = "**/api/rentals/" + id + "/documents";
  await page.route(path, (r) =>
    r.fulfill(
      ok({
        bookingCode,
        sections: [],
        availablePdfs: ["bundle", "contract", "handover", "return", "invoice"]
      })
    )
  );
  let fail = true;
  await page.route(path + "/export?*", (r) => {
    const params = new URL(r.request().url()).searchParams;
    if (fail) {
      fail = false;
      return r.fulfill({
        status: 409,
        json: { success: false, error: { message: "Chưa có biên bản mới." } }
      });
    }
    return r.fulfill({
      contentType: "application/pdf",
      headers: { "Content-Disposition": 'attachment; filename="' + params.get("type") + '.pdf"' },
      body: "%PDF-1.7\n%%EOF"
    });
  });
  await login(page, "0922222222", "Owner@123");
  await expect(page.getByRole("heading", { name: /Đơn thuê mới cần duyệt/ })).toBeVisible();
  await ensureSidebarOpen(page);
  await page.getByRole("button", { name: /Đơn thuê xe/ }).click();
  await page.getByRole("button", { name: "Hồ sơ " + bookingCode, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Biên bản giao xe (PDF)" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Chưa có biên bản mới.");
  for (const [title, kind] of [
    ["Biên bản giao xe", "handover"],
    ["Biên bản nhận lại xe", "return"],
    ["Hóa đơn quyết toán nội bộ", "invoice"]
  ]) {
    const promise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: title + " (PDF)", exact: true }).click();
    const download = await promise;
    expect(download.suggestedFilename()).toBe(kind + ".pdf");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
  }
});
