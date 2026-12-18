import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import type { ExercisePrescription, ExerciseTarget, WorkoutSet } from "./types"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// YYYY-MM-DD in the user's local timezone — toISOString() would give the UTC day,
// which is the previous/next day for much of the world.
export function toLocalISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// "1h 05m" / "12m" / "<1m" — for finished durations
export function formatDuration(ms: number): string {
  const totalMin = Math.floor(Math.max(0, ms) / 60000)
  if (totalMin < 1) return "<1m"
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`
}

// "1:02:09" / "12:03" — for a running timer
export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  const mmss = `${String(m).padStart(h ? 2 : 1, "0")}:${String(s).padStart(2, "0")}`
  return h ? `${h}:${mmss}` : mmss
}

// "80 kg × 8" / "12 reps" / "45 s" / "10 kg × 45 s"
export function formatSet({ reps, weight, seconds }: WorkoutSet): string {
  const held = seconds !== undefined
  if (!weight) return held ? `${seconds} s` : `${reps} reps`
  return `${weight} kg × ${held ? `${seconds} s` : reps}`
}

function formatRange(min: number, max: number): string {
  return min === max ? String(min) : `${min}–${max}`
}

// "5–8 reps" / "8–12 reps each side" / "30–45 s"
export function formatTarget({ unit, min, max, perSide }: ExerciseTarget): string {
  return `${formatRange(min, max)} ${unit === "seconds" ? "s" : "reps"}${perSide ? " each side" : ""}`
}

// "3 × 5–8 reps · rest 2–3 min"
export function formatPrescription({ sets, target, restSeconds }: ExercisePrescription): string {
  const base = `${sets} × ${formatTarget(target)}`
  if (!restSeconds) return base
  const { min, max } = restSeconds
  const wholeMinutes = min >= 120 && min % 60 === 0 && max % 60 === 0
  return `${base} · rest ${wholeMinutes ? `${formatRange(min / 60, max / 60)} min` : `${formatRange(min, max)} s`}`
}
