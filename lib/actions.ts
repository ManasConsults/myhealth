"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "./db";
import { auth } from "@/auth";
import { calcMacros } from "./calculations";
import { hashPassword } from "./password";
import type {
  ActivityLevel,
  BiologicalSex,
  ExerciseLibrary,
  LoggedPrescription,
  PlanExercise,
  ExerciseType,
  Feedback,
  FeedbackCategory,
  FeedbackStatus,
  FoodEntry,
  FoodSearchResult,
  FoodUnit,
  GlobalSettings,
  Goal,
  MacroTargets,
  MealType,
  NutritionPlan,
  NutritionPlanMeal,
  PhysicalMetrics,
  PlanningMode,
  TDEEFormula,
  UserProfile,
  UserRole,
  UserStatus,
  WaterEntry,
  WorkoutDay,
  WorkoutLogEntry,
  WorkoutPlan,
  WorkoutSet,
} from "./types";
import type { ExportOptions, ExportResult, ExportSection } from "./types";
import { EXPORT_MAX_DAYS, EXPORT_SECTIONS, GOAL_LABELS, MEAL_LABELS } from "./types";
import { formatDuration, formatPrescription, formatSet, formatTarget } from "./utils";
import type {
  Prisma,
  User as DbUser,
  FoodEntry as DbFoodEntry,
  WaterEntry as DbWaterEntry,
  NutritionPlan as DbNutritionPlan,
  WorkoutPlan as DbWorkoutPlan,
  WorkoutLogEntry as DbWorkoutLogEntry,
  ExerciseLibrary as DbExerciseLibrary,
  FoodCache as DbFoodCache,
  Feedback as DbFeedback,
} from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Mappers — Prisma row → app type
// ---------------------------------------------------------------------------

function toUserProfile(u: DbUser): UserProfile {
  const hasMetrics =
    u.weight != null && u.height != null && u.age != null &&
    u.biologicalSex != null && u.activityLevel != null && u.goal != null;
  const hasMacros =
    u.targetCalories != null && u.targetProtein != null &&
    u.targetCarbs != null && u.targetFat != null;
  return {
    id: u.id,
    email: u.email ?? undefined,
    username: u.username,
    fullName: u.fullName ?? undefined,
    role: u.role as UserRole,
    status: u.status as UserStatus,
    planningMode: u.planningMode as PlanningMode,
    onboardingComplete: u.onboardingComplete,
    metrics: hasMetrics ? {
      weight: u.weight!,
      height: u.height!,
      age: u.age!,
      biologicalSex: u.biologicalSex as BiologicalSex,
      activityLevel: u.activityLevel as ActivityLevel,
      goal: u.goal as Goal,
    } : null,
    macroTargets: hasMacros ? {
      calories: u.targetCalories!,
      protein: u.targetProtein!,
      carbs: u.targetCarbs!,
      fat: u.targetFat!,
    } : null,
  };
}

function toFoodEntry(e: DbFoodEntry): FoodEntry {
  return {
    id: e.id,
    userId: e.userId,
    date: e.date,
    name: e.name,
    calories: e.calories,
    protein: e.protein,
    carbs: e.carbs,
    fat: e.fat,
    mealType: e.mealType as MealType,
    createdAt: e.createdAt.toISOString(),
  };
}

function toWaterEntry(e: DbWaterEntry): WaterEntry {
  return {
    id: e.id,
    userId: e.userId,
    date: e.date,
    amountMl: e.amountMl,
    createdAt: e.createdAt.toISOString(),
  };
}

function toNutritionPlan(p: DbNutritionPlan): NutritionPlan {
  return {
    id: p.id,
    userId: p.userId,
    name: p.name,
    meals: p.meals as unknown as NutritionPlanMeal[],
    createdAt: p.createdAt.toISOString(),
  };
}

function toExerciseLibrary(e: DbExerciseLibrary): ExerciseLibrary {
  return {
    id: e.id,
    name: e.name,
    muscleGroup: e.muscleGroup,
    type: (e.type as ExerciseType) ?? undefined,
    instructions: e.instructions ?? undefined,
    createdAt: e.createdAt.toISOString(),
  };
}

function toWorkoutPlan(p: DbWorkoutPlan): WorkoutPlan {
  return {
    id: p.id,
    userId: p.userId,
    name: p.name,
    days: p.days as unknown as WorkoutDay[],
    notes: p.notes ?? undefined,
    createdAt: p.createdAt.toISOString(),
  };
}

function toWorkoutLogEntry(e: DbWorkoutLogEntry): WorkoutLogEntry {
  return {
    id: e.id,
    userId: e.userId,
    date: e.date,
    exerciseId: e.exerciseId,
    exerciseName: e.exerciseName,
    sets: e.sets as unknown as WorkoutSet[],
    prescription: (e.prescription as unknown as LoggedPrescription | null) ?? undefined,
    completed: e.completed,
    startedAt: e.startedAt?.toISOString(),
    endedAt: e.endedAt?.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Authorization helpers
// ---------------------------------------------------------------------------

// Checks status/role against the DB, not the JWT, so rejecting or demoting a user takes effect immediately
// instead of when their session token expires.
async function currentUser(): Promise<{ id: string; role: string }> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) throw new Error("Unauthorized");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } });
  if (!user || user.status !== "approved") throw new Error("Unauthorized");
  return user;
}

