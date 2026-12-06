"use client";

import { AnimatePresence, motion } from "motion/react";

function Digit({ value }: { value: number | string }) {
  return (
    <span className="relative inline-block h-[0.9em] w-[0.62em] overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.span
          key={value}
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "-100%" }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 flex items-center justify-center"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Side({ name, badge, flip }: { name: string; badge: React.ReactNode; flip?: boolean }) {
  // Long club names get a smaller size, so they wrap instead of squeezing the score.
  const size = name.length > 12 ? "text-lg sm:text-2xl" : "text-2xl sm:text-4xl";
  return (
    <div className={`flex min-w-0 items-center gap-3 ${flip ? "flex-col sm:flex-row-reverse sm:justify-end" : "flex-col sm:flex-row sm:justify-end"}`}>
      <span className={`order-2 min-w-0 text-center font-display font-extrabold tracking-wide uppercase sm:order-none ${size}`}>{name}</span>
      {badge}
    </div>
  );
}

export function Scoreboard({
  names,
  badges,
  score,
  label,
  live,
}: {
  names: [string, string];
  badges: [React.ReactNode, React.ReactNode];
  /** Null when there is no evidence for a score. */
  score: [number, number] | null;
  label: string;
  live?: boolean;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-8">
      <Side name={names[0]} badge={badges[0]} />
      <div className="flex flex-col items-center gap-1">
        <span className={`eyebrow flex items-center gap-1.5 rounded-full px-3 py-1 ${live ? "bg-accent" : "bg-white/10"}`}>
          {live && <span className="size-1.5 animate-pulse rounded-full bg-white" />}
          {label}
        </span>
        <p aria-label={score ? `${names[0]} ${score[0]}, ${names[1]} ${score[1]}` : "Score not known"} className="font-display text-6xl leading-none font-black tabular-nums sm:text-7xl">
          <Digit value={score ? score[0] : "?"} />
          <span className="mx-1 text-muted/60 sm:mx-3">–</span>
          <Digit value={score ? score[1] : "?"} />
        </p>
      </div>
      <Side name={names[1]} badge={badges[1]} flip />
    </div>
  );
}
