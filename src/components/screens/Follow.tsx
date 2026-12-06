"use client";

import { motion } from "motion/react";
import { Icon } from "@/components/icons";
import { Crest } from "@/components/match/Crest";
import { PrimaryButton, rise, stagger } from "@/components/ui";
import { playerOf, startersAndSubs, type TeamId } from "@/lib/engine";
import { FEED, type Follow, type Lead } from "@/lib/feed";

const LEADS: { id: Lead; label: string }[] = [
  { id: "tactics", label: "Tactics" },
  { id: "player", label: "My player" },
  { id: "moments", label: "Big moments" },
];

const choice = "cursor-pointer border transition";
const on = "border-accent bg-accent/15 shadow-[0_0_30px_-8px_rgb(225_10_23/0.7)]";
const off = "border-white/10 bg-tile hover:border-white/30";

export function FollowScreen({
  follow,
  lead,
  onFollow,
  onLead,
  onDone,
  onLate,
}: {
  follow: Follow;
  lead: Lead;
  onFollow: (f: Follow) => void;
  onLead: (l: Lead) => void;
  onDone: () => void;
  onLate: () => void;
}) {
  // Starters only: naming a substitute here would give something away.
  const starters = startersAndSubs(FEED, follow.team, 0).filter((n) => n !== 1);
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-5">
      <motion.button variants={rise} type="button" onClick={onLate} className="panel flex cursor-pointer items-center gap-3 p-4 text-left">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent">
          <Icon name="lock" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Joining late?</span>
          <span className="block text-sm text-muted">Catch up first, with the score hidden.</span>
        </span>
        <Icon name="arrow" className="size-5 text-muted" />
      </motion.button>

      <motion.h1 variants={rise} className="font-display text-5xl leading-[0.9] font-black uppercase sm:text-6xl">
        Make this match <span className="text-accent">yours</span>
      </motion.h1>

      <motion.fieldset variants={rise}>
        <legend className="eyebrow mb-2 text-muted">Your team</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["F", "B"] as TeamId[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={follow.team === id}
              onClick={() => follow.team !== id && onFollow({ team: id, number: 9 })}
              className={`${choice} flex flex-col items-center gap-2 rounded-3xl py-4 ${follow.team === id ? on : off}`}
            >
              <Crest team={id} className="h-14 w-[3.25rem]" />
              <span className="font-display text-2xl font-extrabold uppercase">{FEED.teams[id].name}</span>
            </button>
          ))}
        </div>
      </motion.fieldset>

      <motion.fieldset variants={rise}>
        <legend className="eyebrow mb-2 text-muted">Follow a player</legend>
        <div className="grid grid-cols-5 gap-2">
          {starters.map((n) => {
            const player = playerOf(FEED, follow.team, n);
            const active = follow.number === n;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={active}
                aria-label={`${player.name}, ${player.position}, number ${n}`}
                onClick={() => onFollow({ team: follow.team, number: n })}
                className={`${choice} flex min-w-0 flex-col items-center rounded-2xl py-2 ${active ? on : off}`}
              >
                <span className="font-display text-2xl leading-none font-black">{n}</span>
                <span className="w-full truncate px-1 text-[0.7rem] text-muted">{player.name.split(" ").slice(1).join(" ")}</span>
              </button>
            );
          })}
        </div>
      </motion.fieldset>

      <motion.fieldset variants={rise}>
        <legend className="eyebrow mb-2 text-muted">Show me first</legend>
        <div className="flex flex-wrap gap-2">
          {LEADS.map((l) => (
            <button key={l.id} type="button" aria-pressed={lead === l.id} onClick={() => onLead(l.id)} className={`${choice} rounded-full px-5 py-2.5 text-sm font-semibold ${lead === l.id ? on : off}`}>
              {l.label}
            </button>
          ))}
        </div>
      </motion.fieldset>

      <motion.div variants={rise}>
        <PrimaryButton onClick={onDone}>Go to the match</PrimaryButton>
      </motion.div>
    </motion.div>
  );
}