async function requireAuth(): Promise<string> {
  return (await currentUser()).id;
}

async function requireAdmin(): Promise<void> {
  if ((await currentUser()).role !== "admin") throw new Error("Forbidden");
}

// ---------------------------------------------------------------------------
// Profile / onboarding
// ---------------------------------------------------------------------------

export async function saveGuidedProfile(
  metrics: PhysicalMetrics,
  formula: GlobalSettings["tdeeFormula"]
): Promise<UserProfile> {
  const userId = await requireAuth();
  const macroTargets = calcMacros(metrics, formula);
  revalidatePath("/dashboard");
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      planningMode: "guided",
      onboardingComplete: true,
      weight: metrics.weight,
      height: metrics.height,
      age: metrics.age,
      biologicalSex: metrics.biologicalSex,
      activityLevel: metrics.activityLevel,
      goal: metrics.goal,
      targetCalories: macroTargets.calories,
      targetProtein: macroTargets.protein,
      targetCarbs: macroTargets.carbs,
      targetFat: macroTargets.fat,
    },
  });
  return toUserProfile(updated);
}

export async function saveManualProfile(
  metrics: PhysicalMetrics,
  macroTargets: MacroTargets
): Promise<UserProfile> {
  const userId = await requireAuth();
  revalidatePath("/dashboard");
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      planningMode: "manual",
      onboardingComplete: true,
      weight: metrics.weight,
      height: metrics.height,
      age: metrics.age,
      biologicalSex: metrics.biologicalSex,
      activityLevel: metrics.activityLevel,
      goal: metrics.goal,
      targetCalories: macroTargets.calories,
      targetProtein: macroTargets.protein,
      targetCarbs: macroTargets.carbs,
      targetFat: macroTargets.fat,
    },
  });
  return toUserProfile(updated);
}

export async function setPlanningMode(mode: PlanningMode): Promise<UserProfile> {
  const userId = await requireAuth();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { planningMode: mode },
  });
  return toUserProfile(updated);
}

export async function updateFullName(fullName: string): Promise<UserProfile> {
  const userId = await requireAuth();
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { fullName: fullName.trim() || null },
  });
  return toUserProfile(updated);
}

// ---------------------------------------------------------------------------
// Food log
// ---------------------------------------------------------------------------

export async function logFood(entry: Omit<FoodEntry, "id" | "createdAt" | "userId">): Promise<FoodEntry> {
  const userId = await requireAuth();
  const created = await prisma.foodEntry.create({
    data: {
      userId,
      date: entry.date,
      name: entry.name,
      calories: entry.calories,
      protein: entry.protein,
      carbs: entry.carbs,
      fat: entry.fat,
      mealType: entry.mealType,
    },
  });
  return toFoodEntry(created);
}

export async function logFoodsBatch(
  date: string,
  foods: Array<Omit<FoodEntry, "id" | "createdAt" | "userId" | "date">>
): Promise<void> {
  const userId = await requireAuth();
  await prisma.foodEntry.createMany({
    data: foods.map((f) => ({ userId, date, ...f })),
  });
}

export async function removeFood(id: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.foodEntry.deleteMany({ where: { id, userId } });
}

export async function clearFoodLogForDate(date: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.foodEntry.deleteMany({ where: { userId, date } });
}

// ---------------------------------------------------------------------------
// Water log
// ---------------------------------------------------------------------------

export async function logWater(date: string, amountMl: number): Promise<WaterEntry> {
  const userId = await requireAuth();
  const created = await prisma.waterEntry.create({ data: { userId, date, amountMl } });
  return toWaterEntry(created);
}

export async function removeWater(id: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.waterEntry.deleteMany({ where: { id, userId } });
}

// ---------------------------------------------------------------------------
// Nutrition plans
// ---------------------------------------------------------------------------

export async function createNutritionPlan(
  name: string,
  meals: NutritionPlanMeal[]
): Promise<NutritionPlan> {
  const userId = await requireAuth();
  const created = await prisma.nutritionPlan.create({ data: { userId, name, meals: meals as unknown as Prisma.InputJsonValue } });
  return toNutritionPlan(created);
}

export async function editNutritionPlan(
  id: string,
  name: string,
  meals: NutritionPlanMeal[]
): Promise<NutritionPlan> {
  const userId = await requireAuth();
  const existing = await prisma.nutritionPlan.findFirst({ where: { id, userId } });
  if (!existing) throw new Error("Forbidden");
  const updated = await prisma.nutritionPlan.update({ where: { id }, data: { name, meals: meals as unknown as Prisma.InputJsonValue } });
  return toNutritionPlan(updated);
}

