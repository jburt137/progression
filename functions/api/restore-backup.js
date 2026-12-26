/* POST /api/restore-backup {profileId}
   Restores the newest server backup for that profile ID back to
   data/profiles/<id>.json. Backup file is kept.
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
          return json(403, { ok: false, error: 'Sign in as the owner of this profile to restore a backup.' });
        }
      }
    } catch { /* Graceful fallback before accounts table exists. */ }
  }

  const owner = env.GITHUB_OWNER || 'jburt137';
  const repo = env.GITHUB_REPO || 'progression';
  const branch = env.GITHUB_BRANCH || 'main';
  const headers = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'progression-pages' };
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/`;
  const list = await fetch(api + 'data/profile-backups?ref=' + branch, { headers });
  if (!list.ok) return json(404, { ok: false, error: 'no cloud backup found' });
  const files = (await list.json()).filter(f => f.name.startsWith(id + '-')).sort((a, b) => a.name.localeCompare(b.name));
  if (!files.length) return json(404, { ok: false, error: 'no cloud backup for this profile' });
  const latest = files[files.length - 1];
  const get = await fetch(api + latest.path + '?ref=' + branch, { headers });
  if (!get.ok) return json(502, { ok: false, error: 'could not read backup' });
  const backup = await get.json();
  const path = `data/profiles/${id}.json`;
  const existing = await fetch(api + path + '?ref=' + branch, { headers });
  const payload = { message: 'Restore profile ' + id + ' from cloud backup', content: backup.content.replace(/\n/g, ''), branch };
  if (existing.ok) payload.sha = (await existing.json()).sha;
  const put = await fetch(api + path, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  if (!put.ok) return json(502, { ok: false, error: 'restore failed' });
  return json(200, { ok: true, restoredFrom: latest.name });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
