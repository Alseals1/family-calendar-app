"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { INVITE_COPY } from "@/lib/copy";
import { afterRevoke, type ShownInviteLink } from "@/lib/family/invite-link";

type InviteLinkValue = {
  link: ShownInviteLink | null;
  /** A link was just created: toast once and show it. */
  show: (next: { invitePath: string; email: string }) => void;
  /** Hide the link; the toast stays. */
  hide: () => void;
  /** An invitation was revoked: drop its link and its "sent" toast. */
  revoked: (email: string) => void;
};

const InviteLinkContext = createContext<InviteLinkValue | null>(null);

/** Shares the shown invite link between the invite form and the pending list. */
export function InviteLinkProvider({ children }: { children: ReactNode }) {
  const [link, setLink] = useState<ShownInviteLink | null>(null);
  // The ref is always the latest link, so `revoked` never reads a stale render.
  const latest = useRef<ShownInviteLink | null>(null);

  const set = useCallback((next: ShownInviteLink | null) => {
    latest.current = next;
    setLink(next);
  }, []);

  const show = useCallback(
    (next: { invitePath: string; email: string }) => set({ ...next, toastId: toast.success(INVITE_COPY.sentToast) }),
    [set],
  );
  const hide = useCallback(() => set(null), [set]);
  const revoked = useCallback(
    (email: string) => {
      const current = latest.current;
      if (afterRevoke(current, email) === current) return;
      if (current) toast.dismiss(current.toastId);
      set(null);
    },
    [set],
  );

  const value = useMemo(() => ({ link, show, hide, revoked }), [link, show, hide, revoked]);
  return <InviteLinkContext.Provider value={value}>{children}</InviteLinkContext.Provider>;
}

export function useInviteLink(): InviteLinkValue {
  const value = useContext(InviteLinkContext);
  if (!value) throw new Error("useInviteLink must be used inside InviteLinkProvider");
  return value;
}
