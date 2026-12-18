import { LoggedPrescription, WorkoutLogEntry, WorkoutSet } from "@/lib/types";
import { formatPrescription, formatSet } from "@/lib/utils";
import { ChevronRight } from "lucide-react";

function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="min-h-11 md:min-h-8 flex items-center gap-1.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-xs font-medium text-primary">
        <ChevronRight className="w-3.5 h-3.5 shrink-0 transition-transform group-open:rotate-90" />
        <span className="min-w-0 wrap-break-word">{title}</span>
      </summary>
      <div className="pl-5 pb-2 space-y-1.5 text-xs wrap-break-word">{children}</div>
    </details>
  );
}

// ── Target, last session and instructions for one exercise ───────────────────

interface ExerciseGuideProps {
  prescription?: LoggedPrescription;
  howTo?: string; // from the shared exercise library
  last?: { label: string; sets: WorkoutSet[] };
  showSetNotes?: boolean;
}

export function ExerciseGuide({ prescription, howTo, last, showSetNotes = true }: ExerciseGuideProps) {
  const exercise = prescription?.exercise;
  const setNotes = showSetNotes ? exercise?.setNotes : undefined;
  const supersetWith = prescription?.supersetWith;
  const hasInstructions = !!(exercise?.notes || setNotes || howTo);
  if (!exercise && !last && !supersetWith?.length && !hasInstructions) return null;

  return (
    <div className="space-y-1 text-xs" data-testid="exercise-guide">
      {exercise && (
        <p className="flex gap-2"><span className="w-12 shrink-0 text-muted-foreground">Target</span><span className="min-w-0 font-medium">{formatPrescription(exercise)}</span></p>
      )}
      {last && (
        <p className="flex gap-2">
          <span className="w-12 shrink-0 text-muted-foreground">Last</span>
          <span className="min-w-0">{last.label} · <span className="font-medium">{last.sets.map(formatSet).join(", ")}</span></span>
        </p>
      )}
      {!!supersetWith?.length && <p className="text-primary wrap-break-word">Superset with {supersetWith.join(", ")}</p>}
      {hasInstructions && (
        <Disclosure title="Instructions">
          {exercise?.notes && <p className="whitespace-pre-line">{exercise.notes}</p>}
          {setNotes?.map((note, i) => note && <p key={i}><span className="text-muted-foreground">Set {i + 1}:</span> {note}</p>)}
          {howTo && <p className="whitespace-pre-line"><span className="text-muted-foreground">How to:</span> {howTo}</p>}
        </Disclosure>
      )}
    </div>
  );
}

// ── Plan-wide and day guidance ───────────────────────────────────────────────

export function PlanGuidance({ entries }: { entries: WorkoutLogEntry[] }) {
  // Every entry carries its own copy, so identical guidance is shown once
  const guidance = new Map<string, LoggedPrescription>();
  for (const { prescription: p } of entries) {
    if (p && (p.planNotes || p.dayNotes)) guidance.set(JSON.stringify([p.planName, p.planNotes, p.dayNotes]), p);
  }
  return [...guidance].map(([key, p]) => (
    <div key={key} className="rounded-xl border bg-card px-4 py-1" data-testid="plan-guidance">
      <Disclosure title={`${p.planName} guidance`}>
        {p.dayNotes && <p className="whitespace-pre-line">{p.dayNotes}</p>}
        {p.planNotes && <p className="whitespace-pre-line">{p.planNotes}</p>}
      </Disclosure>
    </div>
  ));
}
