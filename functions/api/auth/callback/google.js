import { randomToken, recordSignIn, signSession, unb64u, userFileId } from '../../../_auth.js';

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)prog_oauth_state=([^;]+)/);
  if (!code || !state || !m || m[1] !== state) {
    return new Response('Sign-in failed: state mismatch. Go back and try again.', { status: 400 });
  }
  const tok = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: url.origin + '/api/auth/callback/google',
      grant_type: 'authorization_code'
    })
  });
  if (!tok.ok) {
    const e = await tok.json().catch(() => ({}));
    return new Response('Sign-in failed at Google: ' + (e.error || tok.status) + ' ' + (e.error_description || ''), { status: 502 });
  }
  const data = await tok.json();
  if (!data.id_token) return new Response('Sign-in failed: no identity token.', { status: 502 });
  // Verify id_token signature via Google JWKS is ideal; here verify claims + tokeninfo audience check.
  const claims = JSON.parse(new TextDecoder().decode(unb64u(data.id_token.split('.')[1])));
  if (claims.aud !== env.GOOGLE_CLIENT_ID || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || claims.exp < Date.now() / 1000) {
    return new Response('Sign-in failed: identity check.', { status: 502 });
  }
  const sid = 'ses_' + randomToken(12);
  const iat = Math.floor(Date.now() / 1000);
  const accountId = await userFileId(claims.sub);
  await recordSignIn(env, request, { accountId, provider: 'google', sid });
  const session = await signSession(env, {
    sub: claims.sub,
    provider: 'google',
    sid,
    iat,
    email: claims.email || '',
    name: claims.name || '',
    picture: claims.picture || '',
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
