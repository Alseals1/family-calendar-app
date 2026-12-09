"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

/**
 * Toast host, mounted once in the root layout. Top-center so a toast never covers the bottom
 * tab bar. Hand-written (no next-themes): `theme="system"` follows the device, like the tokens
 * (D-28). Colors come from the tokens: surface with a 1 px rule, the control radius, the message
 * surfaces for success and error, and no shadow (DESIGN.md). Every toast keeps sonner's icon, so
 * its kind is never told by color alone.
 */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="system"
      position="top-center"
      richColors
      closeButton
      toastOptions={{ style: { boxShadow: "none", fontFamily: "var(--font-sans)" } }}
      style={
        {
          "--normal-bg": "var(--surface)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--border)",
          "--success-bg": "var(--success-surface)",
          "--success-text": "var(--success)",
          "--success-border": "var(--border)",
          "--error-bg": "var(--destructive-surface)",
          "--error-text": "var(--destructive)",
          "--error-border": "var(--border)",
          "--warning-bg": "var(--warning-surface)",
          "--warning-text": "var(--warning)",
          "--warning-border": "var(--border)",
          "--border-radius": "var(--radius-control)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
}
