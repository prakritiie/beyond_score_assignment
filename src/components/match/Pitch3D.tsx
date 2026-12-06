"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { BROADCAST_DOTS } from "./formation";

/**
 * A football pitch seen from the stand, drawn by projecting pitch coordinates
 * (u: goal to goal, v: far touchline to near, both 0..1) onto the screen.
 */
const VIEW = { width: 400, top: 60, depth: 176, nearWidth: 386, farScale: 0.62 };

function project(u: number, v: number) {
  const k = 1 / VIEW.farScale - 1;
  const scale = 1 / (1 + k * (1 - v));
  return {
    x: VIEW.width / 2 + (u - 0.5) * VIEW.nearWidth * scale,
    y: VIEW.top + (VIEW.depth * (scale - VIEW.farScale)) / (1 - VIEW.farScale),
    scale,
  };
}

// Rounded so server and browser print identical attributes.
const at = (u: number, v: number, lift = 0) => {
  const p = project(u, v);
  return `${p.x.toFixed(2)},${(p.y - lift * p.scale).toFixed(2)}`;
};

const poly = (points: [number, number][]) => points.map(([u, v]) => at(u, v)).join(" ");

const rect = (u0: number, v0: number, u1: number, v1: number) =>
  poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);

const CIRCLE = Array.from({ length: 48 }, (_, i) => {
  const a = (i / 48) * Math.PI * 2;
  return at(0.5 + Math.cos(a) * 0.087, 0.5 + Math.sin(a) * 0.14);
}).join(" ");

const STRIPES = 10;

export type PitchDot = { u: number; v: number; team: "home" | "away" };

function Goal({ side }: { side: 0 | 1 }) {
  const out = side === 0 ? -0.028 : 1.028;
  const [far, near] = [0.38, 0.64];
  const height = 24;
  return (
    <g fill="none" stroke="#fff" strokeLinejoin="round">
      {/* net */}
      <polygon points={`${at(side, far, height)} ${at(out, far, height * 0.7)} ${at(out, near, height * 0.7)} ${at(side, near, height)}`} fill="#fff" fillOpacity=".12" strokeOpacity=".35" strokeWidth=".7" />
      <polyline points={`${at(out, far, height * 0.7)} ${at(out, far)} ${at(out, near)} ${at(out, near, height * 0.7)}`} strokeOpacity=".35" strokeWidth=".7" />
      {/* frame */}
      <polyline points={`${at(side, far)} ${at(side, far, height)} ${at(side, near, height)} ${at(side, near)}`} strokeWidth="2" />
    </g>
  );
}

