import { randomToken, recordSignIn, signSession, unb64u, userFileId } from '../../../_auth.js';

function readCookie(cookieHeader, name) {
  const m = String(cookieHeader || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}

function isValidMicrosoftIssuer(iss) {
  if (typeof iss !== 'string') return false;
  return /^https:\/\/login\.microsoftonline\.com\/[^/]+\/v2\.0$/i.test(iss)
    || /^https:\/\/sts\.windows\.net\/[^/]+\/?$/i.test(iss);
}

export async function onRequestGet({ env, request }) {
  const clientId = (env && env.MICROSOFT_CLIENT_ID || '').trim();
  const clientSecret = (env && env.MICROSOFT_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return new Response('Microsoft login not configured', { status: 503 });
  }
  const tenant = (env.MICROSOFT_TENANT_ID || 'common').trim() || 'common';
  const url = new URL(request.url);
  const oauthErr = url.searchParams.get('error');
  if (oauthErr) {
    return new Response('Sign-in cancelled or denied by Microsoft: ' + oauthErr, { status: 400 });
  }
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookie = request.headers.get('cookie') || '';
  const expectedState = readCookie(cookie, 'prog_oauth_state');
  const verifier = readCookie(cookie, 'prog_ms_pkce');
  if (!code || !state || !expectedState || expectedState !== state) {
    return new Response('Sign-in failed: state mismatch. Go back and try again.', { status: 400 });
  }

  const tokenParams = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: url.origin + '/api/auth/callback/microsoft',
    grant_type: 'authorization_code',
    scope: 'openid profile email',
    code
  });
  if (verifier) tokenParams.set('code_verifier', verifier);

  const tok = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: tokenParams
  });
  const data = await tok.json().catch(() => ({}));
  if (!tok.ok || !data.id_token) {
    return new Response('Sign-in failed at Microsoft: ' + (data.error || tok.status) + ' ' + (data.error_description || ''), { status: 502 });
  }

  let claims = null;
  try {
    const parts = String(data.id_token).split('.');
    claims = JSON.parse(new TextDecoder().decode(unb64u(parts[1])));
  } catch {
    return new Response('Sign-in failed: invalid identity token.', { status: 502 });
  }
  const subjectId = String((claims && (claims.sub || claims.oid)) || '').trim();
  if (!claims || claims.aud !== clientId || !isValidMicrosoftIssuer(claims.iss) || !claims.exp || claims.exp < Date.now() / 1000 || !subjectId) {
    return new Response('Sign-in failed: identity check.', { status: 502 });
  }

  const sub = 'microsoft:' + subjectId;
  const sid = 'ses_' + randomToken(12);
  const iat = Math.floor(Date.now() / 1000);
  const accountId = await userFileId(sub);
  await recordSignIn(env, request, { accountId, provider: 'microsoft', sid });

  const email = claims.email || claims.preferred_username || '';
  const name = claims.name || email || '';
  const session = await signSession(env, {
    sub,
    provider: 'microsoft',
    sid,
    iat,
    email,
    name,
    picture: '',
    exp: iat + 30 * 24 * 3600
  });

  const headers = new Headers({ location: '/?signed-in=1' });
  headers.append('set-cookie', `prog_session=${encodeURIComponent(session)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${30 * 24 * 3600}`);
  headers.append('set-cookie', 'prog_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  headers.append('set-cookie', 'prog_ms_pkce=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');
  return new Response(null, { status: 302, headers });
}
