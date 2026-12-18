"use client";

import { useState } from "react";

// Beyond this many bars a value no longer fits under each one on a phone, so bars become tappable instead
const MAX_LABELLED_BARS = 7;

interface BarChartProps {
  name: string;
  bars: { label: string; value: number }[];
  format: (value: number) => string;
  barClassName: string;
}

export function BarChart({ name, bars, format, barClassName }: BarChartProps) {
  const [selected, setSelected] = useState(bars.length - 1);
  const max = Math.max(...bars.map((b) => b.value), 1);
  const tappable = bars.length > MAX_LABELLED_BARS;
  const shown = (value: number) => (value > 0 ? format(value) : "None");

  return (
    <div>
      {tappable && (
        <p className="text-sm mb-2 tabular-nums" aria-live="polite">
          <span className="text-muted-foreground">{bars[selected].label}</span>{" "}
          <span className="font-medium">{shown(bars[selected].value)}</span>
        </p>
      )}
      {/* Tappable bars take the gap inside the button, so there's no dead space between narrow targets */}
      <div className={`flex ${tappable ? "" : "gap-1"}`}>
        {bars.map((bar, i) => {
          const fill = (
            <span className="flex items-end h-28 mb-1">
              <span
                className={`w-full rounded-t-sm transition-all duration-300 ${barClassName} ${tappable && i !== selected ? "opacity-60" : ""}`}
                style={{ height: `${Math.max(2, (bar.value / max) * 100)}%` }}
              />
            </span>
          );
          return tappable ? (
            <button
              key={bar.label}
              type="button"
              aria-pressed={i === selected}
              aria-label={`${name}, ${bar.label}: ${shown(bar.value)}`}
              onClick={() => setSelected(i)}
              className="flex-1 min-w-0 px-0.5 rounded-sm text-center text-xs text-muted-foreground"
            >
              {fill}
              {bar.label}
            </button>
          ) : (
            <div key={bar.label} className="flex-1 min-w-0 text-center text-xs">
              {fill}
              <p className="text-muted-foreground">{bar.label}</p>
              <p className="tabular-nums">{bar.value > 0 ? format(bar.value) : "–"}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface LineChartProps {
  points: { label: string; value: number; detail: string }[];
}

// Scaled to the data rather than zero: 70 → 82.5 kg has to look like the progress it is
export function LineChart({ points }: LineChartProps) {
  const [selected, setSelected] = useState(points.length - 1);
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (value: number) => (max === min ? 50 : 90 - ((value - min) / (max - min)) * 80);

  return (
    <div>
      <p className="text-sm mb-2 tabular-nums" aria-live="polite">
        <span className="text-muted-foreground">{points[selected].label}</span>{" "}
        <span className="font-medium">{points[selected].detail}</span>
      </p>
      <div className="flex gap-2">
        <div className="relative w-9 shrink-0 text-xs text-muted-foreground tabular-nums" aria-hidden>
          {[...new Set([max, min])].map((value) => (
            <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(value)}%` }}>{value}</span>
          ))}
        </div>
        <div className="relative flex-1 min-w-0 h-32 border-b border-l border-border">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full text-chart-2" aria-hidden>
            <polyline
              points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {/* Full-height columns, so a thumb doesn't have to hit the dot itself */}
          <div className="absolute inset-0 flex">
            {points.map((p, i) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={i === selected}
                aria-label={`${p.label}: ${p.detail}`}
                onClick={() => setSelected(i)}
                className="relative flex-1 min-w-0 rounded-sm hover:bg-muted/50"
              >
                <span
                  className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-2 ring-2 ring-card ${i === selected ? "size-3.5" : "size-2"}`}
                  style={{ top: `${y(p.value)}%` }}
                />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="relative ml-11 mt-1 h-4 text-xs text-muted-foreground" aria-hidden>
        {[0, points.length - 1].map((i) => (
          // Without the year, which is too wide to centre under an edge dot
          <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${x(i)}%` }}>{points[i].label.split(",")[0]}</span>
        ))}
      </div>
    </div>
  );
}
