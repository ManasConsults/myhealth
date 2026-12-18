import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures/auth";
import type { Page } from "@playwright/test";
import { confirmDelete } from "./fixtures/confirm-delete";

const PLAN = "E2E Test Plan";
const exerciseRow = (page: Page, name: string) =>
  page.getByRole("dialog").getByTestId("plan-exercise").filter({ has: page.getByRole("button", { name: `Edit ${name}`, exact: true }) });

async function addExercise(page: Page, name: string) {
  const input = page.getByRole("dialog").getByPlaceholder("Add custom exercise…");
  await input.fill(name);
  await input.press("Enter");
  await expect(exerciseRow(page, name)).toBeVisible();
}

async function deletePlans(page: Page) {
  const remove = page.getByRole("button", { name: `Delete ${PLAN}`, exact: true });
  for (let left = await remove.count(); left > 0; left--) {
    await remove.first().click();
    await confirmDelete(page);
    await expect(remove).toHaveCount(left - 1);
  }
}

const card = (page: Page, name: string) =>
  page.locator("[data-slot='card']").filter({ has: page.locator("[data-slot='card-title']", { hasText: name }) });

function day(offset: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d;
}

const dayLabel = (offset: number) => day(offset).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

async function selectDay(page: Page, offset: -1 | 0) {
  const target = page.getByRole("button", { name: dayLabel(offset), exact: true });
  if (day(-1).getMonth() !== day(0).getMonth()) await page.getByRole("button", { name: offset ? "Previous month" : "Next month" }).click();
  await target.click();
  await expect(target).toHaveAttribute("aria-pressed", "true");
}

// Delete is the last button in a card and removes one logged entry at a time
async function deleteExercises(page: Page, entries: number) {
  const rows = page.locator("[data-slot='card']").filter({ has: page.locator("[data-slot='card-title']", { hasText: "E2E Test Routine" }) }).locator("tbody button");
  await expect(rows).toHaveCount(entries * 2);
  for (let left = entries - 1; left >= 0; left--) {
    await rows.last().click();
    await confirmDelete(page);
    await expect(rows).toHaveCount(left * 2);
  }
}

