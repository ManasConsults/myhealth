import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures/auth";

test.describe("Export for AI", () => {
  test("download includes today's logged exercise", async ({ memberPage: page }) => {
    await page.goto("/dashboard/workout");
    await page.getByRole("button", { name: "Log Exercise" }).click();
    await page.getByPlaceholder("e.g. Bench Press").fill("E2E Test Export Press");
    await page.getByPlaceholder("Reps").fill("8");
    await page.getByPlaceholder("kg").fill("40");
    await page.getByRole("dialog").locator("form").first().evaluate((form) => (form as HTMLFormElement).requestSubmit());
    await expect(page.locator("[data-slot='card-title']", { hasText: "E2E Test Export Press" })).toBeVisible();

    await page.goto("/dashboard/profile");
    await page.getByRole("button", { name: "7 days" }).click();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download .md" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^myhealth-export-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.md$/);

    const markdown = await readFile(await download.path(), "utf8");
    expect(markdown).toContain("# MyHealth export");
    expect(markdown).toContain("## Daily log");
    expect(markdown).toContain("- E2E Test Export Press: 1×8 @ 40 kg");
    // Identity never leaves the app in an export
    expect(markdown).not.toContain("member@demo.com");
    await expect(page.getByRole("status")).toContainText("Downloaded");
  });

  test("custom range rejects From after To", async ({ memberPage: page }) => {
    await page.goto("/dashboard/profile");
    await page.getByRole("button", { name: "Custom" }).click();
    await page.getByLabel("From").fill("2026-01-10");
    await page.getByLabel("To", { exact: true }).fill("2026-01-05");
    await expect(page.getByText("From must be on or before To.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy" })).toBeDisabled();
  });
});
