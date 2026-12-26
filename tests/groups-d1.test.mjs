import assert from 'node:assert';import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8'));
db.exec(fs.readFileSync(new URL('../migrations/0002_user_data.sql',import.meta.url),'utf8'));
// new users + private group + join request + approve
db.prepare("INSERT INTO users(id,name) VALUES(?,?)").run('user-a','Alice');
db.prepare("INSERT INTO users(id,name) VALUES(?,?)").run('user-b','Bob');
db.prepare("INSERT INTO profiles(id,user_id,name,share_scope) VALUES(?,?,?,?)").run('prof-a','user-a','Alice','groups');
db.prepare("INSERT INTO profiles(id,user_id,name,share_scope) VALUES(?,?,?,?)").run('prof-b','user-b','Bob','groups');
db.prepare("INSERT INTO groups(id,name,visibility,owner_user_id,owner_profile_id) VALUES(?,?,?,?,?)").run('g1','Test Private','private','user-a','prof-a');
db.prepare("INSERT INTO group_members(group_id,profile_id,user_id,label) VALUES(?,?,?,?)").run('g1','prof-a','user-a','Alice');
db.prepare("INSERT INTO join_requests(group_id,user_id,profile_id,name) VALUES(?,?,?,?)").run('g1','user-b','prof-b','Bob');
const req=db.prepare("SELECT * FROM join_requests WHERE group_id=? AND user_id=?").get('g1','user-b');
assert(req,'join request stored');
db.prepare("INSERT OR IGNORE INTO group_members(group_id,profile_id,user_id,label) VALUES(?,?,?,?)").run('g1',req.profile_id,req.user_id,req.name);
db.prepare("DELETE FROM join_requests WHERE group_id=? AND user_id=?").run('g1','user-b');
const members=db.prepare("SELECT profile_id FROM group_members WHERE group_id=? ORDER BY profile_id").all('g1').map(r=>r.profile_id);
assert.deepEqual(members,['prof-a','prof-b'],'both users in private group');
// private group not visible to outsider query shape
const vis=db.prepare("SELECT g.id FROM groups g LEFT JOIN group_members m ON m.group_id=g.id AND m.user_id=? WHERE g.visibility='public' OR m.user_id IS NOT NULL OR g.owner_user_id=?").all('user-c','user-c');
assert.equal(vis.length,0,'private group hidden from outsider');
// private profile data
db.prepare("INSERT INTO user_data(user_id,data) VALUES(?,?)").run('user-a',JSON.stringify({progress:{x:1}}));
assert(JSON.parse(db.prepare("SELECT data FROM user_data WHERE user_id=?").get('user-a').data).progress.x===1);
console.log('groups D1 tests OK');
