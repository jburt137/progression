/* POST /api/help-ticket
   Stores a help ticket in D1 (help_tickets from 0005_help_tickets.sql) and optionally
   forwards via Resend. Protected by same-origin CSRF check, strict input sanitization,
   and per-IP-hash rate limiting (5 tickets / hour, zero raw IPs stored). */
import { APP_VERSION, assertSameOrigin, clientIp, hashIp, json } from '../_auth.js';

const MAX_TICKETS_PER_HOUR = 5;

function cleanLine(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\r\n\u0000-\u001f\u007f<>]/g, ' ').trim().replace(/\s+/g, ' ').slice(0, max);
}
function cleanMessage(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
}

export async function onRequestPost({ env, request }) {
  if (!assertSameOrigin(request)) return json(403, { ok: false, error: 'cross-origin request blocked' });
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    return json(400, { ok: false, error: 'Invalid request body.' });
  }

  const profileId = cleanLine(b.profileId, 80);
  const displayName = cleanLine(b.displayName, 80);
  const email = cleanLine(b.email || '', 120);
  const message = cleanMessage(b.message, 4000);
  const appVersion = cleanLine(b.appVersion || APP_VERSION, 40);
  const shareScope = ['private', 'groups', 'community'].includes(b.shareScope) ? b.shareScope : '';

  if (!profileId || !/^[A-Za-z0-9_-]{4,80}$/.test(profileId)) {
    return json(400, { ok: false, error: 'Valid Profile ID is required.' });
  }
  if (!displayName || !message) {
    return json(400, { ok: false, error: 'Profile ID, display name, and message are required.' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(400, { ok: false, error: 'Email address looks invalid.' });
  }

  const now = new Date();
  const createdAt = now.toISOString();
  const ipHash = await hashIp(env, clientIp(request));

  if (env && env.DB) {
    if (ipHash) {
      try {
        const cutoff = new Date(now.getTime() - 3600 * 1000).toISOString();
        const row = await env.DB.prepare(
          'SELECT COUNT(*) AS n FROM help_tickets WHERE ip_hash = ? AND created_at >= ?'
        ).bind(ipHash, cutoff).first();
        if (row && Number(row.n) >= MAX_TICKETS_PER_HOUR) {
          return json(429, { ok: false, error: 'Too many help tickets recently. Please wait and try again.' });
        }
      } catch { /* Graceful fallback if 0005_help_tickets.sql has not been applied yet. */ }
    }
    try {
      await env.DB.prepare(
        'INSERT INTO help_tickets(profile_id, display_name, email, message, created_at, ip_hash, app_version, share_scope) VALUES(?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(profileId, displayName, email, message, createdAt, ipHash, appVersion, shareScope).run();
    } catch {
      try {
        await env.DB.prepare(
          'INSERT INTO help_tickets(profile_id, display_name, email, message, created_at) VALUES(?, ?, ?, ?, ?)'
        ).bind(profileId, displayName, email, message, createdAt).run();
      } catch {
        return json(502, { ok: false, error: 'Could not store help ticket.' });
      }
    }
  }

  let emailed = false;
  if (env && env.RESEND_API_KEY && env.HELP_EMAIL) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + env.RESEND_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        from: env.HELP_FROM || 'Progression <onboarding@resend.dev>',
        to: [env.HELP_EMAIL],
        subject: 'Help ticket: ' + displayName,
        text:
          'Profile ID: ' + profileId +
          '\nDisplay name: ' + displayName +
          '\nEmail: ' + (email || '(none)') +
          '\nApp: ' + appVersion +
          (shareScope ? '\nSharing: ' + shareScope : '') +
          '\n\n' + message
      })
    }).catch(() => null);
    emailed = !!(r && r.ok);
  }

  return json(200, { ok: true, emailed });
}

export async function onRequest() {
  return json(405, { ok: false, error: 'method not allowed' });
}
