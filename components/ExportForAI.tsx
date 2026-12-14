"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { exportDataForAI } from "@/lib/actions";
import { EXPORT_MAX_DAYS, EXPORT_SECTIONS, EXPORT_SECTION_LABELS, ExportOptions, ExportResult, ExportSection } from "@/lib/types";
import { toLocalISODate } from "@/lib/utils";
import { Check, Copy, Download } from "lucide-react";

type Preset = "7" | "30" | "90" | "all" | "custom";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "all", label: "All" },
  { value: "custom", label: "Custom" },
];

interface Message {
  tone: "ok" | "error";
  text: string;
}

const NO_DATA: Message = { tone: "error", text: "No data in this range. Try a longer range or more sections." };
const PREPARE_FAILED: Message = { tone: "error", text: "Couldn't prepare the export. Please try again." };

function addDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return toLocalISODate(d);
}

function spanDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

function fmtRange(from: string, to: string): string {
  const f = new Date(`${from}T00:00:00`);
  const t = new Date(`${to}T00:00:00`);
  const sameYear = f.getFullYear() === t.getFullYear();
  const start = f.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
  const end = t.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${start} – ${end}`;
}

function daysLabel(n: number): string {
  return `${n} day${n === 1 ? "" : "s"}`;
}

// Safari only allows a clipboard write that starts inside the click itself, so the pending export text is handed
// to ClipboardItem straight away instead of awaiting it first.
function writeClipboard(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
    const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
  }
  return text.then((t) => navigator.clipboard.writeText(t));
}

async function failureMessage(pending: Promise<ExportResult>, fallback: Message): Promise<Message> {
  try {
    return (await pending).markdown ? fallback : NO_DATA;
  } catch {
    return PREPARE_FAILED;
  }
}

export function ExportForAI() {
  const today = toLocalISODate(new Date());
  const [preset, setPreset] = useState<Preset>("30");
  const [from, setFrom] = useState(() => addDays(today, -29));
  const [to, setTo] = useState(today);
  const [sections, setSections] = useState<Set<ExportSection>>(() => new Set(EXPORT_SECTIONS));
  const [includePrompt, setIncludePrompt] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  function selectPreset(p: Preset) {
    setPreset(p);
    setMessage(null);
    if (p === "custom") return;
    const days = p === "all" ? EXPORT_MAX_DAYS : Number(p);
    setFrom(addDays(today, -(days - 1)));
    setTo(today);
  }

  function toggleSection(s: ExportSection) {
    setMessage(null);
    setSections((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  }

  const rangeError =
    !from || !to ? "Pick both dates."
    : to > today ? "Dates can't be in the future."
    : from > to ? "From must be on or before To."
    : spanDays(from, to) > EXPORT_MAX_DAYS ? `Pick a range of ${EXPORT_MAX_DAYS} days or less.`
    : null;
  const canExport = !busy && !rangeError && sections.size > 0;

  const options: ExportOptions = { from, to, sections: [...sections], includePrompt };

  async function handleCopy() {
    setBusy(true);
    setMessage(null);
    const pending = exportDataForAI(options);
    // Rejecting on an empty export stops the clipboard write, so the user's clipboard isn't wiped with nothing
    const text = pending.then((r) => {
      if (!r.markdown) throw new Error("Nothing to export");
      return r.markdown;
    });
    try {
      await writeClipboard(text);
      const { daysWithData } = await pending;
      setMessage({ tone: "ok", text: `Copied · ${daysLabel(daysWithData)} with data. Paste it into your AI chat.` });
    } catch {
      setMessage(await failureMessage(pending, { tone: "error", text: "Couldn't copy. Try Download instead." }));
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload() {
    setBusy(true);
    setMessage(null);
    try {
      const { markdown, daysWithData } = await exportDataForAI(options);
      if (!markdown) {
        setMessage(NO_DATA);
        return;
      }
      const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `myhealth-export-${from}-to-${to}.md`;
      a.click();
      // Revoking in the same tick can cancel the download in some browsers
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setMessage({ tone: "ok", text: `Downloaded · ${daysLabel(daysWithData)} with data. Upload it to your AI chat.` });
    } catch {
      setMessage(PREPARE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Export for AI</CardTitle>
        <p className="text-xs text-muted-foreground">
          Copy your log to paste into ChatGPT, Claude or Gemini. Nothing is shared until you paste or upload it.
        </p>
      </CardHeader>
      <CardContent className="pb-5 space-y-5">
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Range</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <Chip key={p.value} pressed={preset === p.value} onClick={() => selectPreset(p.value)}>
                {p.label}
              </Chip>
            ))}
          </div>
          {preset === "custom" && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="export-from">From</Label>
                <Input
                  id="export-from" type="date" value={from} max={to || today}
                  onChange={(e) => { setFrom(e.target.value); setMessage(null); }}
                  className="h-11 md:h-9 text-base md:text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="export-to">To</Label>
                <Input
                  id="export-to" type="date" value={to} min={from || undefined} max={today}
                  onChange={(e) => { setTo(e.target.value); setMessage(null); }}
                  className="h-11 md:h-9 text-base md:text-sm"
                />
              </div>
            </div>
          )}
          <p className={["text-xs", rangeError ? "text-destructive" : "text-muted-foreground"].join(" ")}>
            {rangeError ?? `${fmtRange(from, to)} · ${daysLabel(spanDays(from, to))}`}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Include</p>
          <div className="flex flex-wrap gap-1.5">
            {EXPORT_SECTIONS.map((s) => (
              <Chip key={s} pressed={sections.has(s)} onClick={() => toggleSection(s)}>
                {EXPORT_SECTION_LABELS[s]}
              </Chip>
            ))}
          </div>
          {sections.size === 0 && <p className="text-xs text-destructive">Choose at least one section.</p>}
          <div className="pt-1">
            <Chip pressed={includePrompt} onClick={() => setIncludePrompt((v) => !v)}>
              Include starter prompt
            </Chip>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button className="min-h-11 gap-1.5" onClick={handleCopy} disabled={!canExport}>
            <Copy className="w-4 h-4" />{busy ? "Preparing…" : "Copy"}
          </Button>
          <Button variant="outline" className="min-h-11 gap-1.5" onClick={handleDownload} disabled={!canExport}>
            <Download className="w-4 h-4" />Download .md
          </Button>
        </div>

        {message && (
          <p role="status" className={["text-xs", message.tone === "ok" ? "text-primary font-medium" : "text-destructive"].join(" ")}>
            {message.text}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={[
        "min-h-11 md:min-h-8 px-3 inline-flex items-center gap-1 rounded-full text-xs font-medium border transition-all",
        pressed
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-transparent text-muted-foreground border-border hover:border-primary/30 hover:text-foreground",
      ].join(" ")}
    >
      {pressed && <Check className="w-3 h-3" />}
      {children}
    </button>
  );
}
