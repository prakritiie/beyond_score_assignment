/**
 * Match intelligence, in plain code. Nothing here calls an AI and nothing is imported,
 * so it can be tested directly with Node.
 *
 * Spoiler rule: every function that describes the match takes the minute the viewer
 * is allowed to see, and drops later events before doing anything else.
 */

export type TeamId = "F" | "B";

export type Player = { number: number; name: string; position: string };
export type Team = { name: string; code: string; players: Player[] };

export type MatchEvent = {
  m: number;
  team: TeamId;
  type: "pass" | "shot" | "yellow" | "sub";
  p: number;
  /** Toward the opponent's goal, 0..100, from the acting team's view. */
  x: number;
  /** From the acting team's left touchline, 0..100. */
  y: number;
  ok?: boolean;
  key?: boolean;
  to?: number;
  off?: number;
  outcome?: "goal" | "saved" | "wide" | "blocked";
  big?: boolean;
};

export type Feed = { teams: Record<TeamId, Team>; events: MatchEvent[] };

export const FULL_TIME = 90;
const MIDFIELD = ["CM"];
const FULLBACKS = ["RB", "LB"];

export const other = (team: TeamId): TeamId => (team === "F" ? "B" : "F");

/** The only way into the data: events up to the allowed minute. */
export const upTo = (feed: Feed, minute: number) => feed.events.filter((e) => e.m <= minute);

export const playerOf = (feed: Feed, team: TeamId, number: number) => feed.teams[team].players.find((p) => p.number === number)!;

export const stamp = (m: number) => `${Math.min(FULL_TIME, Math.floor(m) + 1)}'`;

export function score(events: MatchEvent[]): Record<TeamId, number> {
  const goals = { F: 0, B: 0 };
  for (const e of events) if (e.outcome === "goal") goals[e.team] += 1;
  return goals;
}

export function startersAndSubs(feed: Feed, team: TeamId, minute: number): number[] {
  const on = feed.teams[team].players.slice(0, 11).map((p) => p.number);
  for (const e of upTo(feed, minute)) {
    if (e.type === "sub" && e.team === team) on.splice(on.indexOf(e.off!), 1, e.p);
  }
  return on;
}

const between = (events: MatchEvent[], from: number, to: number) => events.filter((e) => e.m >= from && e.m < to);
const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

export type Metrics = {
  passShare: number;
  leftAttacks: number;
  rightAttacks: number;
  oppFullbacks: number;
  midfieldPasses: number;
  shotsFaced: number;
};

/** One team's numbers for a stretch of play. Rates are per 15 minutes. */
export function metrics(feed: Feed, events: MatchEvent[], team: TeamId, from: number, to: number): Metrics {
  const span = between(events, from, to);
  const per15 = (n: number) => (to > from ? (n * 15) / (to - from) : 0);
  const mine = span.filter((e) => e.team === team);
  const theirs = span.filter((e) => e.team !== team);
  const passes = span.filter((e) => e.type === "pass");
  const position = (e: MatchEvent) => playerOf(feed, e.team, e.p).position;
  // The opponent's right-hand side is this team's left.
  const wide = theirs.filter((e) => e.type !== "sub" && e.x >= 66);
  return {
    passShare: passes.length ? (100 * passes.filter((e) => e.team === team).length) / passes.length : 0,
    leftAttacks: per15(wide.filter((e) => e.y >= 70).length),
    rightAttacks: per15(wide.filter((e) => e.y <= 30).length),
    // Average distance from their own goal line, on a 105 m pitch.
    oppFullbacks: 1.05 * mean(theirs.filter((e) => e.type === "pass" && FULLBACKS.includes(position(e))).map((e) => e.x)),
    midfieldPasses: per15(mine.filter((e) => e.type === "pass" && e.ok && MIDFIELD.includes(position(e))).length),
    shotsFaced: per15(theirs.filter((e) => e.type === "shot").length),
  };
}

export type Window = { from: number; to: number; label: string };

