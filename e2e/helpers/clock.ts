import type { Page } from "@playwright/test";

/**
 * Starts every page in this tab at `instant`; time runs on from there. Playwright's own `page.clock`
 * swaps in another Date class, and TZDate (@date-fns/tz) copies its zoned methods from the names on
 * `Date.prototype`, so with a swapped class it loses its zone and UTC dates show a day early in
 * America. This one keeps the real class and prototype and only moves "now".
 */
export async function startClockAt(page: Page, instant: string) {
  await page.addInitScript((target) => {
    const RealDate = Date;
    const shift = Date.parse(target) - RealDate.now();
    const now = () => RealDate.now() + shift;
    window.Date = new Proxy(RealDate, {
      construct: (real, args, newTarget) => Reflect.construct(real, args.length === 0 ? [now()] : args, newTarget),
      get: (real, key) => (key === "now" ? now : Reflect.get(real, key)),
    });
  }, instant);
}
