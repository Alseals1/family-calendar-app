import { describe, expect, it } from "vitest";
import { leaveCase } from "./leave-case";

describe("leaveCase (D-15)", () => {
  it("a non-owner leaving just leaves", () => {
    expect(leaveCase({ viewerIsOwner: false, adultCount: 2 })).toBe("member");
  });

  it("the owner leaving while the other adult stays hands the family over", () => {
    expect(leaveCase({ viewerIsOwner: true, adultCount: 2 })).toBe("handover");
  });

  it("the only adult leaving deletes the family", () => {
    expect(leaveCase({ viewerIsOwner: true, adultCount: 1 })).toBe("last");
  });

  it("treats a lone adult as the last one even if the owner flag is off", () => {
    expect(leaveCase({ viewerIsOwner: false, adultCount: 1 })).toBe("last");
    expect(leaveCase({ viewerIsOwner: false, adultCount: 0 })).toBe("last");
  });
});
