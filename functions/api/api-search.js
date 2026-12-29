/* Cloudflare Pages Function: GET /api/api-search?source=&q=
   "API List Add": search public APIs for specific things to add to a
   custom list. Sources (all free, no key):
   - tv:     TVmaze shows (CC BY-SA 4.0, credited in the client)
   - album:  MusicBrainz release-groups (core data CC0; ~1 req/s, UA),
     falling back to Apple Music/iTunes Search when MusicBrainz is
     throttled (its search regularly sheds load with 503) or finds
     nothing. Loose multi-term search, not exact-phrase title only:
     "ravel debussy bolero" must find "Ravel: Bolero / Debussy: La Mer".
   - book:   Open Library works
   - boardgame: The Board Game Database (free, no key), falling back
     to Wikidata (CC0) search restricted to items with a BoardGameGeek
     ID if the primary fails or finds nothing. BoardGameGeek's own API
     needs a registered-app token since 2025, so it is not used.
   Every score category has a source: movie / comic / shortstory /
   videogame / scripture / play search Wikidata (CC0) restricted to
   that class of thing, and place searches OpenStreetMap Nominatim
   (ODbL, credited in the client).
   Not an open proxy: only source/q accepted, only the fixed
   searches below, results normalized to {id,title,year,subtitle,type}.
   Cached a day. */
