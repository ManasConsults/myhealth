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

Six colour themes via `data-color` on `<html>`: `teal` (default), `blue`, `green`, `purple`, `rose`, `orange`.

## Patterns

- **Cards**: `shadow-md` + `hover:shadow-xl hover:-translate-y-1 transition-all duration-200` — baked into `components/ui/card.tsx`, no extra classes needed at call sites.
- **Sidebar**: `m-3 rounded-2xl shadow-xl overflow-hidden h-[calc(100vh-1.5rem)]`. Main content: `md:ml-64`. No `border-r` or `h-full`.
- **Touch targets**: `min-w-11 min-h-11` on all interactive elements on mobile.
- **Layout**: page content `max-w-4xl mx-auto`, section gap `space-y-6`, grid gaps `gap-3` (stats) / `gap-4` (cards).
- **Font**: Inter via `--font-sans`. Do not use Geist.
- **Breakpoints**: default = single column + bottom nav; `sm` = 2-col grids; `md` = sidebar + multi-col.

## Responsive gotchas

These all caused real layout bugs. Check any new UI at 375px, 768px and 1440px.

- **Button / Input heights are `h-11 md:h-8` (sizes differ by variant).** A plain `h-auto` or `h-12` override only replaces the mobile height, so on desktop the button stays 32px and its content spills out. Override both: `h-auto md:h-auto`. Don't add `min-h-11` either: the default size already gives 44px on mobile, and `min-h-11` makes the button taller than its neighbours on desktop.
- **Sheet width** comes from `data-[side=right]:w-3/4` and `data-[side=right]:sm:max-w-sm`, which beat a plain `w-full`. Override with the same prefix: `data-[side=right]:w-full data-[side=right]:sm:max-w-lg`.
- **Dialog width**: the base sets `sm:max-w-sm`, so pass `sm:max-w-md` (not `max-w-md`) to widen it. `DialogContent` is a `grid-cols-1` grid, so truncated text can't push it wider.
- **Select must get `items`** (a value → label record) on `<Select>`, or the trigger shows the raw value (`weight_loss`) instead of the label. Render the `SelectItem`s from the same record.
- **Don't use `items-start` on a column that is `flex-col` on mobile** (use `lg:items-start`). It sizes children to their content, so any `truncate` or `whitespace-nowrap` text stretches the page past the screen.
- **Flex children that hold long or nowrap content need `min-w-0`.** The app shell's main column has it; keep it there, or a single wide table makes every page scroll sideways.
- **Negative-margin scrollers** (`overflow-x-auto -mx-N px-N`) must match the card's padding (`px-4`) to stay inside the card.
