// PRD §8 acceptance criteria, mapped to the tests that prove them. The guard in criteria.test.ts
// fails if a criterion loses its Playwright tag, an evidence file goes missing, or a viewport
// disappears from the Playwright config. `npm run test:acceptance` runs every tagged E2E test.

export type EvidenceLevel = "e2e" | "db" | "api" | "unit" | "manual";

export type AcceptanceCriterion = {
  id: number;
  /** PRD §8 wording. */
  title: string;
  levels: readonly EvidenceLevel[];
  /** Repo-relative paths of the pgTAP, integration and unit tests, or "T19" for the manual check. */
  evidence: readonly string[];
};

const EVENTS_DB = "supabase/tests/05_rls_events.test.sql";
const EVENTS_API = "tests/integration/events.test.ts";
const PRIVACY_API = "tests/integration/privacy.test.ts";

export const ACCEPTANCE_CRITERIA: readonly AcceptanceCriterion[] = [
  { id: 1, title: "A user can register and log in.", levels: ["e2e"], evidence: [] },
  {
    id: 2,
    title: "A user can create a family.",
    levels: ["e2e", "db", "api"],
    evidence: ["supabase/tests/09_create_family.test.sql", "tests/integration/create-family.test.ts"],
  },
  { id: 3, title: "A user can invite their spouse.", levels: ["e2e"], evidence: [] },
  { id: 4, title: "The spouse can join the family.", levels: ["e2e"], evidence: [] },
  { id: 5, title: "Parents can create child profiles.", levels: ["e2e"], evidence: [] },
  { id: 6, title: "Users can create personal events.", levels: ["e2e"], evidence: [] },
  { id: 7, title: "Users can create family events.", levels: ["e2e"], evidence: [] },
  {
    id: 8,
    title: "Users can assign events to children.",
    levels: ["e2e", "db", "api"],
    evidence: [EVENTS_DB, EVENTS_API, PRIVACY_API],
  },
  {
    id: 9,
    title: "Users can mark events as private.",
    levels: ["e2e", "db", "api"],
    evidence: [EVENTS_DB, EVENTS_API, PRIVACY_API],
  },
  {
    id: 10,
    title: "Users can share selected events.",
    levels: ["e2e", "db", "api"],
    evidence: [EVENTS_DB, EVENTS_API, PRIVACY_API],
  },
  { id: 11, title: "Users can view the family calendar.", levels: ["e2e"], evidence: [] },
  {
    id: 12,
    title: "Users can filter by family member.",
    levels: ["e2e", "unit"],
    evidence: ["src/lib/calendar/filters.test.ts", "src/components/calendar/member-filter.test.tsx"],
  },
  {
    id: 13,
    title: "Users can view month, week and agenda calendars.",
    levels: ["e2e", "unit"],
    evidence: [
      "src/components/calendar/month-view.test.tsx",
      "src/components/calendar/week-view.test.tsx",
      "src/components/calendar/agenda-view.test.tsx",
    ],
  },
  {
    id: 14,
    title: "Users can edit and delete events.",
    levels: ["e2e", "db", "api"],
    evidence: [EVENTS_DB, EVENTS_API, PRIVACY_API],
  },
  {
    id: 15,
    title: "Private events are protected by database-level security.",
    levels: ["e2e", "db", "api"],
    evidence: [EVENTS_DB, "supabase/tests/06_privacy_scenarios.test.sql", PRIVACY_API],
  },
  { id: 16, title: "The app works on desktop and mobile.", levels: ["e2e"], evidence: [] },
  {
    id: 17,
    title: "The project runs locally using the README.",
    levels: ["manual"],
    evidence: ["T19"],
  },
];
