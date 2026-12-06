"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Logo } from "@/components/Logo";
import { Crest } from "@/components/match/Crest";
import { Pitch3D } from "@/components/match/Pitch3D";
import { playerOf, type TeamId } from "@/lib/engine";
import { FEED } from "@/lib/feed";

const EASE = [0.22, 1, 0.36, 1] as const;
const HOLD_MS = 4500;

type Slide = { id: string; icon: IconName; tag: string; title: string; text: string };

// Describes what each feature does. Nothing here says what happens in the match.
const SLIDES: Slide[] = [
  { id: "changed", icon: "swap", tag: "What changed", title: "Who is taking control?", text: "And why, with the numbers behind it." },
  { id: "story", icon: "player", tag: "Your story", title: `Follow ${playerOf(FEED, "F", 9).name}`, text: "Shots, chances and how deep he plays." },
  { id: "catchup", icon: "lock", tag: "Catch up", title: "Missed some of it?", text: "The story up to your minute. Nothing after." },
];

function StatusBar() {
  return (
    <div className="relative flex h-7 items-center justify-between px-3 text-[0.8rem] font-semibold">
      <span className="tabular-nums">9:41</span>
      <span className="absolute top-0.5 left-1/2 h-6 w-[5.5rem] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-1.5">
        <svg viewBox="0 0 18 12" className="h-2.5 w-4" fill="currentColor">
          <path d="M0 8h3v4H0zM5 5h3v7H5zM10 2.5h3V12h-3zM15 0h3v12h-3z" />
        </svg>
        <span className="relative h-2.5 w-5 rounded-[3px] border border-white/60 p-px">
          <span className="block h-full w-3/4 rounded-[1px] bg-white" />
        </span>
      </span>
    </div>
  );
}

function Club({ team }: { team: TeamId }) {
  return (
    <span className="flex w-20 flex-col items-center gap-1.5">
      <Crest team={team} className="h-12 w-11 drop-shadow-[0_8px_14px_#000]" />
      <span className="font-display text-lg leading-none font-extrabold tracking-wide uppercase">{FEED.teams[team].name}</span>
    </span>
  );
}

/** A small picture of what each feature gives you. */
function Visual({ id }: { id: string }) {
  if (id === "changed") {
    return (
      <span className="flex items-center gap-2 text-[0.7rem] text-white/70">
        <span className="flex gap-0.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.span key={i} initial={{ scaleY: 0.2, opacity: 0.3 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ delay: 0.25 + i * 0.1 }} className="h-4 w-1.5 rounded-full bg-accent-hi" />
          ))}
        </span>
        Shown only when the signals agree
      </span>
    );
  }
  if (id === "story") {
    return (
      <span className="flex gap-1.5 text-[0.7rem] font-semibold">
        {["Shooting", "Role change", "Chance made"].map((label, i) => (
          <motion.span key={label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.12 }} className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-1">
            {label}
          </motion.span>
        ))}
      </span>
    );
  }
  return (
    <span className="relative block h-6">
      <svg viewBox="0 0 300 24" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <motion.path d="M0 12C20 3 35 2 55 7s30 6 50 0 30 1 45 6 20 6 35 2" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: "easeOut" }} />
      </svg>
      <span className="absolute inset-y-0 right-0 flex w-[38%] items-center justify-center rounded-md border border-white/15 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.1)_0_5px,transparent_5px_10px)]">
        <Icon name="lock" className="size-3" />
      </span>
      <span className="absolute inset-y-0 right-[38%] w-px bg-accent-hi shadow-[0_0_8px_2px_rgb(225_10_23/0.8)]" />
    </span>
  );
}

/**
 * The phone on the homepage: the real fixture with its score deliberately hidden,
 * and the three features taking turns. It can never spoil the match.
 */
