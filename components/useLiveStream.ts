'use client';
import { useEffect, useRef, useState } from 'react';
import type { FeedItem } from '@/lib/types';

export type StreamStatus = 'connecting' | 'live' | 'demo' | 'reconnecting' | 'off';

const KEEP_MS = 20 * 60 * 1000;
const MAX_ITEMS = 600;

/**
 * Subscribes to /api/stream (server-sent events). Keeps every streamed event
 * for 20 minutes keyed by uuid so the poll can reconcile against it.
 */
export function useLiveStream(onHit: (item: FeedItem) => void) {
  const items = useRef<Map<string, FeedItem>>(new Map());
  const arrivals = useRef<number[]>([]);
  const [status, setStatus] = useState<StreamStatus>('connecting');
  const [version, setVersion] = useState(0);
  const cb = useRef(onHit);
  cb.current = onHit;
  const flush = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const es = new EventSource('/api/stream');
    let mode: StreamStatus = 'live';
    es.addEventListener('status', (e) => {
      const s = JSON.parse((e as MessageEvent).data) as { mode: 'live' | 'demo'; error?: string };
      mode = s.error ? 'off' : s.mode;
      setStatus(mode);
    });
    es.addEventListener('hit', (e) => {
      const item = JSON.parse((e as MessageEvent).data) as FeedItem;
      const map = items.current;
      if (map.has(item.id)) return;
      map.set(item.id, item);
      arrivals.current.push(Date.now());
      if (map.size > MAX_ITEMS || arrivals.current.length > MAX_ITEMS) prune(map, arrivals.current);
      cb.current(item);
      // coalesce redraws: at most 4 per second however fast events arrive
      if (!flush.current) flush.current = setTimeout(() => { flush.current = null; setVersion((v) => v + 1); }, 250);
    });
    es.onopen = () => setStatus(mode);
    es.onerror = () => setStatus('reconnecting');
    const pruner = setInterval(() => { prune(items.current, arrivals.current); setVersion((v) => v + 1); }, 30_000);
    return () => { es.close(); clearInterval(pruner); if (flush.current) clearTimeout(flush.current); };
  }, []);

  const perMinute = arrivals.current.filter((t) => t > Date.now() - 60_000).length;
  return { items: items.current, status, perMinute, version };
}

function prune(map: Map<string, FeedItem>, arrivals: number[]) {
  const cutoff = Date.now() - KEEP_MS;
  for (const [id, it] of map) if (new Date(it.ts).getTime() < cutoff) map.delete(id);
  while (arrivals.length && arrivals[0] < cutoff) arrivals.shift();
  while (map.size > MAX_ITEMS) { const first = map.keys().next().value; if (first === undefined) break; map.delete(first); }
}
