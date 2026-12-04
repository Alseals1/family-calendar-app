import { describe, expect, it } from "vitest";
import { AUTH_COPY, FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { fieldErrors } from "@/lib/auth/schemas";
import { AVATAR_MAX_BYTES } from "./limits";
import {
  acceptInvitationSchema,
  childPhotoSchema,
  childSchema,
  createFamilySchema,
  invitationTokenSchema,
  inviteSchema,
  leaveCaseSchema,
  memberIdSchema,
  myProfileSchema,
  ownColorSchema,
  renameFamilySchema,
  revokeInvitationSchema,
  updateChildSchema,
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

describe("childSchema", () => {
  const child = { name: "Mia", color: "#16a34a" };
  const id = "00000000-0000-4000-8000-000000000001";

  it("accepts a name and a palette color, and trims the name", () => {
    const result = childSchema.safeParse({ ...child, name: "  Mia " });
    expect(result.success).toBe(true);
    expect(result.data).toEqual(child);
  });

  it("accepts an optional avatar path", () => {
    const avatarPath = "f/x.png";
    expect(childSchema.safeParse({ ...child, avatarPath }).data).toEqual({ ...child, avatarPath });
  });

  it("accepts a name of exactly 80 characters and refuses 81", () => {
    expect(childSchema.safeParse({ ...child, name: "x".repeat(80) }).success).toBe(true);
    expect(fieldErrors(childSchema.safeParse({ ...child, name: "x".repeat(81) })).name).toBe(
      FAMILY_COPY.childNameTooLong,
    );
  });

  it.each(["", "   "])("refuses a blank name (%j)", (name) => {
    expect(fieldErrors(childSchema.safeParse({ ...child, name })).name).toBe(FAMILY_COPY.childNameRequired);
  });

  it.each(["#000000", "#16A34A", "green", ""])("refuses a color outside the palette (%j)", (color) => {
    expect(fieldErrors(childSchema.safeParse({ ...child, color })).color).toBe(FAMILY_COPY.colorRequired);
  });

  it("updateChildSchema adds a uuid id", () => {
    expect(updateChildSchema.safeParse({ ...child, id }).success).toBe(true);
    expect(updateChildSchema.safeParse({ ...child, id: "nope" }).success).toBe(false);
    expect(updateChildSchema.safeParse(child).success).toBe(false);
  });
});

describe("childPhotoSchema", () => {
  it.each(["image/jpeg", "image/png", "image/webp"])("accepts %s up to 1 MiB", (type) => {
    expect(childPhotoSchema.safeParse({ size: AVATAR_MAX_BYTES, type }).success).toBe(true);
    expect(childPhotoSchema.safeParse({ size: 1, type }).success).toBe(true);
  });

  it("refuses a photo over 1 MiB with the size message", () => {
    const result = childPhotoSchema.safeParse({ size: AVATAR_MAX_BYTES + 1, type: "image/png" });
    expect(fieldErrors(result).size).toBe(FAMILY_COPY.photoTooBig);
  });

  it.each(["image/gif", "image/svg+xml", "application/pdf", ""])("refuses type %j", (type) => {
    expect(fieldErrors(childPhotoSchema.safeParse({ size: 10, type })).type).toBe(FAMILY_COPY.photoWrongType);
  });
});

describe("memberIdSchema and ownColorSchema", () => {
  it("memberIdSchema takes a uuid", () => {
    expect(memberIdSchema.safeParse({ id: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
    expect(memberIdSchema.safeParse({ id: "x" }).success).toBe(false);
  });

  it("ownColorSchema takes a palette color only", () => {
    expect(ownColorSchema.safeParse({ color: "#ea580c" }).success).toBe(true);
    expect(fieldErrors(ownColorSchema.safeParse({ color: "#000000" })).color).toBe(FAMILY_COPY.colorRequired);
  });
});

describe("leaveCaseSchema", () => {
  it("takes only the three leave cases", () => {
    for (const value of ["member", "handover", "last"]) {
      expect(leaveCaseSchema.safeParse(value).success).toBe(true);
    }
    expect(leaveCaseSchema.safeParse("delete").success).toBe(false);
    expect(leaveCaseSchema.safeParse(undefined).success).toBe(false);
  });
});

describe("renameFamilySchema", () => {
  it("trims and accepts a name of 1 to 80 characters", () => {
    expect(renameFamilySchema.parse({ name: "  The Smiths " })).toEqual({ name: "The Smiths" });
    expect(renameFamilySchema.safeParse({ name: "a".repeat(80) }).success).toBe(true);
  });

  it("refuses a blank or too long name with the family-name messages", () => {
    expect(fieldErrors(renameFamilySchema.safeParse({ name: "   " })).name).toBe(FAMILY_COPY.familyNameRequired);
    expect(fieldErrors(renameFamilySchema.safeParse({ name: "a".repeat(81) })).name).toBe(
      FAMILY_COPY.familyNameTooLong,
    );
    expect(renameFamilySchema.safeParse({}).success).toBe(false);
  });
});

describe("myProfileSchema", () => {
  it("accepts a name, with or without a photo path", () => {
    expect(myProfileSchema.parse({ name: " Riley " })).toEqual({ name: "Riley" });
    expect(myProfileSchema.safeParse({ name: "Riley", avatarPath: "f/p.png" }).success).toBe(true);
  });

  it("refuses a blank or too long name with the display-name messages", () => {
    expect(fieldErrors(myProfileSchema.safeParse({ name: "" })).name).toBe(FAMILY_COPY.displayNameRequired);
    expect(fieldErrors(myProfileSchema.safeParse({ name: "a".repeat(81) })).name).toBe(
      FAMILY_COPY.displayNameTooLong,
    );
  });

  it("refuses an over-long photo path", () => {
    expect(myProfileSchema.safeParse({ name: "Riley", avatarPath: "a".repeat(201) }).success).toBe(false);
  });
});
