/**
 * All three features on one analysed video, in Edge. No analysis is run; stored results are used.
 * With the app running and at least one analysis stored:  node scripts/real-flow-test.mjs [url]
 * It also checks the spoiler lock where it matters: in what the server sends.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://localhost:3000";
const out = path.join(import.meta.dirname, "..", "test-results");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "msedge" });
let failures = 0;
for (const [width, height] of [
  [375, 740],
  [1366, 768],
]) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const check = (ok, what) => {
    if (!ok) failures++;
    console.log(`${ok ? "pass" : "FAIL"} ${width}px  ${what}`);
  };
  const nav = (name) => page.getByRole("navigation", { name: "Match sections" }).filter({ visible: true }).getByRole("button", { name });
  const text = () => page.locator("body").innerText();

  // The id of the stored analysis, read the same way the app reads it.
  const list = await (await page.request.get(`${url}/api/matches`)).json();
  const id = list.find((m) => m.status === "done")?.id;
  check(Boolean(id), "an analysed match is stored");

  // The server's lock: what it sends for a cutoff holds nothing later.
  const gated = await (await page.request.get(`${url}/api/matches/${id}?upTo=180`)).json();
  const late = gated.windows.flatMap((w) => [...w.events, ...w.readings, ...w.play]).filter((x) => (x.t ?? x.from) > 180);
  check(late.length === 0 && gated.windows.filter((w) => w.to > 180).every((w) => !w.events.length && !w.readings.length && !w.play.length), "the server sends nothing after the cutoff");

  await page.goto(url);
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Analyse your own footage" }).click();
  await page.getByRole("region", { name: "Earlier analyses" }).getByRole("button").first().click();
  await page.getByRole("region", { name: "Event timeline" }).locator("li").first().waitFor();
  check(/Backed by the scoreboard|backed by the scoreboard/.test(await text()), "match tab: a goal is backed by the scoreboard");

  // 2. Personal Match Story, same video
  await nav("My story").click();
  await page.getByRole("group", { name: "Choose a player" }).waitFor();
  let body = await text();
  check(/goals/i.test(body) && /shots/i.test(body) && /moment by moment/i.test(body), "story: team story with stats and timeline");
  await page.getByRole("group", { name: "Choose a player" }).getByRole("button", { name: "University of Ottawa" }).click();
  body = await text();
  check(/Backed by the on-screen score/.test(body), "story: the goal carries its evidence");
  const shirt = page.getByRole("group", { name: "Choose a player" }).getByRole("button", { name: /^Shirt \d+/ }).first();
  if (await shirt.count()) {
    await shirt.click();
    body = await text();
    check(/no name is given/.test(body), "story: a shirt number is never turned into a name");
  } else console.log(`skip ${width}px  no shirt numbers were read`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(out, `${width}-real-story.png`), fullPage: true });

  // 3. Spoiler-free catch-up, same video, cutoff before the goal at 3:34
  await nav("Catch me up").click();
  const slider = page.getByLabel("Cutoff minute");
  await slider.fill("180");
  await page.getByRole("button", { name: /Detailed/ }).click();
  await page.getByRole("button", { name: "Build my recap" }).click();
  await page.getByText(/The story up to/).waitFor();
  await page.waitForTimeout(2500);
  body = await text();
  check(/up to 3:00/.test(body), "recap: stops at 3:00");
  check(!/3:34|0–1|1–0/.test(body), "recap: the later goal and score are nowhere on the page");
  check(/0–0/.test(body), "recap: shows the score as it stood");
  await page.screenshot({ path: path.join(out, `${width}-real-recap.png`), fullPage: true });

  // The video cannot be played past the lock
  await page.getByRole("button", { name: /Explore the match up to/ }).click();
  await page.getByRole("region", { name: "Event timeline" }).waitFor();
  body = await text();
  check(!/3:34|Goal · University of Ottawa/.test(body), "match tab under lock: the later goal is not listed");
  const stop = await page.evaluate(async () => {
    const v = document.querySelector("video");
    v.currentTime = 600;
    await new Promise((r) => setTimeout(r, 800));
    return v.currentTime;
  });
  check(stop <= 181, `video cannot be moved past the cutoff (at ${Math.round(stop)}s)`);
  await page.screenshot({ path: path.join(out, `${width}-real-locked.png`), fullPage: true });

  // Revealing brings the rest back
  await page.getByRole("button", { name: "Reveal live" }).click();
  await page.getByRole("region", { name: "Event timeline" }).locator("li").nth(3).waitFor();
  check(/3:34/.test(await text()), "revealing shows the later goal");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, "no sideways scroll");
  check(errors.length === 0, `no console errors ${errors.slice(0, 2).join(" | ")}`);
  await page.close();
}

// The model's input: ask the server for a recap worded by AI and check what it can say.
const page = await browser.newPage();
const list = await (await page.request.get(`${url}/api/matches`)).json();
const id = list.find((m) => m.status === "done")?.id;
for (const length of ["short", "full"]) {
  const reply = await (await page.request.post(`${url}/api/matches/${id}/narrate`, { data: { kind: "recap", cutoff: 180, length, side: "a", shirt: null } })).json();
  const ok = reply.text && !/3:34|1–0|0–1|Ottawa 1|scored|goal at/i.test(reply.text);
  if (!ok) failures++;
  console.log(`${ok ? "pass" : "FAIL"} narration (${length}, ${reply.source}): ${reply.text}`);
}
await browser.close();
console.log(failures ? `${failures} checks failed` : "All checks passed");
process.exitCode = failures ? 1 : 0;
