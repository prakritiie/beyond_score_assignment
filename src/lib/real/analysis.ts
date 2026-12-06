/**
 * Turns what the vision model reported about each window into evidence the app can stand behind.
 * Plain code with no imports, so it can be tested directly with Node.
 *
 * Spoiler rule: `viewAt` is the only way in. It keeps a window only if the window ENDS
 * at or before the cutoff, so nothing the model saw after the cutoff can reach any output.
 */

export type Side = "a" | "b";
export const SIDES: Side[] = ["a", "b"];
export const EVENT_TYPES = ["goal", "shot", "save", "corner", "free_kick", "penalty", "card", "substitution", "foul", "offside", "kick_off"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export type Confidence = "high" | "medium" | "low";
export type Third = "defensive" | "middle" | "attacking";
export type Channel = "left" | "centre" | "right";

/** scoreboard: backed by the on-screen score. observed: seen by the model only. confirmed: checked by the user. */
export type Status = "confirmed" | "scoreboard" | "observed" | "disputed";

export type Reading = { t: number; clock: number | null; half: 1 | 2 | null; a: number; b: number };
export type Play = { from: number; to: number; team: Side; third: Third; channel: Channel | null };

export type Observation = {
  id: string;
  t: number;
  type: EventType;
  team: Side | null;
  /** As read by the model. Unreliable, so never turned into a name without the user. */
  shirt: number | null;
  confidence: Confidence;
  seen: string;
  replay: boolean;
  source: "video" | "scoreboard";
};

export type Window = {
  from: number;
  to: number;
  state: "pending" | "done" | "failed";
  model?: string;
  error?: string;
  readings: Reading[];
  events: Observation[];
  play: Play[];
};

export type Review = "confirmed" | "rejected";
export type MatchEvent = Observation & { status: Status; basis: string };

export const WINDOW_SECONDS = 60;

export function planWindows(duration: number, size = WINDOW_SECONDS): Window[] {
  const out: Window[] = [];
  for (let from = 0; from < Math.floor(duration); from += size) {
    out.push({ from, to: Math.min(Math.floor(duration), from + size), state: "pending", readings: [], events: [], play: [] });
  }
  return out;
}

/** "03:29", "3:29.5" or "01:03:29" to seconds. */
export function seconds(stamp: unknown): number | null {
  if (typeof stamp !== "string") return null;
  const match = /^\s*(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?:\.\d+)?/.exec(stamp);
  return match ? Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) : null;
}

export const timecode = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

const asSide = (v: unknown): Side | null => (v === "A" || v === "a" ? "a" : v === "B" || v === "b" ? "b" : null);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null => list.find((x) => x === v) ?? null;
const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 40 ? v : null);

/** Validates one window's reply. Anything outside the window or malformed is dropped. */
export function normalise(window: { from: number; to: number }, raw: unknown): Pick<Window, "readings" | "events" | "play"> | null {
  const data = raw as { scoreboard?: unknown[]; events?: unknown[]; play?: unknown[] } | null;
  if (!data || !Array.isArray(data.events) || !Array.isArray(data.play)) return null;
  const inside = (t: number | null): t is number => t !== null && t >= window.from - 1 && t <= window.to + 1;
  const clamp = (t: number) => Math.min(window.to, Math.max(window.from, t));

  const readings: Reading[] = [];
  for (const r of (Array.isArray(data.scoreboard) ? data.scoreboard : []) as Record<string, unknown>[]) {
    const t = seconds(r?.time);
    const a = count(r?.a);
    const b = count(r?.b);
    if (!inside(t) || a === null || b === null) continue;
    const half = /2nd/i.test(String(r.half ?? r.clock)) ? 2 : /1st/i.test(String(r.half ?? r.clock)) ? 1 : null;
    readings.push({ t: clamp(t), clock: seconds(r.clock), half, a, b });
  }

  const events: Observation[] = [];
  for (const e of data.events as Record<string, unknown>[]) {
    const t = seconds(e?.time);
    const type = oneOf(EVENT_TYPES, e?.type);
    if (!inside(t) || !type) continue;
    const shirt = typeof e.shirt === "number" && Number.isInteger(e.shirt) && e.shirt > 0 && e.shirt < 100 ? e.shirt : null;
    events.push({
      id: `${type}-${clamp(t)}-${asSide(e.team) ?? "x"}`,
      t: clamp(t),
      type,
      team: asSide(e.team),
      shirt,
      confidence: oneOf(["high", "medium", "low"] as const, e.confidence) ?? "low",
      // Some replies put a timestamp where a description should be.
      seen: typeof e.seen === "string" && /\p{L}{3}/u.test(e.seen) ? e.seen.replace(/\s+/g, " ").trim().slice(0, 180) : "",
      replay: e.replay === true,
      source: "video",
    });
  }

  const play: Play[] = [];
  for (const p of data.play as Record<string, unknown>[]) {
    const from = seconds(p?.from);
    const to = seconds(p?.to);
    const team = asSide(p?.team);
    const third = oneOf(["defensive", "middle", "attacking"] as const, p?.third);
    if (!inside(from) || !inside(to) || !team || !third || clamp(to) <= clamp(from)) continue;
    // Overlapping stretches would count the same seconds twice.
    const start = Math.max(clamp(from), play.at(-1)?.to ?? 0);
    if (clamp(to) <= start) continue;
    play.push({ from: start, to: clamp(to), team, third, channel: oneOf(["left", "centre", "right"] as const, p.channel) });
  }

  return { readings: readings.sort((x, y) => x.t - y.t), events: events.sort((x, y) => x.t - y.t), play };
}