export async function removeNutritionPlan(id: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.nutritionPlan.deleteMany({ where: { id, userId } });
}

// ---------------------------------------------------------------------------
// Workout plans
// ---------------------------------------------------------------------------

export async function createWorkoutPlan(
  name: string,
  days: WorkoutDay[],
  notes: string
): Promise<WorkoutPlan> {
  const userId = await requireAuth();
  const created = await prisma.workoutPlan.create({ data: { userId, name, notes: notes.trim() || null, days: days as unknown as Prisma.InputJsonValue } });
  return toWorkoutPlan(created);
}

export async function editWorkoutPlan(
  id: string,
  name: string,
  days: WorkoutDay[],
  notes: string
): Promise<WorkoutPlan> {
  const userId = await requireAuth();
  const existing = await prisma.workoutPlan.findFirst({ where: { id, userId } });
  if (!existing) throw new Error("Forbidden");
  const updated = await prisma.workoutPlan.update({ where: { id }, data: { name, notes: notes.trim() || null, days: days as unknown as Prisma.InputJsonValue } });
  return toWorkoutPlan(updated);
}

export async function removeWorkoutPlan(id: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.workoutPlan.deleteMany({ where: { id, userId } });
}

// ---------------------------------------------------------------------------
// Workout log
// ---------------------------------------------------------------------------

export async function logWorkout(
  exerciseName: string,
  sets: WorkoutSet[],
  date: string,
  type?: ExerciseType
): Promise<WorkoutLogEntry> {
  const userId = await requireAuth();
  const lib = await prisma.exerciseLibrary.upsert({
    where: { name: exerciseName },
    update: type ? { type } : {},
    create: { name: exerciseName, ...(type ? { type } : {}) },
  });
  const created = await prisma.workoutLogEntry.create({
    data: {
      userId,
      date,
      exerciseId: `e_${exerciseName.toLowerCase().replace(/\s+/g, "_")}`,
      exerciseName,
      exerciseLibraryId: lib.id,
      sets: sets as unknown as Prisma.InputJsonValue,
    },
  });
  return toWorkoutLogEntry(created);
}

export async function removeWorkoutLogEntry(id: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.workoutLogEntry.deleteMany({ where: { id, userId } });
}

export async function clearWorkoutLogForDate(date: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.workoutLogEntry.deleteMany({ where: { userId, date } });
}

export async function updateWorkoutLogEntry(id: string, sets: WorkoutSet[]): Promise<WorkoutLogEntry | null> {
  const userId = await requireAuth();
  const existing = await prisma.workoutLogEntry.findFirst({ where: { id, userId } });
  if (!existing) return null;
  const updated = await prisma.workoutLogEntry.update({ where: { id }, data: { sets: sets as unknown as Prisma.InputJsonValue } });
  return toWorkoutLogEntry(updated);
}

// Marking done also stops the exercise clock; un-marking resumes it.
export async function setWorkoutExerciseCompleted(date: string, exerciseName: string, completed: boolean): Promise<void> {
  const userId = await requireAuth();
  await prisma.workoutLogEntry.updateMany({
    where: { userId, date, exerciseName },
    data: { completed, endedAt: completed ? new Date() : null },
  });
}

export async function startWorkoutExercise(date: string, exerciseName: string): Promise<void> {
  const userId = await requireAuth();
  await prisma.workoutLogEntry.updateMany({
    where: { userId, date, exerciseName },
    data: { startedAt: new Date(), endedAt: null },
  });
}

function parseTimeRange(startedAt: string, endedAt: string | null): { start: Date; end: Date | null } {
  const start = new Date(startedAt);
  const end = endedAt ? new Date(endedAt) : null;
  if (Number.isNaN(start.getTime()) || (end && Number.isNaN(end.getTime()))) throw new Error("Invalid time");
  if (end && end < start) throw new Error("End time must be after start time");
  return { start, end };
}

export async function updateWorkoutExerciseTimes(
  date: string,
  exerciseName: string,
  startedAt: string,
  endedAt: string | null,
): Promise<void> {
  const userId = await requireAuth();
  const { start, end } = parseTimeRange(startedAt, endedAt);
  await prisma.workoutLogEntry.updateMany({
    where: { userId, date, exerciseName },
    data: { startedAt: start, endedAt: end },
  });
}

export async function logWorkoutsBatch(
  entries: Array<{ exerciseName: string; sets: WorkoutSet[]; date: string; prescription?: LoggedPrescription }>
): Promise<void> {
  const userId = await requireAuth();
  const uniqueNames = [...new Set(entries.map((e) => e.exerciseName))];
  await prisma.exerciseLibrary.createMany({
    data: uniqueNames.map((name) => ({ name })),
    skipDuplicates: true,
  });
  const libRows = await prisma.exerciseLibrary.findMany({
    where: { name: { in: uniqueNames } },
    select: { id: true, name: true },
  });
  const libIdByName = Object.fromEntries(libRows.map((r) => [r.name, r.id]));
  // The log is ordered by createdAt; a shared timestamp would lose the plan's exercise order
  const loggedAt = Date.now();
  await prisma.workoutLogEntry.createMany({
    data: entries.map(({ exerciseName, sets, date, prescription }, i) => ({
      userId,
      date,
      exerciseId: `e_${exerciseName.toLowerCase().replace(/\s+/g, "_")}`,
      exerciseName,
      exerciseLibraryId: libIdByName[exerciseName],
      sets: sets as unknown as Prisma.InputJsonValue,
      prescription: prescription as unknown as Prisma.InputJsonValue | undefined,
      createdAt: new Date(loggedAt + i),
    })),
  });
}

