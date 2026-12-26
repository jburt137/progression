/* Shared auth, encoding, and privacy-safe session-metadata helpers. No external deps. */
export const APP_VERSION = '0.1.1-alpha';

export function b64u(bytes) {
  let s = '';
  const b = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes);
  for (let i = 0; i < b.length; i += 0x8000) {
    s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  }
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function encodeBase64Utf8(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
export function decodeBase64Utf8(text) {
  const binary = atob(String(text || '').replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
export function randomToken(byteLen = 12) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return b64u(bytes);
}
async function key(env) {
  const secret = (env && (env.SESSION_SECRET || env.GOOGLE_CLIENT_SECRET)) || 'dev';
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}
export async function signSession(env, payload) {
  const body = b64u(JSON.stringify(payload));
  const sig = await crypto.subtle.sign('HMAC', await key(env), new TextEncoder().encode(body));
  return body + '.' + b64u(new Uint8Array(sig));
}
export async function verifySession(env, token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const ok = await crypto.subtle.verify('HMAC', await key(env), unb64u(sig), new TextEncoder().encode(body)).catch(() => false);
  if (!ok) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(unb64u(body)));
    if (p.exp && p.exp < Date.now() / 1000) return null;
    return p;
  } catch { return null; }
}
export function sessionFrom(request) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)prog_session=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
export async function currentUser(env, request) {
  const u = await verifySession(env, sessionFrom(request));
  if (!u) return null;
  // Enforce server-side session revocation on logout when D1 auth_sessions is available.
  if (env && env.DB && typeof u.sid === 'string' && u.sid) {
    try {
      const accountId = await userFileId(u.sub);
      const row = await env.DB.prepare(
        'SELECT ended_at FROM auth_sessions WHERE session_id = ? AND account_id = ?'
      ).bind(u.sid, accountId).first();
      if (row && row.ended_at) return null;
    } catch { /* Graceful fallback before migration 0004 is applied. */ }
  }
  return u;
}
export function assertSameOrigin(request) {
  if (!request || !request.headers) return true;
  const fetchSite = (request.headers.get('sec-fetch-site') || '').toLowerCase();
  if (fetchSite === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (origin !== new URL(request.url).origin) return false;
    } catch { return false; }
  }
  return true;
}
export function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, private',
      'pragma': 'no-cache',
      'x-content-type-options': 'nosniff'
    }
  });
}
export async function userFileId(sub) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('google:' + sub));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

/* Keyed (salted) one-way hash of the client IP. The raw IP is never stored or returned.
   Uses HMAC-SHA256 with the secret IP_HASH_SALT (falls back to SESSION_SECRET / GOOGLE_CLIENT_SECRET).
   Same IP + same salt => same hash, so you can spot repeat IPs / abuse without knowing the IP. */
export function clientIp(request) {
  const hdrs = request && request.headers;
  const raw = String((hdrs && (hdrs.get('cf-connecting-ip') || (hdrs.get('x-forwarded-for') || '').split(',')[0])) || '').trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(raw) ? raw : '';
}
export async function hashIp(env, ip) {
  if (!ip) return '';
  const salt = (env && (env.IP_HASH_SALT || env.SESSION_SECRET || env.GOOGLE_CLIENT_SECRET)) || 'dev-ip-salt';
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('ip:' + salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(ip));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

/* Coarse, privacy-safe client metadata + Cloudflare edge rough geolocation (from request.cf).
   Never stores raw IP addresses or raw User-Agent strings; stored only in private D1. */
export function parseClientContext(request) {
  const hdrs = request && request.headers;
  const ua = String((hdrs && hdrs.get('user-agent')) || '');
  let deviceType = 'unknown';
  if (/ipad|tablet|playbook|silk/i.test(ua)) deviceType = 'tablet';
  else if (/mobi|iphone|ipod|android/i.test(ua)) deviceType = 'mobile';
  else if (ua) deviceType = 'desktop';

  let browser = '';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';

  let os = '';
  if (/windows/i.test(ua)) os = 'Windows';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/cros/i.test(ua)) os = 'ChromeOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  const clientHint = [browser, os].filter(Boolean).join(' / ');
  const cf = (request && request.cf && typeof request.cf === 'object') ? request.cf : {};
  const city = typeof cf.city === 'string' ? cf.city.trim().slice(0, 80) : '';
  const region = typeof cf.region === 'string' ? cf.region.trim().slice(0, 80)
    : (typeof cf.regionCode === 'string' ? cf.regionCode.trim().slice(0, 20) : '');
  const country = typeof cf.country === 'string' ? cf.country.trim().slice(0, 8) : '';
  const timezone = typeof cf.timezone === 'string' ? cf.timezone.trim().slice(0, 64) : '';
  return { deviceType, clientHint, city, region, country, timezone };
}

