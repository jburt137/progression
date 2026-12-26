import {json} from '../_auth.js';
export async function onRequestPost({env,request}){
 const b=await request.json().catch(()=>null);
 if(!b||!b.profileId||!b.displayName||!b.message)return json(400,{ok:false,error:'Profile ID, display name, and message required'});
 const ticket={profileId:String(b.profileId).slice(0,80),displayName:String(b.displayName).slice(0,80),email:String(b.email||'').slice(0,120),message:String(b.message).slice(0,4000),createdAt:new Date().toISOString()};
 if(env.DB){await env.DB.prepare("CREATE TABLE IF NOT EXISTS help_tickets(id INTEGER PRIMARY KEY AUTOINCREMENT,profile_id TEXT,display_name TEXT,email TEXT,message TEXT,created_at TEXT)").run();
  await env.DB.prepare("INSERT INTO help_tickets(profile_id,display_name,email,message,created_at) VALUES(?,?,?,?,?)").bind(ticket.profileId,ticket.displayName,ticket.email,ticket.message,ticket.createdAt).run();}
 let emailed=false;
 if(env.RESEND_API_KEY&&env.HELP_EMAIL){const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:env.HELP_FROM||'Progression <onboarding@resend.dev>',to:[env.HELP_EMAIL],subject:'Help ticket: '+ticket.displayName,text:'Profile ID: '+ticket.profileId+'\nDisplay name: '+ticket.displayName+'\nEmail: '+(ticket.email||'(none)')+'\n\n'+ticket.message})});emailed=r.ok;}
 return json(200,{ok:true,emailed});}
