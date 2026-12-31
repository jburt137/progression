/* Global security headers middleware for Cloudflare Pages Functions.
   Prevents caching of private API responses, blocks MIME sniffing & clickjacking,
   and keeps invite hashes/query params out of cross-origin Referer headers. */
export async function onRequest(context) {
  const response = await context.next();
  const headers = new Headers(response.headers);
  const url = new URL(context.request.url);

  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  /* Games under /free-play/ are framed same-origin by the app overlay,
     so they get SAMEORIGIN; everything else stays DENY. */
  headers.set('x-frame-options',
    url.pathname.startsWith('/free-play/') ? 'SAMEORIGIN' : 'DENY');
  headers.set('permissions-policy', 'geolocation=(), camera=(), microphone=()');

  if (url.pathname.startsWith('/api/')) {
    headers.set('cache-control', 'no-store, private');
    headers.set('pragma', 'no-cache');
    headers.set('vary', 'Cookie');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
