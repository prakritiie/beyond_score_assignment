/**
 * Writes the simulated match feed (src/data/feed.json). Seeded, so it is repeatable.
 * The story is designed here; every statistic in the app is computed from these events.
 * Run: node scripts/make-match.mjs
 *
 * Coordinates are from each team's own view: x 0..100 toward the opponent's goal,
 * y 0..100 from that team's left touchline to its right.
 */
import fs from "node:fs";
import path from "node:path";

let seed = 20261206;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const jitter = (n) => (random() - 0.5) * 2 * n;
const clamp = (v) => Math.round(Math.min(99, Math.max(1, v)) * 10) / 10;

const squad = (names) => names.map(([number, name, position]) => ({ number, name, position }));
const teams = {
  F: {
    name: "Falcons",
    code: "FAL",
    players: squad([
      [1, "D. Costa", "GK"], [2, "N. Pillai", "RB"], [4, "T. Mensah", "CB"], [5, "L. Moreau", "CB"], [3, "R. Iyer", "LB"],
      [6, "S. Khan", "CM"], [8, "K. Tanaka", "CM"], [10, "V. Menon", "CM"], [7, "J. Okafor", "RW"], [9, "A. Rawat", "ST"], [11, "P. Haddad", "LW"],
      [14, "M. Silva", "CM"],
    ]),
  },
  B: {
    name: "Bulls",
    code: "BUL",
    players: squad([
      [1, "E. Petrov", "GK"], [2, "C. Diaz", "RB"], [4, "O. Berg", "CB"], [5, "V. Rossi", "CB"], [3, "H. Ali", "LB"],
      [6, "G. Fraser", "CM"], [8, "Y. Sato", "CM"], [10, "B. Laurent", "CM"], [7, "F. Nair", "RW"], [9, "W. Kruger", "ST"], [11, "Z. Amari", "LW"],
      [17, "R. D'Souza", "RW"],
    ]),
  },
};

// Starting spots and how often each shirt is on the ball.
const SPOT = { 1: [7, 50, 4], 2: [34, 83, 9], 3: [34, 17, 9], 4: [24, 62, 8], 5: [24, 38, 8], 6: [45, 50, 12], 8: [55, 68, 11], 10: [57, 32, 11], 7: [74, 82, 8], 9: [76, 50, 7], 11: [74, 18, 8], 14: [55, 60, 10], 17: [72, 84, 12] };

const SUBS = [
  { m: 45.1, team: "B", off: 7, on: 17 },
  { m: 74.6, team: "F", off: 8, on: 14 },
];

function lineup(team, m) {
  const on = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  for (const s of SUBS) if (s.team === team && m >= s.m) on.splice(on.indexOf(s.off), 1, s.on);
  return on;
}

function pick(team, m, second) {
  const options = lineup(team, m).map((n) => {
    let weight = SPOT[n][2];
    if (second && team === "F" && [6, 8, 10, 14].includes(n)) weight *= 0.86;
    if (second && team === "B" && [2, 3, 17].includes(n)) weight *= 1.5;
    if (second && team === "F" && n === 9) weight *= 1.7;
    return [n, weight];
  });
  let roll = random() * options.reduce((sum, [, w]) => sum + w, 0);
  for (const [n, w] of options) if ((roll -= w) <= 0) return n;
  return options.at(-1)[0];
}

function place(team, n, m) {
  let [x, y] = SPOT[n];
  const second = m >= 45;
  if (second && team === "B") {
    x += [2, 3].includes(n) ? 17 : 6;
    if (n === 2) y = 90;
  }
  if (second && team === "F") x -= 6;
  if (team === "F" && n === 9 && m >= 53) x -= 17;
  return { x: clamp(x + jitter(13)), y: clamp(y + jitter(11)) };
}

const events = [];
for (let minute = 0; minute < 90; minute++) {
  const second = minute >= 45;
  const falconShare = second ? 0.43 : 0.61;
  for (let i = 0; i < 9; i++) {
    const m = Math.round((minute + (i + random() * 0.8) / 9) * 100) / 100;
    const team = random() < falconShare ? "F" : "B";
    let p = pick(team, m, second);
    let spot = place(team, p, m);
    // After the break Bulls work the ball down their right, the Falcons' left.
    const wideAttack = team === "B" && random() < (second ? 0.09 : 0.045);
    if (wideAttack) {
      p = second && m >= 45.1 ? (random() < 0.65 ? 17 : 2) : random() < 0.5 ? 7 : 2;
      spot = { x: clamp(76 + jitter(8)), y: clamp(84 + jitter(9)) };
    }
    events.push({ m, team, type: "pass", p, ...spot, ok: random() < (team === "F" && second ? 0.76 : 0.85) });
  }
}

const shot = (m, team, p, outcome, x, y, extra = {}) => ({ m, team, type: "shot", p, outcome, x, y, ...extra });
const assist = (m, team, p, to, x, y) => ({ m, team, type: "pass", p, to, x, y, ok: true, key: true });

events.push(
  shot(9.4, "F", 9, "wide", 84, 58),
  shot(17.2, "B", 9, "wide", 82, 40),
  assist(22.3, "F", 8, 10, 72, 60), shot(22.4, "F", 10, "goal", 88, 45, { big: true }),
  shot(31.5, "F", 9, "saved", 86, 44),
  shot(38.3, "B", 11, "saved", 80, 24),
  shot(41.7, "F", 9, "blocked", 83, 52),
  shot(49.6, "B", 17, "saved", 85, 78),
  shot(55.2, "B", 9, "wide", 84, 55),
  { m: 57.4, team: "F", type: "yellow", p: 3, x: 22, y: 12 },
  assist(63.4, "B", 2, 17, 86, 88), shot(63.5, "B", 17, "goal", 91, 62, { big: true }),
  assist(66.4, "F", 9, 10, 74, 46), shot(66.5, "F", 10, "saved", 88, 40, { big: true }),
  { m: 71.4, team: "B", type: "yellow", p: 6, x: 45, y: 55 },
  shot(72.5, "B", 17, "saved", 86, 74),
  shot(77.6, "F", 9, "wide", 94, 52, { big: true }),
  shot(84.1, "B", 10, "wide", 80, 46),
  shot(87.8, "F", 11, "blocked", 83, 28),
  ...SUBS.map((s) => ({ m: s.m, team: s.team, type: "sub", p: s.on, off: s.off, x: 50, y: 0 })),
);
events.sort((a, b) => a.m - b.m);

const out = path.join(import.meta.dirname, "..", "src", "data", "feed.json");
const note = "Simulated match with invented clubs and players. Generated by scripts/make-match.mjs.";
fs.writeFileSync(out, `{\n"note": ${JSON.stringify(note)},\n"teams": ${JSON.stringify(teams)},\n"events": [\n${events.map((e) => JSON.stringify(e)).join(",\n")}\n]\n}\n`);
console.log(`${events.length} events written`);
