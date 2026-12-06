"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Narration } from "@/components/useNarration";
import { averagePositions, changeHeadline, changeText, figure, NEEDED, playerOf, whatChanged, windows, type Signal } from "@/lib/engine";
import { FEED, type Follow } from "@/lib/feed";
import { PitchMap } from "./PitchMap";

const EASE = [0.22, 1, 0.36, 1] as const;

function Bar({ value, max, hot }: { value: number; max: number; hot?: boolean }) {
  return (
    <div className="h-2 flex-1 rounded-full bg-white/5">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${max ? (100 * value) / max : 0}%` }}
        transition={{ duration: 0.6, ease: EASE }}
        className={`h-full rounded-full ${hot ? "bg-accent-hi" : "bg-white/35"}`}
      />
    </div>
  );
}

export function Evidence({ signals }: { signals: Signal[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {signals.map((s) => {
        const max = Math.max(s.before, s.after);
        return (
          <li key={s.id} className={s.fired ? "" : "opacity-70"}>
            <p className="text-sm font-semibold">
              {s.label}
              {!s.fired && <span className="font-normal text-muted"> · not notable</span>}
            </p>
            {[s.before, s.after].map((value, i) => (
              <div key={i} className="mt-1.5 flex items-center gap-3">
                <Bar value={value} max={max} hot={i === 1} />
                <span className={`w-12 text-right text-sm tabular-nums ${i ? "font-bold" : "text-muted"}`}>{figure(s, value)}</span>
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

export function ChangeCard({ minute, follow }: { minute: number; follow: Follow }) {
  const insight = whatChanged(FEED, minute);
  const [view, setView] = useState<"before" | "after">("after");
  const [why, setWhy] = useState(false);

  if (insight.kind === "quiet") {
    const pair = windows(minute);
    const all = { from: 0, to: minute, label: "So far" };
    return (
      <section aria-labelledby="change-title" className="panel flex flex-col gap-4 p-4 sm:p-6">
        <p className="eyebrow text-muted">What changed</p>
        <h2 id="change-title" className="font-display text-3xl leading-[0.95] font-extrabold uppercase sm:text-5xl">
          Nothing significant yet
        </h2>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          {insight.reason} A change is only shown when at least {NEEDED} signals agree.
        </p>
        <PitchMap dots={averagePositions(FEED, minute, pair?.after ?? all, follow.team)} view={follow.team} highlight={[follow]} />
      </section>
    );
  }

  const { change } = insight;
  const window = view === "before" ? change.before : change.after;
  const fired = change.signals.filter((s) => s.fired);
  const arrival = [...FEED.events].find((e) => e.type === "sub" && e.team !== change.team && e.m <= minute && e.m >= change.after.from - 1);
  const spotlight = [follow, ...(arrival ? [{ team: arrival.team, number: arrival.p }] : [])];
  const headline = changeHeadline(FEED, change, follow.team);

  return (
    <section aria-labelledby="change-title" className="panel panel-hot flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow text-accent-hi">What changed · {change.after.label.toLowerCase()}</p>
        <p className="flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-xs">
          <span aria-hidden className="flex gap-0.5">
            {change.signals.map((s, i) => (
              <span key={s.id} className={`h-3 w-1 rounded-full ${i < change.fired ? "bg-accent-hi" : "bg-white/20"}`} />
            ))}
          </span>
          {change.fired} of {change.signals.length} signals agree
        </p>
      </div>

      <motion.h2 key={headline} id="change-title" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }} className="font-display text-4xl leading-[0.92] font-black uppercase sm:text-6xl">
        {headline}
      </motion.h2>
      <p className="max-w-2xl text-base leading-relaxed text-white/85">{changeText(FEED, change)}</p>

      <div role="group" aria-label="Compare periods" className="flex gap-1 self-start rounded-full bg-black/40 p-1">
        {(["before", "after"] as const).map((v) => (
          <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className="relative cursor-pointer rounded-full px-4 py-2 text-sm font-semibold">
            {view === v && <motion.span layoutId="period" className="absolute inset-0 rounded-full bg-accent" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className="relative">{change[v].label}</span>
          </button>
        ))}
      </div>

      <PitchMap dots={averagePositions(FEED, minute, window, change.team)} view={change.team} zone={view === "after" ? change.side : undefined} highlight={spotlight} />

      <ul className="grid grid-cols-3 gap-2">
        {fired.slice(0, 3).map((s) => (
          <li key={s.id} className="rounded-2xl border border-white/10 bg-black/30 p-3">
            <p className="font-display text-3xl leading-none font-extrabold tabular-nums sm:text-4xl">{figure(s, view === "before" ? s.before : s.after)}</p>
            <p className="mt-1 text-xs leading-snug text-muted">{s.label}</p>
          </li>
        ))}
      </ul>

      <button type="button" onClick={() => setWhy((v) => !v)} aria-expanded={why} className="flex cursor-pointer items-center justify-between rounded-full border border-white/20 px-5 py-3 text-sm font-semibold transition hover:border-accent-hi hover:bg-accent/10">
        Why we think this
        <motion.span animate={{ rotate: why ? -90 : 90 }}>
          <Icon name="arrow" className="size-4" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {why && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
            <div className="flex flex-col gap-4 pt-1">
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
              <div className="rounded-2xl border border-dashed border-white/25 p-4">
                <p className="eyebrow mb-2 text-accent-hi">Interpretation · not a verified fact</p>
                <Narration request={{ kind: "change", minute: Math.floor(minute), ...follow }} written={changeText(FEED, change)} />
              </div>
              {change.alternatives.length > 0 && (
                <div className="rounded-2xl bg-white/5 p-4 text-sm leading-relaxed">
                  <p className="font-semibold">Or it could be</p>
                  <ul className="mt-1 text-muted">
                    {change.alternatives.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs text-muted">
                Computed from the simulated event feed. Ringed on the pitch: your player
                {arrival ? ` and substitute ${playerOf(FEED, arrival.team, arrival.p).name}` : ""}.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
