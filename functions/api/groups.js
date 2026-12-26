/* Server-authoritative Groups API backed by Cloudflare D1 (SQLite).
   Auth required for all requests.
   GET  /api/groups -> { ok, me, myGroups, pendingGroups, publicGroups }
   POST /api/groups -> actions: create, update, delete, rotate-invite,
                       join, request, cancel-request, approve, reject,
                       kick, leave, leave-all */
import { currentUser, json, randomToken, userFileId } from '../_auth.js';

const MAX_GROUPS = 100;

function cleanName(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim().replace(/\s+/g, ' ');
  if (!s || s.length > 80 || /[\u0000-\u001f\u007f<>]/.test(s)) return '';
  return s;
}
function validId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{3,64}$/.test(v);
}
function validAccountId(v) {
  return typeof v === 'string' && /^[a-f0-9]{16,64}$/i.test(v);
}
function cleanVisibility(v) {
  return v === 'public' ? 'public' : 'private';
}
function cleanJoinMode(v) {
  return v === 'approval' ? 'approval' : 'invite';
}
function safeParse(str, fallback) {
  try {
    const v = JSON.parse(str);
    return v && typeof v === 'object' ? v : fallback;
  } catch { return fallback; }
}
function progressKeys(progressObj) {
  if (!progressObj || typeof progressObj !== 'object' || Array.isArray(progressObj)) return [];
  return Object.keys(progressObj).filter(k => progressObj[k]).sort();
}
function placeholders(n) {
  return Array(n).fill('?').join(',');
}

async function leaveOneGroup(db, groupId, me, requestedNewOwnerId) {
  const group = await db.prepare('SELECT id, owner_id FROM groups WHERE id = ?').bind(groupId).first();
  if (!group) return { error: 'group not found', status: 404 };
  const membership = await db.prepare(
    'SELECT role FROM group_members WHERE group_id = ? AND account_id = ?'
  ).bind(groupId, me).first();
  if (!membership) return { error: 'not a member', status: 400 };

  if (group.owner_id !== me) {
    await db.prepare('DELETE FROM group_members WHERE group_id = ? AND account_id = ?').bind(groupId, me).run();
    return { ok: true, left: true, groupId };
  }

  const others = (await db.prepare(
    'SELECT account_id FROM group_members WHERE group_id = ? AND account_id != ? ORDER BY joined_at ASC'
  ).bind(groupId, me).all()).results || [];

  if (!others.length) {
    await db.batch([
      db.prepare('DELETE FROM group_requests WHERE group_id = ?').bind(groupId),
      db.prepare('DELETE FROM group_members WHERE group_id = ?').bind(groupId),
      db.prepare('DELETE FROM groups WHERE id = ?').bind(groupId)
    ]);
    return { ok: true, left: true, deletedGroup: true, groupId };
  }

  const otherIds = others.map(r => r.account_id);
  const nextOwner = (requestedNewOwnerId && otherIds.includes(requestedNewOwnerId))
    ? requestedNewOwnerId
    : otherIds[0];
  const now = new Date().toISOString();

  await db.batch([
    db.prepare('DELETE FROM group_members WHERE group_id = ? AND account_id = ?').bind(groupId, me),
    db.prepare('UPDATE groups SET owner_id = ?, updated_at = ? WHERE id = ?').bind(nextOwner, now, groupId),
    db.prepare("UPDATE group_members SET role = 'owner' WHERE group_id = ? AND account_id = ?").bind(groupId, nextOwner)
  ]);
  return { ok: true, left: true, newOwnerId: nextOwner, groupId };
}

