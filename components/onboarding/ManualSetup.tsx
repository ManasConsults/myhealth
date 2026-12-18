"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveManualProfile } from "@/lib/actions";
import { useAuth } from "@/lib/auth-context";
import { ActivityLevel, BiologicalSex, Goal, GOAL_LABELS, MacroTargets, PhysicalMetrics } from "@/lib/types";

interface Props {
  onComplete: () => void;
  initialValues?: PhysicalMetrics;
  initialTargets?: MacroTargets;
}

// Passed to Select as `items` so the trigger shows the label, not the stored value
const SEX_LABELS: Record<BiologicalSex, string> = { male: "Male", female: "Female" };

const ACTIVITY_OPTIONS: Record<ActivityLevel, string> = {
  sedentary: "Sedentary",
  light: "Light",
  moderate: "Moderate",
  active: "Active",
  very_active: "Very Active",
};

export function ManualSetup({ onComplete, initialValues, initialTargets }: Props) {
  const { user, refreshUser } = useAuth();
  const [isPending, startTransition] = useTransition();

  const [weight, setWeight] = useState(initialValues ? String(initialValues.weight) : "70");
  const [height, setHeight] = useState(initialValues ? String(initialValues.height) : "170");
  const [age, setAge] = useState(initialValues ? String(initialValues.age) : "25");
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex>(initialValues?.biologicalSex ?? "male");
  const [goal, setGoal] = useState<Goal>(initialValues?.goal ?? "maintenance");
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(initialValues?.activityLevel ?? "moderate");
  const [calories, setCalories] = useState(initialTargets ? String(initialTargets.calories) : "2000");
  const [protein, setProtein] = useState(initialTargets ? String(initialTargets.protein) : "150");
  const [carbs, setCarbs] = useState(initialTargets ? String(initialTargets.carbs) : "200");
  const [fat, setFat] = useState(initialTargets ? String(initialTargets.fat) : "65");

  function handleSubmit(e: React.BaseSyntheticEvent) {
    e.preventDefault();
    if (!user) return;
    startTransition(async () => {
      await saveManualProfile(
        {
          weight: parseFloat(weight),
          height: parseFloat(height),
          age: parseInt(age),
          biologicalSex,
          goal,
          activityLevel,
        },
        {
          calories: parseInt(calories),
          protein: parseInt(protein),
          carbs: parseInt(carbs),
          fat: parseInt(fat),
        }
      );
      await refreshUser();
      onComplete();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="m-weight">Weight (kg)</Label>
          <Input id="m-weight" type="number" value={weight} onChange={(e) => setWeight(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-height">Height (cm)</Label>
          <Input id="m-height" type="number" value={height} onChange={(e) => setHeight(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-age">Age</Label>
          <Input id="m-age" type="number" value={age} onChange={(e) => setAge(e.target.value)} required />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="m-sex">Biological Sex</Label>
        <Select items={SEX_LABELS} value={biologicalSex} onValueChange={(v) => setBiologicalSex(v as BiologicalSex)}>
          <SelectTrigger id="m-sex" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(SEX_LABELS) as BiologicalSex[]).map((k) => <SelectItem key={k} value={k}>{SEX_LABELS[k]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="m-goal">Goal</Label>
          <Select items={GOAL_LABELS} value={goal} onValueChange={(v) => setGoal(v as Goal)}>
            <SelectTrigger id="m-goal" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(GOAL_LABELS) as Goal[]).map((k) => <SelectItem key={k} value={k}>{GOAL_LABELS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-activity">Activity Level</Label>
          <Select items={ACTIVITY_OPTIONS} value={activityLevel} onValueChange={(v) => setActivityLevel(v as ActivityLevel)}>
            <SelectTrigger id="m-activity" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(ACTIVITY_OPTIONS) as ActivityLevel[]).map((k) => <SelectItem key={k} value={k}>{ACTIVITY_OPTIONS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium mb-3">Daily Macro Targets</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="m-cals">Calories</Label>
            <Input id="m-cals" type="number" value={calories} onChange={(e) => setCalories(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-protein">Protein (g)</Label>
            <Input id="m-protein" type="number" value={protein} onChange={(e) => setProtein(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-carbs">Carbs (g)</Label>
            <Input id="m-carbs" type="number" value={carbs} onChange={(e) => setCarbs(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-fat">Fat (g)</Label>
            <Input id="m-fat" type="number" value={fat} onChange={(e) => setFat(e.target.value)} required />
          </div>
        </div>
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Saving…" : "Save & Continue"}
      </Button>
    </form>
  );
}
