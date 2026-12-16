import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/runtime-config.js", (route) => route.fulfill({
    contentType: "text/javascript", body: "window.__SPORT360_CONFIG__={demoMode:true};"
  }));
  await page.clock.setFixedTime(new Date("2026-11-11T12:00:00Z"));
  await page.goto("/");
  await page.evaluate(() => {
    const key = "sport360-scheduler-state";
    const state = JSON.parse(localStorage.getItem(key));
    state.scheduleOverrides = [
      { id: "day-off", profileId: "emp-001", date: "2026-10-18", statusId: "weekend", note: "Scheduled day off" },
      { id: "prior-shift", profileId: "emp-001", date: "2026-11-11", statusId: "midday", note: "Keep this shift" }
    ];
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
});

async function navigate(page, name) {
  await page.getByRole("button", { name, exact: true }).click();
}

async function startOn(page, date) {
  await page.getByLabel("Schedule start date", { exact: true }).fill(date);
}

function shift(page, date, person = "emp-001") {
  return page.locator(`.schedule-grid .shift-cell[data-profile-id="${person}"][data-date="${date}"]`);
}

test("a worked day earns one credit and a booking can be cancelled without losing the previous shift", async ({ page }) => {
  await startOn(page, "2026-10-18");
  await shift(page, "2026-10-18").click();
  await navigate(page, "Override day off");
  await expect(page.locator(".drawer")).toContainText("2026-11-17");
  await page.getByRole("radio", { name: "Morning", exact: true }).press("Space");
  await navigate(page, "Save Worked Day");
  await expect(page.locator(".app-notice")).toContainText("Take the replacement by 2026-11-17");
  await expect(shift(page, "2026-10-18")).toHaveClass(/morning/);
  await shift(page, "2026-10-18").click();
  await expect(page.getByRole("button", { name: "View Low Days credit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Override day off", exact: true })).toHaveCount(0);
  await page.locator("#close-drawer").click();

  await navigate(page, "Team");
  await page.getByRole("tab", { name: "Alerts 1", exact: true }).click();
  await expect(page.getByRole("tabpanel", { name: "Alerts 1" })).toContainText("Due soon");
  await page.locator("#team-department-select").selectOption("support");
  await expect(page.getByRole("tabpanel", { name: "Alerts" })).toContainText("No open or upcoming");
  await page.locator("#team-department-select").selectOption("ops");
  await page.getByRole("button", { name: /Manage replacement day for Omar/ }).click();
  const picker = page.getByRole("region",{name:"Replacement date",exact:true});
  await expect(picker.locator('[data-low-day-date="2026-11-18"]')).toBeDisabled();
  await picker.locator('[data-low-day-date="2026-11-11"]').click();
  await expect(page.locator("#low-day-coverage")).toContainText("coverage:");
  await page.getByRole("button", { name: "Save Replacement Day" }).click();
  await expect(page.getByRole("tabpanel", { name: "Alerts" })).toContainText("Booked");

  await navigate(page, "My Profile");
  await expect(page.getByRole("region", { name: "Low Days" })).toContainText("Replacement on 2026-11-11");
  await navigate(page, "Scheduler");
  await page.locator("#department-select").selectOption("ops");
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await shift(page, "2026-11-11").click();
  await expect(page.getByRole("button", { name: "Save Daily Change" })).toBeDisabled();
  await page.getByRole("button", { name: "View Low Days credit" }).click();
  await page.getByRole("button", { name: "Cancel Booking" }).click();
  await expect(shift(page, "2026-11-11")).toHaveClass(/midday/);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("sport360-scheduler-state")));
  expect(saved.lowDayCredits).toHaveLength(1);
  expect(saved.lowDayCredits[0].replacementDate).toBeNull();
  expect(saved.scheduleOverrides.find((row) => row.id === "prior-shift").note).toBe("Keep this shift");
  expect(saved.profiles.find((profile) => profile.id === "emp-001").remainingVacationDays).toBe(22);
});

