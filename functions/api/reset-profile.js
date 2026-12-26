/* POST /api/reset-profile {profileId}
   Backs up the stored profile to data/profile-backups/, then deletes
   data/profiles/<id>.json. Clean slate on server, backup kept.
   Protected by same-origin CSRF check and D1 account-ownership verification
   when the profileId is linked to a signed-in account. */
import { assertSameOrigin, currentUser, json, userFileId } from '../_auth.js';

export async function onRequestPost({ request, env }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-origin request blocked' });
  const token = env && env.GITHUB_TOKEN;
  if (!token) return json(503, { ok: false, error: 'profile storage is not configured' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'invalid JSON' }); }
  const id = String((body && body.profileId) || '');
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return json(400, { ok: false, error: 'invalid profileId' });

  if (env.DB) {
    try {
      const ownerRow = await env.DB.prepare('SELECT account_id FROM accounts WHERE profile_id = ?').bind(id).first();
      if (ownerRow) {
        const u = await currentUser(env, request);
        const me = u ? await userFileId(u.sub) : null;
        if (!me || me !== ownerRow.account_id) {
          return json(403, { ok: false, error: 'Sign in as the owner of this profile to reset it.' });
        }
      }
    } catch { /* Graceful fallback before accounts table exists. */ }
  }

  const owner = env.GITHUB_OWNER || 'jburt137';
  const repo = env.GITHUB_REPO || 'progression';
  const branch = env.GITHUB_BRANCH || 'main';
  const headers = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'progression-pages' };
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/`;
  const path = `data/profiles/${id}.json`;
  const get = await fetch(api + path + '?ref=' + branch, { headers });
  if (get.status === 404) return json(200, { ok: true, backedUp: false, note: 'no stored profile' });
  if (!get.ok) return json(502, { ok: false, error: 'could not read stored profile' });
  const file = await get.json();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `data/profile-backups/${id}-${stamp}.json`;
  const put = await fetch(api + backupPath, {
    method: 'PUT', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'Backup profile ' + id + ' before reset', content: file.content.replace(/\n/g, ''), branch })
  });
  if (!put.ok) return json(502, { ok: false, error: 'backup failed; profile not deleted' });
  const del = await fetch(api + path, {
    method: 'DELETE', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'Reset profile ' + id + ' (backup kept)', sha: file.sha, branch })
  });
  if (!del.ok) return json(502, { ok: false, error: 'backup saved but delete failed' });
  return json(200, { ok: true, backedUp: true, backupPath });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
