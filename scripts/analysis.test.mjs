/** Real-footage pipeline logic, without any AI calls. Run: npm test */
import assert from "node:assert/strict";
import test from "node:test";
import * as real from "../src/lib/real/analysis.ts";

const window = (from, extra) => ({ from, to: from + 60, state: "done", readings: [], events: [], play: [], ...extra });
const reading = (t, a, b, clock = t, half = 1) => ({ t, a, b, clock, half });
const event = (t, type, team, extra = {}) => ({ id: `${type}-${t}-${team}`, t, type, team, shirt: null, confidence: "high", seen: "", replay: false, source: "video", ...extra });

test("replies are validated against their window", () => {
  const out = real.normalise({ from: 180, to: 240 }, {
    scoreboard: [{ time: "03:00", clock: "01:03", half: "1st", a: 0, b: 0 }, { time: "09:00", a: 1, b: 0 }],
    events: [{ time: "03:33", type: "goal", team: "B", shirt: 10, confidence: "high" }, { time: "01:13", type: "corner", team: "B" }, { time: "03:40", type: "dance", team: "A" }],
    play: [{ from: "03:00", to: "03:20", team: "B", third: "attacking", channel: "left" }, { from: "03:10", to: "03:30", team: "B", third: "attacking", channel: "unknown" }],
  });
  assert.equal(out.readings.length, 1);
  assert.deepEqual(out.events.map((e) => e.type), ["goal"]);
  assert.deepEqual(out.play.map((p) => [p.from, p.to]), [[180, 200], [200, 210]], "overlaps are not counted twice");
  assert.equal(real.normalise({ from: 0, to: 60 }, { nonsense: true }), null);
});

test("goals are checked against the on-screen score", () => {
  const windows = [
    window(0, { readings: [reading(5, 0, 0)], events: [event(30, "goal", "a")] }),
    window(60, { readings: [reading(70, 0, 0)], events: [event(90, "goal", "b"), event(95, "goal", "b", { replay: true })] }),
    window(120, { readings: [reading(125, 0, 1)] }),
  ];
  const view = real.viewAt(windows, 180);
  assert.deepEqual(view.events.map((e) => [e.type, e.team, e.status]), [["goal", "a", "disputed"], ["goal", "b", "scoreboard"]]);
  assert.deepEqual(view.score, { a: 0, b: 1 });
  assert.equal(view.replays, 1);
});

test("a score change with no goal seen is still reported, honestly", () => {
  const view = real.viewAt([window(0, { readings: [reading(5, 0, 0)] }), window(60, { readings: [reading(100, 1, 0)] })], 120);
  assert.equal(view.events[0].source, "scoreboard");
  assert.match(view.events[0].basis, /not identified/);
});

test("the user's review wins", () => {
  const windows = [window(0, { events: [event(10, "shot", "a"), event(40, "corner", "b")] })];
  const view = real.viewAt(windows, 60, { "shot-10-a": "rejected", "corner-40-b": "confirmed" });
  assert.deepEqual(view.events.map((e) => [e.type, e.status]), [["corner", "confirmed"]]);
});

test("nothing from a window ending after the cutoff gets through", () => {
  const early = [window(0, { readings: [reading(5, 0, 0)], events: [event(20, "shot", "a")] }), window(60, { events: [event(70, "corner", "b")] })];
  const spoiled = [early[0], window(60, { readings: [reading(110, 3, 3)], events: [event(61, "goal", "b"), event(70, "corner", "b")], play: [{ from: 60, to: 70, team: "b", third: "attacking", channel: "left" }] })];
  // A cutoff inside the second window must ignore that whole window, even its early seconds.
  assert.deepEqual(real.viewAt(spoiled, 90), real.viewAt([early[0]], 90));
  assert.equal(real.viewAt(spoiled, 90).upTo, 60);
});

test("what changed needs enough footage and two signals", () => {
  const play = (from, to, team) => ({ from, to, team, third: "attacking", channel: "left" });
  const windows = [0, 60, 120, 180].map((from) => window(from, { play: [play(from, from + 50, from < 120 ? "a" : "b")] }));
  windows[3].events = [event(185, "shot", "b"), event(200, "shot", "b")];
  const change = real.whatChanged(real.viewAt(windows, 240));
  assert.equal(change.kind, "change");
  assert.equal(change.team, "b");
  assert.equal(real.whatChanged(real.viewAt(windows, 120)).kind, "quiet");
  windows[3].events = [];
  assert.equal(real.whatChanged(real.viewAt(windows, 240)).kind, "quiet", "one signal is not enough");
});

test("a jumping match clock marks the footage as edited", () => {
  assert.equal(real.isEdited([reading(0, 0, 0, 0), reading(60, 0, 0, 60)]), false);
  assert.equal(real.isEdited([reading(0, 0, 0, 0), reading(60, 0, 0, 900)]), true);
});

const names = { a: "Reds", b: "Whites" };
const secret = "SECRET-LATE-DETAIL";
const match = () => [
  window(0, { readings: [reading(5, 0, 0)], events: [event(20, "shot", "a", { shirt: 10, seen: "low drive" })] }),
  window(60, { readings: [reading(65, 0, 0)], events: [event(90, "corner", "b")] }),
  window(120, { readings: [reading(125, 0, 1)], events: [event(150, "goal", "b", { seen: secret })], play: [{ from: 125, to: 175, team: "b", third: "attacking", channel: "left" }] }),
];

test("the gate removes everything after the cutoff before anything is built", () => {
  const gated = real.gateWindows(match(), 120);
  assert.equal(gated.length, 3, "progress still reads correctly");
  assert.deepEqual(gated[2].events, []);
  assert.equal(JSON.stringify(gated).includes(secret), false);
  assert.deepEqual(real.gateReviews({ "goal-150-b": "confirmed", "shot-20-a": "confirmed" }, 120), { "shot-20-a": "confirmed" });
});

test("a catch-up built at a cutoff contains nothing from later footage", () => {
  for (const length of ["short", "medium", "full"]) {
    const facts = real.factsOf(real.recapOf(real.viewAt(real.gateWindows(match(), 120), 120), length, names, { side: "b", shirt: null }));
    assert.equal(facts.includes(secret), false, length);
    assert.equal(/2:30|goal/i.test(facts.replace(/No goals/i, "")), false, `${length}: no goal or its time`);
    assert.match(facts, /0–0|No goal/);
  }
  const later = real.factsOf(real.recapOf(real.viewAt(match(), 180), "short", names, { side: "a", shirt: null }));
  assert.match(later, /Whites 1|0–1/);
});

test("a player story uses only events where the shirt was read, and never names anyone", () => {
  const view = real.viewAt(match(), 180);
  const story = real.storyOf(view, "a", 10, names);
  assert.equal(story.stats.find((s) => s.label === "Shots").value, 1);
  assert.deepEqual(story.beats.map((b) => b.tag), ["Shooting"]);
  assert.match(story.note, /no name is given/);
  assert.equal(real.storyOf(view, "a", 7, names).beats.length, 0, "another shirt gets nothing invented");
  assert.deepEqual(real.storyOf(view, "a", null, names).shirts, [10]);
});
