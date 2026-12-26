/* Private per-user data in jburt137/progression-private-data (server token only).
   GET returns stored JSON; PUT replaces with merge-safe payload from client. */
import {currentUser,json,userFileId} from '../_auth.js';
async function gh(env,path,opts={}){return fetch('https://api.github.com/repos/'+env.PRIVATE_DATA_REPO+'/contents/'+path,
  {...opts,headers:{authorization:'Bearer '+env.PRIVATE_DATA_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28','user-agent':'Progression private sync',...(opts.headers||{})}})}
export async function onRequestGet({env,request}){
  const u=await currentUser(env,request);if(!u)return json(401,{ok:false,error:'not signed in'});
  if(env.DB){const id=await userFileId(u.sub);const row=await env.DB.prepare("SELECT data FROM user_data WHERE user_id=?").bind(id).first();
    if(row)return json(200,{ok:true,data:JSON.parse(row.data)});
    /* fall through to GitHub once, then migrate on PUT */}
  if(!env.PRIVATE_DATA_TOKEN||!env.PRIVATE_DATA_REPO)return json(503,{ok:false,error:'private storage not configured'});
  const id=await userFileId(u.sub);const r=await gh(env,'users/'+id+'.json');
  if(r.status===404)return json(200,{ok:true,data:null});
  if(!r.ok)return json(502,{ok:false,error:'private storage read failed'});
  const f=await r.json();const text=new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\n/g,'')),c=>c.charCodeAt(0)));
  return json(200,{ok:true,data:JSON.parse(text),sha:f.sha});}
export async function onRequestPut({env,request}){
  const u=await currentUser(env,request);if(!u)return json(401,{ok:false,error:'not signed in'});
  if(env.DB){const body=await request.clone().json().catch(()=>null);
    if(body&&typeof body==='object'&&JSON.stringify(body).length<=500000){const id=await userFileId(u.sub);
      const row=await env.DB.prepare("SELECT data FROM user_data WHERE user_id=?").bind(id).first();
      const oldCount=row?Object.keys(JSON.parse(row.data).progress||{}).length:0;
      const newCount=Object.keys(body.progress||{}).length;
      if(oldCount>0&&newCount===0&&!body.allowEmpty)return json(409,{ok:false,error:'empty_overwrite_blocked'});
      await env.DB.prepare("INSERT INTO user_data(user_id,data,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,updated_at=CURRENT_TIMESTAMP").bind(id,JSON.stringify({...body,updatedAt:new Date().toISOString()})).run();
      return json(200,{ok:true,store:'d1'});}}
  if(!env.PRIVATE_DATA_TOKEN||!env.PRIVATE_DATA_REPO)return json(503,{ok:false,error:'private storage not configured'});
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=='object'||JSON.stringify(body).length>500000)return json(400,{ok:false,error:'invalid or too large'});
  const id=await userFileId(u.sub);const path='users/'+id+'.json';
  const cur=await gh(env,path);let sha=null;
  if(cur.ok){const f=await cur.json();sha=f.sha;
    const old=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\n/g,'')),c=>c.charCodeAt(0))));
    const oldCount=Object.keys(old.progress||{}).length,newCount=Object.keys(body.progress||{}).length;
    if(oldCount>0&&newCount===0&&!body.allowEmpty)return json(409,{ok:false,error:'empty_overwrite_blocked'});}
  const content=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({...body,updatedAt:new Date().toISOString()}))));
  const r=await gh(env,path,{method:'PUT',headers:{'content-type':'application/json'},
    body:JSON.stringify({message:'Private sync',content,...(sha?{sha}:{})})});
  if(!r.ok)return json(502,{ok:false,error:'private storage write failed'});
  return json(200,{ok:true});}