/** Which two stretches are fair to compare at this minute, if any. */
export function windows(minute: number): { before: Window; after: Window } | null {
  if (minute >= 55) {
    return { before: { from: 0, to: 45, label: "First half" }, after: { from: 45, to: minute, label: "Since half-time" } };
  }
  if (minute >= 30 && minute <= 45) {
    return { before: { from: 0, to: minute - 15, label: "Earlier" }, after: { from: minute - 15, to: minute, label: "Last 15 minutes" } };
  }
  return null;
}

export type Signal = { id: string; label: string; before: number; after: number; unit: string; fired: boolean };

export type Change = {
  team: TeamId;
  side: "left" | "right";
  signals: Signal[];
  fired: number;
  before: Window;
  after: Window;
  /** Another reading of the same numbers, built only from events already seen. */
  alternatives: string[];
};

export type Insight = { kind: "change"; change: Change } | { kind: "quiet"; reason: string };

/** A change is only reported when at least this many independent signals agree. */
export const NEEDED = 3;

function signalsFor(feed: Feed, events: MatchEvent[], team: TeamId, before: Window, after: Window) {
  const a = metrics(feed, events, team, before.from, before.to);
  const b = metrics(feed, events, team, after.from, after.to);
  const side: "left" | "right" = b.leftAttacks - a.leftAttacks >= b.rightAttacks - a.rightAttacks ? "left" : "right";
  const flank = side === "left" ? "leftAttacks" : "rightAttacks";
  const opp = feed.teams[other(team)].name;
  const name = feed.teams[team].name;
  const signals: Signal[] = [
    { id: "share", label: `${name} share of passes`, before: a.passShare, after: b.passShare, unit: "%", fired: a.passShare - b.passShare >= 10 },
    { id: "flank", label: `${opp} actions down the ${name} ${side}, per 15'`, before: a[flank], after: b[flank], unit: "", fired: b[flank] - a[flank] >= 2 && b[flank] >= a[flank] * 1.5 },
    { id: "fullbacks", label: `${opp} full-backs, average distance up the pitch`, before: a.oppFullbacks, after: b.oppFullbacks, unit: " m", fired: b.oppFullbacks - a.oppFullbacks >= 8 },
    { id: "midfield", label: `${name} midfield completed passes, per 15'`, before: a.midfieldPasses, after: b.midfieldPasses, unit: "", fired: a.midfieldPasses > 0 && b.midfieldPasses <= a.midfieldPasses * 0.75 },
    { id: "shots", label: `${opp} shots, per 15'`, before: a.shotsFaced, after: b.shotsFaced, unit: "", fired: b.shotsFaced - a.shotsFaced >= 1 },
  ];
  return { team, side, signals, fired: signals.filter((s) => s.fired).length };
}

export function whatChanged(feed: Feed, minute: number): Insight {
  const events = upTo(feed, minute);
  const pair = windows(minute);
  if (!pair) {
    return { kind: "quiet", reason: minute < 30 ? "Too early to compare. A fair read needs about 30 minutes of play." : "The second half has just started. Comparing now would be guesswork." };
  }
  const { before, after } = pair;
  const best = (["F", "B"] as const).map((t) => signalsFor(feed, events, t, before, after)).sort((a, b) => b.fired - a.fired)[0];
  if (best.fired < NEEDED) return { kind: "quiet", reason: "No significant change. The numbers are moving within their usual range." };

  const { team } = best;
  const alternatives: string[] = [];
  const lead = (list: MatchEvent[]) => score(list)[team] - score(list)[other(team)];
  if (events.some((e) => e.m >= after.from && lead(upTo(feed, e.m)) > 0) || lead(between(events, 0, after.from)) > 0) {
    alternatives.push(`${feed.teams[team].name} were ahead for part of this spell and may have chosen to sit deeper.`);
  }
  const sub = events.find((e) => e.type === "sub" && e.team !== team && e.m >= after.from - 1);
  if (sub) alternatives.push(`${playerOf(feed, sub.team, sub.p).name} came on at ${stamp(sub.m)}. One fresh player may explain much of it.`);

  return { kind: "change", change: { ...best, before, after, alternatives } };
}

