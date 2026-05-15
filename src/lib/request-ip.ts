import 'server-only';

// Only trust Vercel's derived client IP header. Generic forwarding headers can
// be sent by clients when the app runs outside Vercel and must not key auth
// rate limits.
const TRUSTED_CLIENT_IP_HEADERS = [
  'x-vercel-forwarded-for',
];

export function getTrustedClientIp(request: Request | undefined): string {
  for (const header of TRUSTED_CLIENT_IP_HEADERS) {
    const value = request?.headers.get(header)?.trim();
    const ip = value?.split(',')[0]?.trim();
    if (ip) return ip;
  }

  return 'unknown';
}
