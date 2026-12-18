"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dumbbell, Calendar, TrendingUp, Layers, Timer } from "lucide-react";
import type { WorkoutLogEntry } from "@/lib/types";
import { ExerciseProgression } from "@/components/workout/ExerciseProgression";
import { PersonalBests } from "@/components/workout/PersonalBests";
import { BarChart } from "@/components/workout/ReportCharts";
import { exerciseTimes } from "@/components/workout/WorkoutTimer";
import { formatDuration, toLocalISODate } from "@/lib/utils";

type Period = "week" | "month" | "year";

// One bar: the inclusive range of dates it adds up
interface Bucket {
  label: string;
  from: string;
  to: string;
}

interface Props {
  log: WorkoutLogEntry[];
}

function toLocal(s: string): Date {
  return new Date(s + "T00:00:00");
}

function addDays(date: string, days: number): string {
  const d = toLocal(date);
  d.setDate(d.getDate() + days);
  return toLocalISODate(d);
}

function entryVol(e: WorkoutLogEntry): number {
  return e.sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
}

// "Dec 12–18" / "Nov 28 – Dec 4"
function weekLabel(from: string, to: string): string {
  const start = toLocal(from);
  const end = toLocal(to);
  const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return start.getMonth() === end.getMonth() ? `${day(start)}–${end.getDate()}` : `${day(start)} – ${day(end)}`;
}

// Week: 7 days · Month: 4 full weeks · Year: 12 calendar months. Empty ones stay, so gaps in training show.
function periodBuckets(period: Period, today: string): Bucket[] {
  if (period === "week") {
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return { label: toLocal(date).toLocaleDateString("en-US", { weekday: "short" }), from: date, to: date };
    });
  }
  if (period === "month") {
    return Array.from({ length: 4 }, (_, i) => {
      const to = addDays(today, (i - 3) * 7);
      const from = addDays(to, -6);
      return { label: weekLabel(from, to), from, to };
    });
  }
  const now = toLocal(today);
  return Array.from({ length: 12 }, (_, i) => {
    const first = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    return { label: first.toLocaleDateString("en-US", { month: "short" }), from: toLocalISODate(first), to: toLocalISODate(last) };
  });
}

function toBars(buckets: Bucket[], byDate: Map<string, number>) {
  return buckets.map(({ label, from, to }) => ({
    label,
    value: Math.round([...byDate].reduce((sum, [date, value]) => (date >= from && date <= to ? sum + value : sum), 0)),
  }));
}

function summarize(log: WorkoutLogEntry[]) {
  return {
    days: new Set(log.map((e) => e.date)).size,
    volume: Math.round(log.reduce((sum, e) => sum + entryVol(e), 0)),
    sets: log.reduce((sum, e) => sum + e.sets.length, 0),
    exercises: new Set(log.map((e) => e.exerciseName)).size,
  };
}

function Change({ value, unit = "" }: { value: number; unit?: string }) {
  return (
    <p className={`text-xs font-medium tabular-nums ${value > 0 ? "text-success" : "text-muted-foreground"}`} data-testid="change">
      {value === 0 ? "No change" : `${value > 0 ? "+" : "−"}${Math.abs(value).toLocaleString()}${unit}`}
    </p>
  );
}

