/* Cloudflare Pages Function: GET /api/api-search?source=&q=
   "API List Add": search public APIs for specific things to add to a
   custom list. Sources (all free, no key):
   - tv:     TVmaze shows (CC BY-SA 4.0, credited in the client)
   - album:  MusicBrainz release-groups (core data CC0; ~1 req/s, UA)
   - book:   Open Library works
   Not an open proxy: only source/q accepted, only the three fixed
   searches below, results normalized to {id,title,year,subtitle,type}.
   Cached a day. */
const USER_AGENT = 'Progression/0.1.4 ( https://progressionapp.pages.dev/ )';
let chain = Promise.resolve(); let lastAt = 0;
function json(status, body, cache) {
  return new Response(JSON.stringify(body), { status, headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': cache ? 'public, max-age=86400' : 'no-store' } });
}
function clean(v, max) {
  if (typeof v !== 'string') return '';
  const t = v.trim().replace(/\s+/g, ' ');
  return t.length <= max && !/[\u0000-\u001f\u007f<>]/.test(t) ? t : '';
}
function yearOf(s) { const y = Number(String(s || '').slice(0, 4)); return y >= 1000 && y <= 2100 ? y : null; }
export function normalizeTv(data) {
  return (Array.isArray(data) ? data : []).slice(0, 20).map(r => r && r.show).filter(s => s && s.id && s.name)
    .map(s => ({ id: 'tvmaze-' + s.id, title: s.name, year: yearOf(s.premiered),
      subtitle: [s.network && s.network.name || s.webChannel && s.webChannel.name, s.status].filter(Boolean).join(' · '),
      type: 'tv' }));
}
export function normalizeAlbums(data) {
  const groups = data && Array.isArray(data['release-groups']) ? data['release-groups'] : [];
  const rank = t => t === 'Album' ? 0 : t === 'EP' ? 1 : t === 'Single' ? 3 : 2;
  return groups.filter(g => g && g.id && g.title)
    .sort((a, b) => rank(a['primary-type']) - rank(b['primary-type']) ||
      String(a['first-release-date'] || '9999').localeCompare(String(b['first-release-date'] || '9999')))
    .slice(0, 20).map(g => ({
    id: 'mb-' + g.id, title: g.title, year: yearOf(g['first-release-date']),
    subtitle: [(g['artist-credit'] || []).map(a => a && a.name).filter(Boolean).join(', '),
      g['primary-type']].filter(Boolean).join(' · '),
    artist: (g['artist-credit'] || []).map(a => a && a.name).filter(Boolean).join(', '),
    type: 'album' }));
}
export function normalizeBooks(data) {
  const docs = data && Array.isArray(data.docs) ? data.docs : [];
  return docs.slice(0, 20).filter(d => d && d.key && d.title).map(d => ({
    id: 'ol-' + String(d.key).replace(/[^A-Za-z0-9]+/g, '-'),
    title: d.title, year: yearOf(d.first_publish_year),
    subtitle: (d.author_name || []).slice(0, 2).join(', '), type: 'book' }));
}
const SOURCES = {
  tv: q => ({ url: 'https://api.tvmaze.com/search/shows?q=' + encodeURIComponent(q), norm: normalizeTv, credit: 'TVmaze' }),
  album: q => ({ url: 'https://musicbrainz.org/ws/2/release-group/?query=' +
      encodeURIComponent('releasegroup:"' + q.replace(/"/g, '') + '"') + '&fmt=json&limit=20',
    norm: normalizeAlbums, credit: 'MusicBrainz', slow: true }),
  book: q => ({ url: 'https://openlibrary.org/search.json?title=' + encodeURIComponent(q) +
      '&limit=20&fields=key,title,author_name,first_publish_year',
    norm: normalizeBooks, credit: 'Open Library' })
};
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const source = clean(url.searchParams.get('source') || '', 20);
  const q = clean(url.searchParams.get('q') || '', 120);
  if (!SOURCES[source] || q.length < 2) return json(400, { error: 'source (tv|album|book) and q (2+ chars) required' });
  const spec = SOURCES[source](q);
  const run = async () => {
    if (spec.slow) { const wait = Math.max(0, lastAt + 1100 - Date.now());
      if (wait) await new Promise(r => setTimeout(r, wait)); }
    lastAt = Date.now();
    let res = await fetch(spec.url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' } });
    if ((res.status === 503 || res.status === 429) && spec.slow) {
      await new Promise(r => setTimeout(r, 1200)); lastAt = Date.now();
      res = await fetch(spec.url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' } });
    }
    if (!res.ok) throw new Error('upstream ' + res.status);
    return spec.norm(await res.json());
  };
  try {
    const results = await (chain = chain.then(run, run));
    return json(200, { source, credit: spec.credit, results }, true);
  } catch (e) { return json(502, { error: 'Search failed upstream; try again.' }); }
}
