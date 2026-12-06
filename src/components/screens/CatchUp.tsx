"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Crest } from "@/components/match/Crest";
import { PrimaryButton, rise, stagger } from "@/components/ui";
import { Narration } from "@/components/useNarration";
import { FULL_TIME, recap, type RecapLength } from "@/lib/engine";
import { FEED, LIVE_MINUTE, type Follow } from "@/lib/feed";

const LENGTHS: { id: RecapLength; name: string; what: string }[] = [
  { id: "short", name: "30 seconds", what: "Only what matters most" },
  { id: "medium", name: "2 minutes", what: "Key moments and changes" },
  { id: "full", name: "Detailed", what: "Your player and tactics too" },
];

/** What the cutoff choices look like. The demo counts minutes to 90; real footage counts seconds of video. */
export type Scale = { presets: { m: number; label: string }[]; min: number; max: number; step: number; start: number; show: (m: number) => string; crests?: [React.ReactNode, React.ReactNode] };

const DEMO_SCALE: Scale = {
  presets: [
    { m: 30, label: "30'" },
    { m: 45, label: "Half-time" },
    { m: 60, label: "60'" },
  ],
  min: 5,
  max: FULL_TIME,
  step: 1,
  start: 60,
  show: (m) => `${m}'`,
};

/** Setting up a catch-up. Nothing on this screen depends on what has happened. */
export function CatchUpSetup({ onBuild, onReveal, scale = DEMO_SCALE }: { onBuild: (cutoff: number, length: RecapLength) => void; onReveal: () => void; scale?: Scale }) {
  const [cutoff, setCutoff] = useState(scale.start);
  const [length, setLength] = useState<RecapLength>("short");

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-5">
      <motion.div variants={rise} className="panel spotlight flex flex-col items-center gap-3 p-6">
        <div className="flex items-center gap-6">
          {scale.crests?.[0] ?? <Crest team="F" className="h-16 w-[3.75rem]" />}
          <span aria-label="Score hidden" className="font-display text-6xl font-black text-muted blur-[2px]">
            ? – ?
          </span>
          {scale.crests?.[1] ?? <Crest team="B" className="h-16 w-[3.75rem]" />}
        </div>
        <p className="eyebrow flex items-center gap-2 text-muted">
          <Icon name="lock" className="size-3.5" />
          Score and events hidden
        </p>
      </motion.div>

      <motion.h1 variants={rise} className="font-display text-5xl leading-[0.9] font-black uppercase sm:text-6xl">
        Catch me up <span className="text-accent">without spoilers</span>
      </motion.h1>

      <motion.fieldset variants={rise}>
        <legend className="eyebrow mb-2 text-muted">Tell me what happened up to</legend>
        <div className="grid grid-cols-3 gap-2">
          {scale.presets.map((o) => (
            <button key={o.m} type="button" aria-pressed={cutoff === o.m} onClick={() => setCutoff(o.m)} className={`cursor-pointer rounded-2xl border py-3 font-semibold transition ${cutoff === o.m ? "border-accent bg-accent" : "border-white/15 hover:border-white/40"}`}>
              {o.label}
            </button>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-3 text-sm text-muted">
          <span>Or</span>
          <input type="range" min={scale.min} max={scale.max} step={scale.step} value={cutoff} onChange={(e) => setCutoff(Number(e.target.value))} aria-label="Cutoff minute" className="h-6 min-w-0 flex-1 cursor-pointer accent-[#e10a17]" />
          <span className="min-w-9 text-right font-display text-xl font-extrabold text-ink tabular-nums">{scale.show(cutoff)}</span>
        </label>
      </motion.fieldset>

      <motion.fieldset variants={rise} className="flex flex-col gap-2">
        <legend className="eyebrow mb-2 text-muted">How much time do you have?</legend>
        {LENGTHS.map((l) => (
          <button key={l.id} type="button" aria-pressed={length === l.id} onClick={() => setLength(l.id)} className={`flex cursor-pointer items-baseline justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${length === l.id ? "border-accent bg-accent/15" : "border-white/10 bg-tile hover:border-white/30"}`}>
            <span className="font-semibold">{l.name}</span>
            <span className="text-sm text-muted">{l.what}</span>
          </button>
        ))}
      </motion.fieldset>

      <motion.div variants={rise} className="flex flex-col gap-3">
        {/* The broadcast has only reached the live minute, so a later cutoff stops there. */}
        <PrimaryButton onClick={() => onBuild(Math.min(cutoff, scale === DEMO_SCALE ? LIVE_MINUTE : scale.max), length)}>Build my recap</PrimaryButton>
        <button type="button" onClick={onReveal} className="cursor-pointer py-1 text-sm text-muted underline underline-offset-4 hover:text-ink">
          Reveal the live match (shows spoilers)
        </button>
      </motion.div>
    </motion.div>
  );
}

type RecapShape = { when: string; headline: string; summary: string; sections: { title: string; lines: string[] }[]; next?: string };

/** The recap screen. It draws whatever it is given, so the demo match and real footage look the same. */
export function RecapView({
  r,
  length,
  exploreLabel,
  narration,
  onLength,
  onChange,
  onExplore,
  onReveal,
}: {
  r: RecapShape;
  length: RecapLength;
  exploreLabel: string;
  narration: { request: React.ComponentProps<typeof Narration>["request"]; endpoint?: string };
  onLength: (l: RecapLength) => void;
  onChange: () => void;
  onExplore: () => void;
  onReveal: () => void;
}) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-4">
      <motion.div variants={rise} role="group" aria-label="Recap length" className="flex gap-1 rounded-full bg-black/40 p-1">
        {LENGTHS.map((l) => (
          <button key={l.id} type="button" aria-pressed={length === l.id} onClick={() => onLength(l.id)} className="relative flex-1 cursor-pointer rounded-full py-2 text-sm font-semibold">
            {length === l.id && <motion.span layoutId="length" className="absolute inset-0 rounded-full bg-accent" />}
            <span className="relative">{l.name}</span>
          </button>
        ))}
      </motion.div>

      <motion.article variants={rise} className="panel panel-hot flex flex-col gap-4 p-5 sm:p-7">
        <p className="eyebrow text-accent-hi">The story up to {r.when}</p>
        <h1 className="font-display text-5xl leading-[0.9] font-black uppercase sm:text-6xl">{r.headline}</h1>
        <Narration className="text-base" request={narration.request} endpoint={narration.endpoint} written={r.summary} />
        {r.sections.map((s) => (
          <section key={s.title} className="border-t border-line pt-3">
            <h2 className="eyebrow mb-2 text-muted">{s.title}</h2>
            <ul className="flex flex-col gap-1.5 text-sm leading-relaxed">
              {s.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
        {r.next && (
          <div className="rounded-2xl bg-white/5 p-4">
            <p className="eyebrow mb-1">Watch next</p>
            <p className="leading-relaxed">{r.next}</p>
          </div>
        )}
      </motion.article>

      <motion.div variants={rise} className="flex flex-col gap-3">
        <PrimaryButton onClick={onExplore}>{exploreLabel}</PrimaryButton>
        <div className="flex justify-between gap-3 text-sm text-muted">
          <button type="button" onClick={onChange} className="cursor-pointer underline underline-offset-4 hover:text-ink">
            Change cutoff
          </button>
          <button type="button" onClick={onReveal} className="cursor-pointer underline underline-offset-4 hover:text-ink">
            Jump to live (reveals the rest)
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function Recap({ cutoff, length, follow, onLength, onChange, onExplore, onReveal }: { cutoff: number; length: RecapLength; follow: Follow; onLength: (l: RecapLength) => void; onChange: () => void; onExplore: () => void; onReveal: () => void }) {
  return (
    <RecapView
      r={recap(FEED, cutoff, length, follow)}
      length={length}
      exploreLabel={`Explore the match up to ${cutoff}'`}
      narration={{ request: { kind: "recap", minute: cutoff, length, ...follow } }}
      onLength={onLength}
      onChange={onChange}
      onExplore={onExplore}
      onReveal={onReveal}
    />
  );
}
