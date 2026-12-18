# Component rules

## Shadcn v4 — critical

`asChild` does not exist. Always use controlled state:

```tsx
// WRONG — TypeScript error
<DialogTrigger asChild><Button>Open</Button></DialogTrigger>

// CORRECT
<Button onClick={() => setOpen(true)}>Open</Button>
<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent>...</DialogContent>
</Dialog>
```

## Design tokens

Never hardcode colours. Use semantic tokens only: `background`, `foreground`, `muted`, `primary`, `card`, `border`, `destructive`, `accent`, etc. These respond to both light/dark mode and the active colour theme automatically.

Also use `success` for gains and completed states, `chart-1`…`chart-5` for charts.

Text must reach 4.5:1 contrast in all six themes, light and dark. Don't fade text with `opacity-*` or `/60` colours, and don't use chart colours for small text: colour the bar or icon instead. When changing a theme's primary colour in `globals.css`, update its swatch in `lib/color-themes.ts`.

Six colour themes via `data-color` on `<html>`: `teal` (default), `blue`, `green`, `purple`, `rose`, `orange`.

## Patterns

- **Cards**: `shadow-md` + `hover:shadow-xl hover:-translate-y-1 transition-all duration-200` — baked into `components/ui/card.tsx`, no extra classes needed at call sites.
- **Sidebar**: `m-3 rounded-2xl shadow-xl overflow-hidden h-[calc(100vh-1.5rem)]`. Main content: `md:ml-64`. No `border-r` or `h-full`.
- **Touch targets**: `min-w-11 min-h-11` on all interactive elements on mobile.
- **Layout**: page content `max-w-4xl mx-auto`, section gap `space-y-6`, grid gaps `gap-3` (stats) / `gap-4` (cards).
- **Font**: Inter via `--font-sans`. Do not use Geist.
- **Breakpoints**: default = single column + bottom nav; `sm` = 2-col grids; `md` = sidebar + multi-col.

## Shared building blocks

Use these instead of writing a new version:

- **`DeleteButton`** — trash button with a confirm dialog, for anything that takes effort to recreate. Single food and water entries delete straight away on purpose.
- **`LoadingSkeleton`** — shown until data has loaded. Never render an empty state ("nothing logged") before then.
- **`DayNav`** — previous/next day bar for screens below `lg`, where the side calendar is hidden.
- **`useTabParam`** (`hooks/`) — page tabs kept in `?tab=`; the first tab is the default. It replaces the address rather than adding history, so Back leaves the page. It uses `useSearchParams`, which needs the `Suspense` boundary in `app/dashboard/layout.tsx`.
- **`workout/ReportCharts`** — `BarChart` (starts at zero, for totals) and `LineChart` (scaled to the data, for progress). Values are printed under up to 7 bars and shown on tap otherwise: phones can't hover, so never rely on `title`.

## Accessibility

- Link every field to a `Label` with `htmlFor`/`id`, or give it an `aria-label`. Icon-only buttons need an `aria-label` that names the item (`Delete Back squat`).
- Toggles and chips use `aria-pressed`. Anything clickable is a `button` or `Link`, never a `div`.
- One `h1` per page. Icons come from Lucide, not emoji.

## Responsive gotchas

These all caused real layout bugs. Check any new UI at 375px, 768px and 1440px.

- **Button / Input heights are `h-11 md:h-8` (sizes differ by variant).** A plain `h-auto` or `h-12` override only replaces the mobile height, so on desktop the button stays 32px and its content spills out. Override both: `h-auto md:h-auto`. Don't add `min-h-11` either: the default size already gives 44px on mobile, and `min-h-11` makes the button taller than its neighbours on desktop.
- **Sheet width** comes from `data-[side=right]:w-3/4` and `data-[side=right]:sm:max-w-sm`, which beat a plain `w-full`. Override with the same prefix: `data-[side=right]:w-full data-[side=right]:sm:max-w-lg`.
- **Dialog width**: the base sets `sm:max-w-sm`, so pass `sm:max-w-md` (not `max-w-md`) to widen it. `DialogContent` is a `grid-cols-1` grid, so truncated text can't push it wider.
- **Select must get `items`** (a value → label record) on `<Select>`, or the trigger shows the raw value (`weight_loss`) instead of the label. Render the `SelectItem`s from the same record.
- **Don't use `items-start` on a column that is `flex-col` on mobile** (use `lg:items-start`). It sizes children to their content, so any `truncate` or `whitespace-nowrap` text stretches the page past the screen.
- **Flex children that hold long or nowrap content need `min-w-0`.** The app shell's main column has it; keep it there, or a single wide table makes every page scroll sideways.
- **Negative-margin scrollers** (`overflow-x-auto -mx-N px-N`) must match the card's padding (`px-4`) to stay inside the card.