const USER_AGENT = 'Progression/0.1.8 ( https://progressionapp.pages.dev/ )';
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
export function albumMusicBrainzQuery(q) {
  /* Lucene-safe loose terms across title and artist. Exact-phrase
     releasegroup:"ravel debussy bolero" finds nothing (no album title
     is that phrase); loose terms score "Ravel: Bolero / Debussy: La
     Mer" at the top. */
  const terms = String(q || '').replace(/[+\-!(){}[\]^"~*?:\\\/&|]/g, ' ')
    .split(/\s+/).filter(Boolean).slice(0, 12);
  if (!terms.length) return 'releasegroup:""';
  const joined = terms.join(' ');
  return '(releasegroup:(' + joined + ') OR artist:(' + joined + '))';
}
const albumKey = (title, artist) => (String(title || '') + '|' + String(artist || ''))
  .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim();
export function normalizeAlbums(data) {
  const groups = data && Array.isArray(data['release-groups']) ? data['release-groups'] : [];
  const rank = t => t === 'Album' ? 0 : t === 'EP' ? 1 : t === 'Single' ? 3 : 2;
  const seen = new Set(); const out = [];
  /* Relevance (MusicBrainz score) first: sorting by type/date alone
     buried the actual match under older same-type albums. Dedupe
     title+artist so 20 slots are not one Bolero album repeated. */
  for (const g of groups.filter(g => g && g.id && g.title)
    .sort((a, b) => (b.score || 0) - (a.score || 0) ||
      rank(a['primary-type']) - rank(b['primary-type']) ||
      String(a['first-release-date'] || '9999').localeCompare(String(b['first-release-date'] || '9999')))) {
    const artist = (g['artist-credit'] || []).map(a => a && a.name).filter(Boolean).join(', ');
    const key = albumKey(g.title, artist);
    if (seen.has(key)) continue;
    seen.add(key);
    const genre = ((g.genres || g.tags || []).map(t => t && t.name).filter(Boolean)[0]) || '';
    out.push({ id: 'mb-' + g.id, title: g.title, year: yearOf(g['first-release-date']),
      subtitle: [artist, genre || g['primary-type']].filter(Boolean).join(' · '),
      artist, genre, type: 'album' });
    if (out.length >= 20) break;
  }
  return out;
}
export function normalizeAppleAlbums(data) {
  const rows = data && Array.isArray(data.results) ? data.results : [];
  const seen = new Set(); const out = [];
  for (const r of rows) {
    if (!r || !r.collectionId || !r.collectionName) continue;
    const key = albumKey(r.collectionName, r.artistName);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: 'apple-' + r.collectionId, title: r.collectionName,
      year: yearOf(r.releaseDate), artist: r.artistName || '',
      subtitle: [r.artistName, r.primaryGenreName].filter(Boolean).join(' · '),
      genre: r.primaryGenreName || '', type: 'album' });
    if (out.length >= 20) break;
  }
  return out;
}
export function normalizeBooks(data) {
  const docs = data && Array.isArray(data.docs) ? data.docs : [];
  return docs.slice(0, 20).filter(d => d && d.key && d.title).map(d => ({
    id: 'ol-' + String(d.key).replace(/[^A-Za-z0-9]+/g, '-'),
    title: d.title, year: yearOf(d.first_publish_year),
    subtitle: (d.author_name || []).slice(0, 2).join(', '), type: 'book' }));
}
export function normalizeBoardGames(data) {
  const rows = data && Array.isArray(data.data) ? data.data : [];
  return rows.slice(0, 20).filter(g => g && g.name && (g.slug || g.id)).map(g => {
    const pl = g.players || {};
    const players = pl.min && pl.max
      ? (pl.min === pl.max ? pl.min + ' players' : pl.min + '\u2013' + pl.max + ' players') : '';
    return { id: 'bgdb-' + (g.slug || g.id), title: g.name,
      year: yearOf(g.yearPublished),
      subtitle: [g.kind === 'expansion' ? 'Expansion' : '', players].filter(Boolean).join(' \u00b7 '),
      type: 'board game' };
  });
}
export function normalizeWikidata(data, q, type, subtitle) {
  const rows = data && data.results && Array.isArray(data.results.bindings)
    ? data.results.bindings : [];
  const seen = new Set(); const out = [];
  for (const b of rows) {
    const uri = b && b.item && b.item.value || '';
    const qid = uri.split('/').pop();
    const title = b && b.itemLabel && b.itemLabel.value;
    if (!qid || !title || seen.has(qid)) continue;
    seen.add(qid);
    out.push({ id: 'wikidata-' + qid, title, year: yearOf(b.year && b.year.value),
      subtitle: subtitle || type, type });
  }
  const needle = String(q || '').trim().toLowerCase();
  const rank = t => { const x = t.toLowerCase();
    return x === needle ? 0 : x.startsWith(needle) ? 1 : x.includes(needle) ? 2 : 3; };
  return out.sort((a, b) => rank(a.title) - rank(b.title)).slice(0, 20);
}
export function normalizeWikidataBoardGames(data, q) {
  return normalizeWikidata(data, q, 'board game', 'Board game');
}
export function normalizePlaces(data) {
  return (Array.isArray(data) ? data : []).slice(0, 20)
    .filter(r => r && r.osm_id && (r.name || r.display_name)).map(r => {
      const parts = String(r.display_name || r.name).split(',').map(x => x.trim()).filter(Boolean);
      return { id: 'osm-' + (r.osm_type || 'place') + '-' + r.osm_id,
        title: r.name || parts[0], year: null,
        subtitle: parts.slice(1).join(', ') || r.type || 'Place', type: 'place' };
    });
}
function wikidataClassUrl(q, classes) {
  const safe = q.replace(/["\\]/g, ' ');
  const values = classes.map(c => 'wd:' + c).join(' ');
  const sparql = 'SELECT ?item ?itemLabel ?year WHERE { SERVICE wikibase:mwapi { '
    + 'bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Search"; '
    + 'mwapi:srsearch "' + safe + '"; mwapi:srlimit "40". '
    + '?item wikibase:apiOutputItem mwapi:title. } '
    + 'VALUES ?cls { ' + values + ' } ?item wdt:P31/wdt:P279* ?cls. '
    + 'OPTIONAL { ?item wdt:P577|wdt:P571 ?date. BIND(YEAR(?date) AS ?year) } '
    + 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } LIMIT 40';
  return 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql);
}
function wikidataSource(classes, type, subtitle) {
  return q => ({ url: wikidataClassUrl(q, classes),
    norm: (data, query) => normalizeWikidata(data, query, type, subtitle),
    credit: 'Wikidata', accept: 'application/sparql-results+json' });
}
function wikidataBoardGameUrl(q) {
  const safe = q.replace(/["\\]/g, ' ');
  const sparql = 'SELECT ?item ?itemLabel ?year WHERE { SERVICE wikibase:mwapi { '
    + 'bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Search"; '
    + 'mwapi:srsearch "' + safe + ' haswbstatement:P2339"; mwapi:srlimit "20". '
    + '?item wikibase:apiOutputItem mwapi:title. } '
    + 'OPTIONAL { ?item wdt:P577|wdt:P571 ?date. BIND(YEAR(?date) AS ?year) } '
    + 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } LIMIT 20';
  return 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql);
}
const SOURCES = {
  tv: q => ({ url: 'https://api.tvmaze.com/search/shows?q=' + encodeURIComponent(q), norm: normalizeTv, credit: 'TVmaze' }),
  album: q => ({ slow: true, attempts: [
    { url: 'https://musicbrainz.org/ws/2/release-group/?query=' +
        encodeURIComponent(albumMusicBrainzQuery(q)) + '&fmt=json&limit=25',
      norm: normalizeAlbums, credit: 'MusicBrainz' },
    { url: 'https://itunes.apple.com/search?term=' + encodeURIComponent(q) +
        '&media=music&entity=album&limit=25&country=US',
      norm: normalizeAppleAlbums, credit: 'Apple Music' } ] }),
  book: q => ({ url: 'https://openlibrary.org/search.json?title=' + encodeURIComponent(q) +
      '&limit=20&fields=key,title,author_name,first_publish_year',
    norm: normalizeBooks, credit: 'Open Library' }),
  movie: wikidataSource(['Q11424'], 'movie', 'Movie'),
  comic: wikidataSource(['Q1004'], 'comic', 'Comic book / graphic novel'),
  shortstory: wikidataSource(['Q49084'], 'short story', 'Short story'),
  videogame: wikidataSource(['Q7889'], 'video game', 'Video game'),
  scripture: wikidataSource(['Q179461', 'Q29154430'], 'scripture', 'Scripture'),
  play: wikidataSource(['Q25379'], 'play', 'Play'),
  place: q => ({ url: 'https://nominatim.openstreetmap.org/search?q=' +
      encodeURIComponent(q) + '&format=jsonv2&limit=20',
    norm: normalizePlaces, credit: 'OpenStreetMap' }),
  boardgame: q => ({ attempts: [
    { url: 'https://api.theboardgamedb.com/v1/search?q=' + encodeURIComponent(q) + '&limit=20',
      norm: normalizeBoardGames, credit: 'The Board Game Database' },
    { url: wikidataBoardGameUrl(q), norm: normalizeWikidataBoardGames,
      credit: 'Wikidata', accept: 'application/sparql-results+json' } ] })
};
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const source = clean(url.searchParams.get('source') || '', 20);
  const q = clean(url.searchParams.get('q') || '', 120);
  if (!SOURCES[source] || q.length < 2) return json(400, { error: 'source (movie|tv|book|comic|shortstory|videogame|boardgame|album|scripture|play|place) and q (2+ chars) required' });
  const spec = SOURCES[source](q);
  const attempts = spec.attempts || [spec];
  const run = async () => {
    let lastError = null;
    for (const attempt of attempts) {
      try {
        if (spec.slow) { const wait = Math.max(0, lastAt + 1100 - Date.now());
          if (wait) await new Promise(r => setTimeout(r, wait)); }
        lastAt = Date.now();
        const headers = { 'user-agent': USER_AGENT, accept: attempt.accept || spec.accept || 'application/json' };
        let res = await fetch(attempt.url, { headers });
        if ((res.status === 503 || res.status === 429) && spec.slow) {
          await new Promise(r => setTimeout(r, 1200)); lastAt = Date.now();
          res = await fetch(attempt.url, { headers });
        }
        if (!res.ok) throw new Error('upstream ' + res.status);
        const results = attempt.norm(await res.json(), q);
        if (results.length || attempt === attempts[attempts.length - 1])
          return { results, credit: attempt.credit };
      } catch (e) { lastError = e; }
    }
    throw lastError || new Error('upstream');
  };
  try {
    const { results, credit } = await (chain = chain.then(run, run));
    return json(200, { source, credit, results }, true);
  } catch (e) { return json(502, { error: 'Search failed upstream; try again.' }); }
}
