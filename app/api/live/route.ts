import { NextResponse } from 'next/server';
import { buildLivePayload, isConfigured } from '@/lib/posthog';
import { buildDemoPayload } from '@/lib/demo';
import { maskIp } from '@/lib/mask-ip';
import type { LivePayload } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Demo data is for local development only. A client-facing deploy with no
// PostHog credentials shows "Not connected" rather than synthetic traffic.
const demoAllowed = process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO === '1';

export async function GET() {
  let payload: LivePayload;
  if (isConfigured()) {
    payload = await buildLivePayload();
  } else if (demoAllowed) {
    payload = buildDemoPayload();
  } else {
    payload = {
      mode: 'live', generatedAt: new Date().toISOString(), source: 'PostHog not configured',
      totals: { views: 0, clicks: 0, videos: 0, finished: 0, buttons: 0, visitors: 0, botViews: 0, botVisitors: 0 },
      periods: {
        allTime: { views: 0, visitors: 0, clicks: 0, videos: 0, finished: 0, botViews: 0 },
        yesterday: { views: 0, visitors: 0, clicks: 0, videos: 0, finished: 0, botViews: 0 },
      },
      window: { views: 0, clicks: 0, videos: 0, finished: 0, active: 0 }, series: [], cities: [], buttons: [], feed: [], processedUntil: null,
      error: 'NOT_CONFIGURED: set POSTHOG_API_KEY, POSTHOG_PROJECT_ID and POSTHOG_HOST',
    };
  }
  payload.feed = payload.feed.map((e) => ({ ...e, ip: maskIp(e.ip) }));
  return NextResponse.json(payload, { headers: { 'Cache-Control': 'no-store' } });
}
