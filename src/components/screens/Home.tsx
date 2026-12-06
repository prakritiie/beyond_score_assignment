"use client";

import { motion, type Variants } from "motion/react";
import { Icon, type IconName } from "@/components/icons";
import { PrimaryButton, rise, stagger } from "@/components/ui";
import { MatchPreview } from "./MatchPreview";

const FEATURES: { icon: IconName; label: string }[] = [
  { icon: "swap", label: "What changed" },
  { icon: "player", label: "Your story" },
  { icon: "lock", label: "Catch up" },
];

/** Headline lines slide up out of a mask, one after another. */
const line: Variants = {
  hidden: { y: "105%" },
  show: { y: 0, transition: { duration: 0.7, ease: [0.16, 1, 0.3, 1] } },
};

function Line({ children }: { children: React.ReactNode }) {
  return (
    <span className="block overflow-hidden pt-[0.04em]">
      <motion.span variants={line} className="block whitespace-nowrap">
        {children}
      </motion.span>
    </span>
  );
}

export function Home({ onStart, onLate, onFootage }: { onStart: () => void; onLate: () => void; onFootage: () => void }) {
  return (
    <div className="flex flex-1 flex-col lg:justify-center">
      {/* Desktop: both columns share one height, so their tops and bottoms line up. */}
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="grid w-full grid-cols-[minmax(0,1fr)] gap-6 lg:h-[clamp(35rem,calc(100dvh-8rem),46rem)] lg:grid-cols-[1.08fr_0.92fr] lg:grid-rows-[1fr_auto] lg:gap-x-12 lg:gap-y-5"
      >
        <div className="min-w-0 lg:self-start">
          <motion.p variants={rise} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] py-1.5 pr-4 pl-3 text-sm text-muted">
            <span className="size-2 animate-pulse rounded-full bg-accent" />
            <span className="font-semibold text-ink">There&apos;s more to every match</span>
          </motion.p>

          <h1 className="mt-4 font-display text-[clamp(3.4rem,17vw,5.5rem)] leading-[0.88] font-black tracking-[-0.005em] uppercase lg:text-[min(7.6rem,8vw,12.6dvh)]">
            <Line>More than</Line>
            <Line>the score.</Line>
            <Line>See what</Line>
            <Line>
              <span className="text-accent">changed</span>.
            </Line>
          </h1>

          <motion.p variants={rise} className="mt-4 max-w-md text-base leading-relaxed text-muted xl:text-lg">
            Why the game turned, how your player is doing and what you missed, with the evidence to back it.
          </motion.p>
        </div>

        <motion.div variants={rise} className="h-[37rem] min-h-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-full">
          <MatchPreview />
        </motion.div>

        <motion.div variants={rise} className="flex w-full flex-col gap-3 lg:col-start-1 lg:row-start-2 lg:max-w-[33rem] lg:self-end">
          <ul aria-label="What you get" className="flex items-center justify-between border-y border-white/10 py-3 font-display text-base font-bold tracking-wider uppercase sm:text-lg">
            {FEATURES.map((f) => (
              <li key={f.label} className="flex items-center gap-1.5 sm:gap-2">
                <Icon name={f.icon} className="size-4 text-accent-hi sm:size-5" />
                {f.label}
              </li>
            ))}
          </ul>
          <PrimaryButton onClick={onStart}>Open the demo match</PrimaryButton>
          <button type="button" onClick={onFootage} className="flex cursor-pointer items-center justify-center gap-2 rounded-full border border-white/20 py-3 text-sm font-semibold transition hover:border-accent-hi hover:bg-accent/10">
            <Icon name="football" className="size-4 text-accent-hi" />
            Analyse your own footage
          </button>
          <button type="button" onClick={onLate} className="flex cursor-pointer items-center justify-center gap-2 rounded-full py-1 text-sm font-semibold text-muted transition hover:text-ink">
            <Icon name="lock" className="size-4" />
            Joining late? Catch up without spoilers
          </button>
        </motion.div>
      </motion.div>
    </div>
  );
}
