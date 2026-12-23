import { DISPLAY_COPY } from "@/lib/copy";
import { DisplayMessage } from "./display-message";

/** A revoked, unknown or malformed link. The same page for each, with no family data (T34). */
export function DisplayUnavailable() {
  return <DisplayMessage>{DISPLAY_COPY.unavailable}</DisplayMessage>;
}
