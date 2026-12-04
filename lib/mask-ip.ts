const showFullIp = process.env.SHOW_FULL_IP === '1';

/** Last octet masked unless SHOW_FULL_IP=1. Applied to everything that leaves the server. */
export function maskIp(ip: string | null): string | null {
  if (!ip || showFullIp) return ip;
  if (ip.includes(':')) return ip.split(':').slice(0, 4).join(':') + ':…';
  return ip.replace(/\.\d+$/, '.xxx');
}