export type View = {
  /** Footage up to this second is what the viewer may know about. */
  upTo: number;
  events: MatchEvent[];
  replays: number;
  readings: Reading[];
  play: Play[];
  score: { a: number; b: number } | null;
  scoreSource: "on-screen scoreboard" | "goals seen in the video" | null;
};

export function viewAt(windows: Window[], cutoff: number, reviews: Record<string, Review> = {}): View {
  const usable = windows.filter((w) => w.state === "done" && w.to <= cutoff);
  const readings = usable.flatMap((w) => w.readings).sort((x, y) => x.t - y.t);
  const all = usable.flatMap((w) => w.events).sort((x, y) => x.t - y.t);

  const live: Observation[] = [];
  for (const e of all) {
    if (e.replay) continue;
    // The same thing reported twice within a few seconds is one event.
    if (live.some((k) => k.type === e.type && k.team === e.team && Math.abs(k.t - e.t) < 10)) continue;
    live.push(e);
  }

  const events: MatchEvent[] = live.map((e) => ({ ...e, status: "observed", basis: "Seen in the video by the model" }));

  // Goals against the on-screen score: the broadcast's own graphic is independent evidence.
  let previous: Reading | null = null;
  for (const reading of readings) {
    for (const side of SIDES) {
      const before = previous ? previous[side] : 0;
      for (let extra = 0; extra < reading[side] - before; extra++) {
        const since = previous?.t ?? 0;
        const match = [...events]
          .reverse()
          .find((e) => e.type === "goal" && e.status === "observed" && (e.team === side || e.team === null) && e.t <= reading.t && e.t >= since - 15);
        if (match) {
          match.status = "scoreboard";
          match.team = side;
          match.basis = `The on-screen score went up for this side (read at ${timecode(reading.t)})`;
        } else if (previous) {
          events.push({
            id: `goal-score-${reading.t}-${side}`,
            t: reading.t,
            type: "goal",
            team: side,
            shirt: null,
            confidence: "medium",
            seen: "",
            replay: false,
            source: "scoreboard",
            status: "scoreboard",
            basis: `The on-screen score changed between ${timecode(since)} and ${timecode(reading.t)}; the goal itself was not identified`,
          });
        }
      }
    }
    previous = reading;
  }

  for (const e of events) {
    // A "goal" followed by a scoreboard that never counted it is doubtful.
    if (e.type === "goal" && e.status === "observed" && readings.some((r) => r.t > e.t + 20)) {
      e.status = "disputed";
      e.basis = "The model reported a goal, but the on-screen score did not count it";
    }
    if (reviews[e.id] === "confirmed") {
      e.status = "confirmed";
      e.basis = "Confirmed by you";
    }
  }

  const kept = events.filter((e) => reviews[e.id] !== "rejected").sort((x, y) => x.t - y.t);
  const goals = kept.filter((e) => e.type === "goal" && e.status !== "disputed");
  const last = readings.at(-1);
  const score = last
    ? { a: last.a, b: last.b }
    : usable.length
      ? { a: goals.filter((g) => g.team === "a").length, b: goals.filter((g) => g.team === "b").length }
      : null;

  return {
    upTo: usable.length ? Math.max(...usable.map((w) => w.to)) : 0,
    events: kept,
    replays: all.filter((e) => e.replay).length,
    readings,
    play: usable.flatMap((w) => w.play),
    score,
    scoreSource: last ? "on-screen scoreboard" : score ? "goals seen in the video" : null,
  };
}

