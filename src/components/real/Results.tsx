"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Evidence } from "@/components/match/ChangeCard";
import { MomentumTimeline, type Marker } from "@/components/match/MomentumTimeline";
import { Scoreboard } from "@/components/match/Scoreboard";
import { changeWords, NEEDED, timecode, viewAt, whatChanged, type Change, type MatchEvent, type PhaseStats, type Review, type Side, type Status, type View } from "@/lib/real/analysis";
import type { Match } from "@/lib/real/server";

const LABEL: Record<MatchEvent["type"], string> = {
  goal: "Goal",
  shot: "Shot",
  save: "Save",
  corner: "Corner",
  free_kick: "Free kick",
  penalty: "Penalty",
  card: "Card",
  substitution: "Substitution",
  foul: "Foul",
  offside: "Offside",
  kick_off: "Kick-off",
};

const STATUS: Record<Status, { text: string; tone: string }> = {
  confirmed: { text: "Checked by you", tone: "border-[#7ee2a8]/50 text-[#7ee2a8]" },
  scoreboard: { text: "Backed by the scoreboard", tone: "border-[#7ee2a8]/50 text-[#7ee2a8]" },
  observed: { text: "AI observation", tone: "border-white/20 text-muted" },
  disputed: { text: "Doubtful", tone: "border-accent-hi/50 text-accent-hi" },
};

const badge = (side: Side, name: string) => (
  <span className={`grid size-12 shrink-0 place-items-center rounded-2xl font-display text-2xl font-black text-black sm:size-14 ${side === "a" ? "bg-ink" : "bg-away"}`}>{name.charAt(0).toUpperCase()}</span>
);

/** Attacking pressure in half-minute slices: seconds in the other team's third. */
function pressure(view: View, until: number) {
  const out: { t: number; value: number }[] = [];
  for (let from = 0; from < until; from += 30) {
    let value = 0;
    for (const p of view.play) {
      const overlap = Math.min(p.to, from + 30) - Math.max(p.from, from);
      if (overlap > 0) value += (p.team === "a" ? 1 : -1) * overlap * (p.third === "attacking" ? 1 : p.third === "middle" ? 0.3 : 0);
    }
    out.push({ t: Math.min(from + 15, until), value });
  }
  return out;
}

/** Where a side's visible attacks went, in one phase. The side attacks to the right. */
function ZoneMap({ phase, side, name }: { phase: PhaseStats; side: Side; name: string }) {
  const channels = phase.channels[side];
  const total = channels.left + channels.centre + channels.right;
  return (
    <figure className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1d14]">
      <svg viewBox="-3 -3 111 74" className="block w-full" role="img" aria-label={`${name}: attacking play by channel, ${phase.label}`}>
        {(["left", "centre", "right"] as const).map((channel, i) => {
          const share = total ? channels[channel] / total : 0;
          return (
            <g key={channel}>
              <motion.rect x="70" y={i * (68 / 3)} width="35" height={68 / 3} fill="#e10a17" initial={{ opacity: 0 }} animate={{ opacity: share ? 0.15 + share * 0.8 : 0 }} transition={{ duration: 0.4 }} />
              <text x="87.5" y={i * (68 / 3) + 13} textAnchor="middle" fontSize="6" fontWeight="700" fill="#fff">
                {total ? `${Math.round(share * 100)}%` : "–"}
              </text>
              <text x="66" y={i * (68 / 3) + 12.5} textAnchor="end" fontSize="3.6" fill="#fff" opacity=".6">
                {channel}
              </text>
            </g>
          );
        })}
        <g fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".4">
          <rect x="0" y="0" width="105" height="68" />
          <line x1="52.5" x2="52.5" y1="0" y2="68" />
          <circle cx="52.5" cy="34" r="9.15" />
          <rect x="0" y="13.85" width="16.5" height="40.3" />
          <rect x="88.5" y="13.85" width="16.5" height="40.3" />
        </g>
      </svg>
      <figcaption className="flex justify-between gap-3 border-t border-white/10 px-3 py-2 text-xs text-muted">
        <span>{name} attack →</span>
        <span>{Math.round(total)}s of visible attacking play with a clear channel</span>
      </figcaption>
    </figure>
  );
}