export function MatchPreview() {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const still = useReducedMotion();
  const slide = SLIDES[index];
  const auto = !held && !still;

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % SLIDES.length), HOLD_MS);
    return () => clearTimeout(timer);
  }, [auto, index]);

  return (
    <div role="group" aria-label="Preview of BeyondScore" className="relative flex h-full w-full items-end justify-center">
      <div className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[120%] -translate-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(225_10_23/0.32),transparent)]" />

      <div
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className="relative z-10 h-full w-[min(22.5rem,100%)] rounded-[3rem] bg-[linear-gradient(150deg,#6b6b78,#1c1c23_22%,#15151b_70%,#55555f)] p-[3px] shadow-[0_50px_90px_-35px_#000,0_0_0_1px_#000]"
      >
        <div className="relative flex h-full flex-col overflow-hidden rounded-[2.85rem] border-[5px] border-black bg-[#09090d] p-2.5">
          <div className="absolute inset-0 bg-[radial-gradient(90%_55%_at_0%_0%,rgb(225_10_23/0.55),transparent_65%),radial-gradient(80%_50%_at_100%_8%,rgb(110_150_230/0.35),transparent_65%),radial-gradient(90%_40%_at_50%_100%,rgb(225_10_23/0.22),transparent_70%)]" />
          <div className="absolute inset-x-0 top-0 h-2/5 bg-[radial-gradient(rgb(255_255_255/0.14)_1px,transparent_1.4px)] [mask-image:linear-gradient(black,transparent)] bg-[length:6px_6px]" />

          <div className="relative flex min-h-0 flex-1 flex-col">
            <StatusBar />
            <div className="mt-3 flex justify-center">
              <Logo className="h-3.5" />
            </div>

            <div className="mt-4 flex items-start justify-between px-1">
              <Club team="F" />
              <div className="flex flex-col items-center gap-1.5 pt-1">
                <span role="img" aria-label="Score hidden" className="flex items-center gap-2 select-none">
                  {[0, 1].map((side) => (
                    <span key={side} className="grid h-12 w-10 place-items-center rounded-xl border border-white/15 bg-white/[0.08] font-display text-3xl font-black text-white/60 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] backdrop-blur-md">
                      ?
                    </span>
                  ))}
                </span>
                <span className="flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[0.65rem] font-semibold backdrop-blur-md">
                  <Icon name="lock" className="size-3" />
                  No spoilers
                </span>
              </div>
              <Club team="B" />
            </div>

            <div className="flex min-h-0 flex-1 items-center">
              <Pitch3D
                zone={slide.id === "changed"}
                trail={slide.id === "story" ? { from: { u: 0.7, v: 0.5 }, to: { u: 0.49, v: 0.5 } } : undefined}
                className="-mx-1 max-h-full"
              />
            </div>

            <div className="rounded-[1.6rem] border border-white/15 bg-white/[0.09] p-3.5 backdrop-blur-xl">
              {/* story-style progress, which doubles as the way to choose */}
              <div className="flex gap-1.5">
                {SLIDES.map((s, i) => (
                  <button key={s.id} type="button" onClick={() => setIndex(i)} aria-pressed={i === index} aria-label={s.tag} className="flex h-4 flex-1 cursor-pointer items-center">
                    <span className="h-[3px] w-full overflow-hidden rounded-full bg-white/20">
                      {i < index && <span className="block h-full bg-white/60" />}
                      {i === index && (
                        <motion.span
                          key={`${index}-${auto}`}
                          initial={{ width: auto ? "0%" : "100%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: auto ? HOLD_MS / 1000 : 0, ease: "linear" }}
                          className="block h-full bg-accent-hi"
                        />
                      )}
                    </span>
                  </button>
                ))}
              </div>

              <div className="h-[7.25rem]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={slide.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: EASE }} className="pt-1.5">
                    <p className="eyebrow flex items-center gap-1.5 text-accent-hi">
                      <Icon name={slide.icon} className="size-3.5" />
                      {slide.tag}
                    </p>
                    <p className="mt-1 font-display text-2xl leading-none font-extrabold uppercase">{slide.title}</p>
                    <p className="mt-1 text-xs text-white/70">{slide.text}</p>
                    <div className="mt-2.5">
                      <Visual id={slide.id} />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
            <span className="mx-auto mt-2 h-1 w-24 shrink-0 rounded-full bg-white/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
