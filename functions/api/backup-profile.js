/* POST /api/backup-profile {profileId} — copy stored profile to data/profile-backups/ */
function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
export async function onRequestPost({ request, env }) {
  const token = env.GITHUB_TOKEN;
  if (!token) return json(503, { ok: false, error: 'not configured' });
  let body; try { body = await request.json(); } catch { return json(400, { ok: false, error: 'invalid JSON' }); }
  const id = String(body.profileId || '');
  if (!/^[A-Za-z0-9-]{8,80}$/.test(id)) return json(400, { ok: false, error: 'invalid profileId' });
  const owner = env.GITHUB_OWNER || 'jburt137', repo = env.GITHUB_REPO || 'progression', branch = env.GITHUB_BRANCH || 'main';
  const headers = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'progression-pages' };
  const api = `https://api.github.com/repos/${owner}/${repo}/contents/`;
  const get = await fetch(api + `data/profiles/${id}.json?ref=` + branch, { headers });
  if (!get.ok) return json(404, { ok: false, error: 'no stored profile' });
  const file = await get.json();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const put = await fetch(api + `data/profile-backups/${id}-${stamp}.json`, {
    method: 'PUT', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'Scheduled backup profile ' + id, content: file.content.replace(/\n/g, ''), branch })
  });
  if (!put.ok) return json(502, { ok: false, error: 'backup failed' });
  return json(200, { ok: true });
}
