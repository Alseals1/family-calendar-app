import { describe, expect, it, vi } from "vitest";
import { MAX_ROWS, allRows } from "./all-rows";

// The API returns at most MAX_ROWS rows per request and says nothing about the rest (S1, #78).

function table(size: number) {
  const rows = Array.from({ length: size }, (_, i) => i);
  return vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));
}

describe("allRows", () => {
  it("returns a short result after one request", async () => {
    const page = table(3);
    expect(await allRows(page)).toEqual([0, 1, 2]);
    expect(page.mock.calls).toEqual([[0, MAX_ROWS - 1]]);
  });

  it("keeps asking until a short page, in order, with nothing lost or repeated", async () => {
    const page = table(MAX_ROWS * 2 + 5);
    const rows = await allRows(page);
    expect(rows).toEqual(Array.from({ length: MAX_ROWS * 2 + 5 }, (_, i) => i));
    expect(page).toHaveBeenCalledTimes(3);
  });

  it("asks once more after an exactly full page", async () => {
    const page = table(MAX_ROWS);
    expect(await allRows(page)).toHaveLength(MAX_ROWS);
    expect(page).toHaveBeenCalledTimes(2);
  });

  it("throws the database message instead of returning part of the rows", async () => {
    const page = vi
      .fn()
      .mockResolvedValueOnce({ data: Array.from({ length: MAX_ROWS }, () => 0), error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    await expect(allRows(page)).rejects.toThrow("boom");
  });
});