test("Admin can select a range, dates and individual shifts and see uneven holiday alerts by team", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 950 });
  await navigate(page, "Settings");
  await page.getByLabel("Expiry in calendar days").fill("10");
  await navigate(page, "Save expiry");
  await navigate(page, "Scheduler");
  await navigate(page, "Enter Public Holiday");
  await page.getByLabel("From", { exact: true }).fill("2026-11-12");
  const through = page.getByLabel("Through", { exact: true });
  await expect(through).toHaveValue("2026-11-12");
  await expect(through).toHaveAttribute("min", "2026-11-12");
  await through.fill("2026-11-10");
  await expect(through).toHaveValue("2026-11-12");
  await through.fill("2026-11-13");
  await navigate(page, "Select Range");
  await expect(page.getByRole("region", { name: "Public Holiday mode" })).toContainText("6 shifts selected");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  const secondDay = page.locator('.date-head[data-date="2026-11-13"]');
  await secondDay.click();
  await shift(page, "2026-11-13").click();
  await expect(shift(page, "2026-11-13")).toHaveAttribute("aria-pressed", "true");
  await navigate(page, "Review Holiday");
  await page.getByLabel("Holiday name").fill("Observed Holiday");
  const days = page.getByLabel("Holiday days per person");
  const allocations = page.locator("#holiday-allocation-preview");
  await expect(days).toHaveValue("2");
  await days.fill("3");
  await expect(allocations).toContainText("2 allocated · 1 credit");
  await days.fill("2");
  await expect(allocations).toContainText("1 allocated · 1 credit");
  await expect(allocations).toContainText("2 allocated · 0 credits");
  await expect(page.getByRole("dialog")).toContainText("2026-11-23");
  await navigate(page, "Save Public Holiday");
  const header = page.locator('.date-head[data-date="2026-11-12"]');
  await expect(page.locator('.schedule-holidays-cell[data-date="2026-11-12"]')).toContainText("Observed Holiday");
  await expect(shift(page, "2026-11-12")).toHaveClass(/public_holiday/);
  await expect(shift(page, "2026-11-12").locator(".shift-label")).toHaveText("Observed Holiday");
  await expect(shift(page, "2026-11-12")).toContainText("Public Holiday");
  await expect(shift(page, "2026-11-13", "emp-002")).not.toHaveClass(/public_holiday/);
  await page.locator("#department-select").selectOption("support");
  await expect(page.locator('.schedule-holidays-cell[data-date="2026-11-12"]')).toHaveCount(0);
  await page.locator("#department-select").selectOption("ops");
  await navigate(page, "Low Days");
  const holidayAlert = page.getByRole("region", { name: "Uneven public holidays" });
  await expect(holidayAlert).toContainText("Observed Holiday · Operations");
  await expect(holidayAlert).toContainText("Omar Wanis received 2 days");
  await expect(holidayAlert).toContainText(/received 1 day/);
  await expect(page.locator(".replacement-card")).toHaveCount(2);
  await expect(page.locator(".replacement-card").first()).toContainText("Nov 23 2026");
  await page.locator("#team-department-select").selectOption("support");
  await expect(holidayAlert).toHaveCount(0);
  await navigate(page, "Scheduler");
  await navigate(page, "Enter Public Holiday");
  await navigate(page, "Saved Holidays");
  await navigate(page, "Edit Observed Holiday");
  await secondDay.press("Space");
  await navigate(page, "Review Holiday");
  await navigate(page, "Save Public Holiday");
  await expect(shift(page, "2026-11-13", "emp-002")).toHaveClass(/public_holiday/);
  await navigate(page, "Low Days");
  await expect(holidayAlert).toHaveCount(0);
  await expect(page.locator(".replacement-card")).toHaveCount(0);
});

