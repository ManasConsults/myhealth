"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart } from "@/components/workout/ReportCharts";
import type { ExercisePrescription, WorkoutLogEntry, WorkoutSet } from "@/lib/types";
import { formatSet, formatTarget } from "@/lib/utils";

const CHART_SESSIONS = 10;
const LIST_SESSIONS = 5;

interface Session {
  date: string;
  sets: WorkoutSet[];
  best: WorkoutSet;
  prescription?: ExercisePrescription;
}

// Reps, or seconds for a held exercise
const amount = (set: WorkoutSet) => set.seconds ?? set.reps;
const totalAmount = (sets: WorkoutSet[]) => sets.reduce((sum, s) => sum + amount(s), 0);
const isTimed = (session: Session) => session.best.seconds !== undefined;

// Heaviest set; at equal weight (or none), the one with the most reps or longest hold
export const betterSet = (a: WorkoutSet, b: WorkoutSet) =>
  b.weight > a.weight || (b.weight === a.weight && amount(b) > amount(a)) ? b : a;

export function toSessions(log: WorkoutLogEntry[], exercise: string): Session[] {
  const byDate = new Map<string, WorkoutLogEntry[]>();
  for (const e of log) {
    if (e.exerciseName === exercise && e.sets.length > 0) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, entries]) => {
      const sets = entries.flatMap((e) => e.sets);
      return {
        date,
        sets,
        best: sets.reduce(betterSet),
        prescription: entries.find((e) => e.prescription?.exercise)?.prescription?.exercise,
      };
    });
}

export function formatDate(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
}

function sessionTotals(session: Session): string {
  const { sets } = session;
  const volume = Math.round(sets.reduce((sum, s) => sum + s.weight * s.reps, 0));
  return [
    `${sets.length} set${sets.length === 1 ? "" : "s"}`,
    `${totalAmount(sets)} ${isTimed(session) ? "s" : "reps"}`,
    ...(volume > 0 ? [`${volume.toLocaleString()} kg`] : []),
  ].join(" · ");
}

// Weight change since the session before or, at the same weight, the change in total reps or seconds
function change(session: Session, previous: Session | undefined): { value: number; unit: string } | null {
  if (!previous) return null;
  // Rounded because 77.3 - 75.1 isn't exactly 2.2 in floating point
  const weight = Math.round((session.best.weight - previous.best.weight) * 100) / 100;
  if (weight !== 0) return { value: weight, unit: "kg" };
  if (isTimed(session) !== isTimed(previous)) return null;
  const total = totalAmount(session.sets) - totalAmount(previous.sets);
  return total === 0 ? null : { value: total, unit: isTimed(session) ? "s" : "reps" };
}

// Double progression: stay at a weight until every planned set reaches the top of the range
function nextStep({ sets, best, prescription }: Session): { ready: boolean; text: string } | null {
  if (!prescription) return null;
  const { target } = prescription;
  if (sets.some((s) => (s.seconds !== undefined) !== (target.unit === "seconds"))) return null;
  const planned = Math.max(prescription.sets, sets.length);
  const atTop = sets.filter((s) => amount(s) >= target.max).length;
  const top = `${target.max} ${target.unit === "seconds" ? "s" : "reps"}`;
  if (atTop < planned) {
    return { ready: false, text: `${atTop} of ${planned} sets reached ${top}. ${best.weight > 0 ? "Stay at this weight" : "Keep going"} until they all do.` };
  }
  return { ready: true, text: `All ${planned} sets reached ${top}. ${best.weight > 0 ? "Add weight" : "Make it harder"} next time.` };
}

// The session that holds the all-time best set; when it's been matched since, the first to reach it.
// Only sessions measured like the latest one count, as seconds and reps can't be ranked together.
function bestSession(sessions: Session[]): Session {
  return sessions
    .filter((s) => isTimed(s) === isTimed(sessions[0]))
    .reduceRight((best, s) => (betterSet(best.best, s.best) === s.best ? s : best));
}

function Headline({ label, session }: { label: string; session: Session }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold tabular-nums">{formatSet(session.best)}</p>
      <p className="text-xs text-muted-foreground">{formatDate(session.date)}</p>
    </div>
  );
}

