"use client";

import { useCallback, useEffect, useState } from "react";
import type { Match } from "@/lib/real/server";

/**
 * The analysed match, kept fresh while it is still being analysed.
 * With a spoiler lock the server strips everything after the cutoff before replying,
 * so a locked screen never holds later footage in memory at all.
 */
export function useMatch(id: string, lock: number | null) {
  const [loaded, setLoaded] = useState<{ key: string; match: Match } | null>(null);
  const key = `${id}:${lock}`;

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/matches/${id}${lock !== null ? `?upTo=${lock}` : ""}`);
    if (res.ok) setLoaded({ key, match: await res.json() });
  }, [id, lock, key]);

  const match = loaded?.key === key ? loaded.match : null;
  const working = match === null || match.status === "analysing" || match.status === "preparing" || match.status === "uploaded";
  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const timer = working ? setInterval(() => void refresh(), 3000) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [working, refresh]);

  return { match, refresh };
}
