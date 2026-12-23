/** Result of the create-link server action. `path` holds the raw token: never log it. */
export type DisplayLinkFormState =
  | { status: "idle" }
  | { status: "created"; path: string }
  | { status: "error"; fieldErrors?: Partial<Record<"label", string>>; formError?: string; label?: string };

export const DISPLAY_LINK_IDLE_STATE: DisplayLinkFormState = { status: "idle" };

/** Result of revoking a link. `error` is app copy, never raw. */
export type RevokeDisplayLinkResult = { ok: true } | { ok: false; error: string };