/** True when the match clock jumps far more than the video does: highlights, not the whole match. */
export function isEdited(readings: Reading[]) {
  const timed = readings.filter((r) => r.clock !== null);
  return timed.some((r, i) => i > 0 && r.clock! - timed[i - 1].clock! - (r.t - timed[i - 1].t) > 45);
}

export type PhaseStats = {
  from: number;
  to: number;
  label: string;
  /** Seconds of live play the model could classify. */
  observed: number;
  attack: Record<Side, number>;
  /** Attacking-third seconds by channel, from the attacking side's own point of view. */
  channels: Record<Side, Record<Channel, number>>;
  chances: Record<Side, number>;
  setPieces: Record<Side, number>;
};

function phaseStats(view: View, from: number, to: number, label: string): PhaseStats {
  const stats: PhaseStats = {
    from,
    to,
    label,
    observed: 0,
    attack: { a: 0, b: 0 },
    channels: { a: { left: 0, centre: 0, right: 0 }, b: { left: 0, centre: 0, right: 0 } },
    chances: { a: 0, b: 0 },
    setPieces: { a: 0, b: 0 },
  };
  for (const p of view.play) {
    const length = Math.min(p.to, to) - Math.max(p.from, from);
    if (length <= 0) continue;
    stats.observed += length;
    if (p.third !== "attacking") continue;
    stats.attack[p.team] += length;
    if (p.channel) stats.channels[p.team][p.channel] += length;
  }
  for (const e of view.events) {
    if (e.t < from || e.t >= to || !e.team || e.status === "disputed") continue;
    if (e.type === "shot" || e.type === "save" || e.type === "goal" || e.type === "penalty") stats.chances[e.team] += 1;
    if (e.type === "corner" || e.type === "free_kick") stats.setPieces[e.team] += 1;
  }
  return stats;
}

export type Signal = { id: string; label: string; before: number; after: number; unit: string; fired: boolean };

export type Change =
  | { kind: "quiet"; reason: string; before?: PhaseStats; after?: PhaseStats }
  | {
      kind: "change";
      team: Side;
      signals: Signal[];
      fired: number;
      before: PhaseStats;
      after: PhaseStats;
      /** The second at which the later phase starts. */
      at: number;
      strength: "moderate" | "limited";
      limits: string[];
    };

/** Fewer signals than this, or less footage, and nothing is claimed. */
export const NEEDED = 2;
export const MIN_ATTACK_SECONDS = 45;

