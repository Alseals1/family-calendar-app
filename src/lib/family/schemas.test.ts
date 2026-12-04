import { describe, expect, it } from "vitest";
import { AUTH_COPY, FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { fieldErrors } from "@/lib/auth/schemas";
import {
  acceptInvitationSchema,
  createFamilySchema,
  invitationTokenSchema,
  inviteSchema,
  revokeInvitationSchema,
} from "./schemas";

const valid = { familyName: "The Smiths", displayName: "Riley", color: "#16a34a" };

describe("createFamilySchema", () => {
  it("accepts valid input and trims both names", () => {
    const result = createFamilySchema.safeParse({
      ...valid,
      familyName: "  The Smiths ",
      displayName: " Riley  ",
    });
    expect(result.success).toBe(true);
    expect(result.data).toEqual(valid);
  });

  it("accepts names of exactly 80 characters", () => {
    const name = "x".repeat(80);
    expect(createFamilySchema.safeParse({ ...valid, familyName: name, displayName: name }).success).toBe(true);
  });

  it.each(["", "   "])("refuses a blank family name (%j)", (familyName) => {
    const result = createFamilySchema.safeParse({ ...valid, familyName });
    expect(fieldErrors(result).familyName).toBe(FAMILY_COPY.familyNameRequired);
  });

  it("refuses a family name over 80 characters", () => {
    const result = createFamilySchema.safeParse({ ...valid, familyName: "x".repeat(81) });
    expect(fieldErrors(result).familyName).toBe(FAMILY_COPY.familyNameTooLong);
  });

  it.each(["", "   "])("refuses a blank display name (%j)", (displayName) => {
    const result = createFamilySchema.safeParse({ ...valid, displayName });
    expect(fieldErrors(result).displayName).toBe(FAMILY_COPY.displayNameRequired);
  });

  it("refuses a display name over 80 characters", () => {
    const result = createFamilySchema.safeParse({ ...valid, displayName: "y".repeat(81) });
    expect(fieldErrors(result).displayName).toBe(FAMILY_COPY.displayNameTooLong);
  });

  it.each(["#123456", "#16A34A", "green", ""])("refuses a color outside the palette (%j)", (color) => {
    const result = createFamilySchema.safeParse({ ...valid, color });
    expect(fieldErrors(result).color).toBe(FAMILY_COPY.colorRequired);
  });

  it("refuses a missing color", () => {
    const result = createFamilySchema.safeParse({ familyName: "A", displayName: "B" });
    expect(fieldErrors(result).color).toBe(FAMILY_COPY.colorRequired);
  });
});

describe("invitation schemas", () => {
  const token = "0123456789abcdef".repeat(4);

  it("invitationTokenSchema accepts 64 lowercase hex characters only", () => {
    expect(invitationTokenSchema.safeParse(token).success).toBe(true);
    for (const bad of ["", token.slice(1), `${token}0`, token.toUpperCase(), `${token.slice(1)}g`, ` ${token}`]) {
      expect(invitationTokenSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("acceptInvitationSchema trims the name and checks the color", () => {
    const result = acceptInvitationSchema.safeParse({ token, displayName: "  Sam ", color: "#16a34a" });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ token, displayName: "Sam", color: "#16a34a" });
  });

  it("acceptInvitationSchema refuses a blank or too-long name, a foreign color and a bad token", () => {
    const errors = (input: Record<string, string>) =>
      fieldErrors(acceptInvitationSchema.safeParse({ token, displayName: "Sam", color: "#16a34a", ...input }));
    expect(errors({ displayName: "   " }).displayName).toBe(FAMILY_COPY.displayNameRequired);
    expect(errors({ displayName: "x".repeat(81) }).displayName).toBe(FAMILY_COPY.displayNameTooLong);
    expect(errors({ color: "#000000" }).color).toBe(FAMILY_COPY.colorRequired);
    expect(errors({ token: "nope" }).token).toBe(INVITE_COPY.invalidLink);
  });

  it("inviteSchema checks and trims the email", () => {
    const ok = inviteSchema.safeParse({ email: " Sam@Example.test " });
    expect(ok.success).toBe(true);
    expect(fieldErrors(inviteSchema.safeParse({ email: "nope" })).email).toBe(AUTH_COPY.emailInvalid);
  });

  it("revokeInvitationSchema takes a uuid", () => {
    expect(revokeInvitationSchema.safeParse({ id: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
    expect(revokeInvitationSchema.safeParse({ id: "x" }).success).toBe(false);
  });
});
