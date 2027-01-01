/* Cloudflare Pages Function: POST /api/propose-progression
   Creates a structured GitHub issue for maintainer design/review.
   Nothing is committed directly to main. Signed-in only, shared
   3-per-day request budget across all request areas
   (see _request-gate.js). */
import { bad, cleanList, cleanLongText, cleanText, createProgressionIssue, json, readProposalBody } from './_proposals.js';
import { gateRequest } from './_request-gate.js';

export async function onRequestPost({ request, env }) {
  const gate = await gateRequest(env, request);
  if (gate.response) return gate.response;
  const { config, body, response } = await readProposalBody(request, env);
  if (response) return response;
  let record;
  try {
    record = {
      title: cleanText(body.title || body.name, 'progression title', 120, true),
      category: cleanText(body.category, 'category/domain suggestion', 120),
      description: cleanLongText(body.description, 'description', 2000, true),
      dimensions: cleanList(body.dimensions, 'dimensions', 30, 80),
      starterItems: cleanList(body.starterItems, 'starter items', 100, 160),
      why: cleanLongText(body.why, 'why it fits', 2000)
    };
    if (!record.dimensions.length) throw new Error('at least one dimension is required');
  } catch (e) { return bad(e.message); }
  const slot = await gate.reserve('propose-progression', record.title);
  if (slot.response) return slot.response;
  const result = await createProgressionIssue(config, record);
  if (result.status >= 400) { await slot.release(); return result; }
  let filedUrl = '';
  try { filedUrl = (await result.clone().json()).url || ''; } catch { /* bookkeeping only */ }
  await slot.complete(filedUrl);
  return result;
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
