import type { Metadata } from "next";
import { JetBrains_Mono, Michroma, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/copy";
import { cn } from "@/lib/utils";
import "./globals.css";

// D-30 (Night Calendar): Plus Jakarta Sans for text and buttons; Michroma, the wide display face, only
// for the Home date header and page titles (the font-display-date utility); JetBrains Mono for times,
// dates and counts (the mono-figures utility). next/font/google is built into Next and self-hosts the
// files: no new dependency, no runtime request.
const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-jakarta",
  display: "swap",
});

const display = Michroma({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-michroma",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: "variable",
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn(sans.variable, display.variable, mono.variable)}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
