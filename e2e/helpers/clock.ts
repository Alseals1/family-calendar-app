import type { Page } from "@playwright/test";

/**
 * Starts every page in this tab at `instant`; time runs on from there. Playwright's own `page.clock`
 * replaces Date with one that a subclass cannot extend, so TZDate (@date-fns/tz) loses its zone and
 * UTC dates show a day early in America. This one keeps subclasses working.
 */
export async function startClockAt(page: Page, instant: string) {
  await page.addInitScript((target) => {
    const Native = Date;
    const shift = Date.parse(target) - Native.now();
    class ShiftedDate extends Native {
      constructor(...args: unknown[]) {
        // The Date constructor's overloads cannot be spread, so the arguments are passed as one shape.
        super(...((args.length === 0 ? [Native.now() + shift] : args) as [number]));
      }
      static now() {
        return Native.now() + shift;
      }
    }
    window.Date = ShiftedDate as DateConstructor;
  }, instant);
}
