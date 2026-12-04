export const DEFAULT_PASSWORD = 'C@Mp2027!!!';
export const AUTH_COOKIE = 'dash_key';

export function getDashboardPassword(): string {
  return process.env.DASHBOARD_PASSWORD || DEFAULT_PASSWORD;
}
