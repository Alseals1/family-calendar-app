import { describe, expect, it } from "vitest";
import { REMINDER_COPY } from "@/lib/copy";

// D-43: a reminder states the event and the time, nothing else. No nagging and no guilt wording.
const BANNED: RegExp[] = [
  /\b(don.?t|do not|never) (forget|miss)\b/i,
  /\b(forgot|forgotten|remember to|reminding you)\b/i,
  /\b(still|already|yet again|once more|last chance)\b/i,
  /\b(haven|hasn|didn|shouldn).?t\b/i,
  /\b(have|has|did) not\b/i,
  /\b(counting on|relying on|waiting (for|on) you|let(ting)? .* down|disappoint\w*|needs? you)\b/i,
  /\b(missed|overdue|late|hurry|urgent|asap)\b/i,
  /\b(should|must|ought)\b/i,
  /!/,
];

const isBanned = (text: string) => BANNED.some((pattern) => pattern.test(text));

/** Every string in a copy object; a function is called with a count or title, and a time. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return [1, 3].map((n) => String((value as (...args: unknown[]) => unknown)(n, "4:00 PM")));
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

describe("REMINDER_COPY (D-43)", () => {
  it("rejects the three lines from the issue, and lines like them", () => {
    for (const line of [
      "Don't forget!",
      "You still haven't checked today's calendar",
      "Your family is counting on you",
      "Don’t miss soccer practice",
      "You should leave now",
      "You missed an event",
      "Remember to pick up Kid One",
    ]) {
      expect(isBanned(line), line).toBe(true);
    }
  });

  it("holds no such line anywhere", () => {
    const all = strings(REMINDER_COPY);
    expect(all.length).toBeGreaterThan(5);
    for (const text of all) expect(isBanned(text), text).toBe(false);
  });
});
