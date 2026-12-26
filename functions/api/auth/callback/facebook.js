import { randomToken, recordSignIn, signSession, userFileId } from '../../../_auth.js';

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)prog_oauth_state=([^;]+)/);
  if (!code || !state || !m || m[1] !== state) {
    return new Response('Sign-in failed: state mismatch. Go back and try again.', { status: 400 });
  }
  const tp = new URLSearchParams({
    client_id: (env.FACEBOOK_APP_ID || '').trim(),
    client_secret: (env.FACEBOOK_APP_SECRET || '').trim(),
    redirect_uri: url.origin + '/api/auth/callback/facebook',
    code
  });
  const tok = await fetch('https://graph.facebook.com/v21.0/oauth/access_token?' + tp);
  const data = await tok.json().catch(() => ({}));
  if (!tok.ok || !data.access_token) {
    return new Response('Sign-in failed at Facebook: ' + ((data.error && data.error.message) || tok.status), { status: 502 });
  }
  const dbg = await fetch('https://graph.facebook.com/v21.0/debug_token?' + new URLSearchParams({
    input_token: data.access_token,
    access_token: (env.FACEBOOK_APP_ID || '').trim() + '|' + (env.FACEBOOK_APP_SECRET || '').trim()
  }));
  const d = await dbg.json().catch(() => ({}));
  if (!d.data || !d.data.is_valid || String(d.data.app_id) !== String((env.FACEBOOK_APP_ID || '').trim())) {
    return new Response('Sign-in failed: identity check.', { status: 502 });
  }
  const me = await fetch('https://graph.facebook.com/v21.0/me?' + new URLSearchParams({
    fields: 'id,name,email,picture.type(large)',
    access_token: data.access_token
  }));
  const u = await me.json().catch(() => ({}));
  if (!me.ok || !u.id) return new Response('Sign-in failed: could not read profile.', { status: 502 });
  const picture = (u.picture && u.picture.data && u.picture.data.url) || '';
  const sub = 'facebook:' + u.id;
  const sid = 'ses_' + randomToken(12);
  const iat = Math.floor(Date.now() / 1000);
  const accountId = await userFileId(sub);
  await recordSignIn(env, request, { accountId, provider: 'facebook', sid });
  const session = await signSession(env, {
    sub,
    provider: 'facebook',
    sid,
    iat,
    email: u.email || '',
    name: u.name || '',
    picture,
    exp: iat + 30 * 24 * 3600
  });
  return new Response(null, {
    status: 302,
    headers: {
      location: '/?signed-in=1',
      'set-cookie': `prog_session=${encodeURIComponent(session)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 24 * 3600}`
    }
  });
}