export async function onRequestGet({ env, request }) {
  const u = await currentUser(env, request);
  if (!u) return json(401, { ok: false, error: 'not signed in' });
  if (!env.DB) {
    return json(503, {
      ok: false,
      code: 'db_not_configured',
      error: 'Groups database (D1 binding DB) is not configured yet.'
    });
  }

  const me = await userFileId(u.sub);

  const myRows = (await env.DB.prepare(
    `SELECT g.id, g.name, g.visibility, g.join_mode, g.owner_id, g.invite_code, g.created_at, g.updated_at, gm.role
     FROM groups g
     JOIN group_members gm ON gm.group_id = g.id
     WHERE gm.account_id = ?
     ORDER BY g.name COLLATE NOCASE ASC, g.created_at ASC
     LIMIT ?`
  ).bind(me, MAX_GROUPS).all()).results || [];

  const myIds = myRows.map(r => r.id);
  const ownedIds = myRows.filter(r => r.owner_id === me).map(r => r.id);

  const membersByGroup = new Map();
  if (myIds.length) {
    const memberRows = (await env.DB.prepare(
      `SELECT gm.group_id, gm.account_id, gm.role, gm.joined_at,
              u.profile_id, u.display_name, u.city, u.region, u.share_scope, u.progress_json, u.meta_json
       FROM group_members gm
       LEFT JOIN users u ON u.account_id = gm.account_id
       WHERE gm.group_id IN (${placeholders(myIds.length)})
       ORDER BY CASE WHEN gm.role = 'owner' THEN 0 ELSE 1 END, gm.joined_at ASC`
    ).bind(...myIds).all()).results || [];

    for (const r of memberRows) {
      const isSelf = r.account_id === me;
      const scope = r.share_scope || 'private';
      const sharing = isSelf || scope === 'groups' || scope === 'community';
      const entry = sharing ? {
        accountId: r.account_id,
        role: r.role,
        joinedAt: r.joined_at,
        profileId: r.profile_id || '',
        displayName: r.display_name || '',
        city: r.city || '',
        region: r.region || '',
        shareScope: scope,
        sharing: true,
        progress: progressKeys(safeParse(r.progress_json, {})),
        meta: safeParse(r.meta_json, {})
      } : {
        accountId: r.account_id,
        role: r.role,
        joinedAt: r.joined_at,
        profileId: '',
        displayName: '',
        city: '',
        region: '',
        shareScope: 'private',
        sharing: false,
        progress: [],
        meta: {}
      };
      if (!membersByGroup.has(r.group_id)) membersByGroup.set(r.group_id, []);
      membersByGroup.get(r.group_id).push(entry);
    }
  }

  const requestsByGroup = new Map();
  if (ownedIds.length) {
    const reqRows = (await env.DB.prepare(
      `SELECT r.group_id, r.account_id,
              COALESCE(NULLIF(u.display_name, ''), r.display_name) AS display_name,
              r.created_at
       FROM group_requests r
       LEFT JOIN users u ON u.account_id = r.account_id
       WHERE r.group_id IN (${placeholders(ownedIds.length)})
       ORDER BY r.created_at ASC`
    ).bind(...ownedIds).all()).results || [];

    for (const r of reqRows) {
      if (!requestsByGroup.has(r.group_id)) requestsByGroup.set(r.group_id, []);
      requestsByGroup.get(r.group_id).push({
        accountId: r.account_id,
        displayName: r.display_name || '',
        createdAt: r.created_at
      });
    }
  }

  const myGroups = myRows.map(g => {
    const isOwner = g.owner_id === me;
    return {
      id: g.id,
      name: g.name,
      visibility: g.visibility,
      joinMode: g.join_mode,
      ownerId: g.owner_id,
      isOwner,
      inviteCode: (isOwner || g.join_mode === 'invite') ? g.invite_code : null,
      members: membersByGroup.get(g.id) || [],
      requests: isOwner ? (requestsByGroup.get(g.id) || []) : [],
      createdAt: g.created_at,
      updatedAt: g.updated_at
    };
  });

  const pendingRows = (await env.DB.prepare(
    `SELECT g.id, g.name, g.visibility, g.join_mode, r.created_at AS requested_at
     FROM group_requests r
     JOIN groups g ON g.id = r.group_id
     LEFT JOIN group_members gm ON gm.group_id = g.id AND gm.account_id = r.account_id
     WHERE r.account_id = ? AND gm.account_id IS NULL
     ORDER BY r.created_at DESC`
  ).bind(me).all()).results || [];

  const pendingGroups = pendingRows.map(r => ({
    id: r.id,
    name: r.name,
    visibility: r.visibility,
    joinMode: r.join_mode,
    requestedAt: r.requested_at
  }));

  const publicRows = (await env.DB.prepare(
    `SELECT g.id, g.name, g.visibility, g.join_mode, g.created_at,
            (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
            EXISTS(SELECT 1 FROM group_requests gr WHERE gr.group_id = g.id AND gr.account_id = ?) AS has_requested
     FROM groups g
     WHERE g.visibility = 'public'
       AND NOT EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.account_id = ?)
     ORDER BY g.name COLLATE NOCASE ASC
     LIMIT ?`
  ).bind(me, me, MAX_GROUPS).all()).results || [];

  const publicGroups = publicRows.map(r => ({
    id: r.id,
    name: r.name,
    visibility: r.visibility,
    joinMode: r.join_mode,
    memberCount: Number(r.member_count) || 0,
    hasRequested: !!r.has_requested,
    createdAt: r.created_at
  }));

  return json(200, { ok: true, me, myGroups, pendingGroups, publicGroups });
}

