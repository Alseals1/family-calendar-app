import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Fraunces } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/copy";
import { cn } from "@/lib/utils";
import "./globals.css";

// D-17: Fraunces (soft serif) for titles and date numerals, Atkinson Hyperlegible Next for body text.
// next/font/google is built into Next and self-hosts the files: no new dependency, no runtime request.
const display = Fraunces({
  subsets: ["latin"],
  weight: "variable",
  style: "normal",
  axes: ["SOFT", "opsz"],
  variable: "--font-fraunces",
  display: "swap",
});

const body = Atkinson_Hyperlegible_Next({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-atkinson",
  display: "swap",
  // Next has no metric overrides for this family and warns on every build; the CSS stack falls back
  // to the system sans instead.
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn(display.variable, body.variable)}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
