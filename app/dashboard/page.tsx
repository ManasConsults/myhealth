"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { MacroDonut } from "@/components/MacroDonut";
import { useAuth } from "@/lib/auth-context";
import { fetchFoodLog, fetchWorkoutLog } from "@/lib/actions";
import { useDailyTotals, useRemainingMacros } from "@/hooks/useCalculations";
import { FoodEntry, GOAL_LABELS, WorkoutLogEntry } from "@/lib/types";
import { formatDuration, formatElapsed, formatSet, toLocalISODate } from "@/lib/utils";
import { dayTiming, useNow } from "@/components/workout/WorkoutTimer";
import { Apple, Dumbbell, Flame, Target, Timer } from "lucide-react";

const MACRO_COLORS = {
  protein: "var(--chart-1)",
  carbs: "var(--chart-3)",
  fat: "var(--chart-4)",
};

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [workoutLog, setWorkoutLog] = useState<WorkoutLogEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const today = toLocalISODate(new Date());

  useEffect(() => {
    if (user && !user.onboardingComplete) router.replace("/onboarding");
  }, [user, router]);

  useEffect(() => {
    if (user) {
      void Promise.all([
        fetchFoodLog(today).then(setEntries),
        fetchWorkoutLog(today).then(setWorkoutLog),
      ]).finally(() => setLoaded(true));
    }
  }, [user, today]);

  const totals = useDailyTotals(entries);
  const remaining = useRemainingMacros(user?.macroTargets ?? null, totals);
  const gymRunning = workoutLog.some((e) => e.startedAt && !e.endedAt);
  const now = useNow(gymRunning);
  const gym = dayTiming(workoutLog, now);

  if (!user) return null;
  if (!loaded) return <div className="max-w-4xl mx-auto"><LoadingSkeleton /></div>;

  const calorieTarget = user.macroTargets?.calories ?? 0;
  const caloriePct = calorieTarget > 0 ? Math.min(100, (totals.calories / calorieTarget) * 100) : 0;
  const totalSets = workoutLog.reduce((sum, e) => sum + e.sets.length, 0);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="animate-fade-up" style={{ animationDelay: "0ms" }}>
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground mb-0.5">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </p>
        <h1 className="text-2xl font-bold tracking-tight">Good day, {user.username}</h1>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            icon: <Flame className="w-4 h-4" />,
            iconClass: "text-chart-3 bg-chart-3/10",
            label: "Calories left",
            value: remaining ? `${remaining.calories}` : "—",
            sub: calorieTarget > 0 ? `of ${calorieTarget} kcal` : "no target set",
            delay: 40,
          },
          {
            icon: <Target className="w-4 h-4" />,
            iconClass: "text-primary bg-primary/10",
            label: "Goal",
            value: user.metrics?.goal ? GOAL_LABELS[user.metrics.goal] : "—",
            sub: "active goal",
            delay: 60,
          },
          {
            icon: <Apple className="w-4 h-4" />,
            iconClass: "text-chart-2 bg-chart-2/10",
            label: "Foods logged",
            value: `${entries.length}`,
            sub: "today",
            delay: 80,
          },
          {
            icon: <Dumbbell className="w-4 h-4" />,
            iconClass: "text-chart-5 bg-chart-5/10",
            label: "Exercises",
            value: `${workoutLog.length}`,
            sub: totalSets > 0 ? `${totalSets} sets today` : "none logged",
            delay: 100,
          },
        ].map((stat) => (
          <div key={stat.label} className="animate-fade-up" style={{ animationDelay: `${stat.delay}ms` }}>
            <Card>
              <CardContent>
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center mb-2 ${stat.iconClass}`}>
                  {stat.icon}
                </div>
                <p className="text-xs text-muted-foreground leading-tight">{stat.label}</p>
                <p className="text-lg font-bold leading-tight mt-0.5 truncate">{stat.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{stat.sub ?? " "}</p>
              </CardContent>
            </Card>
          </div>
        ))}
      </div>

      {/* Calorie progress */}
      <div className="animate-fade-up" style={{ animationDelay: "120ms" }}>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">Daily Calories</CardTitle>
              <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                {totals.calories} / {calorieTarget > 0 ? calorieTarget : "—"} kcal
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress aria-label="Daily calories" value={caloriePct} className="h-2.5" />
            <p className="text-xs text-muted-foreground">{Math.round(caloriePct)}% of daily target</p>
          </CardContent>
        </Card>
      </div>

      {/* Macro donuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-fade-up" style={{ animationDelay: "140ms" }}>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Consumed</CardTitle>
          </CardHeader>
          <CardContent className="flex justify-center">
            <MacroDonut
              center={`${totals.calories}`}
              slices={[
                { label: "Protein", value: totals.protein, color: MACRO_COLORS.protein },
                { label: "Carbs", value: totals.carbs, color: MACRO_COLORS.carbs },
                { label: "Fat", value: totals.fat, color: MACRO_COLORS.fat },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Remaining</CardTitle>
          </CardHeader>
          <CardContent className="flex justify-center">
            {remaining ? (
              <MacroDonut
                center={`${remaining.calories}`}
                slices={[
                  { label: "Protein", value: remaining.protein, color: MACRO_COLORS.protein },
                  { label: "Carbs", value: remaining.carbs, color: MACRO_COLORS.carbs },
                  { label: "Fat", value: remaining.fat, color: MACRO_COLORS.fat },
                ]}
              />
            ) : (
              <p className="text-sm text-muted-foreground py-8 text-center">Set up your profile to see targets.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Workout log */}
      <div className="animate-fade-up" style={{ animationDelay: "160ms" }}>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">Today&apos;s Workout</CardTitle>
              <span className="text-xs text-muted-foreground">
                {workoutLog.length > 0 ? `${workoutLog.length} exercise${workoutLog.length === 1 ? "" : "s"} · ${totalSets} sets` : "No workout logged"}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            {gym.firstStart && (
              <div className="flex items-center gap-2 mb-3 text-sm" data-testid="dashboard-gym-time">
                <Timer className={`w-4 h-4 ${gym.running ? "text-primary" : "text-muted-foreground"}`} />
                <span className="text-muted-foreground">{gym.running ? "At the gym" : "Time at gym"}</span>
                <span className="font-semibold tabular-nums">{gym.running ? formatElapsed(gym.totalMs) : formatDuration(gym.totalMs)}</span>
              </div>
            )}
            {workoutLog.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No exercises logged yet today.
              </p>
            ) : (
              <ul className="space-y-2">
                {workoutLog.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 py-1.5 border-b last:border-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-1.5 rounded-md bg-chart-5/10 shrink-0">
                        <Dumbbell className="w-3.5 h-3.5 text-chart-5" />
                      </div>
                      <span className="text-sm font-medium min-w-0 wrap-break-word">{entry.exerciseName}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-semibold tabular-nums">{entry.sets.length}</span>
                      <span className="text-xs text-muted-foreground ml-1">
                        {entry.sets.length === 1 ? "set" : "sets"}
                      </span>
                      {entry.sets.length > 0 && (
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatSet(entry.sets[entry.sets.length - 1])}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick actions — icon stacks above the text on narrow phones so labels don't wrap word by word; h-full keeps both cards equal height */}
      <div className="grid grid-cols-2 gap-3 animate-fade-up" style={{ animationDelay: "180ms" }}>
        <Link href="/dashboard/nutrition" className="h-full rounded-xl">
          <Card className="h-full justify-center">
            <CardContent className="flex flex-col items-start sm:flex-row sm:items-center gap-3">
              <div className="p-2 rounded-xl bg-chart-2/10 shrink-0">
                <Apple className="w-5 h-5 text-chart-2" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">Log Food</p>
                <p className="text-xs text-muted-foreground">Track nutrition</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link href="/dashboard/workout" className="h-full rounded-xl">
          <Card className="h-full justify-center">
            <CardContent className="flex flex-col items-start sm:flex-row sm:items-center gap-3">
              <div className="p-2 rounded-xl bg-chart-5/10 shrink-0">
                <Dumbbell className="w-5 h-5 text-chart-5" />
              </div>
              <div>
                <p className="text-sm font-semibold leading-tight">Log Workout</p>
                <p className="text-xs text-muted-foreground">Record training</p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>
    </div>
  );
}
