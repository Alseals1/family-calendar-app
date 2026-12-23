import { z } from "zod";
import { DISPLAY_COPY } from "@/lib/copy";

// Matches the database: display_links_label_length.
const LABEL_MAX = 40;

export const createDisplayLinkSchema = z.object({
  label: z
    .string({ error: DISPLAY_COPY.labelRequired })
    .trim()
    .min(1, DISPLAY_COPY.labelRequired)
    .max(LABEL_MAX, DISPLAY_COPY.labelTooLong),
});

export const revokeDisplayLinkSchema = z.object({ id: z.uuid() });
