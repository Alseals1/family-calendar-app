import { useMemo, useReducer } from "react";

export type EventDialogState =
  | { kind: "closed" }
  | { kind: "create" }
  | { kind: "details" | "edit" | "delete"; eventId: string };

type Action =
  | { type: "create" }
  | { type: "details" | "edit" | "delete"; eventId: string }
  | { type: "close" }
  | { type: "back" };

function reducer(state: EventDialogState, action: Action): EventDialogState {
  switch (action.type) {
    case "create":
      return { kind: "create" };
    case "details":
    case "edit":
    case "delete":
      return { kind: action.type, eventId: action.eventId };
    case "close":
      return { kind: "closed" };
    case "back":
      // From edit or delete, return to that event's details; anywhere else there is nothing to return to.
      return state.kind === "edit" || state.kind === "delete"
        ? { kind: "details", eventId: state.eventId }
        : { kind: "closed" };
  }
}

/** Which event dialog is open. Shared by the list now and the calendar views in T13. */
export function useEventDialogs() {
  const [state, dispatch] = useReducer(reducer, { kind: "closed" });
  const actions = useMemo(
    () => ({
      openCreate: () => dispatch({ type: "create" }),
      openDetails: (eventId: string) => dispatch({ type: "details", eventId }),
      openEdit: (eventId: string) => dispatch({ type: "edit", eventId }),
      openDelete: (eventId: string) => dispatch({ type: "delete", eventId }),
      close: () => dispatch({ type: "close" }),
      backToDetails: () => dispatch({ type: "back" }),
    }),
    [],
  );
  return { state, ...actions };
}
