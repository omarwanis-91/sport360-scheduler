import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/runtime-config.js", (route) => route.fulfill({
    contentType: "text/javascript",
    body: `window.__SPORT360_CONFIG__ = ${JSON.stringify({
      supabaseUrl: "",
      supabaseAnonKey: "",
      allowSignup: false,
      release: "smoke-demo",
      demoMode: true
    })};`
  }));
});

const widths = [375, 768, 1024, 1280, 1440, 1920];
const height = 900;

async function expectShellWithinViewport(page) {
  const overflow = await page.evaluate(() => {
    const viewportWidth = document.documentElement.clientWidth;
    const shell = document.querySelector("#app");
    const workspace = document.querySelector(".workspace");
    const rightEdge = Math.max(
      shell?.getBoundingClientRect().right || 0,
      workspace?.getBoundingClientRect().right || 0
    );
    return Math.max(0, rightEdge - viewportWidth);
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

async function expectMainShellHealthy(page) {
  await expect(page.getByText("Sport360", { exact: true }).first()).toBeVisible();
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.locator(".workspace")).toBeVisible();
  await expectShellWithinViewport(page);
}

for (const width of widths) {
  test(`desktop layout remains usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");

    await expectMainShellHealthy(page);
    await expect(page.getByRole("heading", { name: "Operations", exact: true })).toBeVisible();
    await expect(page.locator(".scheduler-month-bar")).toBeVisible();
    await expect(page.locator("#department-select")).toBeVisible();
    await expect(page.getByLabel("Schedule zoom level", { exact: true })).toBeInViewport();
    await page.locator(".scheduler-shell").evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    await expect(page.getByTitle("Zoom in", { exact: true })).toBeInViewport();
    await expect(page.getByTitle("Zoom out", { exact: true })).toBeInViewport();
    await expect(page.locator(".schedule-grid")).toBeVisible();

    await page.getByRole("button", { name: "My Profile", exact: true }).click();
    await expectMainShellHealthy(page);
    await expect(page.getByRole("heading", { name: "My Profile", exact: true })).toBeVisible();
    await expect(page.locator(".person-calendar.page")).toBeVisible();

    await page.getByRole("button", { name: "Team", exact: true }).click();
    await expectMainShellHealthy(page);
    await expect(page.getByRole("heading", { name: "Team", exact: true })).toBeVisible();
    await expect(page.locator(".team-structure-panel")).toBeVisible();
    await expect(page.locator(".team-directory-panel")).toHaveCount(0);
    await page.locator('#team-department-select').selectOption('ops');
    for (const name of ['New Department', 'New Profile', 'Member']) {
      const control = page.getByRole('button', { name, exact: true });
      await expect(control).toBeVisible();
      const alignment = await control.evaluate(button => {
        const style = getComputedStyle(button), icon = button.querySelector('svg').getBoundingClientRect(), box = button.getBoundingClientRect();
        return { display: style.display, align: style.alignItems, centerOffset: Math.abs((icon.top + icon.bottom - box.top - box.bottom) / 2) };
      });
      expect(['inline-flex', 'flex']).toContain(alignment.display);
      expect(alignment.align).toBe('center');
      expect(alignment.centerOffset).toBeLessThan(1);
    }
    await page.locator('#team-department-select').selectOption('all');
    if ([1280, 1920].includes(width)) await page.screenshot({ path: `test-results/team-hierarchy-${width}.png`, fullPage: true });
    await page.getByRole("tab", { name: "Directory", exact: true }).click();
    await expect(page.locator("[data-people-view]")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Default", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tiles", exact: true })).toBeVisible();
    await expect(page.locator(".team-department-picker")).toBeVisible();
    await expect(page.locator(".team-structure-panel")).toHaveCount(0);
    await expect(page.locator(".team-directory-panel")).toBeVisible();

    await page.getByRole("button", { name: "Rotations", exact: true }).click();
    await expectMainShellHealthy(page);
    await expect(page.getByRole("heading", { name: "Rotations", exact: true })).toBeVisible();
    const leadShift = page.locator(".rotation-cell.lead").first();
    await expect(leadShift).toBeVisible();
    await expect(leadShift.locator(".shift-label")).toHaveText("Lead");
    await expect(leadShift.locator(".lead-shift-marker")).toHaveCount(0);

    await page.getByRole("button", { name: "Requests", exact: true }).click();
    await expectMainShellHealthy(page);
    await expect(page.getByRole("heading", { name: "Annual Requests", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await expectMainShellHealthy(page);
    await page.getByRole("tab", { name: "Role Preview", exact: true }).click();
    await expectMainShellHealthy(page);
    await expect(page.getByRole("heading", { name: "Preview as a role", exact: true })).toBeVisible();
    await expect(page.locator("#role-preview-form")).toBeVisible();
    await page.locator("#role-preview-profile").selectOption("emp-002");
    await page.getByRole("button", { name: "Start Preview", exact: true }).click();
    await expect(page.getByRole("region", { name: "Role Preview is active" })).toBeVisible();
    await expectShellWithinViewport(page);
    await page.locator(".role-preview-sidebar").getByRole("button", { name: "Exit Preview", exact: true }).click();
    await expect(page.locator(".role-preview-banner")).toHaveCount(0);
  });
}
