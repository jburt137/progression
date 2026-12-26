/* Server-side groups in private repo: groups/<id>.json
   Auth required. Actions: create, leave, request, approve, sync-members */
import { currentUser, json, userFileId } from '../_auth.js';
async function gh(env, path, opts = {}) {
  return fetch('https://api.github.com/repos/' + env.PRIVATE_DATA_REPO + '/contents/' + path,
    { ...opts, headers: { authorization: 'Bearer ' + env.PRIVATE_DATA_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'Progression groups', ...(opts.headers || {}) } });
}
function decode(f) { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\n/g, '')), c => c.charCodeAt(0)))); }
function encode(o) { return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))); }
async function readGroup(env, id) {
  const r = await gh(env, 'groups/' + id + '.json');
  if (!r.ok) return null;
  const f = await r.json();
  return { data: decode(f), sha: f.sha };
}
async function writeGroup(env, g, sha) {
  const r = await gh(env, 'groups/' + g.id + '.json', { method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'Group ' + g.id, content: encode(g), ...(sha ? { sha } : {}) }) });
  return r.ok;
}

async function dbGroups(env,me){
 const rows=(await env.DB.prepare("SELECT g.* FROM groups g LEFT JOIN group_members m ON m.group_id=g.id AND m.user_id=? LEFT JOIN join_requests r ON r.group_id=g.id AND r.user_id=? WHERE g.visibility='public' OR m.user_id IS NOT NULL OR g.owner_user_id=? OR r.user_id IS NOT NULL").bind(me,me,me).all()).results||[];
 const out=[];
 for(const g of rows){const mem=(await env.DB.prepare("SELECT profile_id,label FROM group_members WHERE group_id=?").bind(g.id).all()).results||[];
  const req=(await env.DB.prepare("SELECT user_id AS sub,profile_id AS profileId,name FROM join_requests WHERE group_id=?").bind(g.id).all()).results||[];
  out.push({id:g.id,name:g.name,visibility:g.visibility||'private',owner:g.owner_user_id,members:mem.map(m=>m.profile_id),memberLabels:Object.fromEntries(mem.map(m=>[m.profile_id,m.label||''])),requests:req});}
 return out;}
async function dbPost(env,me,body){
 if(body.action==='create'){const id='g'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  await env.DB.prepare("INSERT INTO groups(id,name,visibility,owner_user_id,owner_profile_id) VALUES(?,?,?,?,?)").bind(id,String(body.name||'Group').slice(0,80),body.visibility==='public'?'public':'private',me,body.profileId||'').run();
  if(body.profileId)await env.DB.prepare("INSERT OR IGNORE INTO group_members(group_id,profile_id,user_id) VALUES(?,?,?)").bind(id,body.profileId,me).run();
  return {ok:true,group:{id,name:body.name,visibility:body.visibility==='public'?'public':'private',members:body.profileId?[body.profileId]:[]}};}
 const id=String(body.groupId||'');
 if(body.action==='leave'){await env.DB.prepare("DELETE FROM group_members WHERE group_id=? AND (user_id=? OR profile_id=?)").bind(id,me,body.profileId||'').run();return{ok:true};}
 if(body.action==='request'){await env.DB.prepare("INSERT OR IGNORE INTO join_requests(group_id,user_id,profile_id,name) VALUES(?,?,?,?)").bind(id,me,body.profileId||'',String(body.name||'').slice(0,80)).run();return{ok:true};}
 if(body.action==='approve'){const g=await env.DB.prepare("SELECT owner_user_id FROM groups WHERE id=?").bind(id).first();if(!g||g.owner_user_id!==me)return{ok:false,error:'owner only'};
  const r=await env.DB.prepare("SELECT * FROM join_requests WHERE group_id=? AND user_id=?").bind(id,body.sub).first();if(!r)return{ok:false,error:'no request'};
  await env.DB.prepare("INSERT OR IGNORE INTO group_members(group_id,profile_id,user_id,label) VALUES(?,?,?,?)").bind(id,r.profile_id,r.user_id,r.name||'').run();
  await env.DB.prepare("DELETE FROM join_requests WHERE group_id=? AND user_id=?").bind(id,body.sub).run();
  const groups=await dbGroups(env,me);return{ok:true,group:groups.find(x=>x.id===id)};}
 if(body.action==='sync-members'){const g=await env.DB.prepare("SELECT owner_user_id FROM groups WHERE id=?").bind(id).first();
  const mem=await env.DB.prepare("SELECT 1 AS x FROM group_members WHERE group_id=? AND user_id=?").bind(id,me).first();
  if(!g||(g.owner_user_id!==me&&!mem))return{ok:false,error:'members only'};
  await env.DB.prepare("UPDATE groups SET name=?,visibility=? WHERE id=?").bind(String(body.name||'Group').slice(0,80),body.visibility==='public'?'public':'private',id).run();
  for(const m of body.members||[])await env.DB.prepare("INSERT OR IGNORE INTO group_members(group_id,profile_id,label) VALUES(?,?,?)").bind(id,m,(body.memberLabels||{})[m]||'').run();
  return{ok:true};}
 return{ok:false,error:'unknown action'};}

