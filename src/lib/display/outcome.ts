import { DISPLAY_COPY, type DisplayLinkErrorKey } from "@/lib/copy";

/**
 * The SQLSTATE each display link RPC error is raised with (supabase/migrations/*_display_links.sql).
 * A message is trusted only with its own code, so no other error text can pick a message.
 */
const ERROR_CODES: Record<DisplayLinkErrorKey, string> = {
  no_family: "P0001",
  display_label_invalid: "22023",
  display_link_limit: "P0001",
  display_link_not_found: "P0001",
};

function isErrorKey(message: string): message is DisplayLinkErrorKey {
  return Object.hasOwn(ERROR_CODES, message);
}

/** The message to show for a display link RPC error. Never Supabase's own text. */
export function displayLinkErrorMessage(error: { code?: string; message?: string }): string {
  const { code, message } = error;
  if (message && isErrorKey(message) && ERROR_CODES[message] === code) return DISPLAY_COPY.errors[message];
  return DISPLAY_COPY.genericError;
}