/** One headline per insight, used everywhere. Written by code so it never drifts. */
export function changeHeadline(feed: Feed, change: Change, follow: TeamId) {
  const whose = change.team === follow ? "Your" : `${feed.teams[change.team].name}'`;
  const flank = change.signals.find((s) => s.id === "flank")!;
  if (flank.fired) return `${whose} ${change.side} side is under pressure`;
  return change.team === follow ? "Your side is losing control" : `${feed.teams[change.team].name} are losing control`;
}

const round = (n: number) => Math.round(n);
export const figure = (s: Signal, value: number) => `${round(value)}${s.unit}`;

export function changeText(feed: Feed, change: Change) {
  const opp = feed.teams[other(change.team)].name;
  const name = feed.teams[change.team].name;
  const parts = change.signals.filter((s) => s.fired);
  const has = (id: string) => parts.some((s) => s.id === id);
  const cause = has("fullbacks") ? `Higher ${opp} full-backs are probably pinning ${name} back` : `${opp} are probably getting on the ball in better places`;
  const effect = has("midfield") ? "leaving the midfield less of the ball." : has("flank") ? `and creating more down the ${change.side}.` : "and taking control.";
  return `${cause}, ${effect}`;
}

export type Dot = { team: TeamId; number: number; x: number; y: number };

/**
 * Average position of each player's actions in a window, drawn on one pitch where
 * `view` attacks to the right and view's left touchline is at the top.
 */
