/**
 * Checks AI wording before it is shown. It catches the likely failures (new numbers,
 * new names, a guess stated as fact); it is a safety net, not a proof of truth.
 * Pure functions with no imports, so they can be tested directly with Node.
 */

// Capitalised words that are fine anywhere.
const COMMON = new Set(["I", "It", "Its", "The", "They", "Their", "This", "That", "These", "He", "His", "She", "Her", "GOAL", "Goal", "Football", "No"]);

const HEDGES = /\b(probably|likely|may|might|could|appears?|seems?|suggests?|possibly|looks? like)\b/i;

export function parseDraft(raw: string): string | null {
  try {
    const data = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim());
    return typeof data?.text === "string" && data.text.trim() ? data.text.trim() : null;
  } catch {
    return null;
  }
}

export function problemsWith(text: string, facts: string, options: { maxLength: number; mustHedge?: boolean }): string[] {
  const problems: string[] = [];
  if (!text || text.length > options.maxLength) problems.push("length");

  const known = facts.toLowerCase();
  for (const n of text.match(/\d+/g) ?? []) {
    if (!new RegExp(`(?<!\\d)${n}(?!\\d)`).test(facts)) problems.push(`new number ${n}`);
  }

  // A capitalised word that does not start a sentence is probably a name.
  for (const sentence of text.split(/(?<=[.!?:;])\s+|\n+/)) {
    for (const word of sentence.split(/\s+/).slice(1)) {
      const bare = word.replace(/[^\p{L}'’-]/gu, "").replace(/['’]s?$/, "");
      if (/^\p{Lu}/u.test(bare) && !COMMON.has(bare) && !known.includes(bare.toLowerCase())) problems.push(`unknown name ${bare}`);
    }
  }

  if (options.mustHedge && !HEDGES.test(text)) problems.push("states a guess as fact");
  return problems;
}