// Stops every exercise timer the user left running on `date` at `endedAt`. An exercise started after that
// time stops at its own start (zero length) rather than ending before it began.
export async function finishForgottenExercises(date: string, endedAt: string): Promise<void> {
  const userId = await requireAuth();
  const end = new Date(endedAt);
  if (Number.isNaN(end.getTime())) throw new Error("Invalid time");
  const running = await prisma.workoutLogEntry.findMany({
    where: { userId, date, startedAt: { not: null }, endedAt: null },
    select: { id: true, startedAt: true },
  });
  await prisma.$transaction(
    running.map((e) =>
      prisma.workoutLogEntry.update({ where: { id: e.id }, data: { endedAt: e.startedAt! > end ? e.startedAt : end } }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function updateGlobalSettings(patch: Partial<GlobalSettings>): Promise<GlobalSettings> {
  await requireAdmin();
  const updated = await prisma.globalSettings.upsert({
    where: { id: "global" },
    update: patch,
    create: { id: "global", tdeeFormula: "mifflin_st_jeor", ...patch },
  });
  return { tdeeFormula: updated.tdeeFormula as TDEEFormula };
}

// ---------------------------------------------------------------------------
// Read actions
// ---------------------------------------------------------------------------

export async function fetchUser(): Promise<UserProfile | undefined> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return undefined;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user?.status === "approved" ? toUserProfile(user) : undefined;
}

export async function fetchFoodLog(date?: string): Promise<FoodEntry[]> {
  const userId = await requireAuth();
  const entries = await prisma.foodEntry.findMany({
    where: { userId, ...(date ? { date } : {}) },
    orderBy: { createdAt: "asc" },
  });
  return entries.map(toFoodEntry);
}

export async function fetchWaterLog(date?: string): Promise<WaterEntry[]> {
  const userId = await requireAuth();
  const entries = await prisma.waterEntry.findMany({
    where: { userId, ...(date ? { date } : {}) },
    orderBy: { createdAt: "asc" },
  });
  return entries.map(toWaterEntry);
}

export async function fetchNutritionPlans(): Promise<NutritionPlan[]> {
  const userId = await requireAuth();
  const plans = await prisma.nutritionPlan.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return plans.map(toNutritionPlan);
}

export async function fetchWorkoutPlans(): Promise<WorkoutPlan[]> {
  const userId = await requireAuth();
  const plans = await prisma.workoutPlan.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return plans.map(toWorkoutPlan);
}

export async function fetchExerciseLibrary(): Promise<ExerciseLibrary[]> {
  const exercises = await prisma.exerciseLibrary.findMany({
    orderBy: { name: "asc" },
  });
  return exercises.map(toExerciseLibrary);
}

export async function upsertExerciseInLibrary(name: string, type?: ExerciseType): Promise<ExerciseLibrary> {
  await requireAuth();
  const ex = await prisma.exerciseLibrary.upsert({
    where: { name },
    update: type ? { type } : {},
    create: { name, ...(type ? { type } : {}) },
  });
  return toExerciseLibrary(ex);
}

export async function createExerciseInLibrary(
  name: string,
  muscleGroup: string,
  type?: ExerciseType,
  instructions?: string,
): Promise<ExerciseLibrary> {
  await requireAdmin();
  const ex = await prisma.exerciseLibrary.create({
    data: { name, muscleGroup, ...(type ? { type } : {}), ...(instructions ? { instructions } : {}) },
  });
  return toExerciseLibrary(ex);
}

export async function updateExerciseInLibrary(
  id: string,
  data: { name?: string; muscleGroup?: string; type?: ExerciseType | null; instructions?: string | null },
): Promise<ExerciseLibrary> {
  await requireAdmin();
  const ex = await prisma.exerciseLibrary.update({ where: { id }, data });
  return toExerciseLibrary(ex);
}

export async function deleteExerciseFromLibrary(id: string): Promise<void> {
  await requireAdmin();
  await prisma.exerciseLibrary.delete({ where: { id } });
}

export async function fetchWorkoutLog(date?: string): Promise<WorkoutLogEntry[]> {
  const userId = await requireAuth();
  const entries = await prisma.workoutLogEntry.findMany({
    where: { userId, ...(date ? { date } : {}) },
    orderBy: { createdAt: "asc" },
  });
  return entries.map(toWorkoutLogEntry);
}

export async function fetchSettings(): Promise<GlobalSettings> {
  const settings = await prisma.globalSettings.findUnique({ where: { id: "global" } });
  return { tdeeFormula: (settings?.tdeeFormula ?? "mifflin_st_jeor") as TDEEFormula };
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  await requireAdmin();
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
  return users.map(toUserProfile);
}

// ---------------------------------------------------------------------------
// Registration & approval
// ---------------------------------------------------------------------------

export async function registerUser(
  email: string,
  password: string,
  name: string,
): Promise<{ success: boolean; error?: string }> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: "Invalid email address." };
  }
  const emailConflict = await prisma.user.findFirst({ where: { email } });
  if (emailConflict) return { success: false, error: "An account with this email already exists." };

  const username = name.trim().slice(0, 30);
  const usernameConflict = await prisma.user.findUnique({ where: { username } });
  if (usernameConflict) return { success: false, error: "This display name is already taken. Please choose another." };

  const passwordHash = await hashPassword(password);
  await prisma.user.create({
    data: {
      email,
      username,
      password: passwordHash,
      role: "user",
      status: "pending",
      planningMode: "guided",
    },
  });
  return { success: true };
}

