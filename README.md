# Live Traffic Dashboard

Real-time, client-facing view of PostHog traffic: active visitors, page views,
clicks, video plays, button clicks, top cities, a live incoming-traffic feed
with location and device model, and a human-vs-bot split.

## Run

```bash
cp .env.example .env.local   # fill in the PostHog values
npm install
npm run dev                  # http://localhost:3100
```

Without PostHog credentials the app runs on **synthetic demo data** (badge
says so). In production (`next build && next start`, or Vercel) demo data is
disabled: no credentials means a visible "Not connected" state, never fake
numbers in front of a client. Override with `ALLOW_DEMO=1` only for staging.

## PostHog setup

1. PostHog → **Settings → Personal API keys → Create** with scope `query:read`,
   scoped to the project. Copy the `phx_…` key into `POSTHOG_API_KEY`.
2. `POSTHOG_PROJECT_ID` is the number in the PostHog URL:
   `https://us.posthog.com/project/<ID>/…`
3. `POSTHOG_HOST` is `https://us.posthog.com` or `https://eu.posthog.com`.
4. Make sure the **GeoIP** transformation is enabled on the project (it is by
   default) so `$geoip_city_name` / `$geoip_country_code` exist, and that
   IPs are not displayed; the feed shows the device model instead.
5. Autocapture must be on in the web snippet for clicks / button clicks.

## What counts as what

| Metric | HogQL definition |
|---|---|
| Page views | `event = '$pageview'` |
| Clicks | `$autocapture` with `$event_type = 'click'` |
| Button clicks | a click whose target element is `a`, `button` or `input` |
| Video plays | `video_play` (not pause/progress/leave/finish), plus `POSTHOG_VIDEO_EVENTS` |
| Videos finished | `video_finish` |
| Bots | `$raw_user_agent` matches the crawler pattern in `lib/bots.ts`, **or** the IP produced 20+ page views in 24h from at most 2 distinct visitors (repeat hammering; shared carrier NAT with many visitors is not flagged) |
| Active now | distinct `distinct_id` in the last 5 minutes |
| Stream N/min | events relayed from the live stream in the last 60 s |

All "today" figures use the project's timezone (`toStartOfDay(now())`).

## Real-time stream

`/api/stream` relays PostHog's live event stream (the one behind its own
"Live events" tab) as server-sent events. The page merges it with the poll:
stream rows appear instantly with a timezone-derived country, flagged
`provisional`, and are replaced by the processed row (city, bot check) when
the poll catches up about a minute later. Tiles add stream events newer than
`processedUntil` (the newest timestamp PostHog had processed when the totals
were computed, same tick) on top of the server totals, so they tick in real
time without double counting, at any traffic volume. Redraws are coalesced to
four per second so a burst of events does not stall the page.

## Rate limits

The browser polls every 5 s but the server caches: totals + 5-min window (one
query), chart series and feed every 12 s; the city leaderboard every 60 s. That is ~1,020 PostHog queries/hour no matter how many tabs are open,
under the 1,200/hour query limit. The limit counts dashboard queries, not site
visitors: the query rate is the same at any traffic volume.

## Access

Set `DASHBOARD_PASSWORD` and give the client `https://host/?key=<password>`.
The key becomes a cookie; the plain URL then works for 30 days on that browser.

## Look

The "Broadcast" theme from the campaign results sheet: deep green, signal red
ticker, Barlow Condensed numerals, JetBrains Mono labels. Tokens live in
`app/brand.css`; layout in `app/globals.css`.
