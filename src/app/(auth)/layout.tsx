import { CalendarDays } from "lucide-react";
import { APP_NAME } from "@/lib/copy";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <div className="flex items-center justify-center gap-2 text-foreground">
        <CalendarDays aria-hidden="true" className="size-5" />
        <span className="text-lg font-extrabold tracking-tight">{APP_NAME}</span>
      </div>
      {children}
    </main>
  );
}
