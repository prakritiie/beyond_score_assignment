"use client";

import { AnimatePresence, motion, MotionConfig, type Variants } from "motion/react";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons";
import { Logo } from "@/components/Logo";
import { Footage } from "@/components/real/Footage";
import { RealMatch } from "@/components/real/RealMatch";
import { RealRecap, RealStory, realScale, snap, type RealFollow } from "@/components/real/RealScreens";
import { CatchUpSetup, Recap } from "@/components/screens/CatchUp";
import { FollowScreen } from "@/components/screens/Follow";
import { Home } from "@/components/screens/Home";
import { MatchCentre, type Clock } from "@/components/screens/MatchCentre";
import { Story } from "@/components/screens/Story";
import type { Match } from "@/lib/real/server";
import { timecode } from "@/lib/real/analysis";
import { FULL_TIME, type RecapLength } from "@/lib/engine";
import { LIVE_MINUTE, type Follow, type Lead } from "@/lib/feed";

type Screen = "home" | "follow" | "match" | "story" | "catchup" | "recap" | "footage";

const ORDER: Screen[] = ["home", "follow", "match", "story", "catchup", "recap", "footage"];

/** Header and screen share these, so logo and content sit on the same edges. */
const GUTTER = "mx-auto w-full px-4 sm:px-6";
const WIDE = "max-w-2xl lg:max-w-[75rem]";
const WIDTH: Record<Screen, string> = {
  home: "max-w-lg lg:max-w-[75rem]",
  follow: "max-w-xl",
  match: WIDE,
  story: WIDE,
  catchup: "max-w-xl",
  recap: "max-w-2xl",
  footage: WIDE,
};

/** `dir` is 1 going forward and -1 going back, so screens travel the right way. */
const slide: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 56 }),
  center: { opacity: 1, x: 0, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] }, transitionEnd: { x: 0 } },
  exit: (dir: number) => ({ opacity: 0, x: dir * -40, transition: { duration: 0.24, ease: "easeOut" } }),
};

const TABS: { id: "match" | "story" | "catchup"; icon: IconName; label: string }[] = [
  { id: "match", icon: "pitch", label: "Match" },
  { id: "story", icon: "player", label: "My story" },
  { id: "catchup", icon: "lock", label: "Catch me up" },
];

