"use client";

import { RecapView, type Scale } from "@/components/screens/CatchUp";
import { StoryView } from "@/components/screens/Story";
import type { RecapLength } from "@/lib/engine";
import { chaptersOf, gateReviews, gateWindows, recapOf, storyOf, timecode, viewAt, WINDOW_SECONDS, type Side } from "@/lib/real/analysis";
import type { Match } from "@/lib/real/server";
import { useMatch } from "./useMatch";

export type RealFollow = { side: Side; shirt: number | null };

const badge = (side: Side, name: string) => (
  <span className={`grid h-16 w-[3.75rem] place-items-center rounded-2xl font-display text-3xl font-black text-black ${side === "a" ? "bg-ink" : "bg-away"}`}>{name.charAt(0).toUpperCase()}</span>
);

/** Cutoff choices in seconds of video. Analysis works in whole minutes, so cutoffs snap to them. */
export function realScale(match: Match): Scale {
  const minutes = Math.floor(match.duration / WINDOW_SECONDS);
  const at = (share: number) => Math.max(1, Math.round(minutes * share)) * WINDOW_SECONDS;
  return {
    presets: [
      { m: at(0.25), label: timecode(at(0.25)) },
      { m: at(0.5), label: "Half way" },
      { m: at(0.75), label: timecode(at(0.75)) },
    ],
    min: WINDOW_SECONDS,
    max: match.duration,
    step: WINDOW_SECONDS,
    start: at(0.5),
    show: (m) => timecode(m),
    crests: [badge("a", match.teams.a.name), badge("b", match.teams.b.name)],
  };
}

/** A cutoff lands on a whole minute of video; the last partial minute is included only when it is the end. */
export const snap = (cutoff: number, duration: number) => (cutoff >= duration ? duration : Math.max(WINDOW_SECONDS, Math.floor(cutoff / WINDOW_SECONDS) * WINDOW_SECONDS));

/** Everything the viewer may know, from a match the server has already gated. The gate runs again here as a second line. */
function knownView(match: Match, lock: number | null) {
  const cutoff = lock ?? match.duration;
  return viewAt(gateWindows(match.windows, cutoff), cutoff, gateReviews(match.reviews, cutoff));
}

export function RealStory({ id, lock, follow, onFollow }: { id: string; lock: number | null; follow: RealFollow; onFollow: (f: RealFollow) => void }) {
  const { match } = useMatch(id, lock);
  if (!match) return <p className="text-sm text-muted">Loading…</p>;

  const names = { a: match.teams.a.name, b: match.teams.b.name };
  const view = knownView(match, lock);
  const story = storyOf(view, follow.side, follow.shirt, names);
  const full = lock === null && match.status === "done";
  const cutoff = lock ?? match.duration;

  return (
    <StoryView
      chips={[
        ...(["a", "b"] as const).map((side) => ({ key: side, label: names[side], active: follow.side === side && follow.shirt === null, pick: () => onFollow({ side, shirt: null }) })),
        ...storyOf(view, follow.side, null, names).shirts.map((shirt) => ({ key: `${follow.side}${shirt}`, label: `Shirt ${shirt}`, active: follow.shirt === shirt, pick: () => onFollow({ side: follow.side, shirt }) })),
      ]}
      eyebrow={`${full ? "Full-time story" : `Match story · up to ${timecode(view.upTo)}`} · ${follow.shirt === null ? names[follow.side] : `Shirt ${follow.shirt} (as read by AI)`}`}
      watermark={follow.shirt ?? names[follow.side].charAt(0)}
      title={story.title}
      stats={story.stats}
      beats={story.beats}
      touches={[]}
      note={story.note}
      narration={{ request: { kind: "story", cutoff, side: follow.side, shirt: follow.shirt }, endpoint: `/api/matches/${id}/narrate` }}
      chapters={full && view.upTo > 0 ? chaptersOf(view, follow.side, follow.shirt, names) : null}
    />
  );
}

export function RealRecap({
  id,
  cutoff,
  length,
  follow,
  onLength,
  onChange,
  onExplore,
  onReveal,
}: {
  id: string;
  cutoff: number;
  length: RecapLength;
  follow: RealFollow;
  onLength: (l: RecapLength) => void;
  onChange: () => void;
  onExplore: () => void;
  onReveal: () => void;
}) {
  const { match } = useMatch(id, cutoff);
  if (!match) return <p className="text-sm text-muted">Loading…</p>;
  const names = { a: match.teams.a.name, b: match.teams.b.name };
  const r = recapOf(knownView(match, cutoff), length, names, follow);

  return (
    <RecapView
      r={r}
      length={length}
      exploreLabel={`Explore the match up to ${timecode(cutoff)}`}
      narration={{ request: { kind: "recap", cutoff, length, side: follow.side, shirt: follow.shirt }, endpoint: `/api/matches/${id}/narrate` }}
      onLength={onLength}
      onChange={onChange}
      onExplore={onExplore}
      onReveal={onReveal}
    />
  );
}