test("a plan keeps targets, instructions, alternatives and supersets, and can be logged", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout");
  await page.getByRole("tab", { name: "Plans" }).click();
  // The seeded plan shows once plans have loaded, so leftovers from a failed run are visible too
  await expect(page.getByText("PPL Split")).toBeVisible();
  await deletePlans(page);

  await page.getByRole("button", { name: "New Plan" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Plan Name").fill(PLAN);
  await sheet.getByLabel("Plan guidance").fill("Add 2.5 kg once every set hits the top of the range");
  await sheet.getByRole("button", { name: "Train", exact: true }).click();
  await sheet.getByLabel("Day notes").fill("Five minutes of easy cardio first");
  for (const name of ["E2E Test Routine Curl", "E2E Test Routine Extension", "E2E Test Routine Squat"]) await addExercise(page, name);

  // Squat: 3 × 5–8, rest 2–3 min, a set note and an alternative with its own target; then moved to the top
  const squat = exerciseRow(page, "E2E Test Routine Squat");
  await squat.getByRole("button", { name: "Edit E2E Test Routine Squat" }).click();
  await squat.getByRole("button", { name: "Set target" }).click();
  await squat.getByLabel("Min reps").fill("5");
  await squat.getByLabel("Max reps").fill("8");
  await squat.getByLabel("Rest (seconds)").fill("120");
  await squat.getByLabel("Rest up to").fill("180");
  await squat.getByLabel("Instructions").fill("Brace before every rep");
  await squat.getByRole("button", { name: "Notes per set" }).click();
  await squat.getByLabel("Set 3").fill("Stop one rep short");
  await squat.getByLabel("Alternatives").fill("E2E Test Routine Wall Sit");
  await squat.getByRole("button", { name: "Add alternative" }).click();
  await squat.getByRole("button", { name: "Use a different target" }).click();
  await squat.getByRole("button", { name: "Seconds", exact: true }).last().click();
  await squat.getByLabel("Min seconds").fill("30");
  await squat.getByLabel("Max seconds").fill("45");
  await squat.getByRole("button", { name: "Move up" }).click();
  await squat.getByRole("button", { name: "Move up" }).click();
  await expect(sheet.getByTestId("plan-exercise").first()).toContainText("E2E Test Routine Squat");

  // Curl + extension superset
  const curl = exerciseRow(page, "E2E Test Routine Curl");
  await curl.getByRole("button", { name: "Edit E2E Test Routine Curl" }).click();
  await curl.getByLabel("Alternatives").fill("E2E Test Routine Plank");
  await curl.getByRole("button", { name: "Add alternative" }).click();
  await curl.getByRole("button", { name: "Use a different target" }).click();
  await curl.getByRole("button", { name: "Seconds", exact: true }).click();
  await curl.getByLabel("Min seconds").fill("20");
  await curl.getByLabel("Max seconds").fill("40");
  await curl.getByRole("button", { name: "Superset with next" }).click();
  await sheet.getByRole("button", { name: "Create Plan" }).click();
  await expect(sheet).not.toBeVisible();

  // Everything survives a reload
  await page.reload();
  await page.getByRole("tab", { name: "Plans" }).click();
  await page.getByRole("button", { name: `Show ${PLAN}` }).click();
  const details = page.getByTestId("plan-details");
  for (const text of [
    "Add 2.5 kg once every set hits the top of the range",
    "Five minutes of easy cardio first",
    "3 × 5–8 reps · rest 2–3 min",
    "Brace before every rep",
    "Set 3: Stop one rep short",
    "or E2E Test Routine Wall Sit (30–45 s)",
    "Superset with E2E Test Routine Extension",
  ]) await expect(details).toContainText(text);

  // Opening and saving an existing plan keeps its details
  await page.getByRole("button", { name: `Edit ${PLAN}`, exact: true }).click();
  await expect(sheet.getByLabel("Plan guidance")).toHaveValue(/Add 2\.5 kg/);
  await sheet.getByRole("button", { name: "Save Changes" }).click();
  await expect(sheet).not.toBeVisible();
  await expect(details).toContainText("3 × 5–8 reps · rest 2–3 min");
  await expect(details).toContainText("Superset with E2E Test Routine Extension");

  // A session yesterday gives the squat something to start from
  await page.getByRole("tab", { name: "Exercise Log" }).click();
  await selectDay(page, -1);
  await page.getByRole("button", { name: "Log Exercise" }).click();
  await page.getByPlaceholder("e.g. Bench Press").fill("E2E Test Routine Squat");
  await sheet.getByPlaceholder("Reps").fill("7");
  await sheet.getByPlaceholder("kg").fill("82.5");
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sheet).not.toBeVisible();
  // The dialog closes before the log reloads, and the plan's starting weights come from that log
  await expect(card(page, "E2E Test Routine Squat")).toBeVisible();
  await selectDay(page, 0);

  await page.getByRole("button", { name: "Log from Plan", exact: true }).first().click();
  await sheet.getByRole("button", { name: PLAN }).click();
  await sheet.getByRole("button", { name: /^Mon/ }).click();
  const planned = sheet.getByTestId("plan-log-exercise");
  await expect(planned.nth(0)).toContainText("3 × 5–8 reps · rest 2–3 min");
  await expect(planned.nth(0).getByLabel("Set 3 reps")).toHaveValue("7");
  await expect(planned.nth(0).getByLabel("Set 3 kg")).toHaveValue("82.5");
  await planned.nth(0).getByRole("button", { name: "E2E Test Routine Wall Sit" }).click();
  await expect(planned.nth(0).getByLabel("Set 1 seconds")).toHaveValue("30");
  await planned.nth(0).getByRole("button", { name: "E2E Test Routine Squat" }).click();
  await expect(planned.nth(0).getByLabel("Set 1 kg")).toHaveValue("82.5");
  await planned.nth(1).getByRole("button", { name: "E2E Test Routine Plank" }).click();
  await sheet.getByRole("button", { name: "Log for Today" }).click();
  await expect(sheet).not.toBeVisible();

  // The export carries the plan's instructions and each logged exercise's target
  await page.goto("/dashboard/profile");
  await page.getByRole("button", { name: "7 days" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download .md" }).click();
  const markdown = await readFile(await (await downloadPromise).path(), "utf8");
  for (const text of [
    "Add 2.5 kg once every set hits the top of the range",
    "Five minutes of easy cardio first",
    "- E2E Test Routine Squat: 3 × 5–8 reps · rest 2–3 min; or E2E Test Routine Wall Sit (30–45 s)\n  - Brace before every rep\n  - Set 3: Stop one rep short",
    "superset with E2E Test Routine Extension",
    "- E2E Test Routine Squat: 3×7 @ 82.5 kg · target 3 × 5–8 reps",
    "- E2E Test Routine Plank: 20 s, 20 s, 20 s · target 3 × 20–40 s",
  ]) expect(markdown).toContain(text);
  await page.goto("/dashboard/workout");

  // The day keeps the plan's order and its own copy of the instructions once the plan is gone
  await page.getByRole("tab", { name: "Plans" }).click();
  await deletePlans(page);
  await page.reload();
  await page.getByRole("tab", { name: "Exercise Log" }).click();
  await expect(page.locator("[data-slot='card-title']", { hasText: "E2E Test Routine" })).toHaveText(["E2E Test Routine Squat", "E2E Test Routine Plank", "E2E Test Routine Extension"]);
  await page.getByText(`${PLAN} guidance`).click();
  await expect(page.getByTestId("plan-guidance")).toContainText("Add 2.5 kg once every set hits the top of the range");
  await expect(page.getByTestId("plan-guidance")).toContainText("Five minutes of easy cardio first");

  const squatCard = card(page, "E2E Test Routine Squat");
  await expect(squatCard).toContainText("3 × 5–8 reps · rest 2–3 min");
  await expect(squatCard).toContainText("82.5 kg × 7");
  await squatCard.getByText("Instructions").click();
  await expect(squatCard.getByText("Brace before every rep")).toBeVisible();
  await expect(squatCard.getByText("Stop one rep short")).toBeVisible();
  await expect(card(page, "E2E Test Routine Plank").getByText("20 s", { exact: true })).toHaveCount(3);
  await expect(card(page, "E2E Test Routine Extension")).toContainText("Superset with E2E Test Routine Plank");

  // Edit sits just before Delete, the last button in the card
  await squatCard.getByRole("button").nth(-2).click();
  await expect(sheet).toContainText("3 × 5–8 reps · rest 2–3 min");
  await expect(sheet.getByText("Stop one rep short")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).not.toBeVisible();

  // Copying the day carries the instructions along
  await selectDay(page, -1);
  await page.getByRole("button", { name: "Copy Day" }).click();
  await sheet.getByRole("button", { name: new RegExp(`^${dayLabel(0)}$`) }).click();
  // Other specs may have logged exercises today too
  const others = sheet.locator("button[aria-pressed='true']").filter({ hasNotText: "E2E Test Routine" });
  while (await others.count()) await others.first().click();
  await sheet.getByRole("button", { name: /^Copy 3 exercises/ }).click();
  await expect(sheet).not.toBeVisible();
  await expect(card(page, "E2E Test Routine Squat")).toContainText("3 × 5–8 reps · rest 2–3 min");
  await expect(card(page, "E2E Test Routine Extension")).toContainText("Superset with E2E Test Routine Plank");

  await deleteExercises(page, 4);
  await selectDay(page, 0);
  await deleteExercises(page, 3);
});
