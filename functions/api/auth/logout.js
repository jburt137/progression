import { assertSameOrigin, currentUser, endSession, json } from '../../_auth.js';

export async function onRequestPost({ env, request }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-origin request blocked' });
  const u = await currentUser(env, request);
  if (u) await endSession(env, u, request);
  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, private',
      'pragma': 'no-cache',
      'x-content-type-options': 'nosniff',
      'set-cookie': 'prog_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
    }
  });
}
