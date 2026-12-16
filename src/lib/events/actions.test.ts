import { beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY } from "@/lib/copy";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./mutations", () => ({
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  editOccurrence: vi.fn(),
  deleteOccurrence: vi.fn(),
  setImportedEventAssignments: vi.fn(),
}));

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  createEventAction,
  deleteEventAction,
  deleteOccurrenceAction,
  editOccurrenceAction,
  setImportedEventAssignmentsAction,
  updateEventAction,
} from "./actions";
import {
  createEvent,
  deleteEvent,
  deleteOccurrence,
  editOccurrence,
  setImportedEventAssignments,
  updateEvent,
} from "./mutations";

const ID = "11111111-1111-4111-8111-111111111111";
const fakeClient = { fake: true };

function input(over: Record<string, unknown> = {}) {
  return {
    title: " Dentist ",
    description: "",
    location: "",
    isAllDay: false,
    startTime: "2026-06-03T22:00:00Z",
    endTime: "2026-06-03T23:00:00Z",
    visibility: "private",
    assignedMemberIds: [],
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createClient).mockResolvedValue(fakeClient as never);
});

describe("createEventAction", () => {
  it("returns field errors for invalid input and calls nothing", async () => {
    const result = await createEventAction(input({ title: "", endTime: "2026-06-03T21:00:00Z" }));
    expect(result).toEqual({
      status: "error",
      fieldErrors: { title: EVENT_COPY.titleRequired, endTime: EVENT_COPY.endBeforeStart },
    });
    expect(createClient).not.toHaveBeenCalled();
    expect(createEvent).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects input that is not an object", async () => {
    const result = await createEventAction("nonsense");
    expect(result.status).toBe("error");
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("passes the parsed input to the mutation and revalidates on success", async () => {
    vi.mocked(createEvent).mockResolvedValue({ status: "ok", id: ID });
    const result = await createEventAction(input());
    expect(result).toEqual({ status: "ok", id: ID });
    expect(createEvent).toHaveBeenCalledWith(
      fakeClient,
      expect.objectContaining({ title: "Dentist", description: null, location: null }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/calendar");
    expect(revalidatePath).toHaveBeenCalledWith("/home");
  });

  it("does not revalidate when the mutation fails", async () => {
    vi.mocked(createEvent).mockResolvedValue({ status: "error", formError: EVENT_COPY.saveFailed });
    const result = await createEventAction(input());
    expect(result).toEqual({ status: "error", formError: EVENT_COPY.saveFailed });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("updateEventAction", () => {
  it("rejects a bad id before anything else", async () => {
    const result = await updateEventAction("not-a-uuid", input());
    expect(result).toEqual({ status: "error", formError: EVENT_COPY.notFound });
    expect(createClient).not.toHaveBeenCalled();
    expect(updateEvent).not.toHaveBeenCalled();
  });

  it("returns field errors for invalid input and calls nothing", async () => {
    const result = await updateEventAction(ID, input({ visibility: "public" }));
    expect(result).toEqual({ status: "error", fieldErrors: { visibility: EVENT_COPY.visibilityInvalid } });
    expect(createClient).not.toHaveBeenCalled();
    expect(updateEvent).not.toHaveBeenCalled();
  });

  it("calls the mutation with the id and revalidates on success", async () => {
    vi.mocked(updateEvent).mockResolvedValue({ status: "ok", id: ID });
    const result = await updateEventAction(ID, input());
    expect(result).toEqual({ status: "ok", id: ID });
    expect(updateEvent).toHaveBeenCalledWith(fakeClient, ID, expect.objectContaining({ title: "Dentist" }));
    expect(revalidatePath).toHaveBeenCalledWith("/calendar");
    expect(revalidatePath).toHaveBeenCalledWith("/home");
  });
});

describe("deleteEventAction", () => {
  it("rejects a bad id", async () => {
    const result = await deleteEventAction("nope");
    expect(result).toEqual({ status: "error", formError: EVENT_COPY.notFound });
    expect(createClient).not.toHaveBeenCalled();
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  it("calls the mutation and revalidates on success", async () => {
    vi.mocked(deleteEvent).mockResolvedValue({ status: "ok", id: ID });
    expect(await deleteEventAction(ID)).toEqual({ status: "ok", id: ID });
    expect(deleteEvent).toHaveBeenCalledWith(fakeClient, ID);
    expect(revalidatePath).toHaveBeenCalledWith("/calendar");
    expect(revalidatePath).toHaveBeenCalledWith("/home");
  });

  it("does not revalidate when the mutation fails", async () => {
    vi.mocked(deleteEvent).mockResolvedValue({ status: "error", formError: EVENT_COPY.notFound });
    await deleteEventAction(ID);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

const TARGET = { eventId: ID, occurrenceDate: "2026-06-10", scope: "following" };

describe("editOccurrenceAction (T21)", () => {
  it("rejects a bad target before anything else", async () => {
    const result = await editOccurrenceAction({ ...TARGET, scope: "every" }, input());
    expect(result).toEqual({ status: "error", formError: EVENT_COPY.notFound });
    expect(createClient).not.toHaveBeenCalled();
    expect(editOccurrence).not.toHaveBeenCalled();
  });

  it("returns field errors for invalid input and calls nothing", async () => {
    const result = await editOccurrenceAction(TARGET, input({ title: "" }));
    expect(result).toEqual({ status: "error", fieldErrors: { title: EVENT_COPY.titleRequired } });
    expect(editOccurrence).not.toHaveBeenCalled();
  });

  it("calls the mutation with the parsed target and input, and revalidates on success", async () => {
    vi.mocked(editOccurrence).mockResolvedValue({ status: "ok", id: ID });
    const result = await editOccurrenceAction(TARGET, input({ repeatRule: "weekly", timeZone: "America/New_York" }));
    expect(result).toEqual({ status: "ok", id: ID });
    expect(editOccurrence).toHaveBeenCalledWith(
      fakeClient,
      TARGET,
      expect.objectContaining({ title: "Dentist", repeatRule: "weekly", timeZone: "America/New_York" }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/calendar");
    expect(revalidatePath).toHaveBeenCalledWith("/home");
  });
});

describe("deleteOccurrenceAction (T21)", () => {
  it("rejects a bad target", async () => {
    expect(await deleteOccurrenceAction({ ...TARGET, occurrenceDate: "June 10" })).toEqual({
      status: "error",
      formError: EVENT_COPY.notFound,
    });
    expect(deleteOccurrence).not.toHaveBeenCalled();
  });

  it("calls the mutation and revalidates on success, not on failure", async () => {
    vi.mocked(deleteOccurrence).mockResolvedValueOnce({ status: "ok", id: ID });
    expect(await deleteOccurrenceAction(TARGET)).toEqual({ status: "ok", id: ID });
    expect(deleteOccurrence).toHaveBeenCalledWith(fakeClient, TARGET);
    expect(revalidatePath).toHaveBeenCalledTimes(2);
    vi.mocked(revalidatePath).mockClear();
    vi.mocked(deleteOccurrence).mockResolvedValueOnce({ status: "error", formError: EVENT_COPY.forbidden });
    await deleteOccurrenceAction(TARGET);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("setImportedEventAssignmentsAction (T23, #78)", () => {
  const KID = "22222222-2222-4222-8222-222222222222";

  it("rejects a bad id or member list and calls nothing", async () => {
    expect(await setImportedEventAssignmentsAction("nope", [KID])).toEqual({
      status: "error",
      formError: EVENT_COPY.notFound,
    });
    expect(await setImportedEventAssignmentsAction(ID, ["nope"])).toEqual({
      status: "error",
      fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember },
    });
    expect(await setImportedEventAssignmentsAction(ID, Array.from({ length: 21 }, () => KID))).toEqual({
      status: "error",
      fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember },
    });
    expect(setImportedEventAssignments).not.toHaveBeenCalled();
  });

  it("calls the mutation with unique members and revalidates on success", async () => {
    vi.mocked(setImportedEventAssignments).mockResolvedValueOnce({ status: "ok", id: ID });
    expect(await setImportedEventAssignmentsAction(ID, [KID, KID])).toEqual({ status: "ok", id: ID });
    expect(setImportedEventAssignments).toHaveBeenCalledWith(fakeClient, ID, [KID]);
    expect(revalidatePath).toHaveBeenCalledTimes(2);
  });
});
