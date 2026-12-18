"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { DeleteButton } from "@/components/DeleteButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DayNav } from "@/components/DayNav";
import { clearWorkoutLogForDate, logWorkout, logWorkoutsBatch, removeWorkoutLogEntry, setWorkoutExerciseCompleted, updateWorkoutLogEntry } from "@/lib/actions";
import { ExerciseLibrary, ExercisePrescription, LoggedPrescription, PlanExercise, WorkoutLogEntry, WorkoutPlan, WorkoutSet } from "@/lib/types";
import { ExerciseGuide, PlanGuidance } from "@/components/workout/ExerciseGuide";
import { ExerciseTimeLabel, ExerciseTimer, ForgottenWorkoutBanner, GymTimeBar, dayTiming, useNow } from "@/components/workout/WorkoutTimer";
import { formatPrescription, formatSet, toLocalISODate } from "@/lib/utils";
import { BookOpen, Check, CheckCircle2, ChevronLeft, Circle, ChevronRight, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { ExerciseType, EXERCISE_TYPE_LABELS, EXERCISE_TYPE_OPTIONS } from "@/lib/types";

// ── Constants ────────────────────────────────────────────────────────────────

const JS_DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ACTION_CLS = "grow basis-2/5 sm:grow-0 sm:basis-auto sm:order-none gap-1.5";
const CAL_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function setsKey(day: string, exercise: string) {
  return `${day}::${exercise}`;
}

// The planned number of sets, starting from what was lifted last time
function plannedSets(prescription?: ExercisePrescription, last?: WorkoutSet[]): WorkoutSet[] {
  const target = prescription?.target;
  return Array.from({ length: prescription?.sets ?? last?.length ?? 3 }, (_, i) => {
    const prev = last?.[i] ?? last?.at(-1);
    const base = { setNumber: i + 1, weight: prev?.weight ?? 0 };
    return target?.unit === "seconds"
      ? { ...base, reps: 0, seconds: prev?.seconds ?? target.min }
      : { ...base, reps: prev?.reps || (target?.min ?? 10) };
  });
}

// The exercise actually being done: the planned one, or the alternative picked in its place
function resolveExercise(ex: PlanExercise, choice?: string): { name: string; prescription?: ExercisePrescription } {
  const alternative = ex.alternatives?.find((a) => a.name === choice);
  if (!alternative) return { name: ex.name, prescription: ex.prescription };
  return {
    name: alternative.name,
    prescription: alternative.target ? { sets: 3, ...ex.prescription, target: alternative.target } : ex.prescription,
  };
}

function withAddedSet(sets: WorkoutSet[]): WorkoutSet[] {
  const last = sets.at(-1) ?? { reps: 10, weight: 60 };
  return [...sets, { ...last, setNumber: sets.length + 1 }];
}

function fmtDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });
}

interface ExerciseGroup {
  name: string;
  entries: WorkoutLogEntry[];
  completed: boolean;
  startedAt?: string;
  endedAt?: string;
  prescription?: LoggedPrescription;
}

// In progress first (latest start on top), then still to do in plan order with extras after, then finished
// in the order they were finished. `log` is the day's entries in the order they were added.
function orderForDay(groups: ExerciseGroup[], log: WorkoutLogEntry[]): ExerciseGroup[] {
  const planPosition = ({ name }: ExerciseGroup) => {
    const index = log.findIndex((e) => e.exerciseName === name && e.prescription);
    return index === -1 ? log.length : index;
  };
  const unfinished = groups.filter((g) => !g.completed);
  // ISO-8601 UTC strings sort chronologically
  const running = unfinished
    .filter((g) => g.startedAt && !g.endedAt)
    .sort((a, b) => b.startedAt!.localeCompare(a.startedAt!));
  const toDo = unfinished.filter((g) => !running.includes(g)).sort((a, b) => planPosition(a) - planPosition(b));
  const finished = groups
    .filter((g) => g.completed)
    .sort((a, b) => (a.endedAt ?? "").localeCompare(b.endedAt ?? ""));
  // Superset partners are alternated with the running exercise, so they sit directly below it
  const withPartners = running.flatMap((g) => [
    g,
    ...[...running, ...toDo].filter((other) => other.prescription?.supersetWith?.includes(g.name)),
  ]);
  return [...new Set([...withPartners, ...toDo, ...finished])];
}

// ── Types ────────────────────────────────────────────────────────────────────

type SetsMap = Record<string, WorkoutSet[]>;

interface Props {
  log: WorkoutLogEntry[];
  plans: WorkoutPlan[];
  exerciseLibrary: ExerciseLibrary[];
  onUpdate: () => void;
}

// ── Component ────────────────────────────────────────────────────────────────

