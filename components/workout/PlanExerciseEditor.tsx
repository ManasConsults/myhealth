"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ExercisePrescription, ExerciseTarget, PlanExercise } from "@/lib/types";
import { formatPrescription } from "@/lib/utils";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Link2, Plus, X } from "lucide-react";

const DEFAULT_PRESCRIPTION: ExercisePrescription = { sets: 3, target: { unit: "reps", min: 8, max: 12 } };
const MAX_SETS = 20;

const chipCls = (active: boolean) => [
  "min-h-11 md:min-h-8 px-3 rounded-full text-xs font-medium border transition-all",
  active
    ? "bg-primary text-primary-foreground border-primary"
    : "bg-transparent text-muted-foreground border-border hover:border-primary/30 hover:text-foreground",
].join(" ");

// ── Number field ─────────────────────────────────────────────────────────────

interface NumberFieldProps {
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
  required?: boolean;
  disabled?: boolean;
  max?: number;
}

function NumberField({ label, value, onChange, required, disabled, max }: NumberFieldProps) {
  const id = useId();
  return (
    <div className="space-y-1.5 min-w-0">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value || ""}
        onChange={(e) => onChange(parseInt(e.target.value) || 0)}
        required={required}
        disabled={disabled}
      />
    </div>
  );
}

// ── Target fields ────────────────────────────────────────────────────────────

function TargetFields({ target, onChange }: { target: ExerciseTarget; onChange: (target: ExerciseTarget) => void }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <NumberField label={`Min ${target.unit}`} value={target.min} onChange={(min) => onChange({ ...target, min })} required />
        <NumberField label={`Max ${target.unit}`} value={target.max} onChange={(max) => onChange({ ...target, max })} required />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(["reps", "seconds"] as const).map((unit) => (
          <button key={unit} type="button" aria-pressed={target.unit === unit} onClick={() => onChange({ ...target, unit })} className={chipCls(target.unit === unit)}>
            {unit === "reps" ? "Reps" : "Seconds"}
          </button>
        ))}
        <button type="button" aria-pressed={!!target.perSide} onClick={() => onChange({ ...target, perSide: !target.perSide })} className={chipCls(!!target.perSide)}>
          Each side
        </button>
      </div>
    </div>
  );
}

// ── Exercise editor ──────────────────────────────────────────────────────────

interface Props {
  exercise: PlanExercise;
  expanded: boolean;
  isFirst: boolean;
  isLast: boolean;
  supersetWithNext: boolean;
  onToggleExpanded: () => void;
  onToggleSuperset: () => void;
  onChange: (exercise: PlanExercise) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}