test("a saved holiday can be overridden for one shift and removed directly from Scheduler", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => {
    const key = "sport360-scheduler-state";
    const state = JSON.parse(localStorage.getItem(key));
    state.publicHolidays = [
      { id: "holiday", batchId: "holiday-batch", name: "Team holiday", date: "2026-11-12", dayOff: true,
        organizationWide: false, departmentIds: [], profileIds: ["emp-001", "emp-003"] }
    ];
    state.lowDayCredits = [
      { id: "omar", profileId: "emp-001", workedDate: "2026-11-10", dueDate: "2026-12-10", reason: "day_off" },
      { id: "karim", profileId: "emp-003", workedDate: "2026-11-08", dueDate: "2026-12-08", reason: "day_off" }
    ];
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  const holidayShift = shift(page, "2026-11-12");
  await expect(holidayShift).toHaveClass(/public_holiday/);
  await expect(holidayShift).toHaveCSS("opacity", "0.95");
  await expect(holidayShift.locator(".shift-label")).toHaveCSS("opacity", "0.84");
  await navigate(page, "My Profile");
  await expect(page.locator('.month-day.public_holiday[data-date="2026-11-12"]')).toHaveCSS("opacity", "0.95");
  await navigate(page, "Scheduler");
  await holidayShift.click();
  await page.locator(".status-choice.night > span").click();
  await navigate(page, "Save Daily Change");
  await expect(holidayShift).toHaveClass(/night/);
  await expect(shift(page, "2026-11-12", "emp-003")).toHaveClass(/public_holiday/);
  await page.reload();
  await expect(holidayShift).toHaveClass(/night/);
  await navigate(page, "Low Days");
  const filter = page.getByRole("combobox", { name: "Filter replacement days by person" });
  await expect(page.locator(".replacement-card")).toHaveCount(2);
  await filter.selectOption("emp-003");
  await expect(page.locator(".replacement-card")).toHaveCount(1);
  await expect(page.locator(".replacement-card")).toContainText("Karim Adel");
  await navigate(page, "Scheduler");
  await navigate(page, "Public Holidays");
  await navigate(page, "Remove Team holiday");
  await navigate(page, "Remove Public Holiday");
  await expect(page.getByRole("dialog", { name: "Public Holidays" })).toContainText("No public holidays added.");
  await expect(shift(page, "2026-11-12", "emp-003")).not.toHaveClass(/public_holiday/);
  await expect(holidayShift).toHaveClass(/night/);
});