export async function recordSignIn(env, request, { accountId, provider, sid, now }) {
  if (!env || !env.DB || !accountId) return null;
  const ts = now ? new Date(now) : new Date();
  const iso = ts.toISOString();
  const dateStr = iso.slice(0, 10);
  const ctx = parseClientContext(request);
  const ipHash = await hashIp(env, clientIp(request));
  const prov = provider === 'facebook' ? 'facebook' : (provider === 'microsoft' ? 'microsoft' : 'google');
  const sessionId = sid || ('ses_' + randomToken(12));

  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO accounts (
           account_id, provider, first_sign_in_at, first_sign_in_date,
           last_sign_in_at, last_sign_in_date, last_seen_at,
           sign_in_count, total_session_seconds, last_session_seconds,
           last_device_type, last_client, last_ip_hash,
           last_city, last_region, last_country, last_timezone,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           provider = excluded.provider,
           first_sign_in_at = COALESCE(accounts.first_sign_in_at, excluded.first_sign_in_at),
           first_sign_in_date = COALESCE(accounts.first_sign_in_date, excluded.first_sign_in_date),
           last_sign_in_at = excluded.last_sign_in_at,
           last_sign_in_date = excluded.last_sign_in_date,
           last_seen_at = excluded.last_seen_at,
           sign_in_count = COALESCE(accounts.sign_in_count, 0) + 1,
           last_session_seconds = 0,
           last_device_type = excluded.last_device_type,
           last_client = excluded.last_client,
           last_ip_hash = CASE WHEN excluded.last_ip_hash != '' THEN excluded.last_ip_hash ELSE accounts.last_ip_hash END,
           last_city = CASE WHEN excluded.last_city != '' THEN excluded.last_city ELSE accounts.last_city END,
           last_region = CASE WHEN excluded.last_region != '' THEN excluded.last_region ELSE accounts.last_region END,
           last_country = CASE WHEN excluded.last_country != '' THEN excluded.last_country ELSE accounts.last_country END,
           last_timezone = CASE WHEN excluded.last_timezone != '' THEN excluded.last_timezone ELSE accounts.last_timezone END,
           updated_at = excluded.updated_at`
      ).bind(
        accountId, prov, iso, dateStr, iso, dateStr, iso,
        ctx.deviceType, ctx.clientHint, ipHash,
        ctx.city, ctx.region, ctx.country, ctx.timezone, iso, iso
      ),
      env.DB.prepare(
        `INSERT OR REPLACE INTO auth_sessions (
           session_id, account_id, provider, started_at, started_date,
           last_seen_at, ended_at, end_reason, duration_seconds,
           device_type, client_hint, ip_hash, city, region, country, timezone, app_version
         ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'active', 0, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        sessionId, accountId, prov, iso, dateStr, iso,
        ctx.deviceType, ctx.clientHint, ipHash,
        ctx.city, ctx.region, ctx.country, ctx.timezone, APP_VERSION
      )
    ]);
    return { sessionId, startedAt: iso, startedDate: dateStr, ipHash, ...ctx };
  } catch {
    // Graceful no-op if migration 0004_auth_metadata.sql has not been applied yet.
    return null;
  }
}