export function PlanExerciseEditor({
  exercise, expanded, isFirst, isLast, supersetWithNext, onToggleExpanded, onToggleSuperset, onChange, onMove, onRemove,
}: Props) {
  const id = useId();
  const [alternativeInput, setAlternativeInput] = useState("");
  const { name, prescription, alternatives = [] } = exercise;
  const rest = prescription?.restSeconds;

  function patch(changes: Partial<ExercisePrescription>) {
    if (prescription) onChange({ ...exercise, prescription: { ...prescription, ...changes } });
  }

  function setRestMin(min: number) {
    // Until a separate maximum is entered, the rest is a single value and both ends follow the first field
    const max = rest && rest.max !== rest.min ? rest.max : min;
    patch({ restSeconds: min ? { min, max } : undefined });
  }

  function setNote(index: number, note: string) {
    if (!prescription) return;
    patch({ setNotes: Array.from({ length: prescription.sets }, (_, i) => (i === index ? note : prescription.setNotes?.[i] ?? "")) });
  }

  function addAlternative() {
    const value = alternativeInput.trim();
    if (!value) return;
    if (value !== name && !alternatives.some((a) => a.name === value)) {
      onChange({ ...exercise, alternatives: [...alternatives, { name: value }] });
    }
    setAlternativeInput("");
  }

  function setAlternativeTarget(index: number, target: ExerciseTarget | undefined) {
    onChange({ ...exercise, alternatives: alternatives.map((a, i) => (i === index ? { ...a, target } : a)) });
  }

  return (
    <div className="rounded-xl border bg-card" data-testid="plan-exercise">
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={`Edit ${name}`}
          onClick={onToggleExpanded}
          className="flex-1 min-w-0 min-h-11 flex items-center gap-2 pl-3 py-2 text-left"
        >
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium wrap-break-word">{name}</span>
            <span className="block text-xs text-muted-foreground">
              {prescription ? formatPrescription(prescription) : "No target set"}
            </span>
            {alternatives.length > 0 && (
              <span className="block text-xs text-muted-foreground wrap-break-word">or {alternatives.map((a) => a.name).join(", ")}</span>
            )}
          </span>
          {expanded ? <ChevronUp className="w-4 h-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" />}
        </button>
        <Button type="button" variant="ghost" size="icon" className="size-11 md:size-8 shrink-0" aria-label={`Remove ${name}`} onClick={onRemove}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      {expanded && (
        <div className="border-t p-3 space-y-4">
          {prescription ? (
            <>
              <NumberField label="Sets" value={prescription.sets} onChange={(sets) => patch({ sets: Math.min(sets, MAX_SETS) })} max={MAX_SETS} required />
              <TargetFields target={prescription.target} onChange={(target) => patch({ target })} />
              <div className="grid grid-cols-2 gap-2">
                <NumberField label="Rest (seconds)" value={rest?.min} onChange={setRestMin} />
                <NumberField
                  label="Rest up to"
                  value={rest && rest.max !== rest.min ? rest.max : undefined}
                  onChange={(max) => { if (rest) patch({ restSeconds: { min: rest.min, max: max || rest.min } }); }}
                  disabled={!rest}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-notes`} className="text-xs text-muted-foreground">Instructions</Label>
                <Textarea
                  id={`${id}-notes`}
                  value={prescription.notes ?? ""}
                  onChange={(e) => patch({ notes: e.target.value })}
                  placeholder="e.g. Chest stays on the pad, pause at the top"
                />
              </div>
              {prescription.setNotes ? (
                <div className="space-y-2">
                  {Array.from({ length: prescription.sets }, (_, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Label htmlFor={`${id}-set-${i}`} className="text-xs text-muted-foreground w-10 shrink-0">Set {i + 1}</Label>
                      <Input
                        id={`${id}-set-${i}`}
                        value={prescription.setNotes?.[i] ?? ""}
                        onChange={(e) => setNote(i, e.target.value)}
                        placeholder="e.g. Stop 1–3 reps short"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => patch({ setNotes: [] })}>
                  <Plus className="w-3.5 h-3.5" />Notes per set
                </Button>
              )}
            </>
          ) : (
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange({ ...exercise, prescription: DEFAULT_PRESCRIPTION })}>
              <Plus className="w-3.5 h-3.5" />Set target
            </Button>
          )}

          <div className="space-y-2">
            <Label htmlFor={`${id}-alternative`} className="text-xs text-muted-foreground">Alternatives</Label>
            {alternatives.map((alternative, i) => (
              <div key={alternative.name} className="rounded-lg border p-2 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="flex-1 min-w-0 text-sm wrap-break-word">{alternative.name}</span>
                  <Button
                    type="button" variant="ghost" size="icon" className="size-11 md:size-8 shrink-0"
                    aria-label={`Remove alternative ${alternative.name}`}
                    onClick={() => onChange({ ...exercise, alternatives: alternatives.filter((_, j) => j !== i) })}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
                {alternative.target && <TargetFields target={alternative.target} onChange={(target) => setAlternativeTarget(i, target)} />}
                <Button
                  type="button" variant="outline" size="sm"
                  onClick={() => setAlternativeTarget(i, alternative.target ? undefined : (prescription ?? DEFAULT_PRESCRIPTION).target)}
                >
                  {alternative.target ? "Use the same target" : "Use a different target"}
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input
                id={`${id}-alternative`}
                value={alternativeInput}
                onChange={(e) => setAlternativeInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAlternative(); } }}
                placeholder="e.g. Hack squat"
              />
              <Button type="button" variant="outline" size="icon" className="size-11 md:size-8 shrink-0" aria-label="Add alternative" onClick={addAlternative}>
                <Plus className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onMove(-1)} disabled={isFirst}>
              <ArrowUp className="w-3.5 h-3.5" />Move up
            </Button>
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onMove(1)} disabled={isLast}>
              <ArrowDown className="w-3.5 h-3.5" />Move down
            </Button>
            {!isLast && (
              <Button type="button" variant={supersetWithNext ? "default" : "outline"} size="sm" className="gap-1.5" aria-pressed={supersetWithNext} onClick={onToggleSuperset}>
                <Link2 className="w-3.5 h-3.5" />Superset with next
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
