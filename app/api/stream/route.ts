import { subscribeLive } from '@/lib/live-stream';
import { isConfigured } from '@/lib/posthog';
import { drainDemoEvents } from '@/lib/demo';
import { maskIp } from '@/lib/mask-ip';
import type { FeedItem } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Vercel ends a function at maxDuration; we close just before so the browser's
// EventSource reconnects cleanly instead of erroring.
export const maxDuration = 300;

const demoAllowed = process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO === '1';

export async function GET(req: Request) {
  const enc = new TextEncoder();
  let cleanup: () => void = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (s: string) => { try { controller.enqueue(enc.encode(s)); } catch { /* closed */ } };
      const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const hit = (item: FeedItem) => send('hit', { ...item, ip: maskIp(item.ip) });

      write('retry: 1500\n\n');
      const heartbeat = setInterval(() => write(': ping\n\n'), 15_000);
      let unsubscribe: () => void = () => {};
      let demoTimer: ReturnType<typeof setInterval> | null = null;

      if (isConfigured()) {
        send('status', { mode: 'live' });
        unsubscribe = subscribeLive(hit);
      } else if (demoAllowed) {
        send('status', { mode: 'demo' });
        demoTimer = setInterval(() => { for (const e of drainDemoEvents()) hit(e); }, 1000);
      } else {
        send('status', { mode: 'live', error: 'NOT_CONFIGURED' });
      }

      const closeTimer = setTimeout(() => { cleanup(); try { controller.close(); } catch { /* already closed */ } }, (maxDuration - 10) * 1000);
      cleanup = () => {
        clearInterval(heartbeat);
        clearTimeout(closeTimer);
        if (demoTimer) clearInterval(demoTimer);
        unsubscribe();
      };
    },
    cancel() { cleanup(); },
  });

  req.signal.addEventListener('abort', () => cleanup());

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
