"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Icon } from "@/components/icons";

const W = 900;
const H = 150;
const MID = H / 2;

export type Marker = {
  id: string;
  /** Position in the same unit as `total`. */
  t: number;
  side: 0 | 1;
  kind: "goal" | "card" | "sub" | "chance";
  stamp: string;
  label: string;
};

/** A smooth line through the points. */
function curve(points: [number, number][]) {
  return points.reduce((d, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const cx = (px + x) / 2;
    return `${d} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, "");
}

function Dot({ marker, total, active, onClick }: { marker: Marker; total: number; active: boolean; onClick: () => void }) {
  const first = marker.side === 0;
  const colour = first ? "var(--color-ink)" : "var(--color-away)";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={`${marker.stamp} ${marker.label}`}
      className="absolute grid size-6 -translate-x-1/2 cursor-pointer place-items-center rounded-full"
      style={{ left: `${(marker.t / total) * 100}%`, ...(first ? { top: 0 } : { bottom: 0 }) }}
    >
      <motion.span initial={{ scale: 0 }} animate={{ scale: active ? 1.35 : 1 }} className="grid place-items-center">
        {marker.kind === "card" ? (
          <span className="h-3.5 w-2.5 rounded-[2px] bg-[#ffd21f]" />
        ) : marker.kind === "sub" ? (
          <span style={{ color: colour }}>
            <Icon name="swap" className="size-4" />
          </span>
        ) : marker.kind === "goal" ? (
          <span className="size-4 rounded-full ring-4 ring-white/15" style={{ background: colour }} />
        ) : (
          <span className="size-3 rounded-full border-2" style={{ borderColor: colour }} />
        )}
      </motion.span>
    </button>
  );
}

/**
 * Who has been pushing, minute by minute: Falcons above the line, Bulls below.
 * Drag to move through the match. Past `limit` there is nothing to see, by design.
 */
export function MomentumTimeline({
  names,
  total,
  current,
  limit,
  locked,
  playing,
  series,
  markers,
  breakAt,
  format,
  playLabel = "Replay match",
  ends,
  onScrub,
  onPlay,
  onSelect,
}: {
  names: [string, string];
  total: number;
  current: number;
  limit: number;
  locked: boolean;
  playing: boolean;
  /** Up to `current`: positive when the first side is pushing, negative for the second. */
  series: { t: number; value: number }[];
  markers: Marker[];
  /** Where to draw the dashed divide, such as half-time. */
  breakAt?: number;
  format: (t: number) => string;
  playLabel?: string;
  ends: [string, string];
  onScrub: (t: number) => void;
  onPlay: () => void;
  onSelect?: (marker: Marker) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const at = (t: number) => (t / total) * W;
  // Scaled to the biggest swing seen so far, so the shape is readable.
  const peak = Math.max(12, ...series.map((p) => Math.abs(p.value))) * 0.85;
  const points: [number, number][] = [[0, MID], ...series.map((p) => [at(p.t), MID - Math.max(-1, Math.min(1, p.value / peak)) * (MID - 16)] as [number, number]), [at(current), MID]];
  const line = curve(points);
  const chosen = markers.find((m) => m.id === selected);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow flex items-center gap-2 text-muted">
          <span className="size-2 rounded-full bg-ink" />
          {names[0]}
          <span className="hidden sm:inline">pushing</span>
        </span>
        <button
          type="button"
          onClick={onPlay}
          className="eyebrow flex cursor-pointer items-center gap-2 rounded-full border border-white/20 py-1.5 pr-3.5 pl-2.5 transition hover:border-white/50 hover:bg-white/5"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="currentColor">
            {playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4.5l13 7.5-13 7.5z" />}
          </svg>
          {playing ? "Pause" : playLabel}
        </button>
        <span className="eyebrow flex items-center gap-2 text-muted">
          {names[1]}
          <span className="hidden sm:inline">pushing</span>
          <span className="size-2 rounded-full bg-away" />
        </span>
      </div>

      <div className="relative h-32">
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full">
          <defs>
            <linearGradient id="river" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f5f5f7" stopOpacity=".85" />
              <stop offset=".5" stopColor="#f5f5f7" stopOpacity=".04" />
              <stop offset=".5" stopColor="#8cbaff" stopOpacity=".04" />
              <stop offset="1" stopColor="#8cbaff" stopOpacity=".95" />
            </linearGradient>
          </defs>
          <path d={`${line} L${at(current)},${MID} L0,${MID} Z`} fill="url(#river)" />
          <path d={line} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2={W} y1={MID} y2={MID} stroke="#fff" strokeOpacity=".16" vectorEffect="non-scaling-stroke" />
          {breakAt !== undefined && <line x1={at(breakAt)} x2={at(breakAt)} y1="14" y2={H - 14} stroke="#fff" strokeOpacity=".25" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
        </svg>

        {/* the part of the match the viewer has not reached */}
        <div
          className={`absolute inset-y-0 right-0 flex items-center justify-center overflow-hidden rounded-xl transition-[left] duration-200 ${
            locked ? "border border-white/10 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.05)_0_6px,transparent_6px_12px)] backdrop-blur-md" : ""
          }`}
          style={{ left: `${((locked ? limit : current) / total) * 100}%` }}
        >
          {locked && limit / total < 0.85 && (
            <span className="eyebrow flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 whitespace-nowrap">
              <Icon name="lock" className="size-3.5" />
              Hidden
            </span>
          )}
        </div>

        {markers.map((m) => (
          <Dot
            key={m.id}
            marker={m}
            total={total}
            active={selected === m.id}
            onClick={() => {
              setSelected((v) => (v === m.id ? null : m.id));
              onSelect?.(m);
            }}
          />
        ))}

        <span aria-hidden className="absolute inset-y-3 w-px bg-accent-hi shadow-[0_0_14px_3px_rgb(225_10_23/0.8)]" style={{ left: `${(current / total) * 100}%` }} />
      </div>

      {/* as wide as the chart, plus half a thumb each side, so the thumb sits under the line */}
      <input
        type="range"
        min={0}
        max={Math.floor(total)}
        step={1}
        value={Math.floor(current)}
        onChange={(e) => onScrub(Math.max(1, Math.min(limit, Number(e.target.value))))}
        aria-label="Match minute"
        aria-valuetext={format(current)}
        className="scrub -mx-3 -mt-1 h-8 w-[calc(100%+1.5rem)]"
        style={{ "--done": `${(current / total) * 100}%` } as React.CSSProperties}
      />
      <div aria-hidden className="eyebrow -mt-2 flex justify-between text-muted">
        <span>{ends[0]}</span>
        <span>
          Drag <span className="hidden sm:inline">to travel through the match</span>
        </span>
        <span>{ends[1]}</span>
      </div>

      <div aria-live="polite" className="text-center text-sm text-muted empty:hidden">
        <AnimatePresence mode="wait">
          {chosen && (
            <motion.p key={chosen.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              <span className="font-semibold text-ink">{chosen.stamp}</span> {chosen.label}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
