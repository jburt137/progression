/* Cloudflare Pages Function: POST /api/api-add-issue
   API List Add automatically files one GitHub issue per add batch so the
   maintainer can approve adding those items to the shared catalog. The
   items stay local/group-only until approved; nothing here edits catalog
   data. No profile, account, or personal fields are accepted. Signed-in
   only, shared 3-per-day request budget across all request areas
   (see _request-gate.js); signed-out adds stay local in the client and
   file no approval issue. */
import {
  bad, cleanSlug, cleanText, createApiAddIssue, isObject, json, readProposalBody
} from './_proposals.js';
import { gateRequest } from './_request-gate.js';

const SOURCES = new Set([
  'movie', 'tv', 'book', 'comic', 'shortstory', 'videogame', 'boardgame',
  'album', 'scripture', 'play', 'place'
]);
const TARGET_KINDS = new Set(['new-list', 'existing-list', 'catalog']);

/* API titles can legitimately contain angle brackets or control-ish
   characters; strip them instead of rejecting the whole batch. */
function soft(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f<>]/g, ' ') : value;
}

export async function onRequestPost({ request, env }) {
  const gate = await gateRequest(env, request);
  if (gate.response) return gate.response;
  const { config, body, response } = await readProposalBody(request, env);
  if (response) return response;
  let record;
  try {
    const source = cleanText(body.source, 'source', 30, true);
    if (!SOURCES.has(source)) throw new Error('source is invalid');
    const targetKind = cleanText(body.targetKind, 'targetKind', 30, true);
    if (!TARGET_KINDS.has(targetKind)) throw new Error('targetKind is invalid');
    if (!Array.isArray(body.items) || !body.items.length) {
      throw new Error('items are required');
    }
    if (body.items.length > 20) throw new Error('too many items in one batch');
    const items = body.items.map((raw, i) => {
      if (!isObject(raw)) throw new Error('item ' + (i + 1) + ' is invalid');
      const year = raw.year == null || raw.year === '' ? null : Number(raw.year);
      if (year !== null && (!Number.isInteger(year) || year < 1000 || year > 2100)) {
        throw new Error('item year must be between 1000 and 2100');
      }
      return {
        title: cleanText(soft(raw.title), 'item title', 200, true),
        year,
        type: cleanText(soft(raw.type), 'item type', 60),
        artist: cleanText(soft(raw.artist), 'item artist', 160),
        genre: cleanText(soft(raw.genre), 'item genre', 80),
        subtitle: cleanText(soft(raw.subtitle), 'item subtitle', 240),
        apiId: cleanText(soft(raw.apiId), 'item apiId', 200)
      };
    });
    record = {
      source,
      targetKind,
      targetName: cleanText(soft(body.targetName), 'targetName', 120, true),
      catalogId: body.catalogId ? cleanSlug(body.catalogId, 'catalog') : '',
      query: cleanText(soft(body.query), 'query', 160),
      items
    };
  } catch (e) { return bad(e.message); }
  const slot = await gate.reserve('api-add', record.targetName);
  if (slot.response) return slot.response;
  const result = await createApiAddIssue(config, record);
  /* A duplicate batch files nothing new, and a failed filing files
     nothing at all: neither spends the shared budget. */
  if (result.status >= 400 || result.status === 200) { await slot.release(); return result; }
  let filedUrl = '';
  try { filedUrl = (await result.clone().json()).url || ''; } catch { /* bookkeeping only */ }
  await slot.complete(filedUrl);
  return result;
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
