/**
 * Demo traffic generator. Runs only while POSTHOG_API_KEY / POSTHOG_PROJECT_ID
 * are missing. Every number on the page is derived from the same synthetic
 * event stream, so the tiles, chart, feed and leaderboards always agree.
 */
import { isBotUserAgent } from './bots';
import { fillMinutes } from './posthog';
import type { ButtonRow, CityRow, FeedItem, LivePayload, SeriesPoint } from './types';

interface City { city: string; cc: string; w: number; ipPrefixes: string[] }

const CITIES: City[] = [
  { city: 'Lagos', cc: 'NG', w: 30, ipPrefixes: ['105.112', '197.210', '102.89', '41.58'] },
  { city: 'Abuja', cc: 'NG', w: 12, ipPrefixes: ['105.113', '197.211', '102.91'] },
  { city: 'Port Harcourt', cc: 'NG', w: 7, ipPrefixes: ['105.114', '197.253'] },
  { city: 'Ibadan', cc: 'NG', w: 6, ipPrefixes: ['102.88', '129.205'] },
  { city: 'Kano', cc: 'NG', w: 4, ipPrefixes: ['105.116', '154.118'] },
  { city: 'Benin City', cc: 'NG', w: 3, ipPrefixes: ['197.210', '102.90'] },
  { city: 'Accra', cc: 'GH', w: 6, ipPrefixes: ['154.160', '41.66', '197.251'] },
  { city: 'Nairobi', cc: 'KE', w: 5, ipPrefixes: ['197.248', '41.90', '105.163'] },
  { city: 'Johannesburg', cc: 'ZA', w: 5, ipPrefixes: ['41.13', '105.186', '197.184'] },
  { city: 'London', cc: 'GB', w: 8, ipPrefixes: ['86.13', '81.152', '2.25', '90.255'] },
  { city: 'Manchester', cc: 'GB', w: 3, ipPrefixes: ['86.10', '92.233'] },
  { city: 'Kampala', cc: 'UG', w: 2, ipPrefixes: ['41.210', '197.239'] },
  { city: 'Dubai', cc: 'AE', w: 2, ipPrefixes: ['94.200', '217.165'] },
  { city: 'New York', cc: 'US', w: 3, ipPrefixes: ['73.246', '172.58', '24.90'] },
  { city: 'Toronto', cc: 'CA', w: 2, ipPrefixes: ['99.246', '174.112'] },
];

const BOT_HOMES: City[] = [
  { city: 'Ashburn', cc: 'US', w: 4, ipPrefixes: ['3.80', '18.204', '54.172'] },
  { city: 'Frankfurt am Main', cc: 'DE', w: 3, ipPrefixes: ['3.64', '18.156'] },
  { city: 'Dublin', cc: 'IE', w: 2, ipPrefixes: ['52.16', '34.240'] },
  { city: 'Singapore', cc: 'SG', w: 2, ipPrefixes: ['13.228', '47.128'] },
  { city: 'Council Bluffs', cc: 'US', w: 2, ipPrefixes: ['35.188', '34.66'] },
];

const PATHS = ['/', '/', '/', '/offer', '/register', '/promo/welcome', '/video', '/sports', '/casino', '/how-it-works'];
const BUTTONS = ['Claim Bonus', 'Join Now', 'Register', 'Play Now', 'Watch Video', 'Deposit', 'Get Started', 'Login', 'See Offers'];
const DEVICES: Array<[string, string, string, number]> = [
  ['Mobile', 'Chrome', 'Android', 48], ['Mobile', 'Opera Mini', 'Android', 10], ['Mobile', 'Mobile Safari', 'iOS', 14],
  ['Desktop', 'Chrome', 'Windows', 16], ['Desktop', 'Chrome', 'Mac OS X', 5], ['Desktop', 'Firefox', 'Windows', 3],
  ['Desktop', 'Microsoft Edge', 'Windows', 3], ['Tablet', 'Chrome', 'Android', 1],
];
const MODELS: Record<string, string[]> = {
  Mobile: ['TECNO KM4', 'TECNO KN4', 'TECNO BG6m', 'Infinix X6840', 'Infinix X6525', 'Infinix X689C', 'SM-A155F', 'SM-S731B', 'itel A667L', 'Redmi 13C', 'iPhone'],
  Tablet: ['SM-X115', 'iPad'],
  Desktop: [],
};
const BOT_UAS = [
  'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
  'python-requests/2.31.0',
  'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/124.0 Safari/537.36',
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  'curl/8.4.0',
  'Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)',
  'Pingdom.com_bot_version_1.4_(http://www.pingdom.com/)',
];

