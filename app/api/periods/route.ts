import { NextResponse } from 'next/server';
import { buildPeriodsPayload, isConfigured } from '@/lib/posthog';
import { buildDemoPayload } from '@/lib/demo';
import type { PeriodTotals } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const demoAllowed = process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO === '1';

const EMPTY: PeriodTotals = { views: 0, visitors: 0, clicks: 0, videos: 0, finished: 0, botViews: 0 };

export async function GET() {
  const periods = isConfigured()
    ? await buildPeriodsPayload()
    : demoAllowed
      ? buildDemoPayload().periods!
      : { allTime: EMPTY, yesterday: EMPTY };
  return NextResponse.json({ periods }, { headers: { 'Cache-Control': 'no-store' } });
}
