/* Lightweight session heartbeat endpoint (called via navigator.sendBeacon on tab hide/leave)
   so session length (duration_seconds) and last_seen_at stay accurate even without explicit sign-out. */
import { assertSameOrigin, currentUser, json, touchSession } from '../../_auth.js';

export async function onRequestPost({ env, request }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-origin request blocked' });
  const u = await currentUser(env, request);
  if (!u) return json(200, { ok: false, signedIn: false });
  const res = await touchSession(env, u, request);
  return json(200, { ok: true, durationSeconds: res ? res.durationSeconds : 0 });
}