function pick<T extends { w: number }>(arr: T[]): T {
  const total = arr.reduce((a, b) => a + b.w, 0);
  let r = Math.random() * total;
  for (const item of arr) { r -= item.w; if (r <= 0) return item; }
  return arr[arr.length - 1];
}
function one<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function pickDevice(): [string, string, string] {
  const total = DEVICES.reduce((a, d) => a + d[3], 0);
  let r = Math.random() * total;
  for (const d of DEVICES) { r -= d[3]; if (r <= 0) return [d[0], d[1], d[2]]; }
  return ['Mobile', 'Chrome', 'Android'];
}
function ip(prefixes: string[]): string {
  return `${one(prefixes)}.${Math.floor(Math.random() * 255)}.${1 + Math.floor(Math.random() * 253)}`;
}
function uid(): string {
  return 'demo-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

interface DemoEvent extends FeedItem { visitor: string }

// ---- module state ----
const events: DemoEvent[] = [];
const pending: DemoEvent[] = []; // for the demo stream
let lastTick = 0;
let baseViews = 0, baseClicks = 0, baseVideos = 0, baseFinished = 0, baseButtons = 0, baseVisitors = 0, baseBotViews = 0, baseBotVisitors = 0;

/** Average events-per-second, shaped by the hour so the chart has a curve. */
function rateAt(t: number): number {
  const h = new Date(t).getUTCHours() + 1; // roughly WAT
  const diurnal = 0.55 + 0.45 * Math.sin(((h - 9) / 24) * Math.PI * 2);
  return 0.32 * diurnal + 0.04;
}

function emitVisit(at: number) {
  const isBot = Math.random() < 0.11;
  const home = isBot ? pick(BOT_HOMES) : pick(CITIES);
  const visitor = uid();
  const [device, browser, os] = isBot ? ['Desktop', null as string | null, 'Linux'] : pickDevice();
  const addr = ip(home.ipPrefixes);
  const path = one(PATHS);
  const models = MODELS[device] ?? [];
  const model = isBot || !models.length ? null : one(models);
  const base = {
    visitor, ip: addr, city: home.city, country: home.cc, host: 'www.demo-lander.com', path, device, model, browser, os,
    bot: isBot ? isBotUserAgent(one(BOT_UAS)) || true : false,
  };
  const push = (e: DemoEvent) => { events.push(e); if (lastTick) { pending.push(e); if (pending.length > 500) pending.shift(); } };
  push({ ...base, id: uid(), ts: new Date(at).toISOString(), kind: 'view', event: '$pageview', label: null });
  if (isBot) return;
  if (Math.random() < 0.42) {
    const button = Math.random() < 0.72;
    push({
      ...base, id: uid(), ts: new Date(at + 1500 + Math.random() * 20000).toISOString(),
      kind: button ? 'button' : 'click', event: '$autocapture', label: button ? one(BUTTONS) : null,
    });
  }
  if (Math.random() < 0.16 || path === '/video') {
    push({ ...base, id: uid(), ts: new Date(at + 3000 + Math.random() * 15000).toISOString(), kind: 'video', event: 'video_play', label: 'played the video', bot: false });
    if (Math.random() < 0.16) push({ ...base, id: uid(), ts: new Date(at + 20000 + Math.random() * 25000).toISOString(), kind: 'video', event: 'video_finish', label: 'finished the video', bot: false });
  }
}

function seed() {
  const now = Date.now();
  const start = now - 60 * 60 * 1000;
  for (let t = start; t < now; t += 1000) if (Math.random() < rateAt(t)) emitVisit(t);
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const earlierSecs = Math.max(0, (start - midnight.getTime()) / 1000);
  const visits = Math.round(earlierSecs * 0.21);
  baseViews = visits; baseVisitors = Math.round(visits * 0.9);
  baseClicks = Math.round(visits * 0.37); baseButtons = Math.round(baseClicks * 0.72);
  baseVideos = Math.round(visits * 0.19); baseFinished = Math.round(baseVideos * 0.16);
  baseBotViews = Math.round(visits * 0.11); baseBotVisitors = Math.round(baseBotViews * 0.6);
  lastTick = now;
}

function advance() {
  if (!lastTick) seed();
  const now = Date.now();
  for (let t = lastTick; t < now; t += 1000) if (Math.random() < rateAt(t)) emitVisit(t);
  lastTick = now;
  // keep two hours in memory; roll older events into the base counters
  const cutoff = now - 2 * 60 * 60 * 1000;
  while (events.length && new Date(events[0].ts).getTime() < cutoff) {
    const e = events.shift()!;
    if (e.kind === 'view') { baseViews++; if (e.bot) baseBotViews++; else baseVisitors++; }
    if (e.kind === 'click' || e.kind === 'button') { baseClicks++; if (e.kind === 'button') baseButtons++; }
    if (e.kind === 'video') { if (e.event === 'video_finish') baseFinished++; else baseVideos++; }
  }
  events.sort((a, b) => a.ts.localeCompare(b.ts));
}

export function buildDemoPayload(): LivePayload {
  advance();
  const now = Date.now();
  const since5m = now - 5 * 60 * 1000;
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const today = events.filter((e) => new Date(e.ts).getTime() >= midnight.getTime() && new Date(e.ts).getTime() <= now);
  const recent = today.filter((e) => new Date(e.ts).getTime() >= since5m);

  const views = today.filter((e) => e.kind === 'view');
  const clicks = today.filter((e) => e.kind === 'click' || e.kind === 'button');
  const visitors = new Set(views.filter((e) => !e.bot).map((e) => e.visitor)).size;
  const botVisitors = new Set(views.filter((e) => e.bot).map((e) => e.visitor)).size;

  const minute = new Map<number, SeriesPoint>();
  for (const e of today) {
    const t = new Date(e.ts).getTime();
    if (t < now - 60 * 60 * 1000) continue;
    const key = Math.floor(t / 60000);
    const p = minute.get(key) ?? { t: new Date(key * 60000).toISOString(), views: 0, videos: 0 };
    if (e.kind === 'view') p.views++;
    if (e.event === 'video_play') p.videos++;
    minute.set(key, p);
  }

  const cityCount = new Map<string, CityRow>();
  for (const e of views) {
    if (e.bot || !e.city) continue;
    const k = `${e.city}|${e.country}`;
    const row = cityCount.get(k) ?? { city: e.city, country: e.country, count: 0 };
    row.count++; cityCount.set(k, row);
  }
  const buttonCount = new Map<string, ButtonRow>();
  for (const e of today) {
    if (e.kind !== 'button' || !e.label) continue;
    const row = buttonCount.get(e.label) ?? { label: e.label, count: 0 };
    row.count++; buttonCount.set(e.label, row);
  }

  const sorted = [...today].sort((a, b) => b.ts.localeCompare(a.ts));
  const feed = sorted.slice(0, 80).map(({ visitor: _v, ...rest }) => rest);
  const processedUntil = sorted[0]?.ts ?? null;

  const total = {
    views: baseViews + views.length,
    clicks: baseClicks + clicks.length,
    videos: baseVideos + today.filter((e) => e.event === 'video_play').length,
    finished: baseFinished + today.filter((e) => e.event === 'video_finish').length,
    buttons: baseButtons + today.filter((e) => e.kind === 'button').length,
    visitors: baseVisitors + visitors,
    botViews: baseBotViews + views.filter((e) => e.bot).length,
    botVisitors: baseBotVisitors + botVisitors,
  };
  const scale = (x: number, k: number) => Math.round(x * k);
  const yesterday = {
    views: scale(total.views, 0.82), visitors: scale(total.visitors, 0.8), clicks: scale(total.clicks, 0.76),
    videos: scale(total.videos, 0.88), finished: scale(total.finished, 0.7), botViews: scale(total.botViews, 0.9),
  };
  const allTime = {
    views: scale(total.views, 14), visitors: scale(total.visitors, 11), clicks: scale(total.clicks, 13),
    videos: scale(total.videos, 12), finished: scale(total.finished, 10), botViews: scale(total.botViews, 15),
  };

  return {
    mode: 'demo',
    generatedAt: new Date(now).toISOString(),
    source: 'synthetic traffic — add POSTHOG_API_KEY to go live',
    totals: total,
    periods: { allTime, yesterday },
    window: {
      views: recent.filter((e) => e.kind === 'view').length,
      clicks: recent.filter((e) => e.kind === 'click' || e.kind === 'button').length,
      videos: recent.filter((e) => e.event === 'video_play').length,
      finished: recent.filter((e) => e.event === 'video_finish').length,
      active: new Set(recent.filter((e) => !e.bot).map((e) => e.visitor)).size,
    },
    series: fillMinutes([...minute.values()]),
    cities: [...cityCount.values()].sort((a, b) => b.count - a.count).slice(0, 12),
    buttons: [...buttonCount.values()].sort((a, b) => b.count - a.count).slice(0, 10),
    feed,
    processedUntil,
  };
}

/** Demo stream: events whose time has come since the last drain. */
export function drainDemoEvents(): FeedItem[] {
  advance();
  const now = Date.now();
  const due: FeedItem[] = [];
  for (let i = pending.length - 1; i >= 0; i--) {
    if (new Date(pending[i].ts).getTime() <= now) {
      const { visitor: _v, ...rest } = pending.splice(i, 1)[0];
      due.push({ ...rest, city: null, ip: null, provisional: true });
    }
  }
  return due.sort((a, b) => a.ts.localeCompare(b.ts));
}
