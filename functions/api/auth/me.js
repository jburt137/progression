import { currentUser, json, readAccountAuthMeta, touchSession, userFileId } from '../../_auth.js';

export async function onRequestGet({ env, request }) {
  const u = await currentUser(env, request);
  if (!u) return json(200, { ok: true, signedIn: false });
  const accountId = await userFileId(u.sub);
  await touchSession(env, u, request);
  const authMeta = await readAccountAuthMeta(env, accountId);
  return json(200, {
    ok: true,
    signedIn: true,
    accountId,
    provider: u.provider || (String(u.sub).startsWith('facebook:') ? 'facebook' : 'google'),
    name: u.name || '',
    email: u.email || '',
    picture: u.picture || '',
    authMeta
  });
}
