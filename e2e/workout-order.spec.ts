import { test, expect } from "./fixtures/auth";
import type { Page } from "@playwright/test";
import { confirmDelete } from "./fixtures/confirm-delete";

// Phone size: cards are stacked tall enough that a reordered card would leave the screen
test.use({ viewport: { width: 375, height: 667 } });

const PLAN = "E2E Order Plan";
const PREFIX = "E2E Test Order";
const titles = (page: Page) => page.locator("[data-slot='card-title']", { hasText: PREFIX });

const expectOrder = (page: Page, names: string[]) =>
  expect(titles(page)).toHaveText(names.map((name) => `${PREFIX} ${name}`));

const card = (page: Page, name: string) =>
  page.locator("[data-slot='card']").filter({ has: page.locator("[data-slot='card-title']", { hasText: `${PREFIX} ${name}` }) });

async function deletePlans(page: Page) {
  const remove = page.getByRole("button", { name: `Delete ${PLAN}`, exact: true });
  for (let left = await remove.count(); left > 0; left--) {
    await remove.first().click();
    await confirmDelete(page);
    await expect(remove).toHaveCount(left - 1);
  }
}

test("the day runs in plan order, with exercises in progress first and finished ones last", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout");
  const dialog = page.getByRole("dialog");

  // Plan: Squat, Bench, then Curl + Dips as a superset
  await page.getByRole("tab", { name: "Plans" }).click();
  await expect(page.getByText("PPL Split")).toBeVisible();
  await deletePlans(page);
  await page.getByRole("button", { name: "New Plan" }).click();
  await dialog.getByLabel("Plan Name").fill(PLAN);
  await dialog.getByRole("button", { name: "Train", exact: true }).click();
  for (const name of ["Squat", "Bench", "Curl", "Dips"]) {
    await dialog.getByPlaceholder("Add custom exercise…").fill(`${PREFIX} ${name}`);
    await dialog.getByPlaceholder("Add custom exercise…").press("Enter");
  }
  await dialog.getByRole("button", { name: `Edit ${PREFIX} Curl` }).click();
  await dialog.getByRole("button", { name: "Superset with next" }).click();
  await dialog.getByRole("button", { name: "Create Plan" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText(PLAN)).toBeVisible();

  // An extra logged before the plan still comes after the plan's exercises
  await page.getByRole("tab", { name: "Exercise Log" }).click();
  await page.getByRole("button", { name: "Log Exercise" }).click();
  await page.getByPlaceholder("e.g. Bench Press").fill(`${PREFIX} Extra`);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expectOrder(page, ["Extra"]);
  await page.getByRole("button", { name: "Log from Plan", exact: true }).first().click();
  await dialog.getByRole("button", { name: PLAN }).click();
  await dialog.getByRole("button", { name: /^Mon/ }).click();
  await dialog.getByRole("button", { name: "Log for Today" }).click();
  await expect(dialog).not.toBeVisible();
  await expectOrder(page, ["Squat", "Bench", "Curl", "Dips", "Extra"]);

  const start = (name: string) => card(page, name).getByRole("button", { name: `Start ${PREFIX} ${name}` }).click();
  const toggleDone = (name: string, state: "done" | "not done") =>
    card(page, name).getByRole("button", { name: `Mark ${PREFIX} ${name} as ${state}`, exact: true }).click();

  await start("Bench");
  await expectOrder(page, ["Bench", "Squat", "Curl", "Dips", "Extra"]);

  // The latest start goes on top with its superset partner below it, and the page follows the card
  await start("Curl");
  await expectOrder(page, ["Curl", "Dips", "Bench", "Squat", "Extra"]);
  await expect(card(page, "Curl")).toBeInViewport({ ratio: 0.9 });

  // Finished exercises go last, in the order they were finished
  await toggleDone("Curl", "done");
  await expectOrder(page, ["Bench", "Squat", "Dips", "Extra", "Curl"]);
  await toggleDone("Bench", "done");
  await expectOrder(page, ["Squat", "Dips", "Extra", "Curl", "Bench"]);

  // Un-finishing resumes the timer, so the exercise is in progress again
  await toggleDone("Curl", "not done");
  await expectOrder(page, ["Curl", "Dips", "Squat", "Extra", "Bench"]);
  await page.reload();
  await expectOrder(page, ["Curl", "Dips", "Squat", "Extra", "Bench"]);

  await page.getByRole("tab", { name: "Plans" }).click();
  await expect(page.getByText("PPL Split")).toBeVisible();
  await deletePlans(page);
  await page.getByRole("tab", { name: "Exercise Log" }).click();
  for (let left = 4; left >= 0; left--) {
    // Delete is the last button in a card
    await card(page, "").last().getByRole("button").last().click();
    await confirmDelete(page);
    await expect(titles(page)).toHaveCount(left);
  }
});
