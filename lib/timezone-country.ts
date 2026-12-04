/** The live stream carries no GeoIP, only the browser timezone. Good enough
 *  for an instant country flag; the poll fills in the real city a minute later. */
const TZ_COUNTRY: Record<string, string> = {
  'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Nairobi': 'KE', 'Africa/Johannesburg': 'ZA',
  'Africa/Cairo': 'EG', 'Africa/Kampala': 'UG', 'Africa/Dar_es_Salaam': 'TZ', 'Africa/Addis_Ababa': 'ET',
  'Africa/Abidjan': 'CI', 'Africa/Dakar': 'SN', 'Africa/Casablanca': 'MA', 'Africa/Algiers': 'DZ',
  'Africa/Tunis': 'TN', 'Africa/Kinshasa': 'CD', 'Africa/Luanda': 'AO', 'Africa/Douala': 'CM',
  'Africa/Harare': 'ZW', 'Africa/Lusaka': 'ZM', 'Africa/Maputo': 'MZ', 'Africa/Kigali': 'RW',
  'Africa/Porto-Novo': 'BJ', 'Africa/Lome': 'TG', 'Africa/Niamey': 'NE', 'Africa/Ouagadougou': 'BF',
  'Africa/Bamako': 'ML', 'Africa/Conakry': 'GN', 'Africa/Freetown': 'SL', 'Africa/Monrovia': 'LR',
  'Africa/Libreville': 'GA', 'Africa/Brazzaville': 'CG', 'Africa/Khartoum': 'SD', 'Africa/Tripoli': 'LY',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Lisbon': 'PT',
  'Europe/Brussels': 'BE', 'Europe/Zurich': 'CH', 'Europe/Vienna': 'AT', 'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Warsaw': 'PL', 'Europe/Istanbul': 'TR',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
  'America/Phoenix': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Sao_Paulo': 'BR',
  'America/Mexico_City': 'MX', 'Asia/Dubai': 'AE', 'Asia/Riyadh': 'SA', 'Asia/Qatar': 'QA',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Karachi': 'PK', 'Asia/Dhaka': 'BD',
  'Asia/Singapore': 'SG', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Jakarta': 'ID', 'Asia/Manila': 'PH',
  'Asia/Shanghai': 'CN', 'Asia/Hong_Kong': 'HK', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Pacific/Auckland': 'NZ',
};

export function countryFromTimezone(tz: unknown): string | null {
  return typeof tz === 'string' ? TZ_COUNTRY[tz] ?? null : null;
}

export const COUNTRY_NAMES: Record<string, string> = {
  NG: 'Nigeria', GH: 'Ghana', KE: 'Kenya', ZA: 'South Africa', EG: 'Egypt', UG: 'Uganda', TZ: 'Tanzania',
  ET: 'Ethiopia', CI: "Côte d'Ivoire", SN: 'Senegal', MA: 'Morocco', DZ: 'Algeria', TN: 'Tunisia',
  CD: 'DR Congo', AO: 'Angola', CM: 'Cameroon', ZW: 'Zimbabwe', ZM: 'Zambia', MZ: 'Mozambique', RW: 'Rwanda',
  BJ: 'Benin', TG: 'Togo', NE: 'Niger', BF: 'Burkina Faso', ML: 'Mali', GN: 'Guinea', SL: 'Sierra Leone',
  LR: 'Liberia', GA: 'Gabon', CG: 'Congo', SD: 'Sudan', LY: 'Libya',
  GB: 'United Kingdom', IE: 'Ireland', FR: 'France', DE: 'Germany', ES: 'Spain', IT: 'Italy', NL: 'Netherlands',
  PT: 'Portugal', BE: 'Belgium', CH: 'Switzerland', AT: 'Austria', SE: 'Sweden', NO: 'Norway', DK: 'Denmark',
  PL: 'Poland', TR: 'Türkiye', US: 'United States', CA: 'Canada', BR: 'Brazil', MX: 'Mexico', AE: 'UAE',
  SA: 'Saudi Arabia', QA: 'Qatar', IN: 'India', PK: 'Pakistan', BD: 'Bangladesh', SG: 'Singapore',
  MY: 'Malaysia', ID: 'Indonesia', PH: 'Philippines', CN: 'China', HK: 'Hong Kong', JP: 'Japan', KR: 'South Korea',
  AU: 'Australia', NZ: 'New Zealand',
};

export function countryName(cc: string | null | undefined): string | null {
  return cc ? COUNTRY_NAMES[cc] ?? cc : null;
}
