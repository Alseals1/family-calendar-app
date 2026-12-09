"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Handler = () => void;

// Two contexts: the setter never changes, so a screen that registers a handler is not re-rendered
// when the handler is set. Only the sidebar button reads the handler.
const RegisterContext = createContext<(handler: Handler | null) => void>(() => {});
const HandlerContext = createContext<Handler | null>(null);

/**
 * Lets a screen hand its "open the New event dialog" action to the sidebar's New event button
 * (DESIGN.md, Layout). The action is a click handler only: it carries no data and no permission.
 */
export function NewEventProvider({ children }: { children: ReactNode }) {
  const [handler, setHandler] = useState<Handler | null>(null);
  // `setHandler(fn)` would call `fn` as an updater, so wrap it.
  const register = useCallback((next: Handler | null) => setHandler(() => next), []);
  return (
    <RegisterContext.Provider value={register}>
      <HandlerContext.Provider value={handler}>{children}</HandlerContext.Provider>
    </RegisterContext.Provider>
  );
}

/** Registers `handler` while the calling screen is mounted. The latest handler is always the one called. */
export function useRegisterNewEvent(handler: Handler) {
  const register = useContext(RegisterContext);
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    register(() => latest.current());
    return () => register(null);
  }, [register]);
}

/** The registered handler, or null when no screen has registered one. */
export function useNewEvent(): Handler | null {
  return useContext(HandlerContext);
}
