import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { Client } from "pg";
import { test, expect } from "./fixtures/auth";
import type { LoggedPrescription, WorkoutSet } from "../lib/types";
import { toLocalISODate } from "../lib/utils";

config();

const PRESS = "E2E Test Report Press";
const PLANK = "E2E Test Report Plank";
const LIGHTER = "E2E Test Report Lighter";
const TODAY = "E2E Test Report Today";

const lifted = (weight: number, ...reps: number[]): WorkoutSet[] => reps.map((r, i) => ({ setNumber: i + 1, reps: r, weight }));
const held = (...seconds: number[]): WorkoutSet[] => seconds.map((s, i) => ({ setNumber: i + 1, reps: 0, weight: 0, seconds: s }));
const target = (unit: "reps" | "seconds", min: number, max: number): LoggedPrescription => ({
  planName: "E2E Report Plan",
  exercise: { sets: 3, target: { unit, min, max } },
});

function daysAgoDate(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return toLocalISODate(date);
}

async function withDb(run: (client: Client) => Promise<void>) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
}

const deleteRows = (client: Client) =>
  client.query(`DELETE FROM "WorkoutLogEntry" WHERE "exerciseName" = ANY($1)`, [[PRESS, PLANK, LIGHTER, TODAY]]);

// Written straight to the database: a trend needs weeks of history the UI can't log quickly
test.beforeEach(async () => {
  await withDb(async (client) => {
    await deleteRows(client);
    const { rows } = await client.query(`SELECT id FROM "User" WHERE email = $1`, ["member@demo.com"]);
    const add = async (name: string, daysAgo: number, sets: WorkoutSet[], prescription: LoggedPrescription) => {
      await client.query(
        `INSERT INTO "WorkoutLogEntry" (id, "userId", date, "exerciseId", "exerciseName", sets, prescription, completed)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false)`,
        [randomUUID(), rows[0].id, daysAgoDate(daysAgo), randomUUID(), name, JSON.stringify(sets), JSON.stringify(prescription)],
      );
    };
    const pressTarget = target("reps", 5, 8);
    await add(PRESS, 1, lifted(82.5, 8, 8, 8), pressTarget);
    await add(PRESS, 4, lifted(77, 8, 8, 7), pressTarget);
    await add(PRESS, 7, lifted(80, 5, 5, 5), pressTarget);
    for (const daysAgo of [10, 13, 16]) await add(PRESS, daysAgo, lifted(70, 8, 8, 8), pressTarget);
    await add(PLANK, 2, held(45, 40, 35), target("seconds", 30, 45));
    await add(PLANK, 5, held(30, 30, 30), target("seconds", 30, 45));
    await add(LIGHTER, 1, lifted(90, 8, 8, 8), target("reps", 5, 8));
    await add(LIGHTER, 3, lifted(100, 5, 5, 4), target("reps", 5, 8));
    await add(LIGHTER, 6, lifted(95, 5, 5, 5), target("reps", 5, 8));
    await add(TODAY, 0, lifted(50, 8, 8, 8), pressTarget);
  });
});

test.afterAll(() => withDb(async (client) => { await deleteRows(client); }));

test("progression shows the best set, the next step and the latest sessions first", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout?tab=reports");
  const card = page.getByTestId("exercise-progression");
  const best = card.getByTestId("best-set");
  const latest = card.getByTestId("last-session");
  const sessions = card.getByTestId("session-list").getByRole("listitem");

  await card.getByLabel("Exercise").selectOption(PRESS);
  await expect(latest).toContainText("82.5 kg × 8");
  await expect(card).toContainText("Target 3 × 5–8 reps");
  await expect(card).toContainText("All 3 sets reached 8 reps. Add weight next time.");

  await expect(sessions).toHaveCount(5);
  await expect(sessions.nth(0)).toContainText("+5.5 kg");
  await expect(sessions.nth(1)).toContainText("−3 kg");
  await card.getByRole("button", { name: "Show more" }).click();
  await expect(sessions).toHaveCount(6);

  // Six points on the chart; tapping one shows its set
  const points = card.getByRole("button", { name: /: .* kg × / });
  await expect(points).toHaveCount(6);
  await points.nth(4).click();
  await expect(points.nth(4)).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator("[aria-live]")).toContainText("77 kg × 8");

  // A lighter last session doesn't replace the best set from an earlier one
  await card.getByLabel("Exercise").selectOption(LIGHTER);
  await expect(best).toContainText("100 kg × 5");
  await expect(latest).toContainText("90 kg × 8");

  // Held exercises are measured in seconds
  await card.getByLabel("Exercise").selectOption(PLANK);
  await expect(latest).toContainText("45 s");
  await expect(card).toContainText("1 of 3 sets reached 45 s. Keep going until they all do.");
  await expect(sessions.nth(0)).toContainText("3 sets · 120 s");
  await expect(sessions.nth(0)).toContainText("+30 s");
  await expect(card).not.toContainText("kg");
});

