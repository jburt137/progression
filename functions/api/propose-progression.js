/* Cloudflare Pages Function: POST /api/propose-progression
   Creates a structured GitHub issue for maintainer design/review.
   Nothing is committed directly to main. */
import { bad, cleanList, cleanLongText, cleanText, createProgressionIssue, json, readProposalBody } from './_proposals.js';

export async function onRequestPost({ request, env }) {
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
  return createProgressionIssue(config, record);
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
