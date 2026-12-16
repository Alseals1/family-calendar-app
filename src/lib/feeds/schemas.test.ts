import { describe, expect, it } from "vitest";
import { FEED_COPY } from "@/lib/copy";
import { addFeedSchema, addFeedSchemaFor, feedIdSchema, renameFeedSchema, timeZoneSchema } from "./schemas";

const ID = "11111111-1111-4111-8111-111111111111";

describe("addFeedSchema", () => {
  it("trims the name and normalizes the URL", () => {
    expect(addFeedSchema.parse({ name: "  Example School ", url: " webcal://school.example.test/cal.ics " })).toEqual({
      name: "Example School",
      url: "https://school.example.test/cal.ics",
    });
  });

  it("needs a name of 1 to 80 characters", () => {
    const blank = addFeedSchema.safeParse({ name: "   ", url: "https://school.example.test/cal.ics" });
    expect(blank.success).toBe(false);
    expect(blank.error?.issues[0].message).toBe(FEED_COPY.nameRequired);
    const long = addFeedSchema.safeParse({ name: "n".repeat(81), url: "https://school.example.test/cal.ics" });
    expect(long.error?.issues[0].message).toBe(FEED_COPY.nameTooLong);
    expect(addFeedSchema.safeParse({ name: "n".repeat(80), url: "https://school.example.test/cal.ics" }).success).toBe(
      true,
    );
  });

  it("refuses a URL the fetcher would refuse", () => {
    for (const url of ["", "ftp://school.example.test/cal.ics", "https://u:p@school.example.test/", "https://x.test:81/"]) {
      const result = addFeedSchema.safeParse({ name: "School", url });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toEqual(["url"]);
      expect(result.error?.issues[0].message).toBe(FEED_COPY.urlInvalid);
    }
  });

  it("never puts the URL in an error message", () => {
    const url = "https://u:secret-token@school.example.test/";
    const result = addFeedSchema.safeParse({ name: "School", url });
    expect(JSON.stringify(result.error?.issues)).not.toContain("secret-token");
  });
});

describe("renameFeedSchema and feedIdSchema", () => {
  it("takes a uuid and a name", () => {
    expect(renameFeedSchema.parse({ id: ID, name: " Club " })).toEqual({ id: ID, name: "Club" });
    expect(renameFeedSchema.safeParse({ id: "nope", name: "Club" }).success).toBe(false);
    expect(feedIdSchema.safeParse(ID).success).toBe(true);
    expect(feedIdSchema.safeParse("nope").success).toBe(false);
  });
});

describe("timeZoneSchema", () => {
  it("accepts an IANA zone and refuses anything else", () => {
    expect(timeZoneSchema.safeParse("America/Chicago").success).toBe(true);
    expect(timeZoneSchema.safeParse("Not/AZone").success).toBe(false);
    expect(timeZoneSchema.safeParse(42).success).toBe(false);
  });
});

describe("addFeedSchemaFor", () => {
  it("accepts the test-only origin's port only when given it", () => {
    const input = { name: "Fixture", url: "http://127.0.0.1:54399/feed.ics" };
    expect(addFeedSchemaFor("http://127.0.0.1:54399").safeParse(input).success).toBe(true);
    expect(addFeedSchemaFor(null).safeParse(input).success).toBe(false);
  });
});
