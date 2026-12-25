import {b64u} from '../../../_auth.js';
export async function onRequestGet({env,request}){
  if(!env.GOOGLE_CLIENT_ID)return new Response('Google login not configured',{status:503});
  const url=new URL(request.url);const state=b64u(crypto.getRandomValues(new Uint8Array(16)));
  const p=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:url.origin+'/api/auth/callback/google',response_type:'code',scope:'openid email profile',state,access_type:'online',prompt:'select_account'});
  return new Response(null,{status:302,headers:{location:'https://accounts.google.com/o/oauth2/v2/auth?'+p,
    'set-cookie':`prog_oauth_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`}});
}