interface Props {
  log: WorkoutLogEntry[];
}

export function ExerciseProgression({ log }: Props) {
  const [selected, setSelected] = useState("");

  // Most recently trained first
  const names = useMemo(() => {
    const lastDate = new Map<string, string>();
    for (const e of log) {
      if (e.sets.length > 0 && e.date > (lastDate.get(e.exerciseName) ?? "")) lastDate.set(e.exerciseName, e.date);
    }
    return [...lastDate.entries()]
      .sort(([nameA, a], [nameB, b]) => b.localeCompare(a) || nameA.localeCompare(nameB))
      .map(([name]) => name);
  }, [log]);

  const exercise = names.includes(selected) ? selected : names[0];
  const sessions = useMemo(() => (exercise ? toSessions(log, exercise) : []), [log, exercise]);

  return (
    <Card data-testid="exercise-progression">
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="text-base">Exercise Progression</CardTitle>
          {exercise && (
            <select
              aria-label="Exercise"
              value={exercise}
              onChange={(e) => setSelected(e.target.value)}
              className="w-full min-w-0 sm:w-auto sm:max-w-64 text-base sm:text-sm border border-input rounded-lg px-3 bg-background min-h-11 md:h-9 md:min-h-0"
            >
              {names.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Mark an exercise as done to see your progress</p>
        ) : (
          // Keyed so the picked point and "Show more" start over with each exercise
          <ProgressionDetails key={exercise} sessions={sessions} />
        )}
      </CardContent>
    </Card>
  );
}

function ProgressionDetails({ sessions }: { sessions: Session[] }) {
  const [visible, setVisible] = useState(LIST_SESSIONS);
  const latest = sessions[0];
  const step = nextStep(latest);
  const charted = sessions.slice(0, CHART_SESSIONS).reverse();
  const weighted = charted.some((s) => s.best.weight > 0);
  const metric = weighted ? "Heaviest set (kg)" : isTimed(latest) ? "Longest hold (s)" : "Most reps in a set";

  return (
    <div className="space-y-5">
      <div>
        <div className="grid grid-cols-2 gap-3">
          <div data-testid="best-set"><Headline label="Best set ever" session={bestSession(sessions)} /></div>
          <div data-testid="last-session"><Headline label="Last session" session={latest} /></div>
        </div>
        {latest.prescription && (
          <p className="text-sm text-muted-foreground mt-3">Target {latest.prescription.sets} × {formatTarget(latest.prescription.target)}</p>
        )}
        {step && <p className={`text-sm mt-1 ${step.ready ? "font-medium text-success" : ""}`}>{step.text}</p>}
      </div>

      {charted.length > 1 ? (
        <div>
          <p className="text-xs text-muted-foreground mb-1">{metric}, last {charted.length} sessions</p>
          <LineChart
            points={charted.map((s) => ({
              label: formatDate(s.date),
              value: weighted ? s.best.weight : amount(s.best),
              detail: formatSet(s.best),
            }))}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Do this exercise once more to see a trend.</p>
      )}

      <div>
        <ul className="divide-y divide-border/60" data-testid="session-list">
          {sessions.slice(0, visible).map((s, i) => {
            const diff = change(s, sessions[i + 1]);
            return (
              <li key={s.date} className="flex items-start justify-between gap-3 py-2.5 text-sm tabular-nums">
                <div className="min-w-0">
                  <p>{formatDate(s.date)}</p>
                  <p className="text-xs text-muted-foreground">{sessionTotals(s)}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-medium">{formatSet(s.best)}</p>
                  {diff && (
                    // A drop stays neutral: a lighter day with more reps isn't a failure
                    <p className={`text-xs ${diff.value > 0 ? "text-success" : "text-muted-foreground"}`}>
                      {diff.value > 0 ? "+" : "−"}{Math.abs(diff.value)} {diff.unit}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {sessions.length > visible && (
          <Button variant="outline" className="w-full mt-2" onClick={() => setVisible((v) => v + CHART_SESSIONS)}>
            Show more
          </Button>
        )}
      </div>
    </div>
  );
}
