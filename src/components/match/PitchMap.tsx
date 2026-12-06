"use client";

import { motion } from "motion/react";
import { other, playerOf, type Dot, type TeamId } from "@/lib/engine";
import { FEED } from "@/lib/feed";

const W = 105;
const H = 68;

/**
 * Where each player's actions happened on average. `view` attacks to the right,
 * so their left side is the top of the picture. Not live tracking.
 */
export function PitchMap({
  dots,
  view,
  zone,
  highlight = [],
}: {
  dots: Dot[];
  view: TeamId;
  zone?: "left" | "right";
  highlight?: { team: TeamId; number: number }[];
}) {
  const marked = (d: Dot) => highlight.some((h) => h.team === d.team && h.number === d.number);
  return (
    <figure className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1d14]">
      <svg viewBox={`-3 -3 ${W + 6} ${H + 6}`} className="block w-full" role="img" aria-label={`Average positions. ${FEED.teams[view].name} attack to the right.`}>
        <defs>
          <linearGradient id="zone" x1="0" y1={zone === "right" ? "1" : "0"} x2="0" y2={zone === "right" ? "0" : "1"}>
            <stop offset="0" stopColor="#e10a17" stopOpacity=".75" />
            <stop offset="1" stopColor="#e10a17" stopOpacity="0" />
          </linearGradient>
        </defs>
        {Array.from({ length: 7 }, (_, i) => (
          <rect key={i} x={i * 15} y="0" width="7.5" height={H} fill="#fff" opacity=".025" />
        ))}
        {zone && (
          <motion.rect
            x="0"
            y={zone === "left" ? 0 : H * 0.6}
            width={W * 0.55}
            height={H * 0.4}
            fill="url(#zone)"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.55, 1, 0.55] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          />
        )}
        <g fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".4">
          <rect x="0" y="0" width={W} height={H} />
          <line x1={W / 2} x2={W / 2} y1="0" y2={H} />
          <circle cx={W / 2} cy={H / 2} r="9.15" />
          <rect x="0" y="13.85" width="16.5" height="40.3" />
          <rect x={W - 16.5} y="13.85" width="16.5" height="40.3" />
          <rect x="0" y="24.85" width="5.5" height="18.3" />
          <rect x={W - 5.5} y="24.85" width="5.5" height="18.3" />
        </g>
        {dots.map((d) => {
          const x = (d.x / 100) * W;
          const y = (d.y / 100) * H;
          const mine = d.team === view;
          return (
            <motion.g key={`${d.team}-${d.number}`} initial={{ x: W / 2, y: H / 2, opacity: 0 }} animate={{ x, y, opacity: 1 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
              <title>{`${playerOf(FEED, d.team, d.number).name}, ${FEED.teams[d.team].name} ${d.number}`}</title>
              {marked(d) && <motion.circle r="4.6" fill="none" stroke="#ff5660" strokeWidth=".7" animate={{ scale: [1, 1.18, 1] }} transition={{ duration: 1.8, repeat: Infinity }} />}
              <circle r="3.1" fill={d.team === "F" ? "#f5f5f7" : "#8cbaff"} stroke="#08130d" strokeWidth=".6" opacity={mine || marked(d) ? 1 : 0.9} />
              <text y="1.1" textAnchor="middle" fontSize="3.1" fontWeight="700" fill="#0b0f18">
                {d.number}
              </text>
            </motion.g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap justify-between gap-x-4 border-t border-white/10 px-3 py-2 text-xs text-muted">
        <span>
          <span className={view === "F" ? "text-ink" : "text-away"}>{FEED.teams[view].name}</span> attack →{" "}
          <span className={view === "F" ? "text-away" : "text-ink"}>{FEED.teams[other(view)].name}</span> ←
        </span>
        <span>Average position of each player&apos;s actions</span>
      </figcaption>
    </figure>
  );
}