export async function approveUser(id: string): Promise<void> {
  await requireAdmin();
  await prisma.user.update({ where: { id }, data: { status: "approved" } });
}

export async function rejectUser(id: string): Promise<void> {
  await requireAdmin();
  await prisma.user.update({ where: { id }, data: { status: "rejected" } });
}

export async function updateUserRole(id: string, role: UserRole): Promise<void> {
  await requireAdmin();
  await prisma.user.update({ where: { id }, data: { role } });
}

export async function updateUserStatus(id: string, status: UserStatus): Promise<void> {
  await requireAdmin();
  await prisma.user.update({ where: { id }, data: { status } });
}

// ---------------------------------------------------------------------------
// Food search — USDA FoodData Central with local DB cache
// ---------------------------------------------------------------------------

const USDA_BASE_URL = "https://api.nal.usda.gov/fdc/v1";

interface UsdaNutrient {
  nutrientId: number;
  value: number;
}

interface UsdaFood {
  fdcId: number;
  description: string;
  brandOwner?: string | null;
  foodNutrients: UsdaNutrient[];
}

interface UsdaFoodPortion {
  amount: number;
  gramWeight: number;
  sequenceNumber?: number;
}

interface UsdaFoodDetail {
  foodPortions?: UsdaFoodPortion[];
}

interface UsdaSearchResponse {
  foods?: UsdaFood[];
}

function toFoodSearchResult(c: DbFoodCache): FoodSearchResult {
  return {
    fdcId: c.fdcId,
    name: c.name,
    brand: c.brand ?? undefined,
    calories: c.calories,
    protein: c.protein,
    carbs: c.carbs,
    fat: c.fat,
    servingUnit: (c.servingUnit as FoodUnit) ?? "g",
    gramsPerServing: c.gramsPerServing ?? 100,
  };
}

function getNutrient(nutrients: UsdaNutrient[], id: number): number {
  return nutrients.find((n) => n.nutrientId === id)?.value ?? 0;
}

export async function searchFoods(query: string): Promise<FoodSearchResult[]> {
  await requireAuth();
  const q = query.trim();
  if (q.length < 2) return [];

  const cached = await prisma.foodCache.findMany({
    where: { name: { contains: q, mode: "insensitive" } },
    take: 10,
    orderBy: { createdAt: "desc" },
  });

  if (cached.length >= 5) return cached.map(toFoodSearchResult);

  const apiKey = process.env.USDA_API_KEY ?? "DEMO_KEY";
  const params = new URLSearchParams({
    query: q,
    pageSize: "10",
    // SR Legacy and Foundation foods have consistent per-100g macro data
    dataType: "SR Legacy,Foundation",
    api_key: apiKey,
  });

  try {
    const res = await fetch(`${USDA_BASE_URL}/foods/search?${params}`);
    if (!res.ok) return cached.map(toFoodSearchResult);

    const data = (await res.json()) as UsdaSearchResponse;
    const usdaFoods = data.foods ?? [];

    const newEntries = usdaFoods.map((food) => ({
      fdcId: food.fdcId,
      name: food.description,
      brand: food.brandOwner ?? null,
      calories: getNutrient(food.foodNutrients, 1008),
      protein: getNutrient(food.foodNutrients, 1003),
      carbs: getNutrient(food.foodNutrients, 1005),
      fat: getNutrient(food.foodNutrients, 1004),
      servingUnit: "g",
      gramsPerServing: 100,
    }));

    if (newEntries.length > 0) {
      await prisma.foodCache.createMany({ data: newEntries, skipDuplicates: true });
    }

    const cachedIds = new Set(cached.map((c) => c.fdcId));
    const merged: FoodSearchResult[] = [
      ...cached.map(toFoodSearchResult),
      ...newEntries
        .filter((e) => !cachedIds.has(e.fdcId))
        .map((e) => ({ ...e, brand: e.brand ?? undefined, servingUnit: "g" as FoodUnit })),
    ];
    return merged.slice(0, 10);
  } catch {
    return cached.map(toFoodSearchResult);
  }
}

