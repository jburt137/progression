/* POST /api/restore-backup {profileId}
   Restores the newest server backup for that profile ID back to
   data/profiles/<id>.json. Backup file is kept. */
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
  const list = await fetch(api + 'data/profile-backups?ref=' + branch, { headers });
  if (!list.ok) return json(404, { ok: false, error: 'no cloud backup found' });
  const all=(await list.json()).filter(f=>f.name.endsWith('.json')).sort((a,b)=>a.name.localeCompare(b.name));
  let files=all.filter(f=>f.name.startsWith(id+'-'));
  let restoreId=id;
  if(!files.length&&all.length){files=all;restoreId=all[all.length-1].name.slice(0,36);}
  const latest = files[files.length - 1];
  const get = await fetch(api + latest.path + '?ref=' + branch, { headers });
  if (!get.ok) return json(502, { ok: false, error: 'could not read backup' });
  const backup = await get.json();
  const path = `data/profiles/${restoreId}.json`;
  const existing = await fetch(api + path + '?ref=' + branch, { headers });
  const payload = { message: 'Restore profile ' + id + ' from cloud backup', content: backup.content.replace(/\n/g, ''), branch };
  if (existing.ok) payload.sha = (await existing.json()).sha;
  const put = await fetch(api + path, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  if (!put.ok) return json(502, { ok: false, error: 'restore failed' });
  return json(200, { ok: true, restoredFrom: latest.name, profileId: restoreId });
}