export async function touchSession(env, user, request, { now, endReason } = {}) {
  if (!env || !env.DB || !user || !user.sub) return null;
  const accountId = await userFileId(user.sub);
  const ts = now ? new Date(now) : new Date();
  const iso = ts.toISOString();
  const dateStr = iso.slice(0, 10);
  const sid = typeof user.sid === 'string' && user.sid ? user.sid : null;
  const provider = user.provider || (String(user.sub).startsWith('facebook:') ? 'facebook' : (String(user.sub).startsWith('microsoft:') ? 'microsoft' : 'google'));
  const isLogout = endReason === 'logout';

  try {
    let session = sid
      ? await env.DB.prepare(
        'SELECT session_id, started_at, duration_seconds, ended_at FROM auth_sessions WHERE session_id = ? AND account_id = ?'
      ).bind(sid, accountId).first()
      : null;

    // Backfill an auth_sessions row for cookies minted before 0004 existed.
    if (!session && sid) {
      const startedIso = user.iat ? new Date(Number(user.iat) * 1000).toISOString() : iso;
      const ctx = parseClientContext(request);
      const ipHash = await hashIp(env, clientIp(request));
      await env.DB.prepare(
        `INSERT OR IGNORE INTO auth_sessions (
           session_id, account_id, provider, started_at, started_date,
           last_seen_at, ended_at, end_reason, duration_seconds,
           device_type, client_hint, ip_hash, city, region, country, timezone, app_version
         ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'active', 0, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        sid, accountId, provider, startedIso, startedIso.slice(0, 10), startedIso,
        ctx.deviceType, ctx.clientHint, ipHash,
        ctx.city, ctx.region, ctx.country, ctx.timezone, APP_VERSION
      ).run();
      session = { session_id: sid, started_at: startedIso, duration_seconds: 0, ended_at: null };
    }

    if (session) {
      const startedMs = Date.parse(session.started_at) || ts.getTime();
      const newDuration = Math.max(Number(session.duration_seconds) || 0, Math.max(0, Math.round((ts.getTime() - startedMs) / 1000)));
      const delta = Math.max(0, newDuration - (Number(session.duration_seconds) || 0));

      await env.DB.batch([
        env.DB.prepare(
          `UPDATE auth_sessions
           SET last_seen_at = ?,
               duration_seconds = ?,
               ended_at = CASE WHEN ? THEN ? ELSE ended_at END,
               end_reason = CASE WHEN ? THEN 'logout' ELSE end_reason END
           WHERE session_id = ? AND account_id = ?`
        ).bind(iso, newDuration, isLogout ? 1 : 0, iso, isLogout ? 1 : 0, session.session_id, accountId),
        env.DB.prepare(
          `UPDATE accounts
           SET last_seen_at = ?,
               last_session_seconds = ?,
               total_session_seconds = COALESCE(total_session_seconds, 0) + ?,
               first_sign_in_at = COALESCE(first_sign_in_at, ?),
               first_sign_in_date = COALESCE(first_sign_in_date, ?),
               last_sign_in_at = COALESCE(last_sign_in_at, ?),
               last_sign_in_date = COALESCE(last_sign_in_date, ?)
           WHERE account_id = ?`
        ).bind(iso, newDuration, delta, iso, dateStr, iso, dateStr, accountId)
      ]);
      return { sessionId: session.session_id, durationSeconds: newDuration, endedAt: isLogout ? iso : null };
    }

    await env.DB.prepare(
      'UPDATE accounts SET last_seen_at = ? WHERE account_id = ?'
    ).bind(iso, accountId).run();
    return { sessionId: null, durationSeconds: 0, endedAt: isLogout ? iso : null };
  } catch {
    return null;
  }
}

export async function endSession(env, user, request, opts = {}) {
  return touchSession(env, user, request, { ...opts, endReason: 'logout' });
}

/* Returns only non-sensitive summary stats to the signed-in user.
   IP hash and rough GeoIP location stay strictly server-side in D1 and are never returned over HTTP. */
export async function readAccountAuthMeta(env, accountId) {
  if (!env || !env.DB || !accountId) return null;
  try {
    const row = await env.DB.prepare(
      `SELECT provider, first_sign_in_date, last_sign_in_at, sign_in_count, last_session_seconds
       FROM accounts WHERE account_id = ?`
    ).bind(accountId).first();
    if (!row) return null;
    return {
      provider: row.provider || '',
      firstSignInDate: row.first_sign_in_date || null,
      lastSignInAt: row.last_sign_in_at || null,
      signInCount: Number(row.sign_in_count) || 0,
      lastSessionSeconds: Number(row.last_session_seconds) || 0
    };
  } catch {
    return null;
  }
}
