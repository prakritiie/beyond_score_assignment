/**
 * Walks through an already analysed match in Edge. No AI calls are made.
 * With the app running and at least one analysis stored:  node scripts/footage-test.mjs [url]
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

  await page.goto(url);
  await page.getByRole("button", { name: "Analyse your own footage" }).click();
  await page.getByRole("region", { name: "Earlier analyses" }).getByRole("button").first().click();
  await page.getByRole("region", { name: "Event timeline" }).locator("li").first().waitFor();
  await page.waitForTimeout(2500);

  const text = await page.locator("body").innerText();
  check(/Backed by the scoreboard/.test(text), "a goal is marked as backed by the scoreboard");
  check(/What changed|No change to report/i.test(text), "What changed gives a result");

  const row = page.getByRole("region", { name: "Event timeline" }).getByRole("button", { name: /Goal/ }).first();
  await row.click();
  await page.getByRole("button", { name: "Watch it" }).click();
  await page.waitForFunction(() => document.querySelector("video").currentTime > 60, null, { timeout: 20000 });
  const at = await page.evaluate(() => document.querySelector("video").currentTime);
  check(at > 60, `jumps to the moment (video at ${Math.round(at)}s)`);
  await page.waitForTimeout(1500);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(overflow <= 0, "no sideways scroll");
  check(errors.length === 0, `no console errors ${errors.slice(0, 2).join(" | ")}`);
  await page.screenshot({ path: path.join(out, `${width}-footage.png`), fullPage: true });
  await page.close();
}
await browser.close();
console.log(failures ? `${failures} checks failed` : "All checks passed");
process.exitCode = failures ? 1 : 0;
