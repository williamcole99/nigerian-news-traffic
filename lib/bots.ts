/**
 * Bot detection. PostHog's web SDK already drops the most obvious crawlers
 * client-side, so what reaches the events table is the quieter stuff: headless
 * browsers, HTTP libraries, uptime monitors, link previewers. One regex, used
 * identically in HogQL (server) and TypeScript (demo data), so the two modes
 * can never disagree about what a bot is.
 */
export const BOT_UA_PATTERN =
  '(bot|crawl|spider|slurp|headless|python-requests|python/|curl/|wget|httpclient|' +
  'facebookexternalhit|lighthouse|pingdom|phantomjs|selenium|puppeteer|playwright|' +
  'scrapy|go-http-client|java/|okhttp|dataprovider|uptime|monitor|preview|' +
  'semrush|ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|ccbot)';

/** User-agent rule as a HogQL boolean. */
export const BOT_UA_HOGQL = `match(coalesce(toString(properties.$raw_user_agent), ''), '(?i)${BOT_UA_PATTERN}')`;

/**
 * Repeat-hammer rule: one IP producing 20+ page views in 24h from at most two
 * distinct visitors. Carrier-grade NAT (common on Nigerian mobile networks)
 * also concentrates views on one IP, but with many distinct visitors behind
 * it, so the distinct-visitor cap keeps real shared IPs out of the bot bucket.
 */
export const BOT_IP_HOGQL = `properties.$ip IN (
  SELECT properties.$ip FROM events
  WHERE event = '$pageview' AND timestamp > now() - INTERVAL 24 HOUR AND properties.$ip IS NOT NULL
  GROUP BY properties.$ip
  HAVING count() >= 20 AND count(DISTINCT distinct_id) <= 2
)`;

/** HogQL boolean expression — true when the event looks machine-generated. */
export const BOT_HOGQL = `(${BOT_UA_HOGQL} OR ${BOT_IP_HOGQL})`;

const BOT_RE = new RegExp(BOT_UA_PATTERN, 'i');

export function isBotUserAgent(ua: string | null | undefined): boolean {
  return !!ua && BOT_RE.test(ua);
}