export async function fetchFoodPortionSize(fdcId: number): Promise<number | null> {
  await requireAuth();
  const cached = await prisma.foodCache.findUnique({ where: { fdcId } });
  if (cached && cached.gramsPerServing !== 100) return cached.gramsPerServing;

  const apiKey = process.env.USDA_API_KEY ?? "DEMO_KEY";
  try {
    const res = await fetch(`${USDA_BASE_URL}/food/${fdcId}?api_key=${apiKey}`);
    if (!res.ok) return null;
    const data = (await res.json()) as UsdaFoodDetail;
    const sorted = (data.foodPortions ?? [])
      .filter((p) => p.amount > 0 && p.gramWeight > 0)
      .sort((a, b) => (a.sequenceNumber ?? 99) - (b.sequenceNumber ?? 99));
    const portion = sorted[0];
    if (!portion) return null;
    const gramsPerServing = Math.round(portion.gramWeight / portion.amount);
    await prisma.foodCache.updateMany({ where: { fdcId }, data: { gramsPerServing } });
    return gramsPerServing;
  } catch {
    return null;
  }
}

export async function updateFoodServing(
  fdcId: number,
  servingUnit: FoodUnit,
  gramsPerServing: number,
): Promise<void> {
  await requireAuth();
  await prisma.foodCache.update({
    where: { fdcId },
    data: { servingUnit, gramsPerServing },
  });
}

// ---------------------------------------------------------------------------
// Export for AI
// ---------------------------------------------------------------------------

const EXPORT_PROMPT =
  "Here is my training and nutrition log from the MyHealth app. Review my progress, point out patterns " +
  "(consistency, strength trends, nutrition against my targets) and suggest specific adjustments for the next few weeks.";

// Listing every food item makes long ranges too large for AI tools; past this, days carry totals only
const EXPORT_FOOD_ITEMS_MAX_DAYS = 90;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface Macros { calories: number; protein: number; carbs: number; fat: number }

// UTC parsing so the server's timezone can't shift a calendar date
function isoDayNumber(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
}

