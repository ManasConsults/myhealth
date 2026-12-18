"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/ThemeToggle";
import { FeedbackDialog } from "@/components/FeedbackDialog";
import { useAuth } from "@/lib/auth-context";
import {
  Activity,
  Apple,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  UserCircle,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  adminOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/nutrition", label: "Nutrition", icon: Apple },
  { href: "/dashboard/workout", label: "Workout", icon: Dumbbell },
  { href: "/dashboard/admin", label: "Admin", icon: Users, adminOnly: true },
  { href: "/dashboard/profile", label: "Profile", icon: UserCircle },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  function handleLogout() {
    logout();
  }

  const visibleNav = NAV.filter((n) => !n.adminOnly || user?.role === "admin");

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      {/* Sidebar — hidden on mobile, shown md+ */}
      <aside className="hidden md:flex w-56 flex-col bg-sidebar p-4 gap-1 fixed m-3 h-[calc(100vh-1.5rem)] rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-2 mb-4">
          <div className="p-1.5 rounded-lg bg-primary/10 ring-2 ring-primary/5">
            <Activity className="w-4 h-4 text-primary" />
          </div>
          <span className="font-bold tracking-tight text-foreground">MyHealth</span>
        </div>
        <Separator className="mb-2" />

        {visibleNav.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}

        <div className="mt-auto space-y-2 pt-4">
          <Separator />
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
            onClick={() => setFeedbackOpen(true)}
          >
            <MessageSquare className="w-4 h-4" /> Feedback
          </Button>
          <div className="flex items-center justify-between px-2 py-1">
            <Link href="/dashboard/profile" className="min-w-0 hover:opacity-70 transition-opacity">
              <p className="text-xs font-semibold truncate">{user?.username}</p>
              <Badge variant="secondary" className="text-[11px] mt-0.5 capitalize px-1.5 py-0">{user?.role}</Badge>
            </Link>
            <ThemeToggle />
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
            onClick={handleLogout}
          >
            <LogOut className="w-4 h-4" /> Logout
          </Button>
        </div>
      </aside>

      {/* Main area — offset accounts for sidebar width (14rem) + its margins (1.5rem) + gap.
          min-w-0 stops one wide child (table, chip row) from stretching every page past the screen. */}
      <div className="flex-1 min-w-0 flex flex-col md:ml-64">
        {/* Mobile top bar */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 border-b bg-card/80 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-primary/10">
              <Activity className="w-4 h-4 text-primary" />
            </div>
            <span className="font-bold">MyHealth</span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-11 md:size-8"
              onClick={() => setFeedbackOpen(true)}
              aria-label="Feedback"
            >
              <MessageSquare className="w-4 h-4" />
            </Button>
            <ThemeToggle />
            <Button variant="ghost" size="icon" className="size-11 md:size-8" onClick={handleLogout} aria-label="Log out">
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </header>

        {/* Page content */}
        <main id="main-content" tabIndex={-1} className="outline-none flex-1 p-4 sm:p-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
          {children}
        </main>

        {/* Mobile bottom nav */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 border-t bg-card/90 backdrop-blur-sm flex items-center px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] z-10">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex-1 min-w-0 flex flex-col items-center gap-0.5 px-1 py-1.5 rounded-lg min-h-11 justify-center transition-colors",
                  active ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </div>
  );
}

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active = pathname === item.href;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors",
        active
          ? "bg-primary/10 text-foreground font-medium"
          : "text-muted-foreground hover:text-foreground hover:bg-muted"
      )}
    >
      <Icon className={cn("w-4 h-4 shrink-0", active && "text-primary")} />
      {item.label}
    </Link>
  );
}
