/** Run: npm test */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import * as engine from "../src/lib/engine.ts";
import { parseDraft, problemsWith } from "../src/lib/guard.ts";

const feed = JSON.parse(fs.readFileSync(new URL("../src/data/feed.json", import.meta.url), "utf8"));
const follow = { team: "F", number: 9 };

test("score follows the cutoff", () => {
  assert.deepEqual(engine.score(engine.upTo(feed, 20)), { F: 0, B: 0 });
  assert.deepEqual(engine.score(engine.upTo(feed, 60)), { F: 1, B: 0 });
  assert.deepEqual(engine.score(engine.upTo(feed, 90)), { F: 1, B: 1 });
});

test("stays quiet when there is nothing fair to report", () => {
  for (const minute of [10, 29, 33, 40, 45, 50]) assert.equal(engine.whatChanged(feed, minute).kind, "quiet", `minute ${minute}`);
});

test("finds the second-half shift on the Falcons left", () => {
  for (const minute of [60, 68, 81, 90]) {
    const insight = engine.whatChanged(feed, minute);
    assert.equal(insight.kind, "change", `minute ${minute}`);
    assert.equal(insight.change.team, "F");
    assert.equal(insight.change.side, "left");
    assert.ok(insight.change.fired >= engine.NEEDED);
  }
});

test("nothing after the cutoff can influence any output", () => {
  for (const cutoff of [20, 38, 45, 60, 70]) {
    // Replace everything after the cutoff with nonsense: outputs must not move.
    const tampered = {
      ...feed,
      events: [...feed.events.filter((e) => e.m <= cutoff), ...Array.from({ length: 40 }, (_, i) => ({ m: cutoff + 0.5 + i / 10, team: "B", type: "shot", outcome: "goal", p: 9, x: 90, y: 90, big: true }))],
    };
    const all = (f) => JSON.stringify([
      engine.whatChanged(f, cutoff),
      engine.playerStory(f, cutoff, follow.team, follow.number),
      ["short", "medium", "full"].map((length) => engine.recap(f, cutoff, length, follow)),
      engine.momentum(f, cutoff),
      engine.keyEvents(f, cutoff),
      engine.startersAndSubs(f, "B", cutoff),
    ]);
    assert.equal(all(tampered), all(feed), `cutoff ${cutoff}`);
  }
});

test("a substitute is not listed before coming on", () => {
  assert.ok(!engine.startersAndSubs(feed, "B", 45).includes(17));
  assert.ok(engine.startersAndSubs(feed, "B", 47).includes(17));
});

test("player story matches the events", () => {
  const story = engine.playerStory(feed, 90, "F", 9);
  assert.equal(story.shots, 4);
  assert.equal(story.onTarget, 1);
  assert.equal(story.created, 1);
  assert.ok(story.shift < -9, "drops deeper after the break");
});

test("AI wording is rejected when it adds facts or states a guess as fact", () => {
  const facts = "Falcons share of passes: first half 64%, since half-time 43%. V. Menon scored at 23'.";
  const check = (text) => problemsWith(text, facts, { maxLength: 200, mustHedge: true });
  assert.deepEqual(check("Falcons are probably seeing less of the ball, down from 64% to 43%."), []);
  assert.ok(check("Falcons are probably down to 39% of passes.").includes("new number 39"));
  assert.ok(check("Falcons likely miss Rivera badly.").includes("unknown name Rivera"));
  assert.ok(check("Falcons have lost the midfield.").includes("states a guess as fact"));
  assert.equal(parseDraft("not json"), null);
});
