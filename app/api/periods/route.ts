import { NextResponse } from 'next/server';
import { buildPeriodsPayload, isConfigured } from '@/lib/posthog';
import { buildDemoPayload } from '@/lib/demo';
import type { PeriodsPayload, PeriodTotals } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const demoAllowed = process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO === '1';

const empty = (): PeriodTotals => ({ views: 0, visitors: 0, clicks: 0, videos: 0, finished: 0, botViews: 0 });

export async function GET() {
  let periods: PeriodsPayload;
  if (isConfigured()) {
    periods = await buildPeriodsPayload();
  } else if (demoAllowed) {
    const demo = buildDemoPayload();
    periods = {
      allTime: demo.periods!.allTime,
      yesterday: demo.periods!.yesterday,
      todayAt: {
        views: demo.totals.views,
        visitors: demo.totals.visitors,
        clicks: demo.totals.clicks,
        videos: demo.totals.videos,
        finished: demo.totals.finished,
        botViews: demo.totals.botViews,
      },
    };
  } else {
    periods = { allTime: empty(), yesterday: empty(), todayAt: empty() };
  }
  return NextResponse.json({ periods }, { headers: { 'Cache-Control': 'no-store' } });
}
