import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { isBlockedAddress } from "./address-policy";
import type { FeedErrorKey } from "./errors";
import { validateFeedUrl } from "./url";

// The only way the app fetches a feed (spec criteria 12 and 16). Server-side only.
//
// - Every address the host resolves to is checked; one blocked address refuses the whole name.
// - The socket connects to the checked address only (the request's `lookup` returns it), so a
//   second DNS answer cannot move the connection (DNS rebinding).
// - Redirects are followed by hand, at most 3, and each one is checked again from the start.
// - One 10 s timeout covers the whole fetch, and the body is capped at 5 MB.
// - A plain GET with a generic User-Agent; no cookies and no credentials.
// - The result is a stable error key, never a message: the URL may hold a secret token and must
//   not reach an error, a log or the other adult.

export const FEED_USER_AGENT = "FamilyCalendar/1.0 (+calendar subscription)";
export const FEED_TIMEOUT_MS = 10_000;
export const FEED_MAX_BYTES = 5 * 1024 * 1024;
export const FEED_MAX_REDIRECTS = 3;

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export type ResolvedAddress = { address: string; family: 4 | 6 };
export type Resolver = (hostname: string) => Promise<ResolvedAddress[]>;

export type TransportRequest = {
  url: URL;
  /** The checked address the socket must connect to. */
  address: string;
  family: 4 | 6;
  headers: Record<string, string>;
  signal: AbortSignal;
};
export type TransportResponse = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: AsyncIterable<Uint8Array>;
  close?: () => void;
};
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

export type SafeFetchResult = { ok: true; text: string } | { ok: false; error: FeedErrorKey };

export type SafeFetchOptions = {
  resolve?: Resolver;
  transport?: Transport;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** The one origin that skips the address and port checks, for local tests only (test-origin.ts). */
  testOrigin?: string | null;
};

export { testOriginFromEnv } from "./test-origin";

const defaultResolve: Resolver = async (hostname) =>
  (await lookup(hostname, { all: true, verbatim: true })).map((a) => ({
    address: a.address,
    family: a.family === 6 ? 6 : 4,
  }));

const defaultTransport: Transport = (request) =>
  new Promise((resolve, reject) => {
    const client = request.url.protocol === "https:" ? https : http;
    const hostname = bareHost(request.url);
    const req = client.request(
      request.url,
      {
        method: "GET",
        headers: request.headers,
        signal: request.signal,
        agent: false,
        servername: isIP(hostname) ? undefined : hostname,
        // Pin the socket to the address that was checked. Node may ask for one address or for
        // a list (`all`), so answer both forms.
        lookup: ((
          _host: string,
          options: { all?: boolean },
          callback: (error: Error | null, address: unknown, family?: number) => void,
        ) => {
          if (options?.all) callback(null, [{ address: request.address, family: request.family }]);
          else callback(null, request.address, request.family);
        }) as unknown as http.RequestOptions["lookup"],
      },
      (res) => {
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: res, close: () => res.destroy() });
      },
    );
    req.on("error", reject);
    req.end();
  });

function bareHost(url: URL): string {
  return url.hostname.replace(/^\[(.*)\]$/, "$1");
}

/** Rejects when the signal aborts, so a hung lookup or connect cannot outlive the timeout. */
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function checkUrl(raw: string, testOrigin: string | null): { url: URL; isTest: boolean } | null {
  const checked = validateFeedUrl(raw, testOrigin);
  return checked.ok ? { url: checked.url, isTest: checked.url.origin === testOrigin } : null;
}

function header(headers: TransportResponse["headers"], name: string): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

const fail = (error: FeedErrorKey): SafeFetchResult => ({ ok: false, error });

export async function safeFetchText(rawUrl: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const resolve = options.resolve ?? defaultResolve;
  const transport = options.transport ?? defaultTransport;
  const maxBytes = options.maxBytes ?? FEED_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? FEED_MAX_REDIRECTS;
  const testOrigin = options.testOrigin ?? null;
  const signal = AbortSignal.timeout(options.timeoutMs ?? FEED_TIMEOUT_MS);
  const lost = (): SafeFetchResult => fail(signal.aborted ? "timeout" : "unreachable");

  let current = rawUrl;
  for (let hop = 0; ; hop += 1) {
    const target = checkUrl(current, testOrigin);
    if (!target) return fail("invalid_url");
    const { url, isTest } = target;

    const host = bareHost(url);
    let addresses: ResolvedAddress[];
    if (isIP(host)) {
      addresses = [{ address: host, family: isIP(host) === 6 ? 6 : 4 }];
    } else {
      try {
        addresses = await raceAbort(resolve(host), signal);
      } catch {
        return lost();
      }
    }
    if (addresses.length === 0) return fail("unreachable");
    if (!isTest && addresses.some((a) => isBlockedAddress(a.address))) return fail("blocked_address");

    let response: TransportResponse;
    try {
      response = await raceAbort(
        transport({
          url,
          address: addresses[0].address,
          family: addresses[0].family,
          headers: { "User-Agent": FEED_USER_AGENT, Accept: "text/calendar, */*;q=0.1" },
          signal,
        }),
        signal,
      );
    } catch {
      return lost();
    }

    if (REDIRECTS.has(response.status)) {
      response.close?.();
      const location = header(response.headers, "location");
      if (!location || hop >= maxRedirects) return fail("http_error");
      try {
        current = new URL(location, url).href;
      } catch {
        return fail("invalid_url");
      }
      continue;
    }
    if (response.status < 200 || response.status >= 300) {
      response.close?.();
      return fail("http_error");
    }
    const declared = Number(header(response.headers, "content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      response.close?.();
      return fail("too_large");
    }

    const parts: Uint8Array[] = [];
    let size = 0;
    try {
      for await (const chunk of response.body) {
        size += chunk.byteLength;
        if (size > maxBytes) {
          response.close?.();
          return fail("too_large");
        }
        parts.push(chunk);
        if (signal.aborted) return fail("timeout");
      }
    } catch {
      return lost();
    }
    const all = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      all.set(part, offset);
      offset += part.byteLength;
    }
    return { ok: true, text: new TextDecoder("utf-8").decode(all) };
  }
}