export async function onRequestPost({ env, request }) {
  const u = await currentUser(env, request);
  if (!u) return json(401, { ok: false, error: 'not signed in' });
  if (!env.DB) {
    return json(503, {
      ok: false,
      code: 'db_not_configured',
      error: 'Groups database (D1 binding DB) is not configured yet.'
    });
  }

  const me = await userFileId(u.sub);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || typeof body.action !== 'string') {
    return json(400, { ok: false, error: 'invalid request body' });
  }
  const now = new Date().toISOString();

  if (body.action === 'create') {
    const name = cleanName(body.name);
    if (!name) return json(400, { ok: false, error: 'Group name is required (1-80 characters).' });
    const visibility = cleanVisibility(body.visibility);
    const joinMode = cleanJoinMode(body.joinMode);
    const id = 'grp_' + randomToken(9);
    const inviteCode = randomToken(12);

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO groups (id, name, visibility, join_mode, owner_id, invite_code, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, name, visibility, joinMode, me, inviteCode, now, now),
      env.DB.prepare(
        `INSERT INTO group_members (group_id, account_id, role, joined_at)
         VALUES (?, ?, 'owner', ?)`
      ).bind(id, me, now)
    ]);

    return json(201, {
      ok: true,
      group: { id, name, visibility, joinMode, ownerId: me, isOwner: true, inviteCode, createdAt: now, updatedAt: now }
    });
  }

  if (body.action === 'leave-all') {
    const rows = (await env.DB.prepare(
      'SELECT group_id FROM group_members WHERE account_id = ?'
    ).bind(me).all()).results || [];
    const results = [];
    for (const r of rows) {
      results.push(await leaveOneGroup(env.DB, r.group_id, me, null));
    }
    return json(200, { ok: true, leftCount: results.length, results });
  }

  const groupId = body.groupId;
  if (!validId(groupId)) return json(400, { ok: false, error: 'invalid groupId' });

  if (body.action === 'cancel-request') {
    await env.DB.prepare(
      'DELETE FROM group_requests WHERE group_id = ? AND account_id = ?'
    ).bind(groupId, me).run();
    return json(200, { ok: true, cancelled: true, groupId });
  }

  const group = await env.DB.prepare(
    'SELECT id, name, visibility, join_mode, owner_id, invite_code FROM groups WHERE id = ?'
  ).bind(groupId).first();
  if (!group) return json(404, { ok: false, error: 'group not found' });

  if (body.action === 'update') {
    if (group.owner_id !== me) return json(403, { ok: false, error: 'owner only' });
    const name = body.name !== undefined ? cleanName(body.name) : group.name;
    if (!name) return json(400, { ok: false, error: 'invalid group name' });
    const visibility = body.visibility !== undefined ? cleanVisibility(body.visibility) : group.visibility;
    const joinMode = body.joinMode !== undefined ? cleanJoinMode(body.joinMode) : group.join_mode;
    await env.DB.prepare(
      'UPDATE groups SET name = ?, visibility = ?, join_mode = ?, updated_at = ? WHERE id = ?'
    ).bind(name, visibility, joinMode, now, groupId).run();
    return json(200, { ok: true, group: { id: groupId, name, visibility, joinMode, updatedAt: now } });
  }

  if (body.action === 'delete') {
    if (group.owner_id !== me) return json(403, { ok: false, error: 'owner only' });
    await env.DB.batch([
      env.DB.prepare('DELETE FROM group_requests WHERE group_id = ?').bind(groupId),
      env.DB.prepare('DELETE FROM group_members WHERE group_id = ?').bind(groupId),
      env.DB.prepare('DELETE FROM groups WHERE id = ?').bind(groupId)
    ]);
    return json(200, { ok: true, deleted: true, groupId });
  }

  if (body.action === 'rotate-invite') {
    if (group.owner_id !== me) return json(403, { ok: false, error: 'owner only' });
    const inviteCode = randomToken(12);
    await env.DB.prepare(
      'UPDATE groups SET invite_code = ?, updated_at = ? WHERE id = ?'
    ).bind(inviteCode, now, groupId).run();
    return json(200, { ok: true, groupId, inviteCode });
  }

  if (body.action === 'join') {
    const existing = await env.DB.prepare(
      'SELECT role FROM group_members WHERE group_id = ? AND account_id = ?'
    ).bind(groupId, me).first();
    if (existing) return json(200, { ok: true, alreadyMember: true, groupId, name: group.name });

    const codeOk = typeof body.inviteCode === 'string' && body.inviteCode === group.invite_code;
    const publicOpen = group.visibility === 'public' && group.join_mode === 'invite';
    if (!codeOk && !publicOpen) {
      return json(403, { ok: false, error: 'Valid invite link required for this group.' });
    }
    if (group.join_mode === 'approval') {
      const displayName = cleanName(body.displayName || '') || '';
      await env.DB.prepare(
        `INSERT INTO group_requests (group_id, account_id, display_name, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(group_id, account_id) DO UPDATE SET display_name = excluded.display_name`
      ).bind(groupId, me, displayName, now).run();
      return json(200, { ok: true, requested: true, groupId, name: group.name });
    }
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR IGNORE INTO group_members (group_id, account_id, role, joined_at) VALUES (?, ?, 'member', ?)"
      ).bind(groupId, me, now),
      env.DB.prepare('DELETE FROM group_requests WHERE group_id = ? AND account_id = ?').bind(groupId, me)
    ]);
    return json(200, { ok: true, joined: true, groupId, name: group.name });
  }

  if (body.action === 'request') {
    const existing = await env.DB.prepare(
      'SELECT role FROM group_members WHERE group_id = ? AND account_id = ?'
    ).bind(groupId, me).first();
    if (existing || group.owner_id === me) {
      return json(409, { ok: false, error: 'already a member' });
    }
    const codeOk = typeof body.inviteCode === 'string' && body.inviteCode === group.invite_code;
    if (group.visibility !== 'public' && !codeOk) {
      return json(403, { ok: false, error: 'Cannot request to join a private group without an invite link.' });
    }
    const displayName = cleanName(body.displayName || '') || '';
    await env.DB.prepare(
      `INSERT INTO group_requests (group_id, account_id, display_name, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(group_id, account_id) DO UPDATE SET display_name = excluded.display_name`
    ).bind(groupId, me, displayName, now).run();
    return json(200, { ok: true, requested: true, groupId, name: group.name });
  }

  if (body.action === 'approve') {
    if (group.owner_id !== me) return json(403, { ok: false, error: 'owner only' });
    if (!validAccountId(body.accountId)) return json(400, { ok: false, error: 'invalid accountId' });
    const req = await env.DB.prepare(
      'SELECT account_id FROM group_requests WHERE group_id = ? AND account_id = ?'
    ).bind(groupId, body.accountId).first();
    if (!req) return json(404, { ok: false, error: 'request not found' });
    await env.DB.batch([
      env.DB.prepare(
        "INSERT OR IGNORE INTO group_members (group_id, account_id, role, joined_at) VALUES (?, ?, 'member', ?)"
      ).bind(groupId, body.accountId, now),
      env.DB.prepare('DELETE FROM group_requests WHERE group_id = ? AND account_id = ?').bind(groupId, body.accountId)
    ]);
    return json(200, { ok: true, approved: true, groupId, accountId: body.accountId });
  }

  if (body.action === 'reject') {
    if (group.owner_id !== me) return json(403, { ok: false, error: 'owner only' });
    if (!validAccountId(body.accountId)) return json(400, { ok: false, error: 'invalid accountId' });
    await env.DB.prepare(
      'DELETE FROM group_requests WHERE group_id = ? AND account_id = ?'
    ).bind(groupId, body.accountId).run();
    return json(200, { ok: true, rejected: true, groupId, accountId: body.accountId });
  }

  if (body.action === 'kick') {
    if (group.owner_id !== me) return json(403, { ok: false, error: 'owner only' });
    if (!validAccountId(body.accountId)) return json(400, { ok: false, error: 'invalid accountId' });
    if (body.accountId === me) return json(400, { ok: false, error: 'Use leave or delete for yourself.' });
    await env.DB.prepare(
      'DELETE FROM group_members WHERE group_id = ? AND account_id = ?'
    ).bind(groupId, body.accountId).run();
    return json(200, { ok: true, kicked: true, groupId, accountId: body.accountId });
  }

  if (body.action === 'leave') {
    const res = await leaveOneGroup(env.DB, groupId, me, validAccountId(body.newOwnerId) ? body.newOwnerId : null);
    if (res.error) return json(res.status || 400, { ok: false, error: res.error });
    return json(200, res);
  }

  return json(400, { ok: false, error: 'unknown action' });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
