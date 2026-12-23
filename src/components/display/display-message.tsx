import type { ReactNode } from "react";
import { DisplayRootSize } from "./display-root-size";

/** One sentence in the middle of the wall display, when there is no calendar to show. */
export function DisplayMessage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <DisplayRootSize />
      <p className="max-w-prose text-center text-balance text-lg font-semibold">{children}</p>
    </main>
  );
}
