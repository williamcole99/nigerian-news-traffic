/**
 * One shared upstream connection to PostHog's live event stream (the feed
 * behind its "Live events" tab), fanned out to every browser on /api/stream.
 *
 * Events arrive here within a second or two of happening, before PostHog has
 * processed them, so they carry no IP or GeoIP. The browser shows them at once
 * with a timezone-derived country and lets the HogQL poll fill in the city and
 * IP once the event lands in the analytics store (about a minute later).
 */
import { isBotUserAgent } from './bots';
import { countryFromTimezone } from './timezone-country';
import type { FeedItem, FeedKind } from './types';

const HOST = (process.env.POSTHOG_HOST || 'https://us.posthog.com').replace(/\/$/, '');
const KEY = process.env.POSTHOG_API_KEY || '';
const PROJECT = process.env.POSTHOG_PROJECT_ID || '';

function liveHost(): string {
  const h = new URL(HOST).host;
  if (h === 'app.posthog.com' || h === 'us.posthog.com' || h === 'us.i.posthog.com') return 'https://live.us.posthog.com';
  if (h === 'eu.posthog.com' || h === 'eu.i.posthog.com') return 'https://live.eu.posthog.com';
  return `https://live.${h}`;
}

// ---- stream token (a 7-day JWT the project endpoint hands out) ----
let tokenCache: { token: string; at: number } | null = null;
async function liveToken(force = false): Promise<string> {
  if (!force && tokenCache && Date.now() - tokenCache.at < 6 * 60 * 60 * 1000) return tokenCache.token;
  const res = await fetch(`${HOST}/api/projects/${PROJECT}/`, {
    headers: { Authorization: `Bearer ${KEY}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`project lookup ${res.status}`);
  const json = (await res.json()) as { live_events_token?: string };
  if (!json.live_events_token) throw new Error('project has no live_events_token');
  tokenCache = { token: json.live_events_token, at: Date.now() };
  return tokenCache.token;
}

// ---- normalisation ----
interface RawLiveEvent {
  uuid: string;
  timestamp: string;
  distinct_id: string;
  event: string;
  properties?: Record<string, unknown>;
}
interface RawElement { tag_name?: string; text?: string }

const extraVideo = (process.env.POSTHOG_VIDEO_EVENTS || '').split(',').map((s) => s.trim()).filter(Boolean);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function normalizeLiveEvent(raw: RawLiveEvent): FeedItem | null {
  const p = raw.properties ?? {};
  const event = raw.event;
  let kind: FeedKind;
  let label: string | null = null;

  if (event === '$pageview') {
    kind = 'view';
  } else if (event === '$autocapture') {
    if (p.$event_type !== 'click') return null;
    const chain = str(p.$elements_chain);
    const els = Array.isArray(p.$elements) ? (p.$elements as RawElement[]) : [];
    const firstTag = chain ? (chain.match(/^([a-z0-9]+)[.:]/i)?.[1] ?? '') : String(els[0]?.tag_name ?? '');
    kind = /^(a|button|input)$/i.test(firstTag) ? 'button' : 'click';
    label = chain
      ? chain.match(/text="([^"]*)"/)?.[1] ?? null
      : els.find((e) => typeof e.text === 'string' && e.text.trim())?.text?.trim() ?? null;
    if (label) label = label.slice(0, 80);
  } else if (event === 'video_play' || extraVideo.includes(event)) {
    kind = 'video';
    label = 'played the video';
  } else if (event === 'video_finish') {
    kind = 'video';
    label = 'finished the video';
  } else {
    return null;
  }

  return {
    id: raw.uuid,
    ts: raw.timestamp,
    kind,
    event,
    ip: null,
    city: null,
    country: countryFromTimezone(p.$timezone),
    host: str(p.$host),
    path: str(p.$pathname),
    device: str(p.$device_type),
    model: str(p.$device_model),
    browser: str(p.$browser),
    os: str(p.$os),
    label,
    bot: isBotUserAgent(str(p.$raw_user_agent)),
    provisional: true,
  };
}

// ---- shared upstream with fan-out ----
// PostHog occasionally emits the same uuid twice; remember the last 2,000.
const recent = new Set<string>();
function seenRecently(id: string): boolean {
  if (recent.has(id)) return true;
  recent.add(id);
  if (recent.size > 2000) { const first = recent.values().next().value; if (first !== undefined) recent.delete(first); }
  return false;
}

type Listener = (item: FeedItem) => void;
const listeners = new Set<Listener>();
let running = false;
let abort: AbortController | null = null;
let idleStop: ReturnType<typeof setTimeout> | null = null;

export function subscribeLive(fn: Listener): () => void {
  listeners.add(fn);
  if (idleStop) { clearTimeout(idleStop); idleStop = null; }
  void ensureUpstream();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      // nobody watching: drop the upstream after a grace period
      idleStop = setTimeout(() => { abort?.abort(); }, 30_000);
    }
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function ensureUpstream(): Promise<void> {
  if (running) return;
  running = true;
  let backoff = 1000;
  let forceToken = false;
  try {
    while (listeners.size > 0) {
      abort = new AbortController();
      try {
        const token = await liveToken(forceToken);
        forceToken = false;
        const res = await fetch(`${liveHost()}/events`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: abort.signal,
          cache: 'no-store',
        });
        if (res.status === 401 || res.status === 403) { forceToken = true; throw new Error(`live stream auth ${res.status}`); }
        if (!res.ok || !res.body) throw new Error(`live stream ${res.status}`);
        backoff = 1000;
        await readSse(res.body, (data) => {
          const item = normalizeLiveEvent(data as RawLiveEvent);
          if (item && !seenRecently(item.id)) for (const l of listeners) l(item);
        });
      } catch (e) {
        if (abort.signal.aborted) break;
        console.error('[live-stream]', (e as Error).message);
        await sleep(backoff);
        backoff = Math.min(backoff * 2, 30_000);
      }
    }
  } finally {
    running = false;
    abort = null;
  }
}

async function readSse(body: ReadableStream<Uint8Array>, onData: (raw: unknown) => void): Promise<void> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf('\n\n')) >= 0) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      for (const line of chunk.split('\n')) {
        if (!line.startsWith('data:')) continue;
        try { onData(JSON.parse(line.slice(5).trim())); } catch { /* keep-alive or partial */ }
      }
    }
  }
}
