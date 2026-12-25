/* POST /api/reset-profile {profileId}
   Backs up the stored profile to data/profile-backups/, then deletes
   data/profiles/<id>.json. Clean slate on server, backup kept. */
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
export async function onRequestPost({ request, env }) {
  const token = env.GITHUB_TOKEN;
  if (!token) return json(503, { ok: false, error: 'profile storage is not configured' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'invalid JSON' }); }
  const id = String(body.profileId || '');
  if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) return json(400, { ok: false, error: 'invalid profileId' });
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
