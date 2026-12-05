# Deploying the Live Traffic dashboard to Vercel

Plain Next.js 15 app (App Router). No database, no cron, no extra services.
It only talks to PostHog from the server side, two ways:

- `/api/live` — HogQL queries for totals, chart, cities, buttons, feed (polled every 5 s, server-cached).
- `/api/stream` — a server-sent-events relay of PostHog's live event stream, so
  views/clicks/video plays appear on the page within a second of happening.
  This route is a long-lived streaming function (`maxDuration = 300`); the
  browser reconnects automatically when Vercel ends it. Works on Hobby and Pro
  (Fluid compute is on by default for new projects; if it isn't, enable it in
  Project → Settings → Functions, otherwise the stream only lasts 10–60 s per
  connection and reconnects more often, which still works but is choppier).

## 1. Get the code into a Git repo

Unzip, then from inside the folder:

```bash
git init
git add .
git commit -m "Live traffic dashboard"
```

Push it to GitHub/GitLab/Bitbucket (private repo). `.gitignore` already excludes
`node_modules`, `.next` and every `.env*` file, so no secrets go into the repo.

## 2. Create the Vercel project

Vercel → **Add New → Project** → import the repo. Framework preset is detected
as Next.js; leave build command (`next build`) and output as default.
Node 20 or newer.

## 3. Environment variables (Project → Settings → Environment Variables)

Add these for **Production** (and Preview if you want preview deploys to show data):

| Name | Value | Required |
|---|---|---|
| `POSTHOG_API_KEY` | the `phx_…` personal API key (ask Fraser, do not commit it) | yes |
| `POSTHOG_PROJECT_ID` | `786643` | yes |
| `POSTHOG_HOST` | `https://us.posthog.com` | yes |
| `POSTHOG_HOST_FILTER` | optional host to restrict stats to (e.g. `www.nigeriannews.org`); leave empty to count the whole project | no |
| `DASHBOARD_PASSWORD` | any password; the client opens `https://<domain>/?key=<password>` once, after that the plain URL works for 30 days on that browser | recommended |
| `POSTHOG_VIDEO_EVENTS` | leave empty (video plays = `video_play`) | optional |
| `ALLOW_DEMO` | leave unset. In production, missing PostHog vars show "Not connected", never fake data | optional |

Redeploy after adding variables (Vercel does not apply new env vars to an
existing deployment).

## 4. Domain

Project → Settings → Domains → add the subdomain (e.g. `live.<clientdomain>`)
and point its CNAME at `cname.vercel-dns.com`, or use the `*.vercel.app` URL.

## 5. Check it

- Open `https://<domain>/?key=<DASHBOARD_PASSWORD>` → header badge says **Live · PostHog** and names project 786643, and the green **stream N/min** indicator is lit.
- `https://<domain>/api/live` (same browser, cookie set) returns JSON with `"mode":"live"` and no `"error"`.
- If the badge says **Not connected**: an env var is missing or the key is wrong. Vercel → Deployments → Functions → `/api/live` logs show the PostHog response.

## Notes for the dev

- PostHog rate limit is 1,200 queries/hour per key. The server caches (12 s fast tier,
  60 s aggregates, 10 min all-time/yesterday totals) so one deployment stays near
  ~970/hour regardless of how many people have the page open. Do not lower the TTLs
  in `lib/posthog.ts`.
- All numbers are HogQL queries in `lib/posthog.ts`.
- "Today" is midnight UTC (the PostHog project timezone).
- `middleware.ts` is the password gate. Remove `DASHBOARD_PASSWORD` to make the page public.
- The stream relay keeps one upstream connection to `live.us.posthog.com` per
  function instance and fans it out to every open browser. The stream token is
  fetched with the API key and refreshed automatically (it lasts 7 days).
- Stream events are raw and carry no GeoIP; rows show the country (from the
  visitor's timezone) and device model instantly and get their city from the next
  poll once PostHog has processed the event (about a minute).