export function whatChanged(view: View): Change {
  if (view.upTo < 4 * WINDOW_SECONDS) return { kind: "quiet", reason: "Not enough analysed footage to compare two phases yet." };

  // Split at half-time when the scoreboard shows it, otherwise down the middle of the footage.
  const second = view.readings.find((r) => r.half === 2);
  const hasFirst = view.readings.some((r) => r.half === 1 && (!second || r.t < second.t));
  const byHalf = Boolean(second && hasFirst);
  const at = byHalf ? second!.t : Math.round(view.upTo / 2);
  const before = phaseStats(view, 0, at, byHalf ? "First half" : "Earlier");
  const after = phaseStats(view, at, view.upTo + 1, byHalf ? "Second half" : "Later");

  const total = (p: PhaseStats) => p.attack.a + p.attack.b;
  if (total(before) < MIN_ATTACK_SECONDS || total(after) < MIN_ATTACK_SECONDS) {
    const thin = total(before) < total(after) ? before : after;
    return {
      kind: "quiet",
      reason: `${thin.label}: only ${Math.round(total(thin))} seconds of attacking play could be seen, and ${MIN_ATTACK_SECONDS} are needed for a fair comparison.`,
      before,
      after,
    };
  }

  const per10 = (n: number, p: PhaseStats) => (p.observed ? (n * 600) / p.observed : 0);
  const share = (p: PhaseStats, s: Side) => (100 * p.attack[s]) / total(p);

  const read = (team: Side) => {
    const signals: Signal[] = [
      { id: "attack", label: "Share of the visible attacking play", before: share(before, team), after: share(after, team), unit: "%", fired: share(after, team) - share(before, team) >= 15 },
      {
        id: "chances",
        label: "Shots and goals, per 10 min of visible play",
        before: per10(before.chances[team], before),
        after: per10(after.chances[team], after),
        unit: "",
        fired: after.chances[team] >= 2 && per10(after.chances[team], after) >= 1.5 * per10(before.chances[team], before),
      },
      {
        id: "setpieces",
        label: "Corners and free kicks, per 10 min of visible play",
        before: per10(before.setPieces[team], before),
        after: per10(after.setPieces[team], after),
        unit: "",
        fired: after.setPieces[team] >= 2 && per10(after.setPieces[team], after) >= 1.5 * per10(before.setPieces[team], before),
      },
    ];
    return { team, signals, fired: signals.filter((s) => s.fired).length };
  };

  const best = SIDES.map(read).sort((x, y) => y.fired - x.fired)[0];
  if (best.fired < NEEDED) return { kind: "quiet", reason: "No clear change between the two phases: fewer than two signals moved together.", before, after };

  const limits = ["Measured from what the camera showed, sorted by an AI model. It is not tracking data and cannot show formations."];
  const edited = isEdited(view.readings);
  if (edited) limits.unshift("This footage is an edited cut: the match clock jumps. The comparison describes the footage, not the whole match.");
  return { kind: "change", ...best, before, after, at, strength: edited || best.fired < 3 ? "limited" : "moderate", limits };
}

export function changeWords(change: Extract<Change, { kind: "change" }>, name: string) {
  const when = change.after.label === "Second half" ? "after the break" : "later on";
  const headline = `${name} attacked more ${when}`;
  const parts = change.signals.filter((s) => s.fired).map((s) =>
    s.id === "attack"
      ? `had ${Math.round(s.after)}% of the visible attacking play, up from ${Math.round(s.before)}%`
      : s.id === "chances"
        ? "produced shots more often"
        : "won corners and free kicks more often",
  );
  const channel = (Object.entries(change.after.channels[change.team]) as [Channel, number][]).sort((x, y) => y[1] - x[1])[0];
  const total = change.after.attack[change.team];
  const where = total && channel[1] / total >= 0.45 ? ` Most of it came down their ${channel[0] === "centre" ? "central channel" : `${channel[0]} side`}.` : "";
  return {
    headline,
    what: `In the footage ${when}, ${name} ${parts.join(" and ")}.${where}`,
    why: "More time near the other goal usually means more chances to score, but this alone does not show why it happened.",
  };
}

/* ---------- Spoiler gate, stories and recaps ---------- */

/**
 * What a browser or a model may be told when the viewer has chosen a cutoff.
 * Windows that end after it keep their position and state (so progress still reads
 * correctly) but lose every reading, event and stretch of play.
 */
export function gateWindows(windows: Window[], cutoff: number): Window[] {
  return windows.map((w) => (w.to <= cutoff ? w : { ...w, readings: [], events: [], play: [] }));
}

/** A review is keyed by its event, whose id carries the event's second. */
export function gateReviews(reviews: Record<string, Review>, cutoff: number): Record<string, Review> {
  return Object.fromEntries(Object.entries(reviews).filter(([id]) => Number(/-(\d+(?:\.\d+)?)-[abx]$/.exec(id)?.[1] ?? Infinity) <= cutoff));
}

