"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserManagement } from "@/components/admin/UserManagement";
import { GlobalSettingsPanel } from "@/components/admin/GlobalSettings";
import { ExerciseLibraryManager } from "@/components/admin/ExerciseLibraryManager";
import { FeedbackManager } from "@/components/admin/FeedbackManager";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { useTabParam } from "@/hooks/useTabParam";
import { useAuth } from "@/lib/auth-context";
import { fetchAllUsers, fetchSettings, fetchExerciseLibrary, fetchAllFeedback } from "@/lib/actions";
import { ExerciseLibrary, Feedback, GlobalSettings, UserProfile } from "@/lib/types";

export default function AdminPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useTabParam(["users", "exercises", "settings", "feedback"]);
  const [loaded, setLoaded] = useState(false);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<GlobalSettings | null>(null);
  const [library, setLibrary] = useState<ExerciseLibrary[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);

  useEffect(() => {
    if (user && user.role !== "admin") router.replace("/dashboard");
  }, [user, router]);

  useEffect(() => {
    if (user?.role === "admin") {
      void Promise.all([
        fetchAllUsers().then(setUsers),
        fetchSettings().then(setSettings),
        fetchExerciseLibrary().then(setLibrary),
        fetchAllFeedback().then(setFeedback),
      ]).finally(() => setLoaded(true));
    }
  }, [user]);

  if (!user || user.role !== "admin") return null;
  if (!loaded || !settings) return <div className="max-w-4xl mx-auto"><LoadingSkeleton /></div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">Admin</h1>
        <p className="text-muted-foreground text-sm">Platform management</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="users" className="flex-1 sm:flex-none"><span className="sm:hidden">Users</span><span className="hidden sm:inline">User Management</span></TabsTrigger>
          <TabsTrigger value="exercises" className="flex-1 sm:flex-none"><span className="sm:hidden">Exercises</span><span className="hidden sm:inline">Exercise Library</span></TabsTrigger>
          <TabsTrigger value="settings" className="flex-1 sm:flex-none"><span className="sm:hidden">Settings</span><span className="hidden sm:inline">Global Settings</span></TabsTrigger>
          <TabsTrigger value="feedback" className="flex-1 sm:flex-none">Feedback</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">All Users</CardTitle>
            </CardHeader>
            <CardContent>
              <UserManagement users={users} currentUserId={user.id} onUpdate={() => void fetchAllUsers().then(setUsers)} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="exercises" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Exercise Library</CardTitle>
            </CardHeader>
            <CardContent>
              <ExerciseLibraryManager
                library={library}
                onUpdate={() => void fetchExerciseLibrary().then(setLibrary)}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Platform Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <GlobalSettingsPanel settings={settings} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="feedback" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">User Feedback</CardTitle>
            </CardHeader>
            <CardContent>
              <FeedbackManager
                feedback={feedback}
                onUpdate={() => void fetchAllFeedback().then(setFeedback)}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
