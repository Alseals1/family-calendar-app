import type { ReactNode } from "react";
import { OverlapDismissalsProvider } from "@/components/calendar/overlap-dismissals";
import { AppNav } from "@/components/layout/app-nav";
import { ReminderSync } from "@/components/reminders/reminder-sync";

export default function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-dvh">
      <AppNav variant="sidebar" />
      {/* min-w-0 stops wide children from causing sideways scroll; pb-24 clears the bottom bar. */}
      <main className="min-w-0 flex-1 pb-24 md:pb-0">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-8">
          <OverlapDismissalsProvider>{children}</OverlapDismissalsProvider>
        </div>
      </main>
      <AppNav variant="tabbar" />
      <ReminderSync />
    </div>
  );
}
