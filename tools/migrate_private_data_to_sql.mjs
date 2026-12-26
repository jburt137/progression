import fs from 'fs';import path from 'path';
const root=process.argv[2]||'../progression-private-data';
const esc=s=>String(s??'').replace(/'/g,"''");
for(const dir of ['users','groups']){const p=path.join(root,dir);if(!fs.existsSync(p))continue;
 for(const f of fs.readdirSync(p).filter(x=>x.endsWith('.json'))){try{const d=JSON.parse(fs.readFileSync(path.join(p,f),'utf8'));
  if(dir==='users')console.log(`INSERT OR REPLACE INTO users(id) VALUES('${esc(f.replace('.json',''))}');`);
  else{console.log(`INSERT OR REPLACE INTO groups(id,name,visibility,owner_user_id) VALUES('${esc(d.id||f)}','${esc(d.name)}','${esc(d.visibility||'private')}','${esc(d.owner||'')}');`);
   for(const m of d.members||[])console.log(`INSERT OR IGNORE INTO group_members(group_id,profile_id,label) VALUES('${esc(d.id||f)}','${esc(m)}','${esc((d.memberLabels||{})[m]||'')}');`);}
 }catch(e){console.error(f,e.message)}}}