function ChangePanel({ change, names, onSeek }: { change: Change; names: Record<Side, string>; onSeek: (t: number) => void }) {
  const [phase, setPhase] = useState<"before" | "after">("after");

  if (change.kind === "quiet") {
    return (
      <section className="panel flex flex-col gap-3 p-4 sm:p-6">
        <p className="eyebrow text-muted">What changed</p>
        <h2 className="font-display text-3xl leading-[0.95] font-extrabold uppercase sm:text-4xl">No change to report</h2>
        <p className="text-sm leading-relaxed text-muted">
          {change.reason} At least {NEEDED} signals must agree before anything is claimed.
        </p>
        {change.before && change.after && (
          <table className="w-full text-left text-sm">
            <caption className="eyebrow mb-2 text-left text-muted">What was measured</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 font-normal">Phase</th>
                <th className="font-normal">{names.a}: attacking</th>
                <th className="font-normal">{names.b}: attacking</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[change.before, change.after].map((p) => (
                <tr key={p.label} className="border-t border-line">
                  <th className="py-1.5 font-semibold">{p.label}</th>
                  <td>{Math.round(p.attack.a)}s</td>
                  <td>{Math.round(p.attack.b)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    );
  }

  const words = changeWords(change, names[change.team]);
  return (
    <section className="panel panel-hot flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow text-accent-hi">
          What changed · from {timecode(change.at)} in the video
        </p>
        <p className="rounded-full border border-white/15 px-3 py-1 text-xs">
          {change.fired} of {change.signals.length} signals · {change.strength} evidence
        </p>
      </div>
      <h2 className="font-display text-4xl leading-[0.92] font-black uppercase sm:text-5xl">{words.headline}</h2>
      <dl className="flex flex-col gap-3 text-sm leading-relaxed">
        <div>
          <dt className="eyebrow text-muted">What was seen</dt>
          <dd className="mt-1 text-base">{words.what}</dd>
        </div>
        <div>
          <dt className="eyebrow text-muted">Why it might matter · interpretation</dt>
          <dd className="mt-1">{words.why}</dd>
        </div>
      </dl>
      <button type="button" onClick={() => onSeek(change.at)} className="self-start rounded-full bg-accent px-5 py-2.5 text-sm font-semibold">
        Watch from {timecode(change.at)}
      </button>

      <div role="group" aria-label="Compare phases" className="flex gap-1 self-start rounded-full bg-black/40 p-1">
        {(["before", "after"] as const).map((p) => (
          <button key={p} type="button" onClick={() => setPhase(p)} aria-pressed={phase === p} className={`cursor-pointer rounded-full px-4 py-2 text-sm font-semibold ${phase === p ? "bg-accent" : ""}`}>
            {change[p].label}
          </button>
        ))}
      </div>
      <ZoneMap phase={change[phase]} side={change.team} name={names[change.team]} />

      <p className="flex gap-4 text-xs text-muted">
        <span>
          <span className="mr-1.5 inline-block size-2 bg-white/35" />
          {change.before.label}
        </span>
        <span>
          <span className="mr-1.5 inline-block size-2 bg-accent-hi" />
          {change.after.label}
        </span>
      </p>
      <Evidence signals={change.signals} />
      <ul className="rounded-2xl bg-white/5 p-4 text-xs leading-relaxed text-muted">
        {change.limits.map((limit) => (
          <li key={limit}>{limit}</li>
        ))}
      </ul>
    </section>
  );
}

export function Results({
  match,
  lock,
  onBack,
  onResume,
  onReview,
  onDelete,
}: {
  match: Match;
  /** Seconds of video the viewer may see, or null for all of it. */
  lock: number | null;
  onBack: () => void;
  onResume: () => void;
  onReview: (event: string, review: Review | null) => void;
  onDelete: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const limit = lock ?? match.duration;
  const view = viewAt(match.windows, limit + 1, match.reviews);
  const change = whatChanged(view);
  const names: Record<Side, string> = { a: match.teams.a.name, b: match.teams.b.name };
  const done = match.windows.filter((w) => w.state === "done").length;
  const working = match.status === "analysing" || match.status === "preparing";

  const seek = (t: number) => {
    const el = video.current;
    if (!el) return;
    el.currentTime = Math.min(limit, Math.max(0, t));
    setTime(el.currentTime);
    el.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const markers: Marker[] = view.events
    .filter((e) => e.team && e.status !== "disputed" && ["goal", "shot", "save", "penalty", "card", "substitution"].includes(e.type))
    .map((e) => ({
      id: e.id,
      t: e.t,
      side: e.team === "a" ? 0 : 1,
      kind: e.type === "goal" ? "goal" : e.type === "card" ? "card" : e.type === "substitution" ? "sub" : "chance",
      stamp: timecode(e.t),
      label: `${LABEL[e.type]}, ${names[e.team!]}`,
    }));

  // The scoreboard follows the video, so it never runs ahead of what is on screen.
  const now = view.readings.filter((r) => r.t <= time + 0.5).at(-1);
  const goalsSoFar = view.events.filter((e) => e.type === "goal" && e.status !== "disputed" && e.t <= time + 0.5);
  const score: [number, number] | null = now
    ? [now.a, now.b]
    : view.scoreSource
      ? [goalsSoFar.filter((g) => g.team === "a").length, goalsSoFar.filter((g) => g.team === "b").length]
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="flex cursor-pointer items-center gap-1 rounded-full bg-tile-hi py-1.5 pr-3.5 pl-2 text-sm font-medium hover:bg-white/15">
          <Icon name="back" className="size-4" />
          Your footage
        </button>
        <button type="button" onClick={onDelete} className="cursor-pointer text-xs text-muted underline underline-offset-4 hover:text-ink">
          Delete this video
        </button>
      </div>

      {(match.status !== "done" || done < match.windows.length) && (
        <section role="status" className="panel flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-semibold">{match.message}</span>
            <span className="text-muted">
              {done} of {match.windows.length} minutes analysed
            </span>
          </div>
          <div className="flex gap-1" aria-hidden>
            {match.windows.map((w) => (
              <span key={w.from} className={`h-1.5 flex-1 rounded-full ${w.state === "done" ? "bg-accent" : w.state === "failed" ? "bg-[#ffd21f]" : "bg-white/15"} ${working && w.state === "pending" ? "animate-pulse" : ""}`} />
            ))}
          </div>
          {!working && (
            <button type="button" onClick={onResume} className="cursor-pointer self-start rounded-full bg-accent px-5 py-2 text-sm font-semibold">
              Resume analysis
            </button>
          )}
        </section>
      )}

      <section aria-label="Match" className="panel spotlight flex flex-col gap-3 p-4 sm:px-7 sm:py-4">
        <Scoreboard
          names={[names.a, names.b]}
          badges={[badge("a", names.a), badge("b", names.b)]}
          score={score}
          label={`Video ${timecode(time)}`}
        />
        <p className="text-center text-xs text-muted">
          {view.scoreSource ? `Score at this point in the video, from the ${view.scoreSource}.` : "No score yet."}
        </p>
        <MomentumTimeline
          names={[names.a, names.b]}
          total={match.duration}
          current={Math.min(time, limit)}
          limit={limit}
          locked={lock !== null}
          playing={playing}
          series={pressure(view, Math.min(time, view.upTo))}
          markers={markers.filter((m) => m.t <= time + 0.5)}
          format={(t) => `Video ${timecode(t)}`}
          playLabel="Play video"
          ends={["0:00", timecode(match.duration)]}
          onScrub={(t) => {
            if (video.current) video.current.currentTime = Math.min(limit, t);
            setTime(Math.min(limit, t));
          }}
          onPlay={() => (video.current?.paused ? void video.current.play() : video.current?.pause())}
          onSelect={(m) => seek(m.t - 4)}
        />
      </section>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <video
            ref={video}
            src={`/api/matches/${match.id}/video`}
            controls
            playsInline
            preload="metadata"
            onTimeUpdate={(e) => {
              // Under a spoiler lock the player stops at the cutoff and cannot be dragged past it.
              if (e.currentTarget.currentTime > limit) {
                e.currentTarget.pause();
                e.currentTarget.currentTime = limit;
              }
              setTime(Math.min(e.currentTarget.currentTime, limit));
            }}
            onSeeking={(e) => {
              if (e.currentTarget.currentTime > limit) e.currentTarget.currentTime = limit;
            }}
            onSeeked={(e) => setTime(Math.min(e.currentTarget.currentTime, limit))}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            className="aspect-video w-full rounded-[1.5rem] border border-line bg-black"
          />
          <ChangePanel change={change} names={names} onSeek={seek} />
        </div>

        <section aria-label="Event timeline" className="panel p-4 lg:max-h-[80dvh] lg:overflow-y-auto">
          <h2 className="eyebrow mb-1 text-muted">Events · {view.events.length}</h2>
          <p className="mb-2 text-xs text-muted">
            Times are positions in the video. {view.replays > 0 && `${view.replays} replay(s) ignored.`}
          </p>
          {view.events.length === 0 && <p className="text-sm text-muted">Events appear here as each minute is analysed.</p>}
          <ul className="divide-y divide-line">
            {view.events.map((e) => {
              const open = openId === e.id;
              return (
                <li key={e.id}>
                  <button type="button" onClick={() => setOpenId(open ? null : e.id)} aria-expanded={open} className="flex w-full cursor-pointer items-center gap-3 py-2.5 text-left">
                    <span className="w-11 shrink-0 font-display text-xl font-extrabold tabular-nums">{timecode(e.t)}</span>
                    <span className={`h-7 w-1 shrink-0 rounded-full ${e.team === "a" ? "bg-ink" : e.team === "b" ? "bg-away" : "bg-white/20"}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-semibold ${e.status === "disputed" ? "line-through opacity-60" : ""}`}>
                        {LABEL[e.type]} · {e.team ? names[e.team] : "team unclear"}
                      </span>
                      <span className={`mt-0.5 inline-block rounded-full border px-2 text-[0.65rem] ${STATUS[e.status].tone}`}>{STATUS[e.status].text}</span>
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="mb-3 flex flex-col gap-2 rounded-2xl bg-white/5 p-3 text-xs leading-relaxed">
                          <p>
                            <span className="font-semibold">Evidence:</span> {e.basis}.
                          </p>
                          <p>
                            <span className="font-semibold">Model confidence:</span> {e.confidence}
                            {e.shirt !== null && ` · it read shirt number ${e.shirt}, which is often wrong`}
                          </p>
                          {e.seen && (
                            <p className="text-muted">
                              <span className="font-semibold">AI description, unverified:</span> {e.seen}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button type="button" onClick={() => seek(e.t - 5)} className="cursor-pointer rounded-full bg-accent px-3 py-1.5 font-semibold">
                              Watch it
                            </button>
                            <button type="button" onClick={() => onReview(e.id, match.reviews[e.id] === "confirmed" ? null : "confirmed")} className="cursor-pointer rounded-full border border-white/25 px-3 py-1.5 hover:bg-white/10">
                              {match.reviews[e.id] === "confirmed" ? "Undo check" : "It's right"}
                            </button>
                            <button type="button" onClick={() => onReview(e.id, "rejected")} className="cursor-pointer rounded-full border border-white/25 px-3 py-1.5 hover:bg-white/10">
                              It&apos;s wrong, remove
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
