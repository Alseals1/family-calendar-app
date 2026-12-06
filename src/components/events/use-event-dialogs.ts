import { useMemo, useReducer } from "react";
import type { DateKey } from "@/lib/dates/all-day";

export type EventDialogState =
  | { kind: "closed" }
  | { kind: "create"; date?: DateKey }
  | { kind: "day"; date: DateKey }
  | { kind: "details" | "edit" | "delete"; eventKey: string };

type Action =
  | { type: "create"; date?: DateKey }
  | { type: "day"; date: DateKey }
  | { type: "details" | "edit" | "delete"; eventKey: string }
  | { type: "close" }
  | { type: "back" };

function reducer(state: EventDialogState, action: Action): EventDialogState {
  switch (action.type) {
    case "create":
      return action.date ? { kind: "create", date: action.date } : { kind: "create" };
    case "day":
      return { kind: "day", date: action.date };
    case "details":
    case "edit":
    case "delete":
      return { kind: action.type, eventKey: action.eventKey };
    case "close":
      return { kind: "closed" };
    case "back":
      // From edit or delete, return to that event's details; anywhere else (create, the day list) there is nothing to return to.
      return state.kind === "edit" || state.kind === "delete"
        ? { kind: "details", eventKey: state.eventKey }
        : { kind: "closed" };
  }
}

/** Which event dialog is open. Shared by the calendar views. */
export function useEventDialogs() {
  const [state, dispatch] = useReducer(reducer, { kind: "closed" });
  const actions = useMemo(
    () => ({
      openCreate: (date?: DateKey) => dispatch({ type: "create", date }),
      openDay: (date: DateKey) => dispatch({ type: "day", date }),
      openDetails: (eventKey: string) => dispatch({ type: "details", eventKey }),
      openEdit: (eventKey: string) => dispatch({ type: "edit", eventKey }),
      openDelete: (eventKey: string) => dispatch({ type: "delete", eventKey }),
      close: () => dispatch({ type: "close" }),
      backToDetails: () => dispatch({ type: "back" }),
    }),
    [],
  );
  return { state, ...actions };
}