function sumMacros(items: Macros[]): Macros {
  return items.reduce(
    (t, e) => ({ calories: t.calories + e.calories, protein: t.protein + e.protein, carbs: t.carbs + e.carbs, fat: t.fat + e.fat }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

function formatMacros(m: Macros): string {
  return `${Math.round(m.calories)} kcal · P ${Math.round(m.protein)} g · C ${Math.round(m.carbs)} g · F ${Math.round(m.fat)} g`;
}

function formatLitres(ml: number): string {
  return `${(ml / 1000).toFixed(1)} L`;
}

function formatSets(sets: WorkoutSet[]): string {
  if (!sets.length) return "no sets";
  if (sets.some((s) => s.seconds !== undefined)) return sets.map(formatSet).join(", ");
  const [first] = sets;
  if (sets.every((s) => s.reps === first.reps && s.weight === first.weight)) {
    return `${sets.length}×${first.reps} @ ${first.weight} kg`;
  }
  return `${sets.map((s) => `${s.reps} @ ${s.weight}`).join(", ")} kg`;
}

function exerciseGroups(entries: WorkoutLogEntry[]): Map<string, WorkoutLogEntry[]> {
  const groups = new Map<string, WorkoutLogEntry[]>();
  for (const e of entries) groups.set(e.exerciseName, [...(groups.get(e.exerciseName) ?? []), e]);
  return groups;
}

// Times are written to every entry of an exercise at once, so any fully timed entry speaks for the group
function exerciseMs(group: WorkoutLogEntry[]): number {
  const timed = group.find((e) => e.startedAt && e.endedAt);
  return timed ? Math.max(0, Date.parse(timed.endedAt!) - Date.parse(timed.startedAt!)) : 0;
}

function formatWorkoutDay(entries: WorkoutLogEntry[]): string[] {
  const lines: string[] = [];
  let totalMs = 0;
  for (const [name, group] of exerciseGroups(entries)) {
    const ms = exerciseMs(group);
    totalMs += ms;
    const done = group.every((e) => e.completed) ? " · done" : "";
    const time = ms > 0 ? ` · ${formatDuration(ms)}` : "";
    const planned = group.find((e) => e.prescription?.exercise)?.prescription?.exercise;
    const target = planned ? ` · target ${planned.sets} × ${formatTarget(planned.target)}` : "";
    lines.push(`- ${name}: ${formatSets(group.flatMap((e) => e.sets))}${target}${done}${time}`);
  }
  return [`**Workout${totalMs > 0 ? ` (${formatDuration(totalMs)})` : ""}**`, ...lines];
}

function formatMealItems(entries: FoodEntry[]): string[] {
  return (Object.keys(MEAL_LABELS) as MealType[])
    .map((meal) => [meal, entries.filter((e) => e.mealType === meal)] as const)
    .filter(([, items]) => items.length > 0)
    .map(([meal, items]) => `- ${MEAL_LABELS[meal]}: ${items.map((i) => `${i.name} ${Math.round(i.calories)} kcal`).join(", ")}`);
}

function formatProfile(profile: UserProfile): string[] {
  const lines: string[] = [];
  const m = profile.metrics;
  if (m) {
    lines.push(
      `Age ${m.age} · ${m.biologicalSex === "male" ? "Male" : "Female"} · ${m.height} cm · ${m.weight} kg · ` +
      `Goal: ${GOAL_LABELS[m.goal]} · Activity: ${m.activityLevel.replace("_", " ")}`,
    );
  }
  if (profile.macroTargets) lines.push(`Daily targets: ${formatMacros(profile.macroTargets)}`);
  return lines;
}

// Free text goes into Markdown list items, where a line break would end the item
const oneLine = (text: string) => text.trim().replace(/\s*\n\s*/g, " ");

function formatPlanExercise(ex: PlanExercise, day: WorkoutDay): string[] {
  const details = [
    ...(ex.prescription ? [formatPrescription(ex.prescription)] : []),
    ...(ex.alternatives ?? []).map((a) => `or ${a.name}${a.target ? ` (${formatTarget(a.target)})` : ""}`),
  ];
  const partners = ex.supersetGroup ? day.exercises.filter((o) => o !== ex && o.supersetGroup === ex.supersetGroup) : [];
  if (partners.length) details.push(`superset with ${partners.map((o) => o.name).join(", ")}`);
  const lines = [`- ${ex.name}${details.length ? `: ${details.join("; ")}` : ""}`];
  if (ex.prescription?.notes) lines.push(`  - ${oneLine(ex.prescription.notes)}`);
  ex.prescription?.setNotes?.forEach((note, i) => { if (note) lines.push(`  - Set ${i + 1}: ${oneLine(note)}`); });
  return lines;
}

function formatPlans(workoutPlans: WorkoutPlan[], nutritionPlans: NutritionPlan[]): string[] {
  const lines: string[] = [];
  for (const plan of workoutPlans) {
    lines.push(`### Workout plan: ${plan.name}`);
    if (plan.notes) lines.push(plan.notes);
    lines.push("");
    for (const day of plan.days) {
      lines.push(`**${day.day}${day.label ? ` (${day.label})` : ""}**`);
      if (day.notes) lines.push(day.notes);
      lines.push("", ...day.exercises.flatMap((ex) => formatPlanExercise(ex, day)), "");
    }
  }
  for (const plan of nutritionPlans) {
    lines.push(`### Nutrition plan: ${plan.name}`);
    for (const meal of plan.meals) {
      if (!meal.foods.length) continue;
      lines.push(`- ${MEAL_LABELS[meal.type]}: ${meal.foods.map((f) => `${f.name} ${Math.round(f.calories)} kcal`).join(", ")}`);
    }
    lines.push(`- Total: ${formatMacros(sumMacros(plan.meals.flatMap((meal) => meal.foods)))}`);
    lines.push("");
  }
  return lines;
}

export async function exportDataForAI(options: ExportOptions): Promise<ExportResult> {
  const userId = await requireAuth();
  const { from, to, includePrompt } = options;
  if (!ISO_DATE.test(from) || !ISO_DATE.test(to) || from > to) throw new Error("Invalid date range");
  const spanDays = isoDayNumber(to) - isoDayNumber(from) + 1;
  if (spanDays > EXPORT_MAX_DAYS) throw new Error(`Range is limited to ${EXPORT_MAX_DAYS} days`);
  const sections = new Set<ExportSection>(options.sections.filter((s) => (EXPORT_SECTIONS as readonly string[]).includes(s)));

  const inRange = { userId, date: { gte: from, lte: to } };
  const order = [{ date: "asc" as const }, { createdAt: "asc" as const }];
  const [user, workoutRows, foodRows, waterRows, workoutPlanRows, nutritionPlanRows] = await Promise.all([
    sections.has("profile") ? prisma.user.findUnique({ where: { id: userId } }) : null,
    sections.has("workouts") ? prisma.workoutLogEntry.findMany({ where: inRange, orderBy: order }) : [],
    sections.has("nutrition") ? prisma.foodEntry.findMany({ where: inRange, orderBy: order }) : [],
    sections.has("water") ? prisma.waterEntry.findMany({ where: inRange, orderBy: order }) : [],
    sections.has("plans") ? prisma.workoutPlan.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }) : [],
    sections.has("plans") ? prisma.nutritionPlan.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }) : [],
  ]);
  const workouts = workoutRows.map(toWorkoutLogEntry);
  const food = foodRows.map(toFoodEntry);
  const water = waterRows.map(toWaterEntry);

  const profileLines = user ? formatProfile(toUserProfile(user)) : [];
  const planLines = formatPlans(workoutPlanRows.map(toWorkoutPlan), nutritionPlanRows.map(toNutritionPlan));
  const dates = [...new Set([...workouts, ...food, ...water].map((e) => e.date))].sort();

  if (!dates.length && !profileLines.length && !planLines.length) return { markdown: null, daysWithData: 0 };

  const out: string[] = [];
  if (includePrompt) out.push(EXPORT_PROMPT, "", "---", "");
  out.push(
    `# MyHealth export · ${from} → ${to}`,
    "Units: weight kg, height cm, energy kcal, macros g, water L. Sets are written as sets×reps @ weight.",
    "",
  );

  if (profileLines.length) out.push("## Profile & targets", ...profileLines, "");

  const summary: string[] = [];
  if (sections.has("workouts")) {
    const workoutDates = [...new Set(workouts.map((e) => e.date))];
    // Grouped per day because the same exercise name on different days is a separate session
    const totalMs = workoutDates
      .flatMap((d) => [...exerciseGroups(workouts.filter((e) => e.date === d)).values()])
      .reduce((sum, group) => sum + exerciseMs(group), 0);
    summary.push(`- Workout days: ${workoutDates.length} of ${spanDays}${totalMs > 0 ? ` · total gym time ${formatDuration(totalMs)}` : ""}`);
  }
  if (sections.has("nutrition")) {
    const foodDays = new Set(food.map((e) => e.date)).size;
    if (foodDays) {
      const t = sumMacros(food);
      const avg = { calories: t.calories / foodDays, protein: t.protein / foodDays, carbs: t.carbs / foodDays, fat: t.fat / foodDays };
      summary.push(`- Average per logged day (${foodDays} days): ${formatMacros(avg)}`);
    } else {
      summary.push("- No food logged in this range");
    }
  }
  if (sections.has("water")) {
    const waterDays = new Set(water.map((e) => e.date)).size;
    summary.push(waterDays
      ? `- Average water per logged day (${waterDays} days): ${formatLitres(water.reduce((s, e) => s + e.amountMl, 0) / waterDays)}`
      : "- No water logged in this range");
  }
  if (summary.length) out.push("## Summary", ...summary, "");

  if (planLines.length) out.push("## Plans", "", ...planLines);

  if (dates.length) {
    const withItems = spanDays <= EXPORT_FOOD_ITEMS_MAX_DAYS;
    out.push("## Daily log", "");
    for (const date of dates) {
      out.push(`### ${date} (${WEEKDAY_SHORT[new Date(`${date}T00:00:00Z`).getUTCDay()]})`);
      const dayWorkouts = workouts.filter((e) => e.date === date);
      const dayFood = food.filter((e) => e.date === date);
      const dayWater = water.filter((e) => e.date === date);
      if (dayWorkouts.length) out.push(...formatWorkoutDay(dayWorkouts));
      if (dayFood.length) {
        out.push(`**Nutrition:** ${formatMacros(sumMacros(dayFood))}`);
        if (withItems) out.push(...formatMealItems(dayFood));
      }
      if (dayWater.length) out.push(`**Water:** ${formatLitres(dayWater.reduce((s, e) => s + e.amountMl, 0))}`);
      out.push("");
    }
  }

  return { markdown: out.join("\n").trimEnd() + "\n", daysWithData: dates.length };
}