export async function onRequestGet({ env, request }) {
  const u = await currentUser(env, request); if (!u) return json(401, { ok: false, error: 'not signed in' });
  if (!env.DB&&!env.PRIVATE_DATA_TOKEN) return json(503, { ok: false, error: 'not configured' });
  const me = await userFileId(u.sub);
  if(env.DB)return json(200,{ok:true,groups:await dbGroups(env,me),me});
  const list = await gh(env, 'groups');
  if (!list.ok) return json(200, { ok: true, groups: [] });
  const files = (await list.json()).filter(f => f.name.endsWith('.json'));
  const groups = [];
  for (const f of files.slice(0, 100)) {
    const g = await readGroup(env, f.name.replace('.json', ''));
    if (g && (g.data.visibility === 'public' || (g.data.memberSubs || []).includes(me) || g.data.owner === me || (g.data.requests || []).some(r => r.sub === me)))
      groups.push(g.data);
  }
  return json(200, { ok: true, groups, me });
}
export async function onRequestPost({ env, request }) {
  const u = await currentUser(env, request); if (!u) return json(401, { ok: false, error: 'not signed in' });
  if (!env.DB&&!env.PRIVATE_DATA_TOKEN) return json(503, { ok: false, error: 'not configured' });
  const me = await userFileId(u.sub);
  const body = await request.json().catch(() => null);
  if (!body || !body.action) return json(400, { ok: false, error: 'invalid' });
  if(env.DB){const r=await dbPost(env,me,body);return json(r.ok?200:403,r);}
  if (body.action === 'create') {
    const id = 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const g = { id, name: String(body.name || 'Group').slice(0, 80), visibility: body.visibility === 'public' ? 'public' : 'private', owner: me, members: body.profileId ? [body.profileId] : [], memberSubs: [me], memberLabels: body.memberLabels || {}, requests: [], createdAt: new Date().toISOString() };
    return json(200, { ok: await writeGroup(env, g), group: g });
  }
  const id = String(body.groupId || '');
  if (!/^[A-Za-z0-9-]{2,60}$/.test(id)) return json(400, { ok: false, error: 'invalid groupId' });
  const cur = await readGroup(env, id);
  if (!cur) return json(404, { ok: false, error: 'group not found' });
  const g = cur.data;
  g.members = g.members || []; g.memberSubs = g.memberSubs || []; g.requests = g.requests || [];
  if (body.action === 'leave') {
    g.memberSubs = g.memberSubs.filter(s => s !== me);
    if (body.profileId) g.members = g.members.filter(m => m !== body.profileId);
  } else if (body.action === 'request') {
    if (!g.requests.some(r => r.sub === me)) g.requests.push({ sub: me, profileId: body.profileId || '', name: String(body.name || '').slice(0, 80), at: new Date().toISOString() });
  } else if (body.action === 'approve') {
    if (g.owner !== me) return json(403, { ok: false, error: 'owner only' });
    const req = g.requests.find(r => r.sub === body.sub);
    if (req) { g.requests = g.requests.filter(r => r.sub !== body.sub); if (!g.memberSubs.includes(req.sub)) g.memberSubs.push(req.sub); if (req.profileId && !g.members.includes(req.profileId)) g.members.push(req.profileId); }
  } else if (body.action === 'sync-members') {
    if (!g.memberSubs.includes(me) && g.owner !== me) return json(403, { ok: false, error: 'members only' });
    if (Array.isArray(body.members)) g.members = body.members.slice(0, 200);
    if (body.memberLabels) g.memberLabels = body.memberLabels;
    if (body.name) g.name = String(body.name).slice(0, 80); if (body.visibility) g.visibility = body.visibility === 'public' ? 'public' : 'private';
  } else return json(400, { ok: false, error: 'unknown action' });
  g.updatedAt = new Date().toISOString();
  return json(200, { ok: await writeGroup(env, g, cur.sha), group: g });
}