test("today's exercises count once they're marked done", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout?tab=reports");
  const exercise = page.getByLabel("Exercise", { exact: true });
  await expect(page.getByText("Today's exercises are added once you mark them done.")).toBeVisible();
  await expect(exercise.locator("option", { hasText: PRESS })).toHaveCount(1);
  await expect(exercise.locator("option", { hasText: TODAY })).toHaveCount(0);

  await page.getByRole("tab", { name: "Exercise Log" }).click();
  await page.getByRole("button", { name: `Mark ${TODAY} as done` }).click();
  await expect(page.getByRole("button", { name: `Mark ${TODAY} as not done` })).toBeVisible();
  await page.getByRole("tab", { name: "Reports" }).click();
  await expect(exercise).toHaveValue(TODAY);
});

test("the year chart keeps every month, and the month chart is dated", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout?tab=reports");
  await page.getByRole("button", { name: "year", exact: true }).click();
  const months = page.getByRole("button", { name: /^Volume, / });
  await expect(months).toHaveCount(12);
  await expect(months.last()).toHaveAttribute("aria-pressed", "true");
  await months.first().click();
  await expect(months.first()).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "month", exact: true }).click();
  await expect(page.getByText("of 28 days")).toBeVisible();
  await expect(page.getByText(/^Wk \d$/)).toHaveCount(0);
});

test("personal bests show what was beaten, not first attempts", async ({ memberPage: page }) => {
  await page.goto("/dashboard/workout");
  await page.getByRole("button", { name: `Mark ${TODAY} as done` }).click();
  await expect(page.getByRole("button", { name: `Mark ${TODAY} as not done` })).toBeVisible();
  await page.getByRole("tab", { name: "Reports" }).click();

  const bests = page.getByTestId("personal-bests").getByRole("listitem");
  // Beats the best from before this week, not just the session before
  await expect(bests.filter({ hasText: PRESS })).toContainText("82.5 kg × 8");
  await expect(bests.filter({ hasText: PRESS })).toContainText("was 80 kg × 5");
  // First done this week, so it's measured from its first session
  await expect(bests.filter({ hasText: PLANK })).toContainText("45 s");
  await expect(bests.filter({ hasText: PLANK })).toContainText("was 30 s");
  await expect(bests.filter({ hasText: TODAY })).toHaveCount(0);
});

test("totals are compared with the days before", async ({ memberPage: page }) => {
  // The demo member has other workouts too, so work out the expected change from the log itself
  const rows: { date: string; sets: WorkoutSet[]; completed: boolean }[] = [];
  await withDb(async (client) => {
    const result = await client.query(
      `SELECT l.date, l.sets, l.completed FROM "WorkoutLogEntry" l JOIN "User" u ON u.id = l."userId" WHERE u.email = $1`,
      ["member@demo.com"],
    );
    rows.push(...result.rows);
  });
  const between = (from: number, to: number) =>
    rows.filter((r) => r.date >= daysAgoDate(from) && r.date <= daysAgoDate(to) && (r.completed || r.date < daysAgoDate(0)));
  const days = (list: typeof rows) => new Set(list.map((r) => r.date)).size;
  const volume = (list: typeof rows) => Math.round(list.flatMap((r) => r.sets).reduce((sum, s) => sum + s.weight * s.reps, 0));
  const shown = (value: number, unit = "") => (value === 0 ? "No change" : `${value > 0 ? "+" : "−"}${Math.abs(value).toLocaleString("en-US")}${unit}`);
  const current = between(6, 0);
  const before = between(13, 7);

  await page.goto("/dashboard/workout?tab=reports");
  await expect(page.getByTestId("comparison-note")).toHaveText("Changes are compared with the 7 days before.");
  await expect(page.getByTestId("change").nth(0)).toHaveText(shown(days(current) - days(before)));
  await expect(page.getByTestId("change").nth(1)).toHaveText(shown(Math.round((volume(current) / volume(before) - 1) * 100), "%"));

  // Nothing was logged two years ago, so a yearly comparison would mean nothing
  await page.getByRole("button", { name: "year", exact: true }).click();
  await expect(page.getByTestId("comparison-note")).toContainText("Changes will show once");
  await expect(page.getByTestId("change")).toHaveCount(0);
});
