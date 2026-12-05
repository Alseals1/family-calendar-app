/**
 * The signature move (DESIGN.md, D-17): a page title in Fraunces over a 2 px ink rule that spans the
 * content width, like the month header of a printed wall planner.
 */
export const MASTHEAD_RULE_CLASS = "border-b-2 border-foreground pb-3";

export const MASTHEAD_TITLE_CLASS = "font-display text-xl font-semibold md:text-2xl";

/** A standalone page title with its rule (auth, onboarding and invite pages). */
export const MASTHEAD_HEADING_CLASS = `${MASTHEAD_TITLE_CLASS} ${MASTHEAD_RULE_CLASS}`;
