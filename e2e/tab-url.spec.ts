import { test, expect } from "./fixtures/auth";

test("the open tab survives a refresh and can be linked to", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout");
  await expect(page.getByRole("tab", { name: "Exercise Log" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("tab", { name: "Plans" }).click();
  await expect(page).toHaveURL(/\/dashboard\/workout\?tab=plans$/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "Plans" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "New Plan" })).toBeVisible();

  await page.getByRole("tab", { name: "Exercise Log" }).click();
  await expect(page).toHaveURL(/\/dashboard\/workout$/);

  await page.goto("/dashboard/nutrition?tab=reports");
  await expect(page.getByRole("tab", { name: "Reports" })).toHaveAttribute("aria-selected", "true");

  await page.goto("/dashboard/nutrition?tab=unknown");
  await expect(page.getByRole("tab", { name: "Food Log" })).toHaveAttribute("aria-selected", "true");
});

test("Back leaves the page instead of stepping through tabs", async ({ memberPage: page }) => {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: /Log Workout/ }).click();
  await page.getByRole("tab", { name: "Plans" }).click();
  await page.getByRole("tab", { name: "Reports" }).click();
  await expect(page).toHaveURL(/tab=reports$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goForward();
  await expect(page.getByRole("tab", { name: "Reports" })).toHaveAttribute("aria-selected", "true");
});

test("admin tabs can be linked to", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email").fill("admin@demo.com");
  await page.getByLabel("Password", { exact: true }).fill("admin123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
  await page.goto("/dashboard/admin?tab=feedback");
  await expect(page.getByRole("tab", { name: "Feedback" })).toHaveAttribute("aria-selected", "true");
});