export function Pitch3D({
  dots = BROADCAST_DOTS,
  booked,
  ball,
  zone,
  trail,
  className = "",
}: {
  dots?: PitchDot[];
  /** Marks where a card was shown. */
  booked?: { u: number; v: number };
  ball?: { u: number; v: number };
  /** Pulses over the far-left channel. */
  zone?: boolean;
  /** A player's move from one spot to another. */
  trail?: { from: { u: number; v: number }; to: { u: number; v: number } };
  className?: string;
}) {
  const id = useId();
  const mark = booked && project(booked.u, booked.v);
  const edge = 9;

  return (
    <svg aria-hidden viewBox={`0 0 ${VIEW.width} ${VIEW.top + VIEW.depth + 22}`} className={`w-full ${className}`}>
      <defs>
        <linearGradient id={`${id}-turf`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f5a2c" />
          <stop offset="1" stopColor="#3d8f45" />
        </linearGradient>
        <radialGradient id={`${id}-light`} cx="50%" cy="30%" r="70%">
          <stop offset="0" stopColor="#fff" stopOpacity=".16" />
          <stop offset="1" stopColor="#000" stopOpacity=".28" />
        </radialGradient>
      </defs>

      <ellipse cx="200" cy={VIEW.top + VIEW.depth + edge + 3} rx="190" ry="9" fill="#000" opacity=".5" />

      {/* thickness of the slab */}
      <polygon points={`${at(-0.02, 1.04)} ${at(1.02, 1.04)} ${at(1.02, 1.04, -edge)} ${at(-0.02, 1.04, -edge)}`} fill="#12361b" />
      <polygon points={rect(-0.02, -0.04, 1.02, 1.04)} fill={`url(#${id}-turf)`} />

      {Array.from({ length: STRIPES }, (_, i) =>
        i % 2 ? null : <polygon key={i} points={rect(i / STRIPES, 0, (i + 1) / STRIPES, 1)} fill="#fff" opacity=".07" />,
      )}

      {/* end zones in club colours */}
      <polygon points={rect(-0.02, -0.04, 0, 1.04)} fill="#e10a17" />
      <polygon points={rect(1, -0.04, 1.02, 1.04)} fill="#ecedf3" />

      <g fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.1">
        <polygon points={rect(0, 0, 1, 1)} />
        <polyline points={poly([[0.5, 0], [0.5, 1]])} />
        <polygon points={CIRCLE} />
        <polyline points={poly([[0, 0.2], [0.157, 0.2], [0.157, 0.8], [0, 0.8]])} />
        <polyline points={poly([[1, 0.2], [0.843, 0.2], [0.843, 0.8], [1, 0.8]])} />
        <polyline points={poly([[0, 0.37], [0.052, 0.37], [0.052, 0.63], [0, 0.63]])} />
        <polyline points={poly([[1, 0.37], [0.948, 0.37], [0.948, 0.63], [1, 0.63]])} />
      </g>

      <polygon points={rect(-0.02, -0.04, 1.02, 1.04)} fill={`url(#${id}-light)`} />

      {zone && (
        <motion.polygon points={rect(0, 0, 0.55, 0.4)} fill="#e10a17" initial={{ opacity: 0 }} animate={{ opacity: [0.3, 0.75, 0.3] }} transition={{ duration: 2.4, repeat: Infinity }} />
      )}

      {[...dots]
        .sort((a, b) => a.v - b.v)
        .map((d) => {
          const p = project(d.u, d.v);
          return (
            <g key={`${d.team}-${d.u}-${d.v}`} transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${p.scale.toFixed(3)})`}>
              <ellipse rx="6" ry="2.6" fill="#000" opacity=".4" />
              <circle cy="-5" r="5" fill={d.team === "home" ? "#f5f5f7" : "#8cbaff"} stroke="#fff" strokeOpacity=".7" strokeWidth="1" />
            </g>
          );
        })}

      {trail && (
        <g stroke="#ff5660" strokeLinecap="round" fill="none">
          <motion.polyline
            points={`${at(trail.from.u, trail.from.v, 5)} ${at(trail.to.u, trail.to.v, 5)}`}
            strokeWidth="2.5"
            strokeDasharray="5 5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          />
          <circle cx={project(trail.from.u, trail.from.v).x.toFixed(2)} cy={(project(trail.from.u, trail.from.v).y - 4).toFixed(2)} r="4" strokeWidth="1.5" strokeOpacity=".8" />
          <motion.circle
            cx={project(trail.to.u, trail.to.v).x.toFixed(2)}
            cy={(project(trail.to.u, trail.to.v).y - 4).toFixed(2)}
            strokeWidth="2"
            initial={{ r: 6 }}
            animate={{ r: [7, 11, 7] }}
            transition={{ duration: 1.8, repeat: Infinity }}
          />
        </g>
      )}

      <Goal side={0} />
      <Goal side={1} />

      {ball && (
        <motion.circle
          r="6"
          fill="#fff"
          stroke="#111"
          strokeWidth="1.5"
          initial={{ cx: project(0.5, 0.5).x, cy: project(0.5, 0.5).y - 8 }}
          animate={{ cx: project(ball.u, ball.v).x, cy: project(ball.u, ball.v).y - 8 }}
          transition={{ duration: 0.7, ease: "easeIn" }}
        />
      )}

      {mark && (
        <g transform={`translate(${mark.x.toFixed(2)} ${mark.y.toFixed(2)})`}>
          <motion.ellipse
            fill="none"
            stroke="#ffd21f"
            strokeWidth="1.5"
            initial={{ rx: 6, ry: 2.5, opacity: 1 }}
            animate={{ rx: 24, ry: 10, opacity: 0 }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut", delay: 1 }}
          />
          <line y1="-6" y2="-40" stroke="#ffd21f" strokeWidth="1.5" />
          <motion.g
            initial={{ scaleX: -1, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ delay: 0.9, duration: 0.4 }}
          >
            <rect x="-9" y="-66" width="18" height="26" rx="2.5" fill="#ffd21f" transform="rotate(8 0 -53)" />
          </motion.g>
        </g>
      )}
    </svg>
  );
}