test("the Scheduler can hide and restore day-off details while cells stay actionable", async ({ page }) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(() => {
    const key = "sport360-scheduler-state";
    const state = JSON.parse(localStorage.getItem(key));
    state.rotationVersions = state.rotationVersions.filter(({ profileId }) => profileId !== "emp-002");
    state.scheduleOverrides.push(
      { id: "annual", profileId: "emp-001", date: "2026-11-12", statusId: "vacation" },
      { id: "sick", profileId: "emp-001", date: "2026-11-13", statusId: "sick" },
      { id: "replacement", profileId: "emp-001", date: "2026-11-16", statusId: "low_day" }
    );
    state.publicHolidays = [
      { id: "holiday", name: "Observed Holiday", date: "2026-11-17", dayOff: true,
        organizationWide: true, departmentIds: [] }
    ];
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  const toggle = page.getByRole("button", { name: "Day Off Type", exact: true });
  const annual = shift(page, "2026-11-12");
  const offDays = [
    annual, shift(page, "2026-11-13"), shift(page, "2026-11-14"),
    shift(page, "2026-11-16"), shift(page, "2026-11-17")
  ];
  const annualDecoration = () => annual.evaluate((cell) => ({
    hatch: getComputedStyle(cell).backgroundImage,
    rail: getComputedStyle(cell, "::before").backgroundColor
  }));
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle.locator("svg circle")).toHaveCount(1);
  await expect(toggle.locator("svg")).toBeVisible();
  await expect(annual.locator(".shift-label")).toBeVisible();
  const decoration = await annualDecoration();
  expect(decoration.hatch).toContain("repeating-linear-gradient");
  const layout=()=>page.locator('.scheduler-shell').evaluate(shell=>{
    const grid=shell.querySelector('.schedule-grid');
    return {columns:getComputedStyle(grid).gridTemplateColumns,scrollWidth:shell.scrollWidth,scrollLeft:shell.scrollLeft,
      cells:[...grid.querySelectorAll('.date-head,.shift-cell')].map(cell=>({width:cell.getBoundingClientRect().width,height:cell.getBoundingClientRect().height}))};
  });
  await page.locator('.scheduler-shell').evaluate(shell=>shell.scrollLeft=180);
  const visibleLayout=await layout();
  await page.screenshot({path:'test-results/day-off-layout-visible.png',animations:'disabled'});
  await toggle.press("Space");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle.locator("svg circle")).toHaveCount(0);
  await expect(toggle).toBeFocused();
  expect(await layout()).toEqual(visibleLayout);
  await page.screenshot({path:'test-results/day-off-layout-hidden.png',animations:'disabled'});
  for (const cell of offDays) {
    await expect(cell.locator(".shift-icon")).toBeHidden();
    await expect(cell.locator(".shift-label")).toBeHidden();
    await expect(cell.locator("small")).toBeHidden();
  }
  expect(await annualDecoration()).toEqual(decoration);
  await expect(shift(page, "2026-11-12", "emp-003").locator(".shift-label")).toBeVisible();
  const unassigned = shift(page, "2026-11-12", "emp-002").locator(".shift-label");
  await expect(unassigned).toHaveText("Unassigned");
  await expect(unassigned).toBeVisible();
  await expect(annual).toHaveAccessibleName(/Omar Wanis.*Annual/);
  await annual.click();
  await expect(page.getByRole("dialog")).toContainText("Annual");
  await page.locator("#close-drawer").click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  const afterDrawer=await layout();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle.locator("svg circle")).toHaveCount(1);
  for (const cell of offDays) await expect(cell.locator(".shift-label")).toBeVisible();
  expect(await layout()).toEqual(afterDrawer);
  for(const zoom of ['50%','200%']) {
    if(zoom==='50%')await page.getByRole('button',{name:'Zoom out',exact:true}).click();
    else {
      await page.getByRole('button',{name:'Zoom in',exact:true}).click();
      await page.getByRole('button',{name:'Zoom in',exact:true}).click();
    }
    await expect(page.getByLabel('Schedule zoom level',{exact:true})).toHaveText(zoom);
    await page.locator('.scheduler-shell').evaluate(shell=>shell.scrollLeft=100);
    const before=await layout();
    await toggle.click();expect(await layout()).toEqual(before);
    await toggle.click();expect(await layout()).toEqual(before);
  }
});

test("employees see their own Low Days and cannot manage holiday selections", async ({ page }) => {
  await page.evaluate(() => {
    const key = "sport360-scheduler-state";
    const state = JSON.parse(localStorage.getItem(key));
    state.currentUserId = "user-employee";
    state.lowDayCredits = [
      { id: "mine", profileId: "emp-004", workedDate: "2026-10-01", dueDate: "2026-10-31", reason: "day_off" },
      { id: "other", profileId: "emp-001", workedDate: "2026-10-18", dueDate: "2026-11-17", reason: "day_off" }
    ];
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Enter Public Holiday", exact: true })).toHaveCount(0);
  await navigate(page, "My Profile");
  await page.locator("#my-profile-leave-tab").click();
  const personal = page.getByRole("region", { name: "Low Days" });
  await expect(personal).toContainText("Overdue");
  await expect(personal).not.toContainText("2026-11-17");
  await navigate(page, "Team");
  await expect(page.getByRole("tab", { name: /Alerts/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toHaveCount(0);
});
