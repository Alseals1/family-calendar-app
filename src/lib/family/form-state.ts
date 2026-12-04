/** Result of the create-family server action. Types only, so client components can import it. */
export type FamilyFormState =
  | { status: "idle" }
  | {
      status: "error";
      fieldErrors?: Partial<Record<"familyName" | "displayName" | "color", string>>;
      formError?: string;
      /** Echoed so the fields can be refilled. */
      familyName?: string;
      displayName?: string;
      color?: string;
    };

export const FAMILY_IDLE_STATE: FamilyFormState = { status: "idle" };

/** Result of the accept-invitation server action. */
export type AcceptFormState =
  | { status: "idle" }
  | { status: "accepted" }
  | {
      status: "error";
      fieldErrors?: Partial<Record<"token" | "displayName" | "color", string>>;
      formError?: string;
      displayName?: string;
      color?: string;
    };

export const ACCEPT_IDLE_STATE: AcceptFormState = { status: "idle" };

/** Result of the create-invitation server action. `invitePath` holds the raw token: never log it. */
export type InviteFormState =
  | { status: "idle" }
  | { status: "created"; invitePath: string; email: string }
  | { status: "error"; fieldErrors?: Partial<Record<"email", string>>; formError?: string; email?: string };

export const INVITE_IDLE_STATE: InviteFormState = { status: "idle" };

export type RevokeResult = { ok: boolean };

/** Result of the add and edit child actions. Plain data, so the client form can read it. */
export type ChildResult =
  | { ok: true }
  | {
      ok: false;
      fieldErrors?: Partial<Record<"name" | "color" | "avatarPath", string>>;
      formError?: string;
    };

/** Result of the own-color, remove-adult and leave actions. `error` is app copy, never raw. */
export type MemberActionResult = { ok: true } | { ok: false; error: string };

/** Result of the Settings profile and family-rename actions. Plain data, so the client form can read it. */
export type SettingsResult<F extends string> =
  | { ok: true }
  | { ok: false; fieldErrors?: Partial<Record<F, string>>; formError?: string };
export type ProfileResult = SettingsResult<"name" | "avatarPath">;
export type RenameResult = SettingsResult<"name">;
