"use client";

import type { Review } from "@/lib/real/analysis";
import { Results } from "./Results";
import { useMatch } from "./useMatch";

/** The match tab for real footage: the existing results screen, fed by the server's gated copy. */
export function RealMatch({ id, lock, onBack }: { id: string; lock: number | null; onBack: () => void }) {
  const { match, refresh } = useMatch(id, lock);
  if (!match) return <p className="text-sm text-muted">Loading…</p>;
  return (
    <Results
      match={match}
      lock={lock}
      onBack={onBack}
      onResume={async () => {
        await fetch(`/api/matches/${id}/run`, { method: "POST" });
        await refresh();
      }}
      onReview={async (event: string, review: Review | null) => {
        await fetch(`/api/matches/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ event, review }) });
        await refresh();
      }}
      onDelete={async () => {
        if (!window.confirm("Delete this video and its analysis from this computer?")) return;
        await fetch(`/api/matches/${id}`, { method: "DELETE" });
        onBack();
      }}
    />
  );
}
