/**
 * End-to-end walk through the app in Edge, with screenshots in test-results/.
 * With the app running:  node scripts/flow-test.mjs [url] [--show]
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const url = process.argv.find((a) => a.startsWith("http")) ?? "http://localhost:3000";
const show = process.argv.includes("--show");
const out = path.join(import.meta.dirname, "..", "test-results");
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "msedge", headless: !show, slowMo: show ? 400 : 0 });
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
  const shot = async (name, fullPage = true) => {
    await page.waitForTimeout(1400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(overflow <= 0, `${name}: no sideways scroll`);
    await page.screenshot({ path: path.join(out, `${width}-${name}.png`), fullPage });
  };
  const press = (name) => page.getByRole("button", { name }).locator("visible=true").first().click();
  const text = () => page.locator("body").innerText();

  await page.goto(url);
  await shot("1-home", false);

  // A late joiner must see nothing from the match before choosing a cutoff.
  await press("Joining late? Catch up without spoilers");
  await page.waitForTimeout(900);
  const sealed = await text();
  check(!/D'Souza|Menon scored|1 – 1/.test(sealed), "setup screen reveals nothing");
  check((await page.getByRole("navigation", { name: "Match sections" }).count()) === 0, "no way into the match while sealed");
  await shot("2-catchup");
  await press("Build my recap");
  await page.getByText("Spoiler lock at 60'").waitFor();
  await press("Detailed");
  await page.waitForTimeout(2500);
  const recapText = await text();
  check(/Falcons lead\s+1\s+–\s+0/i.test(recapText), "recap shows the score at the cutoff");
  check(!/64'|67'|79'|1 – 1/.test(recapText), "recap has nothing after the cutoff");
  await shot("3-recap");
  await press("Explore the match up to 60'");
  await page.waitForTimeout(900);
  check(!/64'|67'|79'/.test(await text()), "locked match centre has nothing after the cutoff");
  await shot("4-locked-match");
  await press("My story");
  await page.waitForTimeout(900);
  check(!/Big miss|79'/i.test(await text()), "locked story has nothing after the cutoff");

  await press("Reveal live");
  await page.waitForTimeout(900);
  check(/signals agree/.test(await text()), "live match shows what changed");
  await shot("5-match");
  await press("Why we think this");
  await page.waitForTimeout(3500);
  check(/Or it could be/.test(await text()), "evidence shows another reading");
  await shot("6-evidence");

  await page.getByRole("slider", { name: "Match minute" }).fill("38");
  await page.waitForTimeout(700);
  check(/Nothing significant yet/i.test(await text()), "scrubbing to 38' goes quiet");
  await shot("7-quiet", false);
  await page.getByRole("slider", { name: "Match minute" }).fill("90");
  await page.waitForTimeout(700);
  await press("Read your full-time story");
  await page.waitForTimeout(2500);
  check(/four chapters/i.test(await text()), "full-time story has chapters");
  await shot("8-story");

  await page.getByRole("button", { name: "BeyondScore" }).click();
  await page.waitForTimeout(700);
  await press("Open the demo match");
  await page.waitForTimeout(900);
  await shot("9-follow");
  await press("Go to the match");
  check(errors.length === 0, `no console errors ${errors.slice(0, 3).join(" | ")}`);
  await page.close();
}

await browser.close();
console.log(failures ? `${failures} checks failed` : "All checks passed");
process.exitCode = failures ? 1 : 0;
