import { currentUser, json, userFileId } from '../../_auth.js';

export async function onRequestGet({ env, request }) {
  const u = await currentUser(env, request);
  if (!u) return json(200, { ok: true, signedIn: false });
  const accountId = await userFileId(u.sub);
  return json(200, {
    ok: true,
    signedIn: true,
    accountId,
    name: u.name || '',
    email: u.email || '',
    picture: u.picture || ''
  });
}
