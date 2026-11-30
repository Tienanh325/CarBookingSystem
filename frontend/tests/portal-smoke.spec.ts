import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const apiUrl = "http://127.0.0.1:4000/api";
const password = "Playwright@123";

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
  const registered = await request.post(`${apiUrl}/auth/register`, {
    data: { phone, fullName, password }
  });
  if (registered.ok()) return apiData<AuthResult>(registered);
  return apiData<AuthResult>(await request.post(`${apiUrl}/auth/login`, { data: { phone, password } }));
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
  await page.goto("/");
  await page.getByLabel("Số điện thoại").fill(phone);
  await page.getByLabel("Mật khẩu").fill(loginPassword);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
}

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content, JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.viewport + 1);
}

test("customer searches available vehicles, sees quote + deposit breakdown, and checks wallet", async ({
  page,
  request
}, testInfo) => {
  const suffix = testInfo.project.name.includes("mobile") ? "10000001" : "10000002";
  const phone = `07${suffix}`;
  await ensureUser(request, phone, `Khách hàng UI ${suffix}`);
  await login(page, phone);

  // Test Sigo-style customer homepage
  await expect(page.getByRole("heading", { name: /Thuê xe tự lái & có tài xế/ })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByRole("button", { name: "Tìm xe ngay" })).toBeVisible();

  // Navigate to booking catalog tab
  await page.getByRole("button", { name: "Đặt xe" }).click();
  await expect(page.getByRole("heading", { name: "Chọn xe phù hợp nhu cầu" })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByTitle("Cập nhật trực tiếp")).toBeVisible({ timeout: 8_000 });
  await expect(page.locator(".vehicle-option").first()).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/Tổng tiền thuê dự kiến/)).toBeVisible({ timeout: 8_000 });

  await expect(page.getByLabel("Giá tiền")).toBeVisible();
  await page.getByRole("button", { name: /Tìm kiếm nâng cao/ }).click();
  await expect(page.getByLabel("Phân khúc xe")).toBeVisible();
  await expect(page.getByLabel("Hạng bằng lái (GPLX)")).toBeVisible();
  await expect(page.getByText("Cọc thế chấp tối đa")).toBeVisible();
  const selectBoxes = await page
    .locator(".advanced-search-grid select")
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
  for (let i = 0; i < selectBoxes.length; i += 1) {
    for (let j = i + 1; j < selectBoxes.length; j += 1) {
      const a = selectBoxes[i];
      const b = selectBoxes[j];
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      expect(overlapX > 1 && overlapY > 1).toBe(false);
    }
  }
  await page.getByRole("button", { name: /Tìm kiếm nâng cao/ }).click();

  // Test Sigo-style vehicle detail modal tabs
  await page.getByRole("button", { name: "Chi tiết" }).first().click();
  await expect(page.getByRole("button", { name: "Thủ tục & Thế chấp" })).toBeVisible();
  await page.getByRole("button", { name: "Thủ tục & Thế chấp" }).click();
  await expect(page.getByText("Tài sản thế chấp (Cọc hoàn lại)")).toBeVisible();
  await page.getByRole("button", { name: "Đóng" }).first().click();

  // Test Sigo-style customer guide sections
  await expect(page.getByRole("heading", { name: "Thuê xe dễ dàng chỉ với 4 bước" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Câu hỏi thường gặp (FAQ)" })).toBeVisible();
  await page.locator(".guide-faq-trigger").first().click();

  await page.getByRole("button", { name: /Có tài xế/ }).click();
  await expect(page.locator(".booking-submit")).toHaveText(/Xác nhận đặt thuê xe/);

  await page.getByRole("button", { name: /Ví & Cọc/ }).click();
  await expect(page.getByText("Số dư khả dụng")).toBeVisible();

  await expect(page.locator(".site-footer")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Nền tảng thuê xe hợp nhất, minh bạch từng khoản phí" })
  ).toBeVisible();
  await page.getByRole("button", { name: /Tìm hiểu thêm về chúng tôi/ }).click();
  await expect(page.getByRole("heading", { name: /Về chúng tôi · GoRent 3-in-1/ })).toBeVisible();
  await page.getByRole("button", { name: "Đóng" }).first().click();

  await expectNoHorizontalOverflow(page);
});

test("seeded partner owner inspects rentals, vehicles, and wallet", async ({ page }) => {
  await login(page, "0922222222", "Owner@123");
  await page.getByRole("link", { name: "Chủ xe" }).first().click();
  await expect(page.getByText(/Cổng Chủ xe Đối tác/)).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText(/Gia nhập mạng lưới Chủ xe GoRent/)).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: /Đội xe/ }).click();
  await expect(page.getByRole("heading", { name: "Đăng ký xe cho thuê mới" })).toBeVisible();
  await page.getByRole("button", { name: /Ví & Thuế/ }).click();
  await expect(page.getByText("Chờ quyết toán T+N")).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("approved driver switches online/offline through the real API", async ({ page, request }, testInfo) => {
  const suffix = testInfo.project.name.includes("mobile") ? "20000001" : "20000002";
  const phone = `07${suffix}`;
  await ensureDriver(request, phone, suffix);
  await login(page, phone);
  await page.getByRole("link", { name: "Tài xế" }).first().click();

  await expect(page.getByText(/Cổng Tài xế/)).toBeVisible();
  await expect(page.getByText(/Đồng hành cùng GoRent/)).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: "Trực tuyến", exact: true }).click();
  await expect(page.getByRole("button", { name: "Nghỉ" })).toBeVisible();
  await page.getByRole("button", { name: "Nghỉ" }).click();
  await expect(page.getByRole("button", { name: "Trực tuyến", exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test("admin loads all GoRent financial, tax, fleet, and operational screens", async ({ page }) => {
  await login(page, "0900000000", "Admin@123456");
  await expect(page.getByRole("heading", { name: "Tổng quan & Lợi nhuận", exact: true })).toBeVisible({
    timeout: 10_000
  });
  await expect(page.getByTitle("Cập nhật trực tiếp")).toBeVisible({ timeout: 8_000 });
  await expect(page.getByText("Lợi nhuận ròng thực tế")).toBeVisible();
  await expect(page.locator(".site-footer")).toHaveCount(0);

  // Expand parent menu groups before navigating nested sections
  for (const groupName of ["Đội xe & Đối tác", "Tài chính & Thuế"]) {
    const toggle = page.getByRole("button", { name: new RegExp(groupName) });
    if ((await toggle.getAttribute("aria-expanded")) !== "true") {
      await toggle.click();
    }
  }

  for (const section of [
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
    await page.getByRole("button", { name: section, exact: true }).click();
    await expect(page.locator("h1", { hasText: section })).toBeVisible();
  }

  // Test bottom sidebar search filter
  await page.getByLabel("Tìm kiếm chức năng").fill("RBAC");
  await page.getByRole("button", { name: "Phân quyền RBAC", exact: true }).click();
  await expect(page.locator("h1", { hasText: "Phân quyền RBAC" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // Admin navigates to Personal Profile page and can log out
  await page.getByRole("link", { name: "Cá nhân" }).first().click();
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByRole("heading", { name: "Quyền hạn Vận hành & Quản trị" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.locator(".profile-hero-actions").getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập GoRent" })).toBeVisible({ timeout: 8_000 });
});

test("logged-in user can view, edit personal info, and log out on profile page", async ({
  page,
  request
}, testInfo) => {
  const suffix = testInfo.project.name.includes("mobile") ? "30000001" : "30000002";
  const phone = `07${suffix}`;
  await ensureUser(request, phone, `Hồ Sơ ${suffix}`);
  await login(page, phone);

  await page.getByRole("link", { name: "Cá nhân" }).first().click();
  await expect(page.getByRole("heading", { name: "Thông tin cá nhân" })).toBeVisible({ timeout: 8_000 });
  await expect(page.getByLabel("Họ và tên")).not.toHaveValue("", { timeout: 8_000 });
  await expect(page.getByRole("heading", { name: "Hồ sơ Khách thuê xe" })).toBeVisible();

  const updatedName = `Nguyễn Cập Nhật ${suffix}-${Date.now().toString().slice(-4)}`;
  await page.getByLabel("Họ và tên").fill(updatedName);
  await page.getByLabel("Email").fill(`profile.${suffix}@gorent.local`);
  await page.getByRole("button", { name: "Lưu thông tin cá nhân" }).click();

  await expect(page.getByText("Đã lưu thông tin cá nhân thành công.")).toBeVisible({ timeout: 8_000 });
  await expect(page.locator(".profile-hero-meta h1")).toHaveText(updatedName);

  await page.reload();
  await expect(page.locator(".profile-hero-meta h1")).toHaveText(updatedName, { timeout: 8_000 });
  await expectNoHorizontalOverflow(page);

  await page.locator(".profile-hero-actions").getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập GoRent" })).toBeVisible({ timeout: 8_000 });
});