export type Names = Record<Side, string>;
export type Beat = { when: string; t: number; tag: string; text: string };
export type StoryData = {
  title: string;
  /** Always four, so the existing layout holds. */
  stats: { label: string; value: number }[];
  beats: Beat[];
  /** Shirt numbers the model read for this side, most often seen first. */
  shirts: number[];
  note: string;
};

const ACTION: Partial<Record<EventType, { tag: string; word: string }>> = {
  goal: { tag: "Goal", word: "Goal" },
  penalty: { tag: "Goal", word: "Penalty" },
  shot: { tag: "Shooting", word: "Shot" },
  save: { tag: "Save", word: "Save" },
  corner: { tag: "Set piece", word: "Corner" },
  free_kick: { tag: "Set piece", word: "Free kick" },
  card: { tag: "Booked", word: "Card" },
  substitution: { tag: "Substitution", word: "Substitution" },
  foul: { tag: "Foul", word: "Foul" },
  offside: { tag: "Offside", word: "Offside" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Counts only what was logged; a shot that was not seen is not a shot that did not happen. */
function tally(events: MatchEvent[]) {
  const n = (...types: EventType[]) => events.filter((e) => types.includes(e.type)).length;
  return { goals: n("goal"), shots: n("shot", "goal", "penalty"), saves: n("save"), setPieces: n("corner", "free_kick") };
}

/** A team's story, or one shirt number's, from the events the viewer is allowed to know about. */
export function storyOf(view: View, side: Side, shirt: number | null, names: Names): StoryData {
  const mine = view.events.filter((e) => e.team === side && e.status !== "disputed");
  const shirts = [...new Set(mine.map((e) => e.shirt).filter((s): s is number => s !== null))].sort((x, y) => mine.filter((e) => e.shirt === y).length - mine.filter((e) => e.shirt === x).length || x - y);
  const events = shirt === null ? mine : mine.filter((e) => e.shirt === shirt);
  const t = tally(events);

  const beats: Beat[] = events
    .filter((e) => ACTION[e.type] && e.type !== "foul" && e.type !== "offside")
    .map((e) => {
      const action = ACTION[e.type]!;
      const who = shirt === null && e.shirt !== null ? ` by shirt ${e.shirt}` : "";
      const proof = e.status === "scoreboard" ? " Backed by the on-screen score." : e.status === "confirmed" ? " Checked by you." : "";
      return { when: timecode(e.t), t: e.t, tag: action.tag, text: `${action.word}${who}.${proof}${e.seen ? ` AI description: ${e.seen}` : ""}` };
    });

  const subject = shirt === null ? names[side] : `Shirt ${shirt}, ${names[side]}`;
  const title =
    t.goals > 0
      ? `${subject}: ${plural(t.goals, "goal")}, ${plural(t.shots, "shot")} logged`
      : t.shots + t.saves + t.setPieces > 0
        ? `${subject}: ${plural(t.shots, "shot")}, ${plural(t.saves, "save")} and ${plural(t.setPieces, "set piece")} logged`
        : `${subject}: nothing logged yet`;

  const note =
    shirt === null
      ? "Every logged event for this side. Shirt numbers appear only where the AI could read them."
      : `Only events where the AI could read shirt ${shirt}. It often cannot, so this is a floor, not the full picture. Footage does not say who the player is, so no name is given.`;

  return {
    title,
    stats: [
      { label: "Goals", value: t.goals },
      { label: "Shots", value: t.shots },
      { label: "Saves", value: t.saves },
      { label: "Set pieces", value: t.setPieces },
    ],
    beats,
    shirts,
    note,
  };
}

/** The analysed footage in four equal stretches, for the full-time view. */
export function chaptersOf(view: View, side: Side, shirt: number | null, names: Names) {
  const length = view.upTo / 4;
  return [0, 1, 2, 3].map((i) => {
    const from = i * length;
    const to = from + length;
    const inside = view.events.filter((e) => e.team === side && e.status !== "disputed" && e.t >= from && e.t < to && (shirt === null || e.shirt === shirt));
    const t = tally(inside);
    const bits = [t.goals && plural(t.goals, "goal"), t.shots - t.goals > 0 && plural(t.shots - t.goals, "other shot"), t.saves && plural(t.saves, "save"), t.setPieces && plural(t.setPieces, "set piece")].filter(Boolean);
    return {
      title: ["Opening stretch", "Building up", "Into the closing stages", "The finish"][i],
      range: `${timecode(from)}–${timecode(to)}`,
      text: bits.length ? `${names[side]}${shirt === null ? "" : `, shirt ${shirt}`}: ${bits.join(", ")} logged.` : `Nothing logged for ${shirt === null ? names[side] : `shirt ${shirt}`} in this stretch.`,
    };
  });
}

export type RecapLengthId = "short" | "medium" | "full";
export type RecapData = { when: string; headline: string; summary: string; sections: { title: string; lines: string[] }[]; next?: string };

/** A catch-up from the events the viewer may know about. Nothing here can see past `view.upTo`. */
export function recapOf(view: View, length: RecapLengthId, names: Names, follow: { side: Side; shirt: number | null }): RecapData {
  const when = timecode(view.upTo);
  if (view.upTo === 0) return { when, headline: "Nothing analysed yet", summary: "No minute of this footage has been analysed up to your cutoff.", sections: [] };

  const goals = view.events.filter((e) => e.type === "goal" && e.status !== "disputed");
  const headline = view.score ? `${names.a} ${view.score.a}–${view.score.b} ${names.b}` : goals.length ? `${plural(goals.length, "goal")} so far` : "No goal seen yet";
  const count = (side: Side, ...types: EventType[]) => view.events.filter((e) => e.team === side && types.includes(e.type) && e.status !== "disputed").length;
  const shots = { a: count("a", "shot", "goal", "penalty"), b: count("b", "shot", "goal", "penalty") };

  const scoreLine = view.score ? `The score, read from the ${view.scoreSource}, is ${view.score.a}–${view.score.b}.` : goals.length ? "Goals were seen but no score graphic was readable." : "No goal has been seen.";
  const shotLine = `${names.a} had ${plural(shots.a, "shot")} and ${names.b} ${plural(shots.b, "shot")} in what the camera showed.`;
  const summary = length === "short" ? `${scoreLine} ${shotLine}` : `Up to ${when}. ${scoreLine} ${shotLine}`;

  const key = view.events.filter((e) => ["goal", "penalty", "card", "substitution"].includes(e.type) && e.status !== "disputed");
  const line = (e: MatchEvent) => `${timecode(e.t)} · ${ACTION[e.type]?.word ?? e.type}, ${e.team ? names[e.team] : "side unclear"}${e.status === "scoreboard" ? " (backed by the on-screen score)" : ""}`;

  const sections: RecapData["sections"] = [];
  if (length !== "short" || key.length) sections.push({ title: "Key moments", lines: key.length ? key.slice(-(length === "short" ? 3 : 6)).map(line) : ["No goals, cards or substitutions were seen."] });
  if (length !== "short") {
    const chances = view.events.filter((e) => ["shot", "save"].includes(e.type) && e.status !== "disputed").slice(-4);
    sections.push({ title: "Chances", lines: chances.length ? chances.map(line) : ["No shots were seen."] });
  }
  if (length === "full") {
    const change = whatChanged(view);
    sections.push({
      title: "What changed",
      lines: change.kind === "change" ? [changeWords(change, names[change.team]).what] : [change.reason],
    });
    const story = storyOf(view, follow.side, follow.shirt, names);
    sections.push({ title: follow.shirt === null ? names[follow.side] : `Shirt ${follow.shirt}`, lines: [story.title, story.note] });
  }
  sections.push({ title: "Coverage", lines: [`Analysed up to ${when} of the footage. Nothing after that was read or sent to the model.`] });
  return { when, headline, summary, sections };
}

/** The text a language model is given: only what `recapOf` or `storyOf` produced. */
export const factsOf = (data: RecapData | StoryData) =>
  "sections" in data
    ? [`Up to ${data.when}: ${data.headline}`, data.summary, ...data.sections.flatMap((s) => [s.title, ...s.lines])].join("\n")
    : [data.title, data.stats.map((s) => `${s.value} ${s.label}`).join(", "), ...data.beats.map((b) => `- ${b.when} ${b.tag}: ${b.text}`)].join("\n");
