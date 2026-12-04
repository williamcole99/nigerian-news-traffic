'use client';
import { flag, timeAgo } from '@/lib/format';
import { countryName } from '@/lib/timezone-country';
import type { FeedItem } from '@/lib/types';

const KIND_LABEL: Record<FeedItem['kind'], string> = { view: 'VIEW', click: 'CLICK', button: 'BUTTON', video: 'VIDEO', other: 'EVENT' };

function page(e: FeedItem): string {
  return e.path ?? '/';
}

function describe(e: FeedItem): React.ReactNode {
  switch (e.kind) {
    case 'view': return <>viewed <b>{page(e)}</b></>;
    case 'button': return <>pressed <b>{e.label ?? 'button'}</b> on {page(e)}</>;
    case 'click': return <>clicked {e.label ? <b>{e.label}</b> : 'element'} on {page(e)}</>;
    case 'video': return <><b>{e.label ?? 'played the video'}</b> on {page(e)}</>;
    default: return <><b>{e.event}</b> on {page(e)}</>;
  }
}

export function LiveFeed({ items, newIds, now }: { items: FeedItem[]; newIds: Set<string>; now: number }) {
  if (!items.length) return <div className="empty">Waiting for the first visitor…</div>;
  return (
    <>
      <div className="feed-hd"><span>when</span><span>type</span><span>location</span><span>activity</span><span>device</span><span>browser</span></div>
      <div className="feed">
        {items.map((e) => {
          const place = e.city ?? countryName(e.country);
          return (
            <div key={e.id} className={`feed-row${newIds.has(e.id) ? ' new' : ''}${e.bot ? ' bot' : ''}${e.provisional ? ' prov' : ''}`}>
              <span className="ago num">{timeAgo(e.ts, now)}</span>
              <span className={`kind ${e.bot ? 'botk' : e.kind}`}>{e.bot ? 'BOT' : KIND_LABEL[e.kind]}</span>
              <span className={`loc${e.provisional ? ' prov' : ''}`} title={e.provisional ? 'Live: city resolving' : undefined}>
                <span className="flag">{flag(e.country)}</span>
                <span className="city">{place ?? 'Locating…'}</span>
                {e.city && e.country && <span className="cc">{e.country}</span>}
              </span>
              <span className="what">{describe(e)}</span>
              <span className="ip">{e.model ?? e.device ?? '—'}{e.model && e.device && e.device !== 'Mobile' ? ` · ${e.device}` : ''}</span>
              <span className="dev">{e.browser ?? (e.bot ? 'crawler' : '—')}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
