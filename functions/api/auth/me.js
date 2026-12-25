import {currentUser,json} from '../../_auth.js';
export async function onRequestGet({env,request}){const u=await currentUser(env,request);
  return json(200,u?{ok:true,signedIn:true,name:u.name,email:u.email,picture:u.picture}:{ok:true,signedIn:false});}
