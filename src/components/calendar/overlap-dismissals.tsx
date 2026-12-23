"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type OverlapDismissalsValue = {
  dismissed: ReadonlySet<string>;
  dismiss: (key: string) => void;
};

const OverlapDismissalsContext = createContext<OverlapDismissalsValue | null>(null);

/**
 * The dismissed overlap warnings (T22), held above the signed-in pages so that moving between Home and
 * Calendar does not bring one back. Memory only, never stored: a reload starts with none.
 */
export function OverlapDismissalsProvider({ children }: { children: ReactNode }) {
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const dismiss = useCallback((key: string) => setDismissed((current) => new Set(current).add(key)), []);
  const value = useMemo(() => ({ dismissed, dismiss }), [dismissed, dismiss]);
  return <OverlapDismissalsContext.Provider value={value}>{children}</OverlapDismissalsContext.Provider>;
}

export function useOverlapDismissals(): OverlapDismissalsValue {
  const value = useContext(OverlapDismissalsContext);
  if (!value) throw new Error("useOverlapDismissals must be used inside OverlapDismissalsProvider");
  return value;
}
