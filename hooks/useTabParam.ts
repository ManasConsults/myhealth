"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** Keeps the open tab in `?tab=`, so a refresh or shared link reopens it. The first tab is the default. */
export function useTabParam(tabs: readonly [string, ...string[]]) {
  const pathname = usePathname();
  const param = useSearchParams().get("tab");
  const tab = param && tabs.includes(param) ? param : tabs[0];

  function setTab(next: string) {
    // Replace, not push: otherwise Back on a phone would step through every tab before leaving the page
    window.history.replaceState(null, "", next === tabs[0] ? pathname : `${pathname}?tab=${next}`);
  }

  return [tab, setTab] as const;
}
