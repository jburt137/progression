/* Cloudflare Pages Function: POST /api/propose-item
   Creates a GitHub pull request adding the item to the correct catalog
   dimension. Nothing is committed directly to main. */
import { bad, cleanLongText, cleanSlug, cleanText, createItemPullRequest, json, readProposalBody } from './_proposals.js';

export async function onRequestPost({ request, env }) {
  const { config, body, response } = await readProposalBody(request, env);
  if (response) return response;
  let record;
  try {
    const year = body.year == null || body.year === '' ? null : Number(body.year);
    if (year !== null && (!Number.isInteger(year) || year < 1800 || year > 2100)) {
      throw new Error('year must be between 1800 and 2100');
    }
    record = {
      catalogId: cleanSlug(body.catalogId, 'catalog'),
      dimensionId: cleanSlug(body.dimensionId, 'dimension'),
      title: cleanText(body.title, 'title', 160, true),
      year,
      note: cleanLongText(body.note, 'note', 1000),
      source: cleanText(body.source, 'source', 500)
    };
  } catch (e) { return bad(e.message); }
  return createItemPullRequest(config, record);
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
