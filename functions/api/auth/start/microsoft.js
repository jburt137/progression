import { b64u } from '../../../_auth.js';

async function sha256B64u(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64u(new Uint8Array(hash));
}

export async function onRequestGet({ env, request }) {
  const clientId = (env && env.MICROSOFT_CLIENT_ID || '').trim();
  if (!clientId) return new Response('Microsoft login not configured', { status: 503 });
  const tenant = (env.MICROSOFT_TENANT_ID || 'common').trim() || 'common';
  const url = new URL(request.url);
  const state = b64u(crypto.getRandomValues(new Uint8Array(16)));
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = await sha256B64u(verifier);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: url.origin + '/api/auth/callback/microsoft',
    response_type: 'code',
    response_mode: 'query',
    scope: 'openid profile email',
    state,
    prompt: 'select_account',
    code_challenge: challenge,
    code_challenge_method: 'S256'
  });

  const headers = new Headers({
    location: `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?` + params
  });
  headers.append('set-cookie', `prog_oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  headers.append('set-cookie', `prog_ms_pkce=${verifier}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`);
  return new Response(null, { status: 302, headers });
}