export function averagePositions(feed: Feed, minute: number, window: Window, view: TeamId): Dot[] {
  const span = between(upTo(feed, minute), window.from, window.to).filter((e) => e.type === "pass" || e.type === "shot");
  const groups = new Map<string, MatchEvent[]>();
  for (const e of span) {
    const key = `${e.team}:${e.p}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.values()]
    .filter((list) => list.length >= 3)
    .map((list) => {
      const { team, p } = list[0];
      const x = mean(list.map((e) => e.x));
      const y = mean(list.map((e) => e.y));
      return { team, number: p, x: team === view ? x : 100 - x, y: team === view ? y : 100 - y };
    });
}

/** Net attacking weight per 3-minute slice: positive for Falcons, negative for Bulls. */
export function momentum(feed: Feed, minute: number): { m: number; value: number }[] {
  const events = upTo(feed, minute);
  const out: { m: number; value: number }[] = [];
  for (let from = 0; from < Math.ceil(minute); from += 3) {
    let value = 0;
    for (const e of between(events, from, from + 3)) {
      const sign = e.team === "F" ? 1 : -1;
      if (e.type === "pass" && e.ok) value += sign * (e.x >= 66 ? 1.6 : 0.35);
      if (e.type === "shot") value += sign * 5;
    }
    out.push({ m: Math.min(from + 1.5, minute), value });
  }
  return out;
}

export const keyEvents = (feed: Feed, minute: number) => upTo(feed, minute).filter((e) => e.type === "yellow" || e.type === "sub" || e.outcome === "goal" || e.big);

export function describe(feed: Feed, e: MatchEvent) {
  const who = playerOf(feed, e.team, e.p).name;
  if (e.type === "yellow") return `${who} is shown a yellow card.`;
  if (e.type === "sub") return `${who} comes on for ${playerOf(feed, e.team, e.off!).name}.`;
  if (e.outcome === "goal") return `Goal. ${who} scores for ${feed.teams[e.team].name}.`;
  if (e.outcome === "saved") return `${who}'s shot is saved.`;
  if (e.outcome === "blocked") return `${who}'s shot is blocked.`;
  return `${who} shoots wide.`;
}

export type Beat = { when: string; tag: "Shooting" | "Goal" | "Chance made" | "Big miss" | "Booked" | "Role change" | "Introduced" | "Replaced"; text: string };

export function playerStory(feed: Feed, minute: number, team: TeamId, number: number) {
  const events = upTo(feed, minute);
  const mine = events.filter((e) => e.team === team && e.p === number);
  const player = playerOf(feed, team, number);
  const shots = mine.filter((e) => e.type === "shot");
  const onTarget = shots.filter((e) => e.outcome === "goal" || e.outcome === "saved").length;
  const created = mine.filter((e) => e.key).length;
  const goals = shots.filter((e) => e.outcome === "goal").length;
  const passes = mine.filter((e) => e.type === "pass");

  const beats: Beat[] = [];
  const first = shots.filter((e) => e.m < 45);
  if (first.length) {
    const target = first.filter((e) => e.outcome === "goal" || e.outcome === "saved").length;
    beats.push({ when: "1H", tag: "Shooting", text: `${first.length} ${first.length === 1 ? "attempt" : "attempts"}, ${target} on target.` });
  }
  // Role change: where this player's passes happen, first half against second.
  const early = passes.filter((e) => e.m < 45);
  const late = passes.filter((e) => e.m >= 53);
  const shift = early.length >= 8 && late.length >= 8 ? 1.05 * (mean(late.map((e) => e.x)) - mean(early.map((e) => e.x))) : 0;
  if (Math.abs(shift) >= 9) {
    beats.push({ when: "2H", tag: "Role change", text: `On the ball about ${Math.abs(round(shift))} m ${shift < 0 ? "deeper" : "higher"} than in the first half.` });
  }
  for (const e of events) {
    if (e.team !== team) continue;
    if (e.type === "sub" && e.p === number) beats.push({ when: stamp(e.m), tag: "Introduced", text: "Comes off the bench." });
    if (e.type === "sub" && e.off === number) beats.push({ when: stamp(e.m), tag: "Replaced", text: "Leaves the pitch." });
    if (e.p !== number) continue;
    if (e.key) beats.push({ when: stamp(e.m), tag: "Chance made", text: `Passes to ${playerOf(feed, team, e.to!).name}, who gets a shot away.` });
    if (e.type === "yellow") beats.push({ when: stamp(e.m), tag: "Booked", text: "Shown a yellow card." });
    if (e.outcome === "goal") beats.push({ when: stamp(e.m), tag: "Goal", text: `Scores for ${feed.teams[team].name}.` });
    if (e.big && e.type === "shot" && e.outcome !== "goal") beats.push({ when: stamp(e.m), tag: "Big miss", text: e.outcome === "wide" ? "Shoots wide from close range." : "A big chance is stopped." });
  }
  const order = (b: Beat) => (b.when === "1H" ? 44.5 : b.when === "2H" ? 53 : parseInt(b.when, 10));
  beats.sort((a, b) => order(a) - order(b));

  const touches = mine.filter((e) => e.type === "pass" || e.type === "shot").map((e) => ({ x: e.x, y: e.y, late: e.m >= 45 }));
  const completed = passes.filter((e) => e.ok).length;
  const stats = [
    { label: shots.length === 1 ? "shot" : "shots", value: shots.length },
    { label: "on target", value: onTarget },
    { label: created === 1 ? "chance made" : "chances made", value: created },
    { label: "passes completed", value: completed },
  ];

  let title: string;
  if (!events.some((e) => e.team === team && e.p === number)) title = "Not involved yet";
  else if (goals) title = `On the scoresheet${goals > 1 ? ", more than once" : ""}`;
  else if (shift <= -9 && beats.some((b) => b.tag === "Big miss")) title = "From finisher to creator, with one big miss";
  else if (shift <= -9) title = "Dropping deeper to get involved";
  else if (created) title = "Making chances for others";
  else if (shots.length) title = "Looking for a way through";
  else if (beats.some((b) => b.tag === "Booked")) title = "Walking a tightrope";
  else title = "Doing the quiet work";

  return { player, title, stats, beats, touches, goals, shots: shots.length, onTarget, created, completed, shift };
}

export type RecapLength = "short" | "medium" | "full";

/** A catch-up written only from what happened up to the cutoff. */
export function recap(feed: Feed, minute: number, length: RecapLength, follow: { team: TeamId; number: number }) {
  const events = upTo(feed, minute);
  const goals = score(events);
  const name = (t: TeamId) => feed.teams[t].name;
  // non-breaking spaces, so a headline never splits the score
  const scoreline = `${goals.F}\u00a0–\u00a0${goals.B}`;
  const leader: TeamId | null = goals.F > goals.B ? "F" : goals.B > goals.F ? "B" : null;
  const insight = whatChanged(feed, minute);
  const when = minute >= FULL_TIME ? "full time" : minute === 45 ? "half-time" : `${minute}'`;

  const headline =
    minute >= FULL_TIME
      ? leader ? `${name(leader)} win it ${scoreline}` : `It finishes ${scoreline}`
      : leader ? `${name(leader)} lead ${scoreline}` : `Level at ${scoreline}`;

  const scorers = events.filter((e) => e.outcome === "goal").map((e) => `${playerOf(feed, e.team, e.p).name} scored for ${name(e.team)} at ${stamp(e.m)}.`);
  const share = round(metrics(feed, events, "F", 0, minute).passShare);
  const control = `${name(share >= 50 ? "F" : "B")} have had more of the ball, with ${share >= 50 ? share : 100 - share}% of passes.`;
  const shift = insight.kind === "change" ? `${insight.change.after.label === "Since half-time" ? "Since the break" : "Lately"}, ${name(other(insight.change.team))} have been on top, especially down the ${name(insight.change.team)} ${insight.change.side}.` : "";

  const summary = [scorers.length ? scorers.join(" ") : "No goals yet.", length === "short" ? "" : control, shift].filter(Boolean).join(" ");

  const sections: { title: string; lines: string[] }[] = [];
  if (length !== "short") {
    const chances = keyEvents(feed, minute).map((e) => `${stamp(e.m)} · ${describe(feed, e)}`);
    if (chances.length) sections.push({ title: "Key moments", lines: chances });
  }
  if (length === "full") {
    const story = playerStory(feed, minute, follow.team, follow.number);
    sections.push({ title: `Your player: ${story.player.name}`, lines: story.beats.length ? story.beats.map((b) => `${b.when} · ${b.text}`) : ["No standout moments yet."] });
    if (insight.kind === "change") {
      sections.push({
        title: "Tactics",
        lines: insight.change.signals.filter((s) => s.fired).map((s) => `${s.label}: ${figure(s, s.before)} then ${figure(s, s.after)}.`),
      });
    }
  }

  const booked = [...events].reverse().find((e) => e.type === "yellow" && (insight.kind !== "change" || e.team === insight.change.team));
  const next =
    minute >= FULL_TIME ? ""
    : booked && insight.kind === "change" ? `Can ${playerOf(feed, booked.team, booked.p).name} cope on a yellow card while the pressure is on?`
    : insight.kind === "change" ? `Do ${name(insight.change.team)} find an answer down the ${insight.change.side}?`
    : leader ? `How do ${name(other(leader))} respond?`
    : "Who takes the initiative?";

  return { when, headline, summary, sections, next };
}

/** The post-match story, told from the followed team's side. */
export function chapters(feed: Feed, follow: { team: TeamId; number: number }) {
  const events = upTo(feed, FULL_TIME);
  const name = (t: TeamId) => feed.teams[t].name;
  const goalsIn = (from: number, to: number) =>
    between(events, from, to).filter((e) => e.outcome === "goal").map((e) => `${playerOf(feed, e.team, e.p).name} scored at ${stamp(e.m)}.`).join(" ");
  const share = (from: number, to: number) => round(metrics(feed, events, follow.team, from, to).passShare);
  const story = playerStory(feed, FULL_TIME, follow.team, follow.number);
  return [
    { title: "First half", range: "0' to 45'", text: `${name(follow.team)} had ${share(0, 45)}% of passes. ${goalsIn(0, 45)}`.trim() },
    { title: "The shift", range: "46' to 65'", text: `That share moved to ${share(45, 65)}%. ${goalsIn(45, 65)}`.trim() },
    { title: `${story.player.name}`, range: "Your player", text: `${story.shots} shots, ${story.onTarget} on target, ${story.created} ${story.created === 1 ? "chance" : "chances"} made. ${story.title}.` },
    { title: "Closing stretch", range: "65' to 90'", text: `${name(follow.team)} had ${share(65, 91)}% of passes. ${goalsIn(65, 91) || "No further goals."}` },
  ];
}
