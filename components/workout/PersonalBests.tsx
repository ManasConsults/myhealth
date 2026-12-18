"use client";

import { useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { betterSet, formatDate, toSessions } from "@/components/workout/ExerciseProgression";
import type { WorkoutLogEntry, WorkoutSet } from "@/lib/types";
import { formatSet } from "@/lib/utils";

const VISIBLE_BESTS = 5;

interface PersonalBest {
  exercise: string;
  date: string;
  set: WorkoutSet;
  previous: WorkoutSet;
}

// The best set ever, if it was reached since `from`. Compared with the best before then or, for an
// exercise first done since, with its first session — so doing something once is never a record.
function findBest(log: WorkoutLogEntry[], exercise: string, from: string): PersonalBest | null {
  const all = toSessions(log, exercise).reverse();
  const latest = all.at(-1);
  if (!latest) return null;
  // Seconds and reps can't be ranked against each other
  const sessions = all.filter((s) => (s.best.seconds === undefined) === (latest.best.seconds === undefined));
  const before = sessions.filter((s) => s.date < from);
  const previous = (before.length > 0 ? before : sessions.slice(0, 1)).map((s) => s.best).reduce(betterSet);

  let record: PersonalBest | null = null;
  for (const { date, best } of sessions) {
    if (date >= from && betterSet(record?.set ?? previous, best) === best && best !== previous) {
      record = { exercise, date, set: best, previous };
    }
  }
  return record;
}

interface Props {
  log: WorkoutLogEntry[];
  from: string;
}

export function PersonalBests({ log, from }: Props) {
  const [visible, setVisible] = useState(VISIBLE_BESTS);

  const bests = useMemo(
    () =>
      [...new Set(log.map((e) => e.exerciseName))]
        .map((name) => findBest(log, name, from))
        .filter((best): best is PersonalBest => best !== null)
        .sort((a, b) => b.date.localeCompare(a.date) || a.exercise.localeCompare(b.exercise)),
    [log, from]
  );

  return (
    <Card data-testid="personal-bests">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Trophy className="w-4 h-4 text-chart-3" />Personal Bests
        </CardTitle>
      </CardHeader>
      <CardContent>
        {bests.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No new bests in this period</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {bests.slice(0, visible).map(({ exercise, date, set, previous }) => (
              <li key={exercise} className="flex items-start justify-between gap-3 py-2.5 text-sm tabular-nums">
                <div className="min-w-0">
                  <p className="wrap-break-word">{exercise}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(date)}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-medium">{formatSet(set)}</p>
                  <p className="text-xs text-muted-foreground">was {formatSet(previous)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {bests.length > visible && (
          <Button variant="outline" className="w-full mt-2" onClick={() => setVisible(bests.length)}>
            Show all {bests.length}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
