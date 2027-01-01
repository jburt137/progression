/* Shared Cloudflare Edge Cache wrapper for read-only metadata proxy endpoints
   (TVmaze, MusicBrainz). Caches successful 200 JSON responses at the Cloudflare
   edge via caches.default using the normalized request URL as cache key.
   Transparently no-ops in local Node tests where global caches is undefined. */
export async function withEdgeCache(context, handler) {
  const edgeCache = (typeof caches !== 'undefined' && caches && caches.default) ? caches.default : null;
  if (!edgeCache || !context || !context.request || context.request.method !== 'GET') {
    return handler(context);
  }
  const cacheKey = new Request(context.request.url, { method: 'GET' });
  try {
    const cached = await edgeCache.match(cacheKey);
    if (cached) return cached;
  } catch { /* fall through on cache error */ }

  const res = await handler(context);
  if (res && res.status === 200 && res.headers && (res.headers.get('cache-control') || '').includes('public')) {
    const putOp = edgeCache.put(cacheKey, res.clone()).catch(() => {});
    if (typeof context.waitUntil === 'function') context.waitUntil(putOp);
    else await putOp;
  }
  return res;
}
