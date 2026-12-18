"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { useAuth } from "@/lib/auth-context";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/");
  }, [user, loading, router]);

  if (loading || !user) return <div className="p-4 sm:p-6 max-w-4xl w-full mx-auto"><LoadingSkeleton /></div>;

  return (
    <AppShell>
      {/* Pages read ?tab= with useSearchParams, which needs a Suspense boundary to prerender */}
      <Suspense fallback={<div className="max-w-4xl mx-auto"><LoadingSkeleton /></div>}>{children}</Suspense>
    </AppShell>
  );
}
