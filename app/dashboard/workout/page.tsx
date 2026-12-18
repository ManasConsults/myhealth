"use client";

import { useState, useEffect } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlanBuilder } from "@/components/workout/PlanBuilder";
import { ExerciseLogger } from "@/components/workout/ExerciseLogger";
import { WorkoutReports } from "@/components/workout/WorkoutReports";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { useTabParam } from "@/hooks/useTabParam";
import { useAuth } from "@/lib/auth-context";
import { fetchWorkoutPlans, fetchWorkoutLog, fetchExerciseLibrary } from "@/lib/actions";
import { ExerciseLibrary, WorkoutLogEntry, WorkoutPlan } from "@/lib/types";

export default function WorkoutPage() {
  const { user } = useAuth();
  const [tab, setTab] = useTabParam(["log", "plans", "reports"]);
  const [loaded, setLoaded] = useState(false);
  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [log, setLog] = useState<WorkoutLogEntry[]>([]);
  const [exerciseLibrary, setExerciseLibrary] = useState<ExerciseLibrary[]>([]);

  async function reloadPlans() {
    if (user) setPlans(await fetchWorkoutPlans());
  }

  async function reloadLog() {
    if (user) {
      const [entries, library] = await Promise.all([
        fetchWorkoutLog(),
        fetchExerciseLibrary(),
      ]);
      setLog(entries);
      setExerciseLibrary(library);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void Promise.all([reloadPlans(), reloadLog()]).finally(() => setLoaded(true));
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">Workout</h1>
        <p className="text-muted-foreground text-sm">Track your training and build plans</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="log" className="flex-1 sm:flex-none">Exercise Log</TabsTrigger>
          <TabsTrigger value="plans" className="flex-1 sm:flex-none">Plans</TabsTrigger>
          <TabsTrigger value="reports" className="flex-1 sm:flex-none">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="log" className="mt-4">
          {loaded ? (
            <ExerciseLogger log={log} plans={plans} exerciseLibrary={exerciseLibrary} onUpdate={reloadLog} />
          ) : <LoadingSkeleton />}
        </TabsContent>

        <TabsContent value="plans" className="mt-4">
          {loaded ? (
            <PlanBuilder plans={plans} exerciseLibrary={exerciseLibrary} onUpdate={reloadPlans} />
          ) : <LoadingSkeleton />}
        </TabsContent>

        <TabsContent value="reports" className="mt-4">
          {loaded ? (
            <WorkoutReports log={log} />
          ) : <LoadingSkeleton />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
