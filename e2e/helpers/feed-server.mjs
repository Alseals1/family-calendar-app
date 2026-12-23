// A made-up school calendar for e2e/calendar-feeds.spec.ts (T23, #78), served on 127.0.0.1 only.
// Playwright starts it as a second webServer; the app opens exactly this origin through the
// test-only CALENDAR_FEED_TEST_ORIGIN (see .env.example), never any other local address.
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? 3199);

function day(offset) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
}

function calendar() {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Example Elementary//E2E fixture//EN",
    "X-WR-TIMEZONE:America/Chicago",
    "BEGIN:VEVENT",
    "UID:open-house@example.test",
    `DTSTART:${day(1)}T150000Z`,
    `DTEND:${day(1)}T160000Z`,
    "SUMMARY:Open house",
    "LOCATION:Main hall",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:practice@example.test",
    `DTSTART:${day(2)}T220000Z`,
    `DTEND:${day(2)}T230000Z`,
    "RRULE:FREQ=WEEKLY;COUNT=3",
    "SUMMARY:Robotics practice",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

// A slow feed: /held/<key>.ics answers only once /release/<key> is asked for, so a test decides
// how long the refresh takes instead of racing a timer.
const held = new Map();
const released = new Set();

createServer((req, res) => {
  const [, action, key] = /^\/(held|release)\/([\w-]+?)(?:\.ics)?$/.exec(req.url) ?? [];
  if (action === "held") {
    const answer = () => res.writeHead(200, { "content-type": "text/calendar; charset=utf-8" }).end(calendar());
    if (released.has(key)) answer();
    else held.set(key, answer);
    return;
  }
  if (action === "release") {
    released.add(key);
    held.get(key)?.();
    res.writeHead(204).end();
    return;
  }
  if (req.url === "/school.ics") {
    res.writeHead(200, { "content-type": "text/calendar; charset=utf-8" }).end(calendar());
    return;
  }
  // A web page pasted by mistake, and a real calendar with nothing in it (#139).
  if (req.url === "/page.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html><title>Example Elementary</title>");
    return;
  }
  if (req.url === "/empty.ics") {
    const empty = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Example Elementary//E2E fixture//EN", "END:VCALENDAR", ""];
    res.writeHead(200, { "content-type": "text/calendar; charset=utf-8" }).end(empty.join("\r\n"));
    return;
  }
  // The root answers too, so Playwright can tell the server is up.
  res.writeHead(req.url === "/" ? 200 : 404).end();
}).listen(port, "127.0.0.1");
