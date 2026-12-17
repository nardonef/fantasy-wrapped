import type { WrappedCard } from "@/engine";

/**
 * The LLM writes the sentence; it may never alter the stats.
 * A card's copy must contain, verbatim, every meaningful number from its
 * facts — same decimal representation the engine produced.
 */

/**
 * Facts that exist for context or for the layout, not for the sentence. The
 * layout already renders them (pool size under a percentile, league size next
 * to a rank, a season average beside a peak), and requiring them in copy too
 * failed otherwise-correct copy — "Beats 81% of tracked seasons" without the
 * 88. Copy may still use them; validation just doesn't demand it.
 */
export const OPTIONAL_FACT_KEYS: ReadonlySet<string> = new Set([
  "poolSize",
  "leagueSize",
  "seasonAverage",
  "startedWeeks",
  "standingsRank",
  "recordIfFlipped",
  "aboveAverage",
]);

/** Numbers the copy must reproduce. 0/1 are usually flags or trivia; skip. */
function requiredNumbers(facts: WrappedCard["facts"]): string[] {
  const required: string[] = [];
  for (const [key, value] of Object.entries(facts)) {
    if (OPTIONAL_FACT_KEYS.has(key)) continue;
    if (typeof value === "number" && Number.isFinite(value) && Math.abs(value) >= 2) {
      required.push(String(value));
    }
    // Records like "4-10" or "10-4-1" must survive verbatim.
    if (typeof value === "string" && /^\d+-\d+(-\d+)?$/.test(value)) {
      required.push(value);
    }
  }
  return required;
}

const CARDINALS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];
const ORDINALS = [
  "zeroth",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
  "sixteenth",
  "seventeenth",
  "eighteenth",
  "nineteenth",
  "twentieth",
];

/**
 * A small whole number written out — "third in points", "two losses", "four
 * straight" — states the number exactly, and it's how the model naturally
 * writes counts and ranks. Only 2–20, where words are unambiguous; anything
 * with decimals or above 20 must still appear as digits.
 */
function containsNumberWord(text: string, num: string): boolean {
  if (!/^\d+$/.test(num)) return false;
  const n = Number(num);
  if (n < 2 || n > 20) return false;
  return new RegExp(`\\b(${CARDINALS[n]}|${ORDINALS[n]})\\b`, "i").test(text);
}

/** True when `text` contains `num` as a standalone number (not inside another). */
function containsNumber(text: string, num: string): boolean {
  const escaped = num.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Reject when embedded in a longer number: preceded by a digit/decimal, or
  // followed by a digit or a decimal fraction ("24" must not match "124",
  // "24.5", or "3.24" — but "24." ending a sentence is fine).
  return (
    new RegExp(`(?<![\\d.])${escaped}(?!\\d|\\.\\d)`).test(text) || containsNumberWord(text, num)
  );
}

/**
 * Numbers written as digits in free text. A number glued to letters is part of
 * a name ("2KSports", "bgomez626") and skipped; an ordinal suffix ("7th") or a
 * percent sign still counts. Records and ranges ("4-10", "9–14") yield each side.
 */
function digitNumbers(text: string): string[] {
  return [
    ...text.matchAll(/(?<![\p{L}\d.])\d+(?:\.\d+)?(?=st\b|nd\b|rd\b|th\b|(?![\p{L}\d]))/gu),
  ].map((m) => m[0]);
}

/** Every number the card's facts carry, as the copy may legitimately write it. */
function knownNumbers(facts: WrappedCard["facts"]): Set<string> {
  const known = new Set<string>(["0", "1"]);
  const visit = (value: unknown) => {
    if (typeof value === "number" && Number.isFinite(value)) known.add(String(value));
    else if (typeof value === "string") for (const n of digitNumbers(value)) known.add(n);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === "object") Object.values(value).forEach(visit);
  };
  visit(facts);
  return known;
}

export function validateCardCopy(
  card: WrappedCard,
  copy: { title: string; body: string },
): { valid: boolean; missing: string[]; unknown: string[] } {
  const text = `${copy.title} ${copy.body}`;
  const missing = requiredNumbers(card.facts).filter((num) => !containsNumber(text, num));
  // The LLM may write the sentence, never the stats: a number the facts don't
  // carry ("only 5 wasted more", "you beat 98 of them" out of 88) is invented.
  const known = knownNumbers(card.facts);
  const unknown = [...new Set(digitNumbers(text).filter((n) => !known.has(n)))];
  return { valid: missing.length === 0 && unknown.length === 0, missing, unknown };
}
