"use client";

import { useRef } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { toLocalISODate } from "@/lib/utils";

interface Props {
  date: string;
  label: string;
  max?: string;
  onChange: (date: string) => void;
}

const ARROW_CLS = "min-w-11 min-h-11 flex items-center justify-center rounded-lg border hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-default";

// Stands in for the side calendar, which only fits from lg up
export function DayNav({ date, label, max, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  function step(delta: number) {
    const d = new Date(`${date}T00:00:00`);
    d.setDate(d.getDate() + delta);
    onChange(toLocalISODate(d));
  }

  return (
    <div className="flex lg:hidden items-center gap-2">
      <button type="button" onClick={() => step(-1)} aria-label="Previous day" className={ARROW_CLS}>
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div className="relative flex-1 min-w-0">
        <button
          type="button"
          className="w-full min-h-11 flex items-center justify-center gap-1.5 rounded-lg border text-sm font-medium hover:bg-muted transition-colors"
          onClick={() => inputRef.current?.showPicker?.()}
        >
          <CalendarDays className="w-4 h-4 text-muted-foreground shrink-0" />
          {label}
        </button>
        <input
          ref={inputRef}
          type="date"
          aria-label="Choose a day"
          value={date}
          max={max}
          onChange={(e) => {
            const next = e.target.value;
            if (next && (!max || next <= max)) onChange(next);
          }}
          className="absolute inset-0 opacity-0 w-full h-full text-base cursor-pointer"
          tabIndex={-1}
        />
      </div>
      <button type="button" onClick={() => step(1)} aria-label="Next day" disabled={max !== undefined && date >= max} className={ARROW_CLS}>
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
