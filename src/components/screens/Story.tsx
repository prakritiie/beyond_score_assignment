"use client";

import { motion } from "motion/react";
import { rise, stagger } from "@/components/ui";
import { Narration } from "@/components/useNarration";
import { chapters, FULL_TIME, playerOf, playerStory, startersAndSubs } from "@/lib/engine";
import { FEED, type Follow } from "@/lib/feed";

const TONE: Record<string, string> = {
  Shooting: "text-muted",
  Goal: "text-[#7ee2a8]",
  "Chance made": "text-[#7ee2a8]",
  "Big miss": "text-accent-hi",
  Booked: "text-[#ffd21f]",
  "Role change": "text-[#ffb38a]",
  Introduced: "text-muted",
  Replaced: "text-muted",
  Save: "text-muted",
  "Set piece": "text-muted",
  Substitution: "text-muted",
};

/** Where the player's actions happened: hollow before the break, solid after. */
function TouchMap({ touches }: { touches: { x: number; y: number; late: boolean }[] }) {
  return (
    <figure className="panel overflow-hidden p-4">
      <svg viewBox="-2 -2 109 72" className="w-full rounded-xl bg-[#0c1d14]" role="img" aria-label="Where this player's actions happened, attacking to the right">
        <g fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth=".4">
          <rect x="0" y="0" width="105" height="68" />
          <line x1="52.5" x2="52.5" y1="0" y2="68" />
          <circle cx="52.5" cy="34" r="9.15" />
          <rect x="0" y="13.85" width="16.5" height="40.3" />
          <rect x="88.5" y="13.85" width="16.5" height="40.3" />
        </g>
        {touches.map((t, i) => (
          <motion.circle
            key={i}
            cx={(t.x / 100) * 105}
            cy={(t.y / 100) * 68}
            r="1.25"
            fill={t.late ? "#ff5660" : "none"}
            stroke={t.late ? "none" : "#fff"}
            strokeWidth=".35"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.9 }}
            transition={{ delay: Math.min(1.2, i * 0.012) }}
          />
        ))}
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs text-muted">
        <span>
          ○ first half · <span className="text-accent-hi">●</span> second half
        </span>
        <span>attacking →</span>
      </figcaption>
    </figure>
  );
}

export type StoryShape = {
  chips: { key: string; label: string; active: boolean; pick: () => void }[];
  eyebrow: string;
  watermark: string | number;
  title: string;
  stats: { label: string; value: number }[];
  beats: { when: string; tag: string; text: string }[];
  touches: { x: number; y: number; late: boolean }[];
  /** Shown instead of the empty-state line when there is something to say about the data. */
  note?: string;
  narration: { request: React.ComponentProps<typeof Narration>["request"]; endpoint?: string };
  chapters: { title: string; range: string; text: string }[] | null;
};

/** The player screen. It draws whatever it is given, so the demo match and real footage look the same. */
export function StoryView({ chips, eyebrow, watermark, title, stats, beats, touches, note, narration, chapters: chapterList }: StoryShape) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-4">
      <motion.div variants={rise} role="group" aria-label="Choose a player" className="flex gap-2 overflow-x-auto pb-1">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={c.active}
            onClick={c.pick}
            className={`shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm transition ${c.active ? "border-accent bg-accent font-semibold" : "border-white/10 text-muted hover:text-ink"}`}
          >
            {c.label}
          </button>
        ))}
      </motion.div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <motion.header variants={rise} className="panel spotlight relative overflow-hidden p-5 sm:p-7">
            <span aria-hidden className="pointer-events-none absolute -top-6 right-2 font-display text-[11rem] leading-none font-black text-white/[0.06]">
              {watermark}
            </span>
            <p className="eyebrow text-accent-hi">{eyebrow}</p>
            <h1 className="relative mt-2 max-w-lg font-display text-4xl leading-[0.92] font-black uppercase sm:text-6xl">{title}</h1>
            <dl className="relative mt-5 grid grid-cols-4 gap-2">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col-reverse justify-end rounded-2xl border border-white/10 bg-black/30 p-3">
                  <dt className="mt-1 text-xs leading-tight text-muted">{s.label}</dt>
                  <dd className="font-display text-4xl leading-none font-extrabold tabular-nums">{s.value}</dd>
                </div>
              ))}
            </dl>
          </motion.header>

          {beats.length > 0 && (
            <motion.div variants={rise} className="panel p-5">
              <p className="eyebrow mb-2 text-accent-hi">In short</p>
              <Narration request={narration.request} endpoint={narration.endpoint} written={`${title}.`} />
            </motion.div>
          )}

          {/* Real footage has no pitch coordinates, so there is nothing honest to plot. */}
          {touches.length > 0 && (
            <motion.div variants={rise}>
              <TouchMap key={watermark} touches={touches} />
            </motion.div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <motion.section variants={rise} aria-label="Player timeline" className="panel p-5">
            <h2 className="eyebrow mb-3 text-muted">Moment by moment</h2>
            {beats.length === 0 && <p className="text-sm text-muted">{note ?? "Nothing standout from this player yet."}</p>}
            <ol className="relative flex flex-col gap-5">
              {beats.map((b, i) => (
                <motion.li key={`${b.when}-${b.tag}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }} className="flex gap-4">
                  <span className="min-w-9 shrink-0 font-display text-xl font-extrabold">{b.when}</span>
                  <span className="relative mt-2 size-2.5 shrink-0 rounded-full bg-accent ring-4 ring-accent/20" />
                  <span className="min-w-0">
                    <span className={`eyebrow block ${TONE[b.tag] ?? "text-muted"}`}>{b.tag}</span>
                    <span className="block text-sm leading-relaxed">{b.text}</span>
                  </span>
                </motion.li>
              ))}
            </ol>
          </motion.section>

          {beats.length > 0 && note && <p className="px-1 text-xs leading-relaxed text-muted">{note}</p>}

          {chapterList && (
            <motion.section variants={rise} aria-label="The match in four chapters" className="flex flex-col gap-2">
              <h2 className="eyebrow text-muted">The match in four chapters</h2>
              {chapterList.map((c, i) => (
                <article key={c.title} className="panel flex gap-4 p-4">
                  <span className="font-display text-4xl leading-none font-black text-accent">{i + 1}</span>
                  <div>
                    <h3 className="font-semibold">
                      {c.title} <span className="font-normal text-muted">· {c.range}</span>
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-white/80">{c.text}</p>
                  </div>
                </article>
              ))}
            </motion.section>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function Story({ minute, follow, onFollow }: { minute: number; follow: Follow; onFollow: (f: Follow) => void }) {
  const story = playerStory(FEED, minute, follow.team, follow.number);
  const full = minute >= FULL_TIME;
  const squad = [...new Set([...startersAndSubs(FEED, follow.team, minute), follow.number])].filter((n) => n !== 1);
  return (
    <StoryView
      chips={squad.map((n) => ({ key: String(n), label: `${n} · ${playerOf(FEED, follow.team, n).name}`, active: n === follow.number, pick: () => onFollow({ team: follow.team, number: n }) }))}
      eyebrow={`${full ? "Full-time story" : `Match story · up to ${Math.floor(minute)}'`} · ${story.player.name}`}
      watermark={follow.number}
      title={story.title}
      stats={story.stats}
      beats={story.beats}
      touches={story.touches}
      narration={{ request: { kind: "story", minute: Math.floor(minute), ...follow } }}
      chapters={full ? chapters(FEED, follow) : null}
    />
  );
}
