"use client";

import { motion } from "motion/react";
import { Icon } from "@/components/icons";
import { ChangeCard } from "@/components/match/ChangeCard";
import { Crest } from "@/components/match/Crest";
import { MomentumTimeline, type Marker } from "@/components/match/MomentumTimeline";
import { Scoreboard } from "@/components/match/Scoreboard";
import { rise, stagger } from "@/components/ui";
import { describe, FULL_TIME, keyEvents, momentum, playerStory, score, stamp, upTo, whatChanged, type MatchEvent } from "@/lib/engine";
import { FEED, LIVE_MINUTE, type Follow, type Lead } from "@/lib/feed";

export type Clock = {
  minute: number;
  limit: number;
  locked: boolean;
  playing: boolean;
  scrub: (m: number) => void;
  togglePlay: () => void;
};

function PlayerCard({ minute, follow, onOpen }: { minute: number; follow: Follow; onOpen: () => void }) {
  const story = playerStory(FEED, minute, follow.team, follow.number);
  const latest = story.beats.at(-1);
  return (
    <button type="button" onClick={onOpen} className="panel group flex cursor-pointer flex-col gap-3 p-5 text-left">
      <span className="flex items-center gap-3">
        <span className={`grid size-14 shrink-0 place-items-center rounded-2xl font-display text-3xl font-black text-black ${follow.team === "F" ? "bg-ink" : "bg-away"}`}>{follow.number}</span>
        <span className="min-w-0">
          <span className="eyebrow block text-accent-hi">Your player</span>
          <span className="block truncate font-display text-2xl leading-tight font-extrabold uppercase">{story.player.name}</span>
        </span>
      </span>
      <span className="text-base font-semibold">{story.title}</span>
      <span className="text-sm text-muted">{latest ? `${latest.when} · ${latest.text}` : "Nothing standout yet."}</span>
      <span className="flex items-center gap-2 text-sm font-semibold text-accent-hi">
        Read the story
        <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
    </button>
  );
}

function Moments({ minute }: { minute: number }) {
  const events = keyEvents(FEED, minute).reverse().slice(0, 5);
  return (
    <section aria-label="Latest moments" className="panel p-5">
      <h2 className="eyebrow mb-2 text-muted">Latest moments</h2>
      {events.length === 0 && <p className="text-sm text-muted">No big moments yet.</p>}
      <ul className="divide-y divide-line">
        {events.map((e) => (
          <motion.li layout key={`${e.m}-${e.type}`} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="w-9 shrink-0 font-display text-xl font-extrabold tabular-nums">{stamp(e.m)}</span>
            <span className={`h-6 w-1 shrink-0 rounded-full ${e.type === "yellow" ? "bg-[#ffd21f]" : e.team === "F" ? "bg-ink" : "bg-away"}`} />
            <span className={e.outcome === "goal" ? "font-semibold" : "text-white/80"}>{describe(FEED, e)}</span>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

const marker = (e: MatchEvent): Marker => ({
  id: `${e.m}-${e.type}-${e.team}`,
  t: e.m,
  side: e.team === "F" ? 0 : 1,
  kind: e.type === "yellow" ? "card" : e.type === "sub" ? "sub" : e.outcome === "goal" ? "goal" : "chance",
  stamp: stamp(e.m),
  label: describe(FEED, e),
});

const badge = (team: "F" | "B") => <Crest team={team} className="h-12 w-11 drop-shadow-[0_10px_18px_#000] sm:h-14 sm:w-[3.25rem]" />;

export function MatchCentre({ clock, follow, lead, onStory }: { clock: Clock; follow: Follow; lead: Lead; onStory: () => void }) {
  const { minute } = clock;
  const full = minute >= FULL_TIME;
  const live = !clock.locked && !full && Math.floor(minute) === LIVE_MINUTE;
  const changed = whatChanged(FEED, minute).kind === "change";
  // On a phone, what the fan asked to see first comes first.
  const order = { tactics: ["order-1", "order-2", "order-3"], player: ["order-2", "order-1", "order-3"], moments: ["order-3", "order-2", "order-1"] }[lead];
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-4">
      <motion.section variants={rise} aria-label="Match" className="panel spotlight flex flex-col gap-3 p-4 sm:px-7 sm:py-4">
        <Scoreboard
          names={[FEED.teams.F.name, FEED.teams.B.name]}
          badges={[badge("F"), badge("B")]}
          score={[score(upTo(FEED, minute)).F, score(upTo(FEED, minute)).B]}
          label={full ? "Full time" : `${live ? "Live " : ""}${Math.floor(minute)}'`}
          live={live}
        />
        <MomentumTimeline
          names={[FEED.teams.F.name, FEED.teams.B.name]}
          total={FULL_TIME}
          current={minute}
          limit={clock.limit}
          locked={clock.locked}
          playing={clock.playing}
          series={momentum(FEED, minute).map((p) => ({ t: p.m, value: p.value }))}
          markers={keyEvents(FEED, minute).map(marker)}
          breakAt={45}
          format={(m) => `Minute ${Math.floor(m)}`}
          ends={["Kick-off", "90'"]}
          onScrub={clock.scrub}
          onPlay={clock.togglePlay}
        />
      </motion.section>

      {full && (
        <button type="button" onClick={onStory} className="flex cursor-pointer items-center justify-between rounded-full bg-accent px-6 py-3.5 font-semibold">
          Read your full-time story
          <Icon name="arrow" />
        </button>
      )}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
        <motion.div variants={rise} className={`min-w-0 lg:order-1 lg:col-span-2 ${order[0]}`}>
          <ChangeCard key={changed ? "change" : "quiet"} minute={minute} follow={follow} />
        </motion.div>
        <div className="contents lg:sticky lg:top-4 lg:order-2 lg:flex lg:flex-col lg:gap-4">
          <motion.div variants={rise} className={`flex flex-col ${order[1]}`}>
            <PlayerCard minute={minute} follow={follow} onOpen={onStory} />
          </motion.div>
          <motion.div variants={rise} className={order[2]}>
            <Moments minute={minute} />
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
