import { Apple, Moon, Sun, Sunrise, type LucideIcon } from "lucide-react";
import type { MealType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<MealType, LucideIcon> = { breakfast: Sunrise, lunch: Sun, snacks: Apple, dinner: Moon };

export function MealIcon({ meal, className }: { meal: MealType; className?: string }) {
  const Icon = ICONS[meal];
  return <Icon aria-hidden className={cn("w-4 h-4 shrink-0", className)} />;
}
