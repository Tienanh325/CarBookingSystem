import { chromium } from "playwright";

const baseUrl = process.env.UI_BASE_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch();

async function login(page, phone, password) {
  await page.goto(baseUrl);
  await page.getByLabel("Số điện thoại").fill(phone);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await page.locator(".global-header").waitFor({ timeout: 15_000 });
}

async function waitForData(page) {
  await page.locator(".loading-line").waitFor({ state: "hidden", timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(400);
}

try {
  const loginPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await loginPage.goto(baseUrl);
  await loginPage.getByRole("heading", { name: "Đăng nhập GoRent" }).waitFor({ timeout: 15_000 });
  await loginPage.screenshot({ path: "screenshots/live-login-desktop.png", fullPage: true });

  const customer = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(customer, process.env.UI_CUSTOMER_PHONE || "0911111111", process.env.UI_CUSTOMER_PASSWORD || "Customer@123");
  await waitForData(customer);
  await customer.getByText("VinFast VF 8 Plus").first().click().catch(() => {});
  await customer.waitForTimeout(500);
  await customer.screenshot({ path: "screenshots/live-customer-desktop.png", fullPage: true });

  const customerMobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  await login(customerMobile, process.env.UI_CUSTOMER_PHONE || "0911111111", process.env.UI_CUSTOMER_PASSWORD || "Customer@123");
  await waitForData(customerMobile);
  await customerMobile.screenshot({ path: "screenshots/live-customer-mobile.png", fullPage: true });

  const owner = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(owner, process.env.UI_OWNER_PHONE || "0922222222", process.env.UI_OWNER_PASSWORD || "Owner@123");
  await owner.getByRole("link", { name: "Chủ xe" }).first().click();
  await owner.getByText(/Cổng Chủ xe Đối tác/).waitFor();
  await waitForData(owner);
  await owner.screenshot({ path: "screenshots/live-owner-desktop.png", fullPage: true });

  const driver = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(driver, process.env.UI_DRIVER_PHONE || "0933333333", process.env.UI_DRIVER_PASSWORD || "Driver@123");
  await driver.getByRole("link", { name: "Tài xế" }).first().click();
  await driver.getByText(/Cổng Tài xế/).waitFor();
  await waitForData(driver);
  await driver.screenshot({ path: "screenshots/live-driver-desktop.png", fullPage: true });

  const adminDesktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(adminDesktop, process.env.UI_ADMIN_PHONE || "0900000000", process.env.UI_ADMIN_PASSWORD || "Admin@123456");
  await waitForData(adminDesktop);
  await adminDesktop.screenshot({ path: "screenshots/live-admin-desktop.png", fullPage: true });

  const admin = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  await login(admin, process.env.UI_ADMIN_PHONE || "0900000000", process.env.UI_ADMIN_PASSWORD || "Admin@123456");
  await waitForData(admin);
  await admin.screenshot({ path: "screenshots/live-admin-mobile.png", fullPage: true });

  const profilePage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(profilePage, process.env.UI_OWNER_PHONE || "0922222222", process.env.UI_OWNER_PASSWORD || "Owner@123");
  await profilePage.getByRole("link", { name: "Cá nhân" }).first().click();
  await profilePage.getByRole("heading", { name: "Thông tin cá nhân" }).waitFor({ timeout: 10_000 });
  await waitForData(profilePage);
  await profilePage.screenshot({ path: "screenshots/live-profile-desktop.png", fullPage: true });
} finally {
  await browser.close();
}