export function WorkoutReports({ log }: Props) {
  const [period, setPeriod] = useState<Period>("week");

  const today = useMemo(() => toLocalISODate(new Date()), []);
  const buckets = useMemo(() => periodBuckets(period, today), [period, today]);
  const startDate = buckets[0].from;
  const periodDays = Math.round((toLocal(today).getTime() - toLocal(startDate).getTime()) / 86400000) + 1;

  // Logging from a plan fills in sets before they're done, so today counts only what's ticked off.
  // Past days count in full: older workouts were often never ticked.
  const doneLog = useMemo(() => log.filter((e) => e.date < today || (e.date === today && e.completed)), [log, today]);
  const hasUnfinishedToday = log.some((e) => e.date === today && !e.completed);

  const periodLog = useMemo(() => doneLog.filter((e) => e.date >= startDate), [doneLog, startDate]);

  const stats = useMemo(() => summarize(periodLog), [periodLog]);

  // The same number of days just before this period. Only once the log reaches back that far:
  // comparing with days before the first workout would show a huge, meaningless gain.
  const previousStart = addDays(startDate, -periodDays);
  const previous = useMemo(
    () =>
      doneLog.some((e) => e.date <= previousStart)
        ? summarize(doneLog.filter((e) => e.date >= previousStart && e.date < startDate))
        : null,
    [doneLog, previousStart, startDate]
  );

  const volumeBars = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const e of periodLog) byDate.set(e.date, (byDate.get(e.date) ?? 0) + entryVol(e));
    return toBars(buckets, byDate);
  }, [periodLog, buckets]);

  // Gym time per day = sum of finished exercise durations; a timer still running has no length yet.
  // Uses the whole log: timed minutes were spent whether or not the exercise is ticked off.
  const gymMinutesByDate = useMemo(() => {
    const byDate = new Map<string, WorkoutLogEntry[]>();
    for (const e of log) {
      if (e.date >= startDate && e.date <= today) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
    }
    const map = new Map<string, number>();
    for (const [date, entries] of byDate) {
      const minutes = exerciseTimes(entries)
        .filter((t) => t.startedAt && t.endedAt)
        .reduce((sum, t) => sum + (Date.parse(t.endedAt!) - Date.parse(t.startedAt!)) / 60000, 0);
      if (minutes > 0) map.set(date, minutes);
    }
    return map;
  }, [log, startDate, today]);

  const gymBars = useMemo(() => toBars(buckets, gymMinutesByDate), [buckets, gymMinutesByDate]);
  const gymTotalMin = [...gymMinutesByDate.values()].reduce((a, b) => a + b, 0);
  const gymAvgMin = gymMinutesByDate.size ? gymTotalMin / gymMinutesByDate.size : 0;

  if (log.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
        <Dumbbell className="w-10 h-10 mb-3 opacity-30" />
        <p className="font-medium">No workout data yet</p>
        <p className="text-sm mt-1">Log your first workout to see reports</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ExerciseProgression log={doneLog} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
        <h2 className="text-base font-semibold">Training totals</h2>
        <div className="flex gap-1 p-1 rounded-xl bg-muted w-full sm:w-auto sm:inline-flex">
          {(["week", "month", "year"] as Period[]).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={[
                "flex-1 sm:flex-none min-h-11 md:min-h-0 px-4 py-1.5 rounded-lg text-sm font-medium transition-all capitalize",
                period === p
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              {p}
            </button>
          ))}
        </div>
      </div>
      {hasUnfinishedToday && (
        <p className="text-xs text-muted-foreground">Today&apos;s exercises are added once you mark them done.</p>
      )}

      <p className="text-xs text-muted-foreground" data-testid="comparison-note">
        {previous
          ? `Changes are compared with the ${periodDays} days before.`
          : `Changes will show once your log also covers the ${periodDays} days before.`}
      </p>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent>
            <div className="flex items-center gap-2 mb-1">
              <Calendar className="w-4 h-4 text-chart-1" />
              <span className="text-xs text-muted-foreground">Days Trained</span>
            </div>
            <p className="text-2xl font-bold">{stats.days}</p>
            <p className="text-xs text-muted-foreground">of {periodDays} days</p>
            {previous && <Change value={stats.days - previous.days} />}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4 text-chart-2" />
              <span className="text-xs text-muted-foreground">Volume</span>
            </div>
            <p className="text-2xl font-bold">{stats.volume.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground">kg lifted</p>
            {/* No percentage exists against zero */}
            {previous && previous.volume > 0 && <Change value={Math.round((stats.volume / previous.volume - 1) * 100)} unit="%" />}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="flex items-center gap-2 mb-1">
              <Layers className="w-4 h-4 text-chart-3" />
              <span className="text-xs text-muted-foreground">Sets</span>
            </div>
            <p className="text-2xl font-bold">{stats.sets}</p>
            <p className="text-xs text-muted-foreground">logged</p>
            {previous && <Change value={stats.sets - previous.sets} />}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="flex items-center gap-2 mb-1">
              <Dumbbell className="w-4 h-4 text-chart-4" />
              <span className="text-xs text-muted-foreground">Exercises</span>
            </div>
            <p className="text-2xl font-bold">{stats.exercises}</p>
            <p className="text-xs text-muted-foreground">unique</p>
            {previous && <Change value={stats.exercises - previous.exercises} />}
          </CardContent>
        </Card>
      </div>

      <PersonalBests key={period} log={doneLog} from={startDate} />

      {/* Charts are keyed by period so the picked bar starts over at the latest one */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Volume Trend</CardTitle>
        </CardHeader>
        <CardContent>
          {periodLog.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No workouts in this period</p>
          ) : (
            <BarChart key={period} name="Volume" bars={volumeBars} format={(kg) => kg.toLocaleString() + (period === "year" ? " kg" : "")} barClassName="bg-chart-1" />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Timer className="w-4 h-4 text-chart-5" />Gym Time
            </CardTitle>
            {gymMinutesByDate.size > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums" data-testid="gym-avg">
                avg {formatDuration(gymAvgMin * 60000)} · {gymMinutesByDate.size} session{gymMinutesByDate.size === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {gymMinutesByDate.size === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">No timed workouts in this period</p>
          ) : (
            <BarChart key={period} name="Gym time" bars={gymBars} format={(min) => formatDuration(min * 60000)} barClassName="bg-chart-5" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