function Nav({ screen, onGo, placement }: { screen: Screen; onGo: (s: Screen) => void; placement: "top" | "bottom" }) {
  const bottom = placement === "bottom";
  return (
    <nav
      aria-label="Match sections"
      className={bottom ? "fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-[#101016]/90 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden" : "hidden items-center gap-1 md:flex"}
    >
      {TABS.map((t) => {
        const active = t.id === screen || (t.id === "catchup" && screen === "recap");
        const outlined = t.id === "catchup" && !bottom;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onGo(t.id)}
            aria-current={active ? "page" : undefined}
            className={`relative flex cursor-pointer items-center transition-colors ${bottom ? "flex-col gap-1 py-2 text-xs" : "gap-2 rounded-full px-4 py-2 text-sm"} ${outlined ? "ml-2 border border-white/20 hover:border-accent-hi" : ""} ${active ? "font-semibold text-ink" : "text-muted hover:text-ink"}`}
          >
            {active && <motion.span layoutId={`tab-${placement}`} className={bottom ? "absolute top-0 h-0.5 w-10 rounded-full bg-accent" : "absolute inset-0 rounded-full bg-tile-hi"} transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <Icon name={t.icon} className={`relative size-5 ${active ? "text-accent-hi" : ""}`} />
            <span className="relative">{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function AppShell() {
  const [[screen, dir], setPage] = useState<[Screen, number]>(["home", 1]);
  const [follow, setFollow] = useState<Follow>({ team: "F", number: 9 });
  const [lead, setLead] = useState<Lead>("tactics");
  const [time, setTime] = useState(LIVE_MINUTE);
  const [playing, setPlaying] = useState(false);
  /** While set, nothing after this minute is shown anywhere. */
  const [lock, setLock] = useState<number | null>(null);
  /** A late joiner who has not chosen a cutoff yet: show no match screens at all. */
  const [sealed, setSealed] = useState(false);
  const [length, setLength] = useState<RecapLength>("short");
  /** Set when the screens show the viewer's own analysed footage instead of the demo match. Then `lock` counts seconds of video. */
  const [real, setReal] = useState<Match | null>(null);
  const [realFollow, setRealFollow] = useState<RealFollow>({ side: "a", shirt: null });

  const limit = lock ?? FULL_TIME;
  const minute = Math.min(time, limit);
  const running = playing && screen === "match" && minute < limit;

  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setTime((t) => Math.min(limit, Math.floor(t) + 1)), 260);
    return () => clearTimeout(timer);
  }, [running, time, limit]);

  const go = (next: Screen) => setPage(([from]) => [next, ORDER.indexOf(next) >= ORDER.indexOf(from) ? 1 : -1]);

  const openFootage = async (id: string) => {
    const res = await fetch(`/api/matches/${id}`);
    if (!res.ok) return;
    setReal(await res.json());
    setRealFollow({ side: "a", shirt: null });
    setSealed(false);
    setPlaying(false);
    setLock(null);
    go("match");
  };

  const leaveFootage = () => {
    setReal(null);
    setLock(null);
    go("footage");
  };

  const joinLate = () => {
    setReal(null);
    setSealed(true);
    setPlaying(false);
    go("catchup");
  };

  const reveal = () => {
    setSealed(false);
    setLock(null);
    setTime(LIVE_MINUTE);
    go("match");
  };

  const lockLabel = (n: number) => (real ? timecode(n) : `${n}'`);

  const clock: Clock = {
    minute,
    limit,
    locked: lock !== null,
    playing: running,
    scrub: (m) => {
      setPlaying(false);
      setTime(m);
    },
    togglePlay: () => {
      // Pressing play at the end starts again from kick-off.
      if (!running && minute >= limit) setTime(1);
      setPlaying(!running);
    },
  };

  const inMatch = screen === "match" || screen === "story" || screen === "recap" || (screen === "catchup" && !sealed);

  return (
    <MotionConfig reducedMotion="user">
      <div className={`flex min-h-dvh flex-col overflow-x-clip ${inMatch ? "pb-[4.25rem] md:pb-0" : ""}`}>
        <header className={`${GUTTER} ${screen === "home" ? WIDTH.home : "max-w-[75rem]"} flex h-16 items-center justify-between gap-3`}>
          <button type="button" onClick={() => go("home")} className="flex cursor-pointer items-center rounded-lg py-1">
            <Logo className="h-[1.15rem] sm:h-6" />
          </button>
          {inMatch && <Nav screen={screen} onGo={go} placement="top" />}
        </header>

        {lock !== null && inMatch && (
          <div role="status" className={`${GUTTER} ${WIDTH[screen]}`}>
            <div className="flex items-center justify-between gap-3 rounded-full border border-[#3ecf8e]/40 bg-[#3ecf8e]/10 py-1.5 pr-1.5 pl-4 text-sm">
              <span className="flex items-center gap-2">
                <Icon name="lock" className="size-4 shrink-0" />
                Spoiler lock at {lockLabel(lock)}
              </span>
              <button type="button" onClick={reveal} className="cursor-pointer rounded-full bg-white/10 px-3 py-1 text-xs font-semibold hover:bg-white/20">
                Reveal live
              </button>
            </div>
          </div>
        )}

        {/* popLayout lifts the outgoing screen out of flow, so the two overlap with no blank gap. */}
        <main className="relative flex w-full flex-1 flex-col">
          <AnimatePresence mode="popLayout" custom={dir}>
            <motion.div key={screen} custom={dir} variants={slide} initial="enter" animate="center" exit="exit" onAnimationStart={() => window.scrollTo(0, 0)} className={`${GUTTER} ${WIDTH[screen]} flex flex-1 flex-col py-3`}>
              {/* A sealed visitor never reaches a match screen without choosing a cutoff. */}
              {screen === "home" && (
                <Home
                  onStart={() => {
                    setReal(null);
                    setLock(null);
                    go(sealed ? "catchup" : "follow");
                  }}
                  onLate={joinLate}
                  onFootage={() => {
                    setReal(null);
                    setLock(null);
                    go("footage");
                  }}
                />
              )}
              {screen === "footage" && <Footage onOpen={openFootage} />}
              {screen === "follow" && <FollowScreen follow={follow} lead={lead} onFollow={setFollow} onLead={setLead} onDone={() => go("match")} onLate={joinLate} />}
              {screen === "match" && !real && <MatchCentre clock={clock} follow={follow} lead={lead} onStory={() => go("story")} />}
              {screen === "match" && real && <RealMatch id={real.id} lock={lock} onBack={leaveFootage} />}
              {screen === "story" && !real && <Story minute={minute} follow={follow} onFollow={setFollow} />}
              {screen === "story" && real && <RealStory id={real.id} lock={lock} follow={realFollow} onFollow={setRealFollow} />}
              {screen === "catchup" && (
                <CatchUpSetup
                  onReveal={reveal}
                  scale={real ? realScale(real) : undefined}
                  onBuild={(requested, chosen) => {
                    const cutoff = real ? snap(requested, real.duration) : requested;
                    setSealed(false);
                    setPlaying(false);
                    setLock(cutoff);
                    setTime(cutoff);
                    setLength(chosen);
                    go("recap");
                  }}
                />
              )}
              {screen === "recap" && lock !== null && real && <RealRecap id={real.id} cutoff={lock} length={length} follow={realFollow} onLength={setLength} onChange={() => go("catchup")} onExplore={() => go("match")} onReveal={reveal} />}
              {screen === "recap" && lock !== null && !real && <Recap cutoff={lock} length={length} follow={follow} onLength={setLength} onChange={() => go("catchup")} onExplore={() => go("match")} onReveal={reveal} />}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="px-4 pt-2 pb-3 text-center text-xs text-muted">{screen === "footage" || real ? "Analysed from your footage. AI can be wrong." : "Simulated match"}</footer>
        {inMatch && <Nav screen={screen} onGo={go} placement="bottom" />}
      </div>
    </MotionConfig>
  );
}
