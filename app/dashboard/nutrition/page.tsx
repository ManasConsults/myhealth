"use client";

import { useState, useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FoodLog } from "@/components/diet/FoodLog";
import { NutritionPlanner } from "@/components/diet/NutritionPlanner";
import { NutritionReports } from "@/components/diet/NutritionReports";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { useTabParam } from "@/hooks/useTabParam";
import { useAuth } from "@/lib/auth-context";
import { fetchFoodLog, fetchNutritionPlans, fetchWaterLog } from "@/lib/actions";
import { FoodEntry, NutritionPlan, WaterEntry } from "@/lib/types";

export default function NutritionPage() {
  const { user } = useAuth();
  const [tab, setTab] = useTabParam(["log", "plans", "reports"]);
  const [loaded, setLoaded] = useState(false);
  const [allEntries, setAllEntries] = useState<FoodEntry[]>([]);
  const [waterLog, setWaterLog] = useState<WaterEntry[]>([]);
  const [plans, setPlans] = useState<NutritionPlan[]>([]);

  async function reloadFood() {
    if (user) setAllEntries(await fetchFoodLog());
  }

  async function reloadWater() {
    if (user) setWaterLog(await fetchWaterLog());
  }

  async function reloadPlans() {
    if (user) setPlans(await fetchNutritionPlans());
  }

  async function reloadAll() {
    await Promise.all([reloadFood(), reloadWater()]);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void Promise.all([reloadFood(), reloadWater(), reloadPlans()]).finally(() => setLoaded(true));
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">Nutrition</h1>
        <p className="text-muted-foreground text-sm">Track your meals and build nutrition plans</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="log" className="flex-1 sm:flex-none">Food Log</TabsTrigger>
          <TabsTrigger value="plans" className="flex-1 sm:flex-none">Plans</TabsTrigger>
          <TabsTrigger value="reports" className="flex-1 sm:flex-none">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="log" className="mt-4">
          {loaded ? (
            <FoodLog
            allEntries={allEntries}
            waterLog={waterLog}
            plans={plans}
            macroTargets={user.macroTargets}
            onUpdate={reloadAll}
          />
          ) : <LoadingSkeleton />}
        </TabsContent>

        <TabsContent value="plans" className="mt-4">
          {loaded ? (
            <NutritionPlanner plans={plans} onUpdate={reloadPlans} />
          ) : <LoadingSkeleton />}
        </TabsContent>

        <TabsContent value="reports" className="mt-4">
          {loaded ? (
            <NutritionReports
            allEntries={allEntries}
            waterLog={waterLog}
            macroTargets={user.macroTargets}
          />
          ) : <LoadingSkeleton />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
