"use client";

import { useLayoutEffect } from "react";

/**
 * Turns on the wall display's larger root font size (globals.css) while it is on the page. An
 * attribute on <html>, not a `:has()` rule: the web view on an older tablet may not know `:has()`.
 */
export function DisplayRootSize() {
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    dataset.wallDisplay = "";
    return () => {
      delete dataset.wallDisplay;
    };
  }, []);
  return null;
}
