export type PlanningMode = "guided" | "manual";
export type Goal = "weight_loss" | "muscle_gain" | "maintenance";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type TDEEFormula = "mifflin_st_jeor" | "harris_benedict" | "katch_mcardle";
export type BiologicalSex = "male" | "female";
export type UserRole = "user" | "admin";
export type MealType = "breakfast" | "lunch" | "snacks" | "dinner";
export type UserStatus = "pending" | "approved" | "rejected";
export type ExerciseType = "push" | "pull" | "legs" | "core" | "cardio" | "stretch";
export type FeedbackStatus = "pending" | "in_progress" | "resolved";
export type FeedbackCategory = "bug" | "suggestion" | "other";

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  resolved: "Resolved",
};

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  bug: "Bug Report",
  suggestion: "Suggestion",
  other: "Other",
};

export interface Feedback {
  id: string;
  userId: string;
  username: string;
  title: string;
  category: FeedbackCategory;
  message: string;
  status: FeedbackStatus;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  push: "Push",
  pull: "Pull",
  legs: "Legs",
  core: "Core",
  cardio: "Cardio",
  stretch: "Stretch",
};

export const EXERCISE_TYPE_OPTIONS: ExerciseType[] = ["push", "pull", "legs", "core", "cardio", "stretch"];

export interface PhysicalMetrics {
  weight: number; // kg
  height: number; // cm
  age: number;
  biologicalSex: BiologicalSex;
  activityLevel: ActivityLevel;
  goal: Goal;
}

export interface MacroTargets {
  calories: number;
  protein: number; // g
  carbs: number;   // g
  fat: number;     // g
}

export interface UserProfile {
  id: string;
  email?: string;
  username: string;
  fullName?: string;
  role: UserRole;
  status: UserStatus;
  planningMode: PlanningMode;
  metrics: PhysicalMetrics | null;
  macroTargets: MacroTargets | null;
  onboardingComplete: boolean;
}

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  snacks: "Snacks",
  dinner: "Dinner",
};

export const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "snacks", "dinner"];

export interface FoodEntry {
  id: string;
  userId: string;
  date: string; // ISO date string YYYY-MM-DD
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  mealType: MealType;
  createdAt: string;
}

export interface WaterEntry {
  id: string;
  userId: string;
  date: string;
  amountMl: number;
  createdAt: string;
}

export interface NutritionPlanFood {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface NutritionPlanMeal {
  type: MealType;
  foods: NutritionPlanFood[];
}

export interface NutritionPlan {
  id: string;
  userId: string;
  name: string;
  meals: NutritionPlanMeal[];
  createdAt: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: string;
}

export interface ExerciseLibrary {
  id: string;
  name: string;
  muscleGroup: string;
  type?: ExerciseType;
  instructions?: string;
  createdAt: string;
}

export interface WorkoutSet {
  setNumber: number;
  reps: number;
  weight: number; // kg
  seconds?: number; // held time, for exercises targeted in seconds instead of reps
}

export interface ExerciseTarget {
  unit: "reps" | "seconds";
  min: number;
  max: number;
  perSide?: boolean;
}

export interface ExercisePrescription {
  sets: number;
  target: ExerciseTarget;
  restSeconds?: { min: number; max: number };
  notes?: string;
  setNotes?: string[]; // by set position; "" where a set has no note
}

export interface PlanExercise {
  name: string;
  prescription?: ExercisePrescription;
  alternatives?: Array<{ name: string; target?: ExerciseTarget }>; // target only when it differs, e.g. plank for knee raises
  supersetGroup?: string; // exercises sharing a value within a day are done back to back
}

// What the plan said when the exercise was logged — a copy, so later plan edits leave history alone
export interface LoggedPrescription {
  planName: string;
  planNotes?: string;
  dayNotes?: string;
  supersetWith?: string[];
  exercise?: ExercisePrescription;
}

export interface WorkoutLogEntry {
  id: string;
  userId: string;
  date: string;
  exerciseId: string;
  exerciseName: string;
  sets: WorkoutSet[];
  prescription?: LoggedPrescription;
  completed: boolean;
  startedAt?: string; // ISO timestamp — shared by every entry for this exercise on this date
  endedAt?: string;   // ISO timestamp — set when the exercise is marked done
}

export interface WorkoutDay {
  day: string; // e.g. "Monday", "Push Day"
  label?: string; // e.g. "Chest", "Leg Day", "Pull"
  notes?: string;
  exercises: PlanExercise[];
}

export interface WorkoutPlan {
  id: string;
  userId: string;
  name: string;
  days: WorkoutDay[];
  notes?: string; // guidance for the whole plan: progression, warm-up, deloads
  createdAt: string;
}

export interface GlobalSettings {
  tdeeFormula: TDEEFormula;
}

export const GOAL_LABELS: Record<Goal, string> = {
  weight_loss: "Weight Loss",
  muscle_gain: "Muscle Gain",
  maintenance: "Maintenance",
};

export const EXPORT_SECTIONS = ["workouts", "nutrition", "water", "plans", "profile"] as const;
export type ExportSection = typeof EXPORT_SECTIONS[number];

export const EXPORT_SECTION_LABELS: Record<ExportSection, string> = {
  workouts: "Workouts",
  nutrition: "Nutrition",
  water: "Water",
  plans: "Plans",
  profile: "Profile & targets",
};

// Keeps an export small enough for AI tools to read in one go
export const EXPORT_MAX_DAYS = 365;

export interface ExportOptions {
  from: string; // YYYY-MM-DD
  to: string;   // YYYY-MM-DD
  sections: ExportSection[];
  includePrompt: boolean;
}

export interface ExportResult {
  markdown: string | null; // null when the selection contains nothing to export
  daysWithData: number;
}

export const FOOD_UNIT_OPTIONS =["g", "oz", "ml", "piece", "slice", "serving", "cup", "tbsp", "tsp"] as const;
export type FoodUnit = typeof FOOD_UNIT_OPTIONS[number];

// Fixed gram conversion for weight/volume units — no per-unit input needed
export const UNIT_GRAM_FACTORS: Partial<Record<FoodUnit, number>> = {
  g: 1,
  oz: 28.35,
  ml: 1,
};

// Sensible defaults when user first selects a variable unit
export const VARIABLE_UNIT_DEFAULTS: Partial<Record<FoodUnit, number>> = {
  piece: 100,
  slice: 30,
  serving: 100,
  cup: 240,
  tbsp: 15,
  tsp: 5,
};

export function isVariableUnit(unit: FoodUnit): boolean {
  return !(unit in UNIT_GRAM_FACTORS);
}

export function gramsFromUnit(qty: number, unit: FoodUnit, gramsPerUnit: number): number {
  const factor = UNIT_GRAM_FACTORS[unit];
  return factor !== undefined ? qty * factor : qty * gramsPerUnit;
}

export interface FoodSearchResult {
  fdcId: number;
  name: string;
  brand?: string;
  // values are per 100g
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingUnit: FoodUnit;
  gramsPerServing: number;
}
