import {b64u} from '../../../_auth.js';
export async function onRequestGet({env,request}){
  if(!(env.FACEBOOK_APP_ID||'').trim())return new Response('Facebook login not configured',{status:503});
  const url=new URL(request.url);const state=b64u(crypto.getRandomValues(new Uint8Array(16)));
  const p=new URLSearchParams({client_id:(env.FACEBOOK_APP_ID||'').trim(),redirect_uri:url.origin+'/api/auth/callback/facebook',response_type:'code',scope:'public_profile,email',state});
  return new Response(null,{status:302,headers:{location:'https://www.facebook.com/v21.0/dialog/oauth?'+p,
    'set-cookie':`prog_oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`}});
}