// ---------------------------------------------------------------------------
// Feedback
// ---------------------------------------------------------------------------

function toFeedback(f: DbFeedback & { user: { username: string } }): Feedback {
  return {
    id: f.id,
    userId: f.userId,
    username: f.user.username,
    title: f.title,
    category: f.category as FeedbackCategory,
    message: f.message,
    status: f.status as FeedbackStatus,
    adminNote: f.adminNote ?? undefined,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  };
}

export async function submitFeedback(
  title: string,
  category: FeedbackCategory,
  message: string,
): Promise<Feedback> {
  const userId = await requireAuth();
  const row = await prisma.feedback.create({
    data: { userId, title, category, message },
    include: { user: { select: { username: true } } },
  });
  return toFeedback(row);
}

export async function fetchUserFeedback(): Promise<Feedback[]> {
  const userId = await requireAuth();
  const rows = await prisma.feedback.findMany({
    where: { userId },
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toFeedback);
}

export async function fetchAllFeedback(): Promise<Feedback[]> {
  await requireAdmin();
  const rows = await prisma.feedback.findMany({
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toFeedback);
}

export async function updateFeedbackStatus(
  id: string,
  status: FeedbackStatus,
  adminNote?: string,
): Promise<void> {
  await requireAdmin();
  await prisma.feedback.update({
    where: { id },
    data: { status, ...(adminNote !== undefined && { adminNote }) },
  });
}

export async function deleteFeedback(id: string): Promise<void> {
  const user = await currentUser();
  const row = await prisma.feedback.findUnique({ where: { id } });
  if (!row) return;
  if (user.role !== "admin" && row.userId !== user.id) throw new Error("Forbidden");
  await prisma.feedback.delete({ where: { id } });
}