export function ExerciseLogger({ log, plans, exerciseLibrary, onUpdate }: Props) {
  const today = toLocalISODate(new Date());

  // Ad-hoc dialog
  const [open, setOpen] = useState(false);
  const [exerciseName, setExerciseName] = useState("");
  const [exerciseType, setExerciseType] = useState<ExerciseType | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [sets, setSets] = useState<WorkoutSet[]>([{ setNumber: 1, reps: 8, weight: 60 }]);

  // Edit dialog
  const [editEntry, setEditEntry] = useState<WorkoutLogEntry | null>(null);
  const [editSets, setEditSets] = useState<WorkoutSet[]>([]);

  // Clear day confirmation
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Plan log sheet
  const [planOpen, setPlanOpen] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  // When today is a rest day, user can pick a plan day to borrow exercises from — still logged for today
  const [borrowDay, setBorrowDay] = useState<string | null>(null);
  const [setsMap, setSetsMap] = useState<SetsMap>({});
  // Alternatives picked in place of planned exercises, by the same keys as setsMap
  const [choices, setChoices] = useState<Record<string, string>>({});

  // Copy-from-day sheet
  const [copyOpen, setCopyOpen] = useState(false);
  const [copySourceDate, setCopySourceDate] = useState<string | null>(null);
  const [copySelectedIds, setCopySelectedIds] = useState<Set<string>>(new Set());

  // Date state
  const [selectedDate, setSelectedDate] = useState(today);
  const [displayMonth, setDisplayMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  // Native date input ref for mobile picker

  // Starting an exercise moves its card to the top once the log reloads; the page follows it there
  const listRef = useRef<HTMLDivElement>(null);
  const followStarted = useRef(false);
  useEffect(() => {
    if (!followStarted.current) return;
    followStarted.current = false;
    listRef.current?.firstElementChild?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [log]);

  const [isPending, startTransition] = useTransition();

  // ── Date navigation ────────────────────────────────────────────

  function selectDay(val: string) {
    setSelectedDate(val);
    const d = new Date(`${val}T00:00:00`);
    setDisplayMonth({ year: d.getFullYear(), month: d.getMonth() });
  }

  // ── Ad-hoc log ─────────────────────────────────────────────────

  function addSet() {
    setSets((p) => [...p, { setNumber: p.length + 1, reps: 8, weight: 60 }]);
  }

  function removeSet(idx: number) {
    setSets((p) => p.filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 })));
  }

  function updateSet(idx: number, field: keyof WorkoutSet, val: number) {
    setSets((p) => p.map((s, i) => (i === idx ? { ...s, [field]: val } : s)));
  }

  function handleLog(e: React.BaseSyntheticEvent) {
    e.preventDefault();
    startTransition(async () => {
      await logWorkout(exerciseName, sets, selectedDate, exerciseType ?? undefined);
      setExerciseName("");
      setExerciseType(null);
      setSets([{ setNumber: 1, reps: 8, weight: 60 }]);
      setOpen(false);
      onUpdate();
    });
  }

  function handleDeleteEntry(id: string) {
    startTransition(async () => {
      await removeWorkoutLogEntry(id);
      onUpdate();
    });
  }

  function handleClearDay() {
    setConfirmClearOpen(true);
  }

  function handleClearDayConfirmed() {
    setConfirmClearOpen(false);
    startTransition(async () => {
      await clearWorkoutLogForDate(selectedDate);
      onUpdate();
    });
  }

  function handleToggleCompleted(name: string, completed: boolean) {
    startTransition(async () => {
      await setWorkoutExerciseCompleted(selectedDate, name, completed);
      onUpdate();
    });
  }

  function openEdit(entry: WorkoutLogEntry) {
    setEditEntry(entry);
    setEditSets(entry.sets.map((s) => ({ ...s })));
  }

  function handleEditSave(e: React.BaseSyntheticEvent) {
    e.preventDefault();
    if (!editEntry) return;
    startTransition(async () => {
      await updateWorkoutLogEntry(editEntry.id, editSets);
      setEditEntry(null);
      onUpdate();
    });
  }

  function handleEditSaveAndComplete() {
    if (!editEntry) return;
    const { id, date, exerciseName: name } = editEntry;
    startTransition(async () => {
      await updateWorkoutLogEntry(id, editSets);
      await setWorkoutExerciseCompleted(date, name, true);
      setEditEntry(null);
      onUpdate();
    });
  }

  function addEditSet() {
    setEditSets(withAddedSet);
  }

  function removeEditSet(idx: number) {
    setEditSets((p) => p.filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 })));
  }

  function updateEditSet(idx: number, field: keyof WorkoutSet, val: number) {
    setEditSets((p) => p.map((s, i) => (i === idx ? { ...s, [field]: val } : s)));
  }

  // ── Plan log ───────────────────────────────────────────────────

  function buildSetsMap(planId: string, borrow?: string | null): SetsMap {
    if (!borrow) return {};
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return {};
    const planDay = plan.days.find((d) => d.day === borrow);
    if (!planDay) return {};
    const map: SetsMap = {};
    for (const ex of planDay.exercises) {
      map[setsKey(borrow, ex.name)] = plannedSets(ex.prescription, lastSessionByExercise[ex.name]?.sets);
    }
    return map;
  }

  function defaultBorrowForDate(planId: string, date: string): string | null {
    const dayName = JS_DAY_NAMES[new Date(date + "T00:00:00").getDay()];
    const plan = plans.find((p) => p.id === planId);
    return plan?.days.find((d) => d.day === dayName)?.day ?? null;
  }

  function openPlanSheet() {
    const first = plans[0];
    if (!first) return;
    const borrow = defaultBorrowForDate(first.id, selectedDate);
    setSelectedPlanId(first.id);
    setBorrowDay(borrow);
    setSetsMap(buildSetsMap(first.id, borrow));
    setChoices({});
    setPlanOpen(true);
  }

  function handlePlanSelect(planId: string) {
    const borrow = defaultBorrowForDate(planId, selectedDate);
    setSelectedPlanId(planId);
    setBorrowDay(borrow);
    setSetsMap(buildSetsMap(planId, borrow));
    setChoices({});
  }

  function handleBorrowDaySelect(day: string) {
    setBorrowDay(day);
    setSetsMap(buildSetsMap(selectedPlanId, day));
    setChoices({});
  }

  function chooseExercise(day: string, ex: PlanExercise, choice: string) {
    const key = setsKey(day, ex.name);
    const { name, prescription } = resolveExercise(ex, choice);
    setChoices((p) => ({ ...p, [key]: choice }));
    setSetsMap((p) => ({ ...p, [key]: plannedSets(prescription, lastSessionByExercise[name]?.sets) }));
  }

  function addExSet(day: string, ex: string) {
    const key = setsKey(day, ex);
    setSetsMap((p) => ({ ...p, [key]: withAddedSet(p[key] ?? []) }));
  }

  function removeExSet(day: string, ex: string, idx: number) {
    const key = setsKey(day, ex);
    setSetsMap((p) => ({
      ...p,
      [key]: (p[key] ?? []).filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 })),
    }));
  }

  function updateExSet(day: string, ex: string, idx: number, field: keyof WorkoutSet, val: number) {
    const key = setsKey(day, ex);
    setSetsMap((p) => ({
      ...p,
      [key]: (p[key] ?? []).map((s, i) => (i === idx ? { ...s, [field]: val } : s)),
    }));
  }

  function handleLogFromPlan(e: React.BaseSyntheticEvent) {
    e.preventDefault();
    const plan = plans.find((p) => p.id === selectedPlanId);
    if (!plan) return;
    const sourceDay = borrowDay ?? selectedDayName;
    const planDay = plan.days.find((d) => d.day === sourceDay);
    if (!planDay) return;
    const resolved = planDay.exercises.map((ex) => {
      const key = setsKey(sourceDay, ex.name);
      return { ...resolveExercise(ex, choices[key]), sets: setsMap[key] ?? [], supersetGroup: ex.supersetGroup };
    });
    const entries = resolved.filter((ex) => ex.sets.length > 0).map((ex) => ({
      exerciseName: ex.name,
      sets: ex.sets,
      date: selectedDate,
      prescription: {
        planName: plan.name,
        planNotes: plan.notes,
        dayNotes: planDay.notes,
        supersetWith: ex.supersetGroup
          ? resolved.filter((other) => other !== ex && other.supersetGroup === ex.supersetGroup).map((other) => other.name)
          : undefined,
        exercise: ex.prescription,
      },
    }));
    startTransition(async () => {
      await logWorkoutsBatch(entries);
      setPlanOpen(false);
      onUpdate();
    });
  }

  // ── Copy from day ──────────────────────────────────────────────

  function selectCopySource(date: string) {
    setCopySourceDate(date);
    setCopySelectedIds(new Set(log.filter((e) => e.date === date).map((e) => e.id)));
  }

  function openCopySheet() {
    // Most recent session before the selected date is the likeliest one to repeat
    const initial = copySourceDates.find((d) => d < selectedDate) ?? copySourceDates[0];
    if (!initial) return;
    selectCopySource(initial);
    setCopyOpen(true);
  }

  function toggleCopyEntry(id: string) {
    setCopySelectedIds((p) => {
      const next = new Set(p);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleCopy(e: React.BaseSyntheticEvent) {
    e.preventDefault();
    const copied = copySourceEntries.filter((entry) => copySelectedIds.has(entry.id));
    const entries = copied.map(({ exerciseName: name, sets: copiedSets, prescription }) => ({
      exerciseName: name,
      sets: copiedSets,
      date: selectedDate,
      prescription: prescription && {
        ...prescription,
        supersetWith: prescription.supersetWith?.filter((other) => copied.some((c) => c.exerciseName === other)),
      },
    }));
    if (!entries.length) return;
    startTransition(async () => {
      await logWorkoutsBatch(entries);
      setCopyOpen(false);
      onUpdate();
    });
  }

  // ── Calendar ───────────────────────────────────────────────────

  const { year, month } = displayMonth;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const totalCells = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;
  const datesWithEntries = new Set(log.map((e) => e.date));

  function isoDate(day: number) {
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // ── Exercise autocomplete ──────────────────────────────────────

  const suggestions = exerciseLibrary
    .filter((ex) => ex.name.toLowerCase().includes(exerciseName.toLowerCase()))
    .slice(0, 8);

  // ── Derived ────────────────────────────────────────────────────

  const selectedLabel = selectedDate === today ? "Today" : fmtDate(selectedDate);
  const selectedDayName = JS_DAY_NAMES[new Date(selectedDate + "T00:00:00").getDay()];
  const filteredLog = log.filter((e) => e.date === selectedDate);
  const grouped = filteredLog.reduce<Record<string, WorkoutLogEntry[]>>((acc, e) => {
    acc[e.exerciseName] = acc[e.exerciseName] ?? [];
    acc[e.exerciseName].push(e);
    return acc;
  }, {});
  const groupedList = orderForDay(
    Object.entries(grouped).map(([name, entries]) => {
      // Times are written to every entry of the exercise at once; entries logged afterwards have none yet
      const timed = entries.find((e) => e.startedAt || e.endedAt);
      return { name, entries, completed: entries.every((e) => e.completed), startedAt: timed?.startedAt, endedAt: timed?.endedAt, prescription: entries.find((e) => e.prescription)?.prescription };
    }),
    filteredLog,
  );

  const editGroup = groupedList.find((g) => g.name === editEntry?.exerciseName);

  const timerRunning =groupedList.some((g) => g.startedAt && !g.endedAt);
  const now = useNow(timerRunning);
  const timing = dayTiming(filteredLog, now);

  const lastSessionByExercise = log
    .filter((e) => e.date < selectedDate)
    .reduce<Record<string, { date: string; sets: WorkoutSet[] }>>((acc, e) => {
      const prev = acc[e.exerciseName];
      if (!prev || e.date > prev.date) {
        acc[e.exerciseName] = { date: e.date, sets: [...e.sets] };
      } else if (e.date === prev.date) {
        acc[e.exerciseName] = { date: prev.date, sets: [...prev.sets, ...e.sets] };
      }
      return acc;
    }, {});

  function guideProps(name: string) {
    const last = lastSessionByExercise[name];
    return {
      howTo: exerciseLibrary.find((ex) => ex.name === name)?.instructions,
      last: last && { label: fmtDate(last.date), sets: last.sets },
    };
  }

  const copySourceDates = [...datesWithEntries].filter((d) => d !== selectedDate).sort().reverse();
  const copySourceEntries = copySourceDate ? log.filter((e) => e.date === copySourceDate) : [];

  const selectedPlan = plans.find((p) => p.id === selectedPlanId);
  const activeTodaySource = borrowDay
    ? (selectedPlan?.days.find((d) => d.day === borrowDay) ?? null)
    : null;

  // ── Render ─────────────────────────────────────────────────────

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:items-start">

      {/* ── Left: log ─────────────────────────────────────────── */}
      <div className="flex-1 min-w-0 space-y-4">

        <DayNav date={selectedDate} label={selectedLabel} max={today} onChange={selectDay} />

        {/* Header */}
        {/* Mobile: the tab and the date bar already say what this is, so the actions get the space, two per row.
            sm+: one right-aligned row that wraps under the title when the column is narrow. */}
        <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-3">
          <div className="sr-only sm:not-sr-only min-w-0">
            <h2 className="font-semibold">Exercise Log</h2>
            <p className="text-xs text-muted-foreground">{selectedLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
            {filteredLog.length > 0 && (
              <Button variant="ghost" size="sm" className={`${ACTION_CLS} order-4 text-muted-foreground hover:text-destructive hover:bg-destructive/10`} onClick={handleClearDay} disabled={isPending}>
                <Trash2 className="w-3.5 h-3.5" />Clear day
              </Button>
            )}
            {copySourceDates.length > 0 && (
              <Button variant="outline" size="sm" className={`${ACTION_CLS} order-3`} onClick={openCopySheet}>
                <Copy className="w-3.5 h-3.5" />Copy Day
              </Button>
            )}
            {plans.length > 0 && (
              <Button variant="outline" size="sm" className={`${ACTION_CLS} order-2`} onClick={openPlanSheet}>
                <BookOpen className="w-3.5 h-3.5" />Log from Plan
              </Button>
            )}
            <Button size="sm" className={`${ACTION_CLS} order-1`} onClick={() => setOpen(true)}>
              <Plus className="w-4 h-4" />Log Exercise
            </Button>
          </div>
        </div>

        <ForgottenWorkoutBanner log={log} today={today} now={now} onUpdate={onUpdate} />

        <GymTimeBar timing={timing} />

        <PlanGuidance entries={filteredLog} />

        {/* ── Ad-hoc dialog ──────────────────────────────────── */}
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setExerciseName(""); setExerciseType(null); setShowSuggestions(false); } }}>
          <DialogContent>
            <DialogHeader><DialogTitle>Log Exercise — {selectedLabel}</DialogTitle></DialogHeader>
            <form onSubmit={handleLog} className="space-y-4 mt-2">
              <div className="space-y-1.5">
                <Label htmlFor="exercise-name">Exercise</Label>
                <div className="relative">
                  <Input id="exercise-name"
                    value={exerciseName}
                    onChange={(e) => { setExerciseName(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    placeholder="e.g. Bench Press"
                    autoComplete="off"
                    required
                  />
                  {showSuggestions && exerciseName.length > 0 && suggestions.length > 0 && (
                    <div className="absolute z-50 w-full top-full mt-1 rounded-lg border bg-popover shadow-md max-h-48 overflow-y-auto">
                      {suggestions.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          onMouseDown={() => { setExerciseName(ex.name); setShowSuggestions(false); if (ex.type) setExerciseType(ex.type); }}
                          className="w-full text-left px-3 py-2.5 text-sm hover:bg-muted transition-colors flex items-center justify-between gap-2"
                        >
                          <span>{ex.name}</span>
                          {ex.type ? (
                            <span className="text-xs text-muted-foreground shrink-0">{EXERCISE_TYPE_LABELS[ex.type]}</span>
                          ) : ex.muscleGroup ? (
                            <span className="text-xs text-muted-foreground shrink-0">{ex.muscleGroup}</span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Type <span className="text-muted-foreground font-normal">(optional)</span></Label>
                <div className="flex gap-2 flex-wrap">
                  {EXERCISE_TYPE_OPTIONS.map((type) => (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={exerciseType === type}
                    onClick={() => setExerciseType(exerciseType === type ? null : type)}
                      className={[
                        "min-w-11 min-h-11 md:min-h-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all border",
                        exerciseType === type
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-transparent text-muted-foreground border-border hover:border-primary/30 hover:text-foreground",
                      ].join(" ")}
                    >
                      {EXERCISE_TYPE_LABELS[type]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Sets</Label>
                {sets.map((set, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{set.setNumber}</span>
                    <Input type="number" min={1} value={set.reps} onChange={(e) => updateSet(idx, "reps", parseInt(e.target.value) || 0)} className="w-20" placeholder="Reps" aria-label={`Set ${set.setNumber} reps`} />
                    <Input type="number" min={0} step="any" value={set.weight} onChange={(e) => updateSet(idx, "weight", parseFloat(e.target.value) || 0)} className="w-20" placeholder="kg" aria-label={`Set ${set.setNumber} kg`} />
                    <span className="text-xs text-muted-foreground shrink-0">kg</span>
                    {sets.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" className="size-11 md:size-7" aria-label={`Remove set ${set.setNumber}`} onClick={() => removeSet(idx)}>
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="gap-1.5 mt-1" onClick={addSet}>
                  <Plus className="w-3.5 h-3.5" />Add Set
                </Button>
              </div>
              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </form>
          </DialogContent>
        </Dialog>

        {/* ── Edit dialog ────────────────────────────────────── */}
        <Dialog open={!!editEntry} onOpenChange={(o) => { if (!o) setEditEntry(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit — {editEntry?.exerciseName}</DialogTitle>
              <ExerciseTimeLabel startedAt={editGroup?.startedAt} endedAt={editGroup?.endedAt} now={now} />
            </DialogHeader>
            {editEntry && <ExerciseGuide prescription={editEntry.prescription} {...guideProps(editEntry.exerciseName)} showSetNotes={false} />}
            <form onSubmit={handleEditSave} className="space-y-4 mt-2">
              <div className="space-y-2">
                <Label>Sets</Label>
                {editSets.map((set, idx) => (
                  <div key={idx} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{set.setNumber}</span>
                    <AmountInput set={set} onUpdate={(field, val) => updateEditSet(idx, field, val)} className="w-20" />
                    {set.seconds !== undefined && <span className="text-xs text-muted-foreground shrink-0">s</span>}
                    <Input type="number" min={0} step="any" value={set.weight} onChange={(e) => updateEditSet(idx, "weight", parseFloat(e.target.value) || 0)} className="w-20" placeholder="kg" aria-label={`Set ${set.setNumber} kg`} />
                    <span className="text-xs text-muted-foreground shrink-0">kg</span>
                    {editSets.length > 1 && (
                      <Button type="button" variant="ghost" size="icon" className="size-11 md:size-7" aria-label={`Remove set ${set.setNumber}`} onClick={() => removeEditSet(idx)}>
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </Button>
                    )}
                  </div>
                  {editEntry?.prescription?.exercise?.setNotes?.[idx] && (
                    <p className="pl-7 text-xs text-muted-foreground wrap-break-word">{editEntry.prescription.exercise.setNotes[idx]}</p>
                  )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="gap-1.5 mt-1" onClick={addEditSet}>
                  <Plus className="w-3.5 h-3.5" />Add Set
                </Button>
              </div>
              {editGroup?.completed ? (
                <Button type="submit" className="w-full" disabled={isPending}>
                  {isPending ? "Saving…" : "Save"}
                </Button>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button type="submit" variant="outline" className="sm:flex-1" disabled={isPending}>
                    {isPending ? "Saving…" : "Save"}
                  </Button>
                  <Button type="button" className="sm:flex-1 gap-1.5" onClick={handleEditSaveAndComplete} disabled={isPending}>
                    <CheckCircle2 className="w-4 h-4" />Save &amp; mark done
                  </Button>
                </div>
              )}
            </form>
          </DialogContent>
        </Dialog>

        {/* ── Plan log sheet ─────────────────────────────────── */}
        <Sheet open={planOpen} onOpenChange={setPlanOpen}>
          <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg flex flex-col gap-0 p-0">
            <SheetHeader className="px-5 pt-5 pb-4 border-b shrink-0">
              <SheetTitle>Log from Plan</SheetTitle>
            </SheetHeader>

            <form onSubmit={handleLogFromPlan} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">

                {/* Plan selector */}
                {plans.length > 1 && (
                  <div className="space-y-2">
                    <Label>Plan</Label>
                    <div className="flex gap-2 flex-wrap">
                      {plans.map((plan) => (
                        <button
                          key={plan.id}
                          type="button"
                          aria-pressed={plan.id === selectedPlanId}
                    onClick={() => handlePlanSelect(plan.id)}
                          className={[
                            "min-w-11 min-h-11 md:min-h-0 px-3 py-1.5 rounded-full text-sm font-medium border transition-all",
                            plan.id === selectedPlanId
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-background text-foreground border-border hover:border-primary/40",
                          ].join(" ")}
                        >
                          {plan.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Exercise configuration */}
                <div className="space-y-4">
                  {/* Day picker — always visible so the user can swap to any plan day */}
                  <div className="flex flex-wrap gap-2">
                    {selectedPlan?.days.map((planDay) => (
                      <button
                        key={planDay.day}
                        type="button"
                        aria-pressed={borrowDay === planDay.day}
                    onClick={() => handleBorrowDaySelect(planDay.day)}
                        className={[
                          "flex flex-col items-center px-3 py-2 rounded-xl border text-xs font-medium transition-all",
                          borrowDay === planDay.day
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted hover:text-foreground",
                        ].join(" ")}
                      >
                        <span>{planDay.day.slice(0, 3)}</span>
                        <span className="text-xs font-normal mt-0.5">
                          {planDay.label ?? `${planDay.exercises.length} ex`}
                        </span>
                      </button>
                    ))}
                  </div>

                  {activeTodaySource && borrowDay ? (
                    <div className="space-y-3">
                      <div className="flex items-baseline gap-2">
                        <p className="text-sm font-semibold">{borrowDay}</p>
                        {activeTodaySource.label && (
                          <span className="text-xs font-medium text-primary">{activeTodaySource.label}</span>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {activeTodaySource.exercises.length} exercise{activeTodaySource.exercises.length !== 1 ? "s" : ""}
                          {borrowDay !== selectedDayName && ` · logged for ${selectedLabel.toLowerCase()}`}
                        </p>
                      </div>
                      {activeTodaySource.exercises.map((ex) => {
                        const key = setsKey(borrowDay, ex.name);
                        const { name, prescription } = resolveExercise(ex, choices[key]);
                        return (
                          <ExerciseSetEditor
                            key={ex.name}
                            exerciseName={name}
                            options={[ex.name, ...(ex.alternatives ?? []).map((a) => a.name)]}
                            prescription={prescription}
                            sets={setsMap[key] ?? []}
                            onChoose={(choice) => chooseExercise(borrowDay, ex, choice)}
                            onAdd={() => addExSet(borrowDay, ex.name)}
                            onRemove={(i) => removeExSet(borrowDay, ex.name, i)}
                            onUpdate={(i, f, v) => updateExSet(borrowDay, ex.name, i, f, v)}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Pick a day above to load exercises for today.
                    </p>
                  )}
                </div>
              </div>

              {/* Sticky footer */}
              <div className="shrink-0 px-5 py-4 border-t bg-popover">
                <Button
                  type="submit"
                  className="w-full"
                  disabled={isPending || !activeTodaySource}
                >
                  {isPending ? "Logging…" : `Log for ${selectedLabel}`}
                </Button>
              </div>
            </form>
          </SheetContent>
        </Sheet>

        {/* ── Copy from day sheet ─────────────────────────────── */}
        <Sheet open={copyOpen} onOpenChange={setCopyOpen}>
          <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg flex flex-col gap-0 p-0">
            <SheetHeader className="px-5 pt-5 pb-4 border-b shrink-0">
              <SheetTitle>Copy from another day</SheetTitle>
            </SheetHeader>

            <form onSubmit={handleCopy} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
                <div className="space-y-2">
                  <Label>Source day</Label>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {copySourceDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => selectCopySource(d)}
                        className={[
                          "shrink-0 min-h-11 px-3 rounded-xl border text-xs font-medium transition-all",
                          copySourceDate === d
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted hover:text-foreground",
                        ].join(" ")}
                      >
                        {fmtDate(d)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  {copySourceEntries.map((entry) => {
                    const checked = copySelectedIds.has(entry.id);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleCopyEntry(entry.id)}
                        className={[
                          "w-full min-h-11 flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                          checked ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/50",
                        ].join(" ")}
                      >
                        <span className={[
                          "mt-0.5 w-5 h-5 shrink-0 rounded-md border flex items-center justify-center",
                          checked ? "bg-primary border-primary text-primary-foreground" : "border-border",
                        ].join(" ")}>
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className="flex-1 min-w-0 space-y-1">
                          <span className="block text-sm font-medium">{entry.exerciseName}</span>
                          <span className="block text-xs text-muted-foreground">
                            {entry.sets.map(formatSet).join(" · ")}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="shrink-0 px-5 py-4 border-t bg-popover">
                <Button type="submit" className="w-full" disabled={isPending || copySelectedIds.size === 0}>
                  {isPending
                    ? "Copying…"
                    : `Copy ${copySelectedIds.size} exercise${copySelectedIds.size !== 1 ? "s" : ""} to ${selectedLabel}`}
                </Button>
              </div>
            </form>
          </SheetContent>
        </Sheet>

        {/* ── Log list ───────────────────────────────────────── */}
        {groupedList.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-muted/20 py-10 text-center space-y-1">
            <p className="text-sm font-medium text-muted-foreground">
              No exercises logged for {selectedLabel.toLowerCase()}.
            </p>
            {plans.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Use{" "}
                <button
                  className="underline underline-offset-2 text-primary hover:text-primary/80 transition-colors"
                  onClick={openPlanSheet}
                >
                  Log from Plan
                </button>{" "}
                to quickly add your scheduled exercises.
              </p>
            )}
          </div>
        ) : (
          <div ref={listRef} className="grid gap-3">
            {groupedList.map(({ name, entries, completed, startedAt, endedAt, prescription }) => (
              <Card key={name} className={completed ? "bg-muted/40 shadow-none" : undefined}>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle className={["text-sm min-w-0 wrap-break-word", completed ? "line-through text-muted-foreground" : ""].join(" ")}>{name}</CardTitle>
                  <div className="flex items-center gap-1 shrink-0">
                  <ExerciseTimer
                    date={selectedDate}
                    isToday={selectedDate === today}
                    exerciseName={name}
                    startedAt={startedAt}
                    endedAt={endedAt}
                    completed={completed}
                    now={now}
                    onStarted={() => { followStarted.current = true; }}
                    onUpdate={onUpdate}
                  />
                  <button
                    type="button"
                    aria-pressed={completed}
                    aria-label={completed ? `Mark ${name} as not done` : `Mark ${name} as done`}
                    onClick={() => handleToggleCompleted(name, !completed)}
                    disabled={isPending}
                    className={[
                      "min-h-11 -my-2 -mr-2 px-2 flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50",
                      completed ? "text-primary hover:bg-primary/10" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    ].join(" ")}
                  >
                    {completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                    {completed ? "Done" : "Mark done"}
                  </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ExerciseGuide prescription={prescription} {...guideProps(name)} />
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs w-10">Set</TableHead>
                        <TableHead className="text-xs text-right">{entries.every((e) => e.sets.every((s) => s.seconds !== undefined)) ? "Time" : "Reps"}</TableHead>
                        <TableHead className="text-xs text-right">Weight</TableHead>
                        <TableHead className="w-16" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.flatMap((entry) =>
                        entry.sets.map((set, setIdx) => (
                          <TableRow key={`${entry.id}-${set.setNumber}`}>
                            <TableCell className="text-xs">{set.setNumber}</TableCell>
                            <TableCell className="text-right">
                              <Badge variant="outline" className="text-xs">{set.seconds !== undefined ? `${set.seconds} s` : set.reps}</Badge>
                            </TableCell>
                            <TableCell className="text-right text-xs font-medium">{set.weight > 0 ? `${set.weight} kg` : "—"}</TableCell>
                            {/* One cell beside all the sets, so the buttons don't stretch the first row */}
                            {setIdx === 0 && (
                              <TableCell rowSpan={entry.sets.length} className="align-top py-0 pr-0">
                                <div className="flex items-center justify-end gap-0.5">
                                  <Button
                                    variant="ghost" size="icon" className="size-11 md:size-7"
                                    aria-label={`Edit ${name}`}
                                    onClick={() => openEdit(entry)}
                                    disabled={isPending}
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </Button>
                                  <DeleteButton
                                    name={name}
                                    consequence={`Its ${entry.sets.length} logged ${entry.sets.length === 1 ? "set" : "sets"} will be removed from ${selectedLabel}.`}
                                    className="size-11 md:size-7"
                                    onDelete={() => handleDeleteEntry(entry.id)}
                                    disabled={isPending}
                                  />
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* ── Right: calendar — desktop only ────────────────────── */}
      <div className="hidden lg:block w-64 shrink-0">
        <Card>
          <CardContent className="px-3">
            <div className="flex items-center justify-between mb-3">
              <button
                onClick={() => setDisplayMonth(({ year: y, month: m }) => m === 0 ? { year: y - 1, month: 11 } : { year: y, month: m - 1 })}
                aria-label="Previous month"
                className="min-w-11 min-h-11 flex items-center justify-center rounded-md hover:bg-muted transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold">{MONTH_NAMES[month]} {year}</span>
              <button
                onClick={() => setDisplayMonth(({ year: y, month: m }) => m === 11 ? { year: y + 1, month: 0 } : { year: y, month: m + 1 })}
                aria-label="Next month"
                className="min-w-11 min-h-11 flex items-center justify-center rounded-md hover:bg-muted transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-7 mb-1">
              {CAL_LABELS.map((d) => (
                <div key={d} className="text-center text-xs text-muted-foreground font-medium py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {Array.from({ length: totalCells }, (_, i) => {
                const dayNum = i - firstDayOfWeek + 1;
                const isValid = dayNum >= 1 && dayNum <= daysInMonth;
                const dateStr = isValid ? isoDate(dayNum) : "";
                const isToday = dateStr === today;
                const isSelected = dateStr === selectedDate;
                const isFuture = isValid && dateStr > today;
                const hasEntry = isValid && datesWithEntries.has(dateStr);
                return (
                  <div key={i} className="flex flex-col items-center py-0.5">
                    {isValid ? (
                      <button
                        onClick={() => {
                          if (isFuture) return;
                          setSelectedDate(dateStr);
                        }}
                        disabled={isFuture}
                        aria-label={fmtDate(dateStr)}
                        aria-pressed={isSelected}
                        className={[
                          "relative w-8 h-8 rounded-full text-xs font-medium flex items-center justify-center transition-colors",
                          isSelected ? "bg-primary text-primary-foreground"
                            : isFuture ? "text-muted-foreground/40 cursor-default"
                            : isToday ? "ring-1 ring-primary text-primary"
                            : "hover:bg-muted text-foreground",
                        ].join(" ")}
                      >
                        {dayNum}
                        {hasEntry && (
                          <span className={[
                            "absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full",
                            isSelected ? "bg-primary-foreground" : "bg-primary",
                          ].join(" ")} />
                        )}
                      </button>
                    ) : <div className="w-8 h-8" />}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Clear day confirmation ─────────────────────────────── */}
      <Dialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear workout log?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will delete all exercises logged for {selectedLabel}. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" onClick={() => setConfirmClearOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleClearDayConfirmed} disabled={isPending}>
              Clear
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ── AmountInput ──────────────────────────────────────────────────────────────

// Seconds for held exercises, reps for everything else
interface AmountInputProps {
  set: WorkoutSet;
  onUpdate: (field: "reps" | "seconds", val: number) => void;
  className: string;
}

function AmountInput({ set, onUpdate, className }: AmountInputProps) {
  const field = set.seconds !== undefined ? "seconds" : "reps";
  return (
    <Input
      type="number" min={1} value={set[field]}
      onChange={(e) => onUpdate(field, parseInt(e.target.value) || 0)}
      className={className}
      placeholder={field === "reps" ? "Reps" : "Seconds"}
      aria-label={`Set ${set.setNumber} ${field}`}
    />
  );
}

// ── ExerciseSetEditor ────────────────────────────────────────────────────────

interface EditorProps {
  exerciseName: string;
  options: string[]; // the planned exercise and its alternatives
  prescription?: ExercisePrescription;
  sets: WorkoutSet[];
  onChoose: (name: string) => void;
  onAdd: () => void;
  onRemove: (idx: number) => void;
  onUpdate: (idx: number, field: keyof WorkoutSet, val: number) => void;
}

function ExerciseSetEditor({ exerciseName, options, prescription, sets, onChoose, onAdd, onRemove, onUpdate }: EditorProps) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3 space-y-2.5" data-testid="plan-log-exercise">
      <div>
        <p className="text-sm font-medium wrap-break-word">{exerciseName}</p>
        {prescription && <p className="text-xs text-muted-foreground">{formatPrescription(prescription)}</p>}
      </div>
      {options.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {options.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === exerciseName}
              onClick={() => onChoose(option)}
              className={[
                "min-h-11 md:min-h-8 px-3 rounded-full text-xs font-medium border transition-all",
                option === exerciseName
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-transparent text-muted-foreground border-border hover:border-primary/30 hover:text-foreground",
              ].join(" ")}
            >
              {option}
            </button>
          ))}
        </div>
      )}
      <div className="space-y-1.5">
        {sets.map((set, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground w-5 text-right shrink-0">{set.setNumber}</span>
            <AmountInput set={set} onUpdate={(field, val) => onUpdate(i, field, val)} className="w-16 h-11 md:h-8 text-base md:text-sm text-center px-1" />
            <span className="text-xs text-muted-foreground shrink-0">{set.seconds !== undefined ? "s" : "reps"}</span>
            <Input
              type="number" min={0} step="any" value={set.weight}
              onChange={(e) => onUpdate(i, "weight", parseFloat(e.target.value) || 0)}
              aria-label={`Set ${set.setNumber} kg`}
              className="w-20 h-11 md:h-8 text-base md:text-sm text-center px-1"
            />
            <span className="text-xs text-muted-foreground shrink-0">kg</span>
            {sets.length > 1 && (
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`Remove set ${set.setNumber} of ${exerciseName}`}
                className="ml-auto size-11 md:size-6 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="min-h-11 md:min-h-0 -my-1.5 md:my-0 flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/80 transition-colors"
      >
        <Plus className="w-3 h-3" />Add set
      </button>
    </div>
  );
}
