'use strict';
/* ---- Server-authoritative Groups (SQLite / D1 via /api/groups) ---- */
var groupState={loaded:false,loading:false,me:null,myGroups:[],pendingGroups:[],publicGroups:[],error:''};
var PENDING_INVITE_KEY='progression-pending-invite-v1';
function hiddenGroupIds(){return (typeof prefs!=='undefined'&&Array.isArray(prefs.hiddenGroups))?prefs.hiddenGroups:[]}
function setGroupHidden(id,hidden){
  if(typeof prefs==='undefined')return;
  var list=hiddenGroupIds().filter(function(x){return x!==id});
  if(hidden)list.push(id);
  prefs.hiddenGroups=list;
  savePrefs();
  if(window.pushPrivate)pushPrivate();
}
function isSignedIn(){return !!(groupState.me||(typeof prefs!=='undefined'&&(prefs.accountId||prefs.googleUser)))}
function setGroupsMsg(text){var el=document.getElementById('groups-msg');if(el)el.textContent=text||''}
function confirmDanger(title,body,confirmLabel,onConfirm){
  var old=document.getElementById('confirm-modal');if(old)old.remove();
  var wrap=document.createElement('div');wrap.id='confirm-modal';
  wrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  wrap.innerHTML='<div role="alertdialog" aria-modal="true" style="background:var(--surface,#fffdf7);color:var(--text);border-radius:14px;max-width:420px;width:100%;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.3)">'
    +'<h3 style="margin:0 0 8px"></h3><p class="muted" style="margin:0 0 16px"></p>'
    +'<div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn" type="button" id="confirm-cancel">Cancel</button>'
    +'<button class="btn" type="button" id="confirm-yes" style="background:#b3261e;color:#fff;border-color:#b3261e"></button></div></div>';
  wrap.querySelector('h3').textContent=plainDashes(title);
  wrap.querySelector('p').textContent=plainDashes(body);
  wrap.querySelector('#confirm-yes').textContent=confirmLabel||'Delete';
  document.body.appendChild(wrap);
  function close(){wrap.remove()}
  wrap.querySelector('#confirm-cancel').addEventListener('click',close);
  wrap.addEventListener('click',function(ev){if(ev.target===wrap)close()});
  wrap.querySelector('#confirm-yes').addEventListener('click',function(){close();onConfirm()});
  wrap.querySelector('#confirm-cancel').focus();
}
function memberStatsText(m){
  var map={}, metaSrc={};
  if(groupState.me&&m.accountId===groupState.me){
    map=progress;metaSrc=meta;
  }else if(m.sharing){
    (Array.isArray(m.progress)?m.progress:[]).forEach(function(k){map[k]=true});
    metaSrc=m.meta||{};
  }else{
    return null;
  }
  var st=computeStats(map,metaSrc);
  var tot=universes.reduce(function(a,u){return a+st.per[u.id].total},0);
  return {pct:pct(st.totalDone,tot),score:st.score,done:st.totalDone,total:tot};
}
function memberDisplayLabel(m){
  if(groupState.me&&m.accountId===groupState.me)return (profile.name||m.displayName||'You')+' (you)';
  if(m.sharing)return m.displayName||('Member '+String(m.accountId||'').slice(0,6));
  return 'Member '+String(m.accountId||'').slice(0,6)+' (private)';
}
function inviteUrlFor(g){
  return location.origin+location.pathname+'#join-group='+encodeURIComponent(g.id)+':'+encodeURIComponent(g.inviteCode||'');
}
function openManageGroupsPanel(){
  var sp=document.getElementById('settings-panel');
  if(sp&&sp.hidden){var btn=document.getElementById('settings-open');if(btn)btn.click()}
  var gc=document.getElementById('settings-groups-community');
  if(gc)gc.open=true;
  var det=document.querySelector&&document.querySelector('details[aria-label="Groups"]');
  if(det){det.open=true;if(det.scrollIntoView)det.scrollIntoView({behavior:'smooth',block:'start'})}
}
function refreshGroups(){
  if(!/^https?:$/.test(location.protocol)||typeof fetch!=='function')return Promise.resolve();
  if(!isSignedIn()){
    groupState={loaded:false,loading:false,me:null,myGroups:[],pendingGroups:[],publicGroups:[],error:''};
    renderAllGroupViews();
    return Promise.resolve();
  }
  groupState.loading=true;groupState.error='';
  return fetch('/api/groups',{headers:{accept:'application/json'}})
    .then(function(r){return r.text().then(function(t){var d=null;try{d=JSON.parse(t)}catch(e){}return {ok:r.ok,status:r.status,d:d}})})
    .then(function(res){
      groupState.loading=false;
      if(res.ok&&res.d&&res.d.ok){
        groupState.loaded=true;
        groupState.me=res.d.me||groupState.me;
        groupState.myGroups=Array.isArray(res.d.myGroups)?res.d.myGroups:[];
        groupState.pendingGroups=Array.isArray(res.d.pendingGroups)?res.d.pendingGroups:[];
        groupState.publicGroups=Array.isArray(res.d.publicGroups)?res.d.publicGroups:[];
        groupState.error='';
      }else if(res.status===401){
        groupState.loaded=false;groupState.me=null;groupState.myGroups=[];groupState.pendingGroups=[];groupState.publicGroups=[];
      }else{
        groupState.error=(res.d&&res.d.error)||('Could not load groups (HTTP '+res.status+').');
      }
      renderAllGroupViews();
    })
    .catch(function(){
      groupState.loading=false;
      groupState.error='Could not reach groups backend.';
      renderAllGroupViews();
    });
}
function groupAction(payload,btn,okMessage){
  if(btn)btn.disabled=true;
  setGroupsMsg('Working…');
  return fetch('/api/groups',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)})
    .then(function(r){return r.text().then(function(t){var d=null;try{d=JSON.parse(t)}catch(e){}return {ok:r.ok,status:r.status,d:d}})})
    .then(function(res){
      if(btn)btn.disabled=false;
      if(!res.ok||!res.d||!res.d.ok){
        setGroupsMsg((res.d&&res.d.error)||('Action failed (HTTP '+res.status+') - please try again.'));
        return res.d||{ok:false};
      }
      if(okMessage)setGroupsMsg(typeof okMessage==='function'?okMessage(res.d):okMessage);
      return refreshGroups().then(function(){return res.d});
    })
    .catch(function(){
      if(btn)btn.disabled=false;
      setGroupsMsg('Network error - please try again.');
      return {ok:false};
    });
}
function renderManageGroups(){
  var el=document.getElementById('groups');if(!el)return;
  var createBar=document.getElementById('group-create-bar');
  if(!isSignedIn()){
    if(createBar)createBar.hidden=true;
    el.innerHTML='<p class="empty">Sign in with Google or Facebook above to create or join groups.</p>';
    return;
  }
  if(createBar)createBar.hidden=false;
  if(groupState.error&&!groupState.myGroups.length){
    el.innerHTML='<p class="muted">'+esc(groupState.error)+'</p><p><button type="button" class="btn" data-group-retry><span class="ms" aria-hidden="true">refresh</span> Retry</button></p>';
    return;
  }
  if(groupState.loading&&!groupState.loaded){
    el.innerHTML='<p class="muted">Loading groups…</p>';
    return;
  }
  var hidden=hiddenGroupIds();
  var html='';
  if(groupState.myGroups.length){
    html+='<h4>Your groups ('+groupState.myGroups.length+')</h4>';
    html+=groupState.myGroups.map(function(g){
      var membersHtml=(g.members||[]).map(function(m){
        var st=memberStatsText(m);
        var pctTxt=st?(' · '+st.pct+'%'):'';
        var roleTag=m.role==='owner'?' ★':'';
        var kickBtn=(g.isOwner&&m.accountId!==groupState.me)?' <button type="button" class="btn iconbtn" style="width:28px;height:28px;min-width:28px;min-height:28px" data-group-kick="'+esc(g.id)+'" data-account="'+esc(m.accountId)+'" aria-label="Remove member"><span class="ms" aria-hidden="true" style="font-size:16px">close</span></button>':'';
        return '<span class="chip">'+esc(memberDisplayLabel(m)+roleTag+pctTxt)+kickBtn+'</span>';
      }).join(' ');
      var reqHtml=(g.isOwner&&g.requests&&g.requests.length)?'<div style="margin:8px 0"><strong>Join requests:</strong> '+g.requests.map(function(r){
        var rName=r.displayName||('User '+String(r.accountId||'').slice(0,6));
        return '<span class="chip">'+esc(rName)+' <button type="button" class="btn" data-group-approve="'+esc(g.id)+'" data-account="'+esc(r.accountId)+'">Approve</button> <button type="button" class="btn" data-group-reject="'+esc(g.id)+'" data-account="'+esc(r.accountId)+'">Reject</button></span>';
      }).join(' ')+'</div>':'';
      var showOnMain=hidden.indexOf(g.id)===-1;
      var visLabel=g.visibility==='public'?'Public':'Private';
      var modeLabel=g.joinMode==='approval'?'Approval required':'Invite link joins';
      return '<div class="personcard" style="padding:10px;margin-bottom:8px">'
        +'<div><strong>'+esc(g.name)+'</strong> <span class="muted">('+visLabel+' · '+modeLabel+' · '+(g.members||[]).length+' '+(g.members.length===1?'person':'people')+(g.isOwner?' · Owner':'')+')</span></div>'
        +'<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap;align-items:center">'
        +'<label class="checkline" style="display:inline-flex;margin:0"><input type="checkbox" data-group-show="'+esc(g.id)+'" '+(showOnMain?'checked':'')+'> <span>Show in My Groups</span></label>'
        +(g.inviteCode?'<button type="button" class="btn" data-group-invite="'+esc(g.id)+'"><span class="ms" aria-hidden="true">link</span> Copy invite link</button>':'')
        +(g.isOwner?'<button type="button" class="btn" data-group-rotate="'+esc(g.id)+'" title="Invalidate old invite links"><span class="ms" aria-hidden="true">refresh</span> New link</button>':'')
        +(g.isOwner?'<button type="button" class="btn" data-group-toggle-vis="'+esc(g.id)+'">'+(g.visibility==='public'?'Make private':'Make public')+'</button>':'')
        +(g.isOwner?'<button type="button" class="btn" data-group-toggle-mode="'+esc(g.id)+'">'+(g.joinMode==='approval'?'Switch to invite joins':'Require approval')+'</button>':'')
        +'<button type="button" class="btn" data-group-leave="'+esc(g.id)+'">Leave group</button>'
        +(g.isOwner?'<button type="button" class="btn" data-group-delete="'+esc(g.id)+'">Delete group</button>':'')
        +'</div>'
        +'<div style="margin:8px 0">'+(membersHtml||'<span class="muted">No members.</span>')+'</div>'
        +reqHtml
        +'</div>';
    }).join('');
    if(groupState.myGroups.length>1){
      html+='<p style="margin:8px 0"><button type="button" class="btn" data-group-leave-all>Leave all groups</button></p>';
    }
  }else{
    html+='<p class="empty">You are not in any groups yet. Create one above or join a public group below.</p>';
  }
  if(groupState.pendingGroups.length){
    html+='<h4>Pending join requests ('+groupState.pendingGroups.length+')</h4>';
    html+=groupState.pendingGroups.map(function(pg){
      return '<div class="personcard" style="padding:8px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
        +'<span><strong>'+esc(pg.name)+'</strong> <span class="muted">(awaiting owner approval)</span></span>'
        +'<button type="button" class="btn" data-group-cancel-req="'+esc(pg.id)+'">Cancel request</button></div>';
    }).join('');
  }
  if(groupState.publicGroups.length){
    html+='<h4>Discover public groups ('+groupState.publicGroups.length+')</h4>';
    html+=groupState.publicGroups.map(function(pg){
      var actionBtn=pg.hasRequested
        ?'<span class="muted">Request sent</span>'
        :(pg.joinMode==='approval'
          ?'<button type="button" class="btn" data-group-request="'+esc(pg.id)+'">Request to join</button>'
          :'<button type="button" class="btn" data-group-join-public="'+esc(pg.id)+'">Join group</button>');
      return '<div class="personcard" style="padding:8px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
        +'<span><strong>'+esc(pg.name)+'</strong> <span class="muted">(🌐 Public · '+pg.memberCount+' '+(pg.memberCount===1?'person':'people')+')</span></span>'
        +actionBtn+'</div>';
    }).join('');
  }
  el.innerHTML=html;
}
function renderMyGroups(){
  var wrap=document.getElementById('main-groups');
  var body=document.getElementById('main-groups-body');
  var countEl=document.getElementById('main-groups-count');
  if(!wrap||!body)return;
  wrap.hidden=false;
  if(!isSignedIn()){
    if(countEl)countEl.textContent='';
    body.innerHTML='<p class="muted">Sign in to view your groups. <button type="button" class="btn" data-open-manage-groups><span class="ms" aria-hidden="true">settings</span> Manage Groups</button></p>';
    return;
  }
  var hidden=hiddenGroupIds();
  var visible=groupState.myGroups.filter(function(g){return hidden.indexOf(g.id)===-1});
  if(countEl)countEl.textContent=visible.length?(visible.length+' '+(visible.length===1?'group':'groups')):'';
  if(!visible.length){
    body.innerHTML='<p class="muted">'+(groupState.myGroups.length?'All your groups are hidden from My Groups.':'No groups yet.')+' <button type="button" class="btn" data-open-manage-groups><span class="ms" aria-hidden="true">settings</span> Manage Groups</button></p>';
    return;
  }
  body.innerHTML=visible.map(function(g){
    var rows=(g.members||[]).map(function(m){
      var st=memberStatsText(m);
      var pctTxt=st?(st.pct+'% · ★ '+st.score.toLocaleString()):'Not sharing';
      var viewBtn=(m.sharing&&m.accountId!==groupState.me)?' <button class="btn" type="button" data-view-member="'+esc(g.id)+'" data-account="'+esc(m.accountId)+'" style="min-height:30px;padding:0 12px;font-size:12px"><span class="ms" aria-hidden="true" style="font-size:16px">visibility</span> View</button>':'';
      return '<li><span>'+esc(memberDisplayLabel(m))+viewBtn+'</span><span>'+esc(pctTxt)+'</span></li>';
    }).join('');
    return '<div class="personcard" style="padding:10px;margin:8px 0">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
      +'<strong>'+esc(g.name)+'</strong><span class="muted">'+(g.members||[]).length+' '+(g.members.length===1?'person':'people')+'</span></div>'
      +'<ul class="personstats">'+rows+'</ul></div>';
  }).join('')+'<p style="margin:8px 0 0"><button type="button" class="btn" data-open-manage-groups><span class="ms" aria-hidden="true">settings</span> Manage Groups</button></p>';
}
function renderAllGroupViews(){
  renderManageGroups();
  renderMyGroups();
  if(typeof ALGO_NOTES!=='undefined'&&typeof renderRecommendations==='function')renderRecommendations();
}
function renderGroups(){renderAllGroupViews()}

function slugify(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'list'}
var CATMAP={'saga':'saga-progress','scripture':'scripture-progress','topic':'topic-progress','place':'place-progress','music':'music-rock','music - rock':'music-rock','music - pop & soul':'music-pop','music - jazz & blues':'music-jazz','music - country':'music-country','music - classical':'music-classical','board games':'board-games-progress','tv / streaming':'tv-progress','tv':'tv-progress'};
function parseUpload(text){
  text=String(text||'').trim();if(!text)throw new Error('Nothing to add: choose a file or paste a list.');
  var name='',cat='saga-progress',desc='',dims={};
  function addItem(dim,title,year){dim=dim||'Items';title=String(title||'').trim();if(!title)return;(dims[dim]=dims[dim]||[]).push({id:slugify(title)+'-'+(dims[dim].length+1),title:title,year:year?parseInt(year,10)||null:null,type:'item',order:dims[dim].length+1})}
  if(text[0]==='{'){var j=JSON.parse(text);name=j.name;desc=j.description||'';
    cat=CATMAP[String(j.category||'Saga').toLowerCase()]||null;if(!cat)throw new Error('category must be Saga, Scripture, Topic, Place, Music, Board Games, or TV / Streaming.');
    (j.dimensions||[]).forEach(function(d){(d.items||d.entries||[]).forEach(function(it){addItem(d.name,it.title,it.year);var arr=dims[d.name||'Items'];var made=arr[arr.length-1];['tracks','chapters','episodes','subitems'].forEach(function(k){if(Array.isArray(it[k]))made[k]=it[k].map(function(c,i){return{id:c.id||slugify(c.title||k)+'-'+(i+1),title:c.title||String(c),year:c.year||null}})})})});
    if(!Object.keys(dims).length&&(j.items||j.entries)){(j.items||j.entries).forEach(function(it){addItem('Items',it.title,it.year)})}
  }else if(/^list_name\s*,/i.test(text)){var lines=text.split(/\r?\n/).slice(1);
    lines.forEach(function(ln){if(!ln.trim())return;var p=ln.split(',').map(function(x){return x.trim()});
      if(p.length<4)throw new Error('CSV rows need: list_name,category,dimension,title,year');
      name=name||p[0];cat=CATMAP[(p[1]||'Saga').toLowerCase()]||cat;addItem(p[2],p.slice(3,p.length-(p.length>4?1:0)).join(','),p.length>4?p[p.length-1]:null)});
  }else{var dim='Items';text.split(/\r?\n/).forEach(function(ln){ln=ln.trim();if(!ln)return;
    if(ln.indexOf('##')===0){dim=ln.slice(2).trim()||'Items'}
    else if(ln[0]==='#'){name=name||ln.slice(1).trim()}
    else if(/^category:/i.test(ln)){var c=CATMAP[ln.slice(9).trim().toLowerCase()];if(!c)throw new Error('Unknown category: '+ln.slice(9).trim());cat=c}
    else{var m=ln.replace(/^[-*]\s*/,'').match(/^(.*?)(?:\s*\((\d{3,4})\))?$/);addItem(dim,m[1],m[2])}})}
  if(!name&&Object.keys(dims).length)name='My Custom List'; /* no template: one item per line */
  if(!name)throw new Error('List needs a name (JSON "name", CSV list_name, or "# Name" first line).');
  var dimArr=Object.keys(dims).map(function(k){return{id:slugify(k),name:k,entries:dims[k]}});
  if(!dimArr.length||!dimArr[0].entries.length)throw new Error('No items found. Check the format.');
  return{id:'custom-'+slugify(name),name:name,description:desc||'Uploaded list (local/group only).',domains:[cat],dimensions:dimArr,custom:true};
}
function saveCustom(u){var l=[];try{l=JSON.parse(localStorage.getItem('progression-custom-lists-v1')||'[]')}catch(e){}
  l=l.filter(function(x){return x.id!==u.id});l.push(u);localStorage.setItem('progression-custom-lists-v1',JSON.stringify(l));
  applyCustomList(u);
  var enableId=(u.extendsCatalog&&universes.some(function(x){return x.id===u.extendsCatalog}))?u.extendsCatalog:u.id;
  if(prefs.enabledCatalogs.indexOf(enableId)<0)prefs.enabledCatalogs.push(enableId);
  if(prefs.catalogOrder.indexOf(enableId)<0)prefs.catalogOrder.push(enableId);
  (u.dimensions||[]).forEach(function(d){if(prefs.hiddenDimensions)delete prefs.hiddenDimensions[enableId+'/'+d.id]});
  savePrefs();
  /* Sync it now: without this, the next private pull replaced local
     custom lists/prefs with the older server copy and a just-added
     API list (e.g. Louis Armstrong albums) vanished / was disabled. */
  if(typeof window!=='undefined'&&window.pushPrivate)window.pushPrivate();
  return enableId}
/* After adding, open the list: a new list otherwise lands at the far
   end of the My Catalogs tab scroller, unselected, behind Settings,
   which reads as "added but I don't see it". */
function openAddedList(id){
  if(!id)return;
  var u=universes.filter(function(x){return x.id===id})[0];if(!u)return;
  if(prefs.enabledCatalogs.indexOf(id)<0)prefs.enabledCatalogs.push(id);
  currentDomain='all';var db=document.getElementById('domains-btn');if(db)db.value='all';
  current=id;viewMode='items';
  expandMyCatalogs();
  var panel=document.getElementById('settings-panel');
  if(panel&&!panel.hidden){var cb=document.getElementById('settings-close');if(cb&&cb.click)cb.click();else panel.hidden=true}
  render();
  var target=document.getElementById('lists-header')||document.getElementById('summary');
  if(target&&target.scrollIntoView)target.scrollIntoView({behavior:'smooth',block:'start'});
}
/* Union local + server custom lists by id, merging sublist entries,
   so a pull can never erase a list added on this device before it
   synced (or vice versa). Local copy wins on name/description. */
function mergeCustomLists(local,server){
  var byId={},out=[];
  (server||[]).concat(local||[]).forEach(function(u){
    if(!u||!u.id)return;
    if(!byId[u.id]){byId[u.id]=u;out.push(u);return}
    var base=byId[u.id];
    base.dimensions=base.dimensions||[];
    (u.dimensions||[]).forEach(function(d){
      var dim=base.dimensions.filter(function(x){return x.id===d.id||String(x.name).toLowerCase()===String(d.name).toLowerCase()})[0];
      if(!dim){dim={id:d.id||slugify(d.name),name:d.name,entries:[]};base.dimensions.push(dim)}
      dim.entries=dim.entries||dim.items||[];
      (d.entries||d.items||[]).forEach(function(e){
        var dup=dim.entries.some(function(x){return (e.apiId&&x.apiId&&e.apiId===x.apiId)||(String(x.title).toLowerCase()===String(e.title).toLowerCase()&&(!e.year||!x.year||String(x.year)===String(e.year)))});
        if(!dup)dim.entries.push(e)});
    });
  });
  return out}
function renderCustom(){var el=document.getElementById('custom-lists');if(!el)return;var l=[];try{l=JSON.parse(localStorage.getItem('progression-custom-lists-v1')||'[]')}catch(e){}
  el.innerHTML=l.length?'<p class="muted">Your uploaded lists (local only):</p>'+l.map(function(u){
    return '<p>'+esc(u.name)+' <button class="btn" type="button" data-custom-share="'+esc(u.id)+'"><span class="ms" aria-hidden="true">link</span> Copy group share link</button> <button class="btn" type="button" data-custom-del="'+esc(u.id)+'"><span class="ms" aria-hidden="true">delete</span> Delete</button></p>'}).join(''):'';
  (el.querySelectorAll?el.querySelectorAll('[data-custom-del]'):[]).forEach(function(b){b.addEventListener('click',function(){
    var u=l.filter(function(x){return x.id===b.getAttribute('data-custom-del')})[0];
    var n=u?u.dimensions.reduce(function(a,d){return a+(d.entries||d.items||[]).length},0):0;
    confirmDanger('Delete list?','Delete "'+(u?u.name:'this list')+'" ('+n+' items) from this browser? This cannot be undone.','Delete list',function(){
      var l2=JSON.parse(localStorage.getItem('progression-custom-lists-v1')||'[]').filter(function(x){return x.id!==b.getAttribute('data-custom-del')});
      localStorage.setItem('progression-custom-lists-v1',JSON.stringify(l2));location.reload()})})});
  (el.querySelectorAll?el.querySelectorAll('[data-custom-share]'):[]).forEach(function(b){b.addEventListener('click',function(){
    var u=l.filter(function(x){return x.id===b.getAttribute('data-custom-share')})[0];
    var link=location.origin+location.pathname+'#add-list='+btoa(unescape(encodeURIComponent(JSON.stringify(u))));
    if(navigator.clipboard)navigator.clipboard.writeText(link);
    document.getElementById('upload-msg').textContent='Share link copied: anyone in your group who opens it gets this list locally.'})})}
(function(){var add=document.getElementById('upload-add');if(!add)return;renderCustom();
  document.getElementById('upload-template').addEventListener('click',function(){
    var t=JSON.stringify({name:'My List',category:'Saga',description:'Optional',dimensions:[{name:'Books',items:[{title:'First Book',year:2001},{title:'Second Book',year:2003}]}]},null,2);
    var a=document.createElement('a');a.href='data:application/json;charset=utf-8,'+encodeURIComponent(t);a.download='progression-list-template.json';a.click()});
  add.addEventListener('click',function(){var msg=document.getElementById('upload-msg');
    function done(text){try{var u=parseUpload(text);saveCustom(u);msg.textContent='Added "'+u.name+'"; opening it below.';renderCustom();openAddedList(u.extendsCatalog||u.id)}catch(e){msg.textContent='Could not add: '+e.message}}
    var f=document.getElementById('upload-file').files[0];
    if(f){var r=new FileReader();r.onload=function(){done(r.result)};r.readAsText(f)}
    else done(document.getElementById('upload-paste').value)})})();


/* API List Add: search TVmaze / MusicBrainz / Open Library /
   The Board Game Database (Wikidata fallback) via
   /api/api-search and add picked results to a custom (local/group)
   list. Entries keep their type (tv/album/book/board game) so the by-episode /
   by-song toggles expand them like catalog entries. Album titles are
   stored "Artist - Album" so the songs lookup finds the artist.
   New list names are forced to Title Case. Picks that fit an existing
   catalog are recommended for it (e.g. Donald Duck -> Disney): choosing
   the catalog stores a local overlay (extendsCatalog) merged into that
   catalog on load, so the shared catalog itself is never changed;
   keeping a new list of its own is always the default. */
var apiAddResults=[];
function titleCaseListName(name){
  var small={a:1,an:1,the:1,and:1,or:1,but:1,of:1,in:1,on:1,at:1,to:1,for:1,with:1,by:1,from:1,as:1,vs:1};
  var s=String(name||'').trim().replace(/\s+/g,' ');
  if(!s)return s;
  var allCaps=s===s.toUpperCase()&&/[A-Z]/.test(s);
  var words=s.split(' ');
  return words.map(function(w,i){
    if(small[w.toLowerCase()]&&i>0&&i<words.length-1&&!/:$/.test(words[i-1]))return w.toLowerCase();
    return w.replace(/[A-Za-z][A-Za-z']*/g,function(part){
      if(!allCaps&&/^[A-Z]{2,}$/.test(part))return part; /* keep OK, TV, USA */
      if(!allCaps&&/[a-z]/.test(part)&&/[A-Z]/.test(part.slice(1)))return part; /* keep McDonald */
      return part.toLowerCase().split("'").map(function(seg,k){
        if(!seg||(k>0&&seg.length===1))return seg; /* don't, it's */
        return seg.charAt(0).toUpperCase()+seg.slice(1)}).join("'")});
  }).join(' ')}
function applyCustomList(u){if(!u||!u.id)return null;
  var list=(typeof DATA!=='undefined'&&DATA.universes)||(typeof universes!=='undefined'?universes:[]);
  var target=u.extendsCatalog?list.filter(function(x){return x.id===u.extendsCatalog&&x.id!==u.id})[0]
    :list.filter(function(x){return x.id===u.id&&x!==u})[0];
  if(!target){if(!list.some(function(x){return x.id===u.id}))list.push(u);return u}
  target.dimensions=target.dimensions||[];
  (u.dimensions||[]).forEach(function(d){
    var dim=target.dimensions.filter(function(x){return x.id===d.id||String(x.name).toLowerCase()===String(d.name).toLowerCase()})[0];
    if(!dim){dim={id:d.id||slugify(d.name),name:d.name,entries:[]};target.dimensions.push(dim)}
    dim.entries=dim.entries||dim.items||[];
    (d.entries||d.items||[]).forEach(function(e){
      var dup=dim.entries.some(function(x){
        return (e.apiId&&x.apiId&&e.apiId===x.apiId)
          ||(String(x.title).toLowerCase()===String(e.title).toLowerCase()
             &&(!e.year||!x.year||String(x.year)===String(e.year)))});
      if(dup)return;
      var copy={};Object.keys(e).forEach(function(k){copy[k]=e[k]});
      copy.order=dim.entries.length+1;copy.localAddition=true;
      dim.entries.push(copy)})});
  return target}
var API_ADD_CATALOG_HINTS={
  'disney':['donald duck','mickey mouse','minnie mouse','daisy duck','goofy','ducktales','darkwing duck','chip and dale','chip n dale','scrooge mcduck','huey dewey and louie','disney'],
  'pixar':['pixar','toy story','finding nemo','finding dory','monsters inc','the incredibles','inside out','ratatouille','wall e','coco'],
  'marvel':['marvel','avengers','spider man','iron man','captain america','captain marvel','black panther','guardians of the galaxy','x men','wolverine','deadpool','thor','hulk'],
  'dc':['batman','superman','wonder woman','justice league','dc comics','the joker','aquaman','the flash','green lantern'],
  'star-wars':['star wars','mandalorian','jedi','skywalker','clone wars','ahsoka','andor'],
  'star-trek':['star trek','deep space nine','starfleet'],
  'harry-potter':['harry potter','hogwarts','fantastic beasts'],
  'lord-of-the-rings':['lord of the rings','the hobbit','middle earth','rings of power'],
  'doctor-who':['doctor who','tardis'],
  'james-bond':['james bond','007'],
  'nintendo':['nintendo','mario','zelda','pokemon','kirby','metroid','donkey kong'],
  'studio-ghibli':['ghibli','totoro','spirited away','ponyo','howls moving castle'],
  'final-fantasy':['final fantasy'],
  'kingdom-hearts':['kingdom hearts'],
  'narnia':['narnia'],
  'percy-jackson':['percy jackson'],
  'blizzard':['warcraft','starcraft','diablo','overwatch','hearthstone'],
  'catan':['catan','settlers of catan'],
  'ticket-to-ride':['ticket to ride']};
function apiAddNorm(s){var t=String(s||'').toLowerCase();
  if(t.normalize)t=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return ' '+t.replace(/[^a-z0-9]+/g,' ').trim()+' '}
function apiAddRecommendCatalogs(query,picked){
  /* Subtitles are deliberately excluded: a TV network/streamer in the
     subtitle ("Disney+ · Ended") is not the franchise, and must not
     recommend Disney for Star Wars: The Clone Wars. */
  var texts=[query];
  (picked||[]).forEach(function(r){texts.push(r.title,r.artist)});
  var hay=apiAddNorm(texts.join(' '));
  if(hay.trim().length<2)return[];
  var pickedTitles={};
  (picked||[]).forEach(function(r){pickedTitles[apiAddNorm(r.title).trim()]=r});
  var out=[];
  (typeof universes!=='undefined'?universes:[]).forEach(function(u){
    if(u.custom)return;
    var score=0,reason='',already=0,alreadyTitles=[];
    (API_ADD_CATALOG_HINTS[u.id]||[]).forEach(function(h){
      if(score<10&&hay.indexOf(apiAddNorm(h))!==-1){score=10;reason='matches '+titleCaseListName(h)}});
    [u.name,String(u.name).replace(/\s*\([^)]*\)\s*/g,' ').replace(/,.*$/,'').replace(/^the\s+/i,'')]
      .forEach(function(n){var nn=apiAddNorm(n);
        if(score<8&&nn.trim().length>=3&&hay.indexOf(nn)!==-1){score=8;reason='matches '+u.name}});
    /* Exact title+year already in the catalog outranks franchise hints:
       both Clone Wars series already live in Star Wars, so API List Add
       dedupes them there instead of adding duplicates. */
    if((picked||[]).length)(u.dimensions||[]).forEach(function(d){
      (d.entries||[]).forEach(function(e){
        var t=apiAddNorm(String(e.title).replace(/\s*\([^)]*\)\s*$/,'')).trim();
        var r=t&&pickedTitles[t];
        if(r&&(!r.year||!e.year||String(e.year)===String(r.year))){
          already++;alreadyTitles.push(e.title)}})});
    if(already){score=20+already;reason='already lists '+alreadyTitles.join(', ')}
    if(score)out.push({id:u.id,name:u.name,score:score,reason:reason,
      alreadyListed:already,allAlready:!!(picked||[]).length&&already>=(picked||[]).length})});
  return out.sort(function(a,b){return b.score-a.score||a.name.localeCompare(b.name)}).slice(0,3)}
var API_ADD_DIM_NAMES={movie:'Movies',tv:'TV / Streaming',book:'Books',comic:'Comic Books / Graphic Novels',shortstory:'Short Stories',videogame:'Video Games',boardgame:'Games',album:'Albums',scripture:'Scripture',play:'Plays',place:'Places'};
var API_ADD_DOMAINS={movie:'saga-progress',tv:'tv-progress',book:'saga-progress',comic:'saga-progress',shortstory:'saga-progress',videogame:'saga-progress',boardgame:'board-games-progress',album:'music-rock',scripture:'scripture-progress',play:'saga-progress',place:'place-progress'};
function apiAddDimName(source){return API_ADD_DIM_NAMES[source]||'Books'}
function apiAddDomain(source){return API_ADD_DOMAINS[source]||'saga-progress'}
/* Existing catalogs that fit the searched category, so Add to can
   offer e.g. Board Games, Modern/Classic for a board game even when
   no franchise hint fires. Matched by the catalog's sublist names,
   plus its domain for the single-category domains. */
var API_ADD_DIM_MATCH={movie:['Movies','Movies & TV / Streaming','Classic Films','Sony Spider-Man Movies'],
  tv:['TV / Streaming','Movies & TV / Streaming'],book:['Books'],
  comic:['Comic Books','Comic Books / Graphic Novels'],shortstory:['Short Stories'],
  videogame:['Video Games'],boardgame:['Games'],
  album:['Albums','Albums / Works','Works'],
  scripture:['Old Testament','New Testament','Book of Mormon','Doctrine and Covenants','Pearl of Great Price','Scripture'],
  play:['Plays'],place:['Parks','Countries','States','Places']};
var API_ADD_DOMAIN_MATCH={boardgame:'board-games-progress',scripture:'scripture-progress',place:'place-progress'};
function apiAddCatalogMatchesSource(u,source){if(!u||u.custom)return false;
  var dom=API_ADD_DOMAIN_MATCH[source];
  if(dom&&(u.domains||[]).indexOf(dom)!==-1)return true;
  var names=API_ADD_DIM_MATCH[source]||[];
  return (u.dimensions||[]).some(function(d){return names.indexOf(d.name)!==-1})}
/* Sublist inside the target catalog the item belongs in, using the
   catalog's own sublist name (Games, Albums / Works, ...) so the
   local overlay merges into that sublist instead of adding a new one. */
function apiAddTargetDimName(catalog,source){
  var names=API_ADD_DIM_MATCH[source]||[];
  var dim=((catalog&&catalog.dimensions)||[]).filter(function(d){return names.indexOf(d.name)!==-1})[0];
  return dim?dim.name:apiAddDimName(source)}
function apiAddEntry(r,i){var title=r.type==='album'&&r.artist?r.artist+' - '+r.title:r.title;
  var e={id:slugify(title)+'-'+(i+1),title:title,year:r.year||null,type:r.type||'item',order:i+1,apiId:r.id};
  if(r.artist)e.artist=r.artist;
  if(r.genre)e.genre=r.genre; /* genre drives movements (Classical) vs songs/tracks */
  return e}
function apiAddBuildList(name,source,picked){
  name=titleCaseListName(name)||'My API List';
  return{id:'custom-'+slugify(name),name:name,
    description:'Added with API List Add (local/group only).',
    domains:[apiAddDomain(source)],
    dimensions:[{id:slugify(apiAddDimName(source)),name:apiAddDimName(source),
      entries:picked.map(apiAddEntry)}],custom:true}}
function apiAddCatalogOverlay(catalog,source){
  return{id:'custom-'+catalog.id+'-additions',name:catalog.name+' (My Additions)',
    description:'My local additions to '+catalog.name+' (added with API List Add; shared catalog unchanged).',
    domains:catalog.domains||[apiAddDomain(source)],dimensions:[],custom:true,
    extendsCatalog:catalog.id}}
function apiAddAppend(u,source,picked,dimNameOverride){
  var dimName=dimNameOverride||apiAddDimName(source);
  u.dimensions=u.dimensions||[];
  var dim=u.dimensions.filter(function(d){return d.name===dimName})[0];
  if(!dim){dim={id:slugify(dimName),name:dimName,entries:[]};u.dimensions.push(dim)}
  dim.entries=dim.entries||dim.items||[];
  var added=0;
  picked.forEach(function(r){var e=apiAddEntry(r,dim.entries.length);
    var dup=dim.entries.some(function(x){
      return (e.apiId&&x.apiId&&e.apiId===x.apiId)
        ||(String(x.title).toLowerCase()===e.title.toLowerCase()
           &&(!e.year||!x.year||String(x.year)===String(e.year)))});
    if(dup)return;
    dim.entries.push(e);added++});
  dim.entries.forEach(function(e,i){e.order=i+1});
  return added}
function apiAddNormalizeAppleAlbums(data){
  var rows=data&&Array.isArray(data.results)?data.results:[];
  var seen={},out=[];
  rows.forEach(function(r){
    if(!r||!r.collectionId||!r.collectionName||out.length>=20)return;
    var key=(r.collectionName+'|'+(r.artistName||'')).toLowerCase();
    if(seen[key])return;seen[key]=1;
    var y=Number(String(r.releaseDate||'').slice(0,4));
    out.push({id:'apple-'+r.collectionId,title:r.collectionName,
      year:y>=1000&&y<=2100?y:null,artist:r.artistName||'',
      subtitle:[r.artistName,r.primaryGenreName].filter(Boolean).join(' \u00b7 '),
      genre:r.primaryGenreName||'',type:'album'})});
  return out}
/* Items in picked that are not already in existingEntries (and not
   repeated inside picked), using the same duplicate rule as
   apiAddAppend. Only these newly added items are sent for approval. */
function apiAddFreshItems(existingEntries,picked){
  var seen={},out=[];
  (picked||[]).forEach(function(r){
    var title=r.type==='album'&&r.artist?r.artist+' - '+r.title:r.title;
    var key=(r.id||'')+'|'+title.toLowerCase()+'|'+(r.year||'');
    if(seen[key])return;seen[key]=1;
    var dup=(existingEntries||[]).some(function(x){
      return (r.id&&x.apiId&&r.id===x.apiId)
        ||(String(x.title).toLowerCase()===title.toLowerCase()
           &&(!r.year||!x.year||String(x.year)===String(r.year)))});
    if(!dup)out.push(r)});
  return out}
function apiAddExistingEntries(u){
  var out=[];(u&&u.dimensions||[]).forEach(function(d){
    (d.entries||d.items||[]).forEach(function(e){out.push(e)})});return out}
/* Automatically file the approval issue for an API add batch. Fire and
   forget: the local add already succeeded, so a failure here only
   updates the status line, never undoes the add. */
function sendApiAddIssue(payload,msg){
  if(!payload||!payload.items||!payload.items.length)return;
  if(!/^https?:$/.test(window.location.protocol)||typeof fetch!=='function')return;
  fetch('/api/api-add-issue',{method:'POST',keepalive:true,
    headers:{'content-type':'application/json'},body:JSON.stringify(payload)})
    .then(function(res){return res.json().catch(function(){return null})
      .then(function(data){return{ok:res.ok,status:res.status,data:data}})})
    .then(function(result){
      if(!msg)return;
      if(result.ok&&result.data&&result.data.ok&&result.data.url
          &&/^https:\/\/github\.com\//.test(result.data.url)){
        msg.innerHTML=esc(msg.textContent)+' Sent for maintainer approval: '
          +'<a href="'+esc(result.data.url)+'" target="_blank" rel="noopener">GitHub issue'
          +(result.data.number?' #'+esc(result.data.number):'')+'</a>'
          +(result.data.duplicate?' (already filed).':'.');
      }else if(result.status===401){
        msg.textContent+=' (Sign in to Progression to file the approval issue; your items stay in your local list only.)';
      }else if(result.status===429){
        msg.textContent+=' (Daily request limit reached, so no approval issue was filed; your list is still added.)';
      }else{
        msg.textContent+=' (Could not send the approval issue; your list is still added.)';
      }})
    .catch(function(){if(msg)msg.textContent+=
      ' (Could not send the approval issue; your list is still added.)'})}
function apiAddIssuePayload(source,targetKind,targetName,catalogId,query,items){
  return{source:source,targetKind:targetKind,targetName:targetName,
    catalogId:catalogId||'',query:query||'',
    items:(items||[]).map(function(r){return{title:r.title,year:r.year||null,
      type:r.type||'',artist:r.artist||'',genre:r.genre||'',
      subtitle:r.subtitle||'',apiId:r.id||''}})}}
function renderApiAddTargets(recs,source){var sel=document.getElementById('api-add-target');if(!sel)return;
  var prev=sel.value;
  var l=[];try{l=JSON.parse(localStorage.getItem('progression-custom-lists-v1')||'[]')}catch(e){}
  /* Every existing catalog is a valid Add to target, not just the
     recommended ones: a board game with no franchise hint must still
     be addable to Board Games, Modern. Category matches first
     (enabled catalogs ahead of the rest), then my lists, then all
     other catalogs. Choosing a catalog stores a local overlay. */
  var seen={};(recs||[]).forEach(function(r){seen[r.id]=1});
  var enabled=(typeof prefs!=='undefined'&&prefs&&Array.isArray(prefs.enabledCatalogs))?prefs.enabledCatalogs:null;
  function byEnabledThenName(a,b){
    var ea=enabled&&enabled.indexOf(a.id)!==-1?0:1,eb=enabled&&enabled.indexOf(b.id)!==-1?0:1;
    return ea-eb||String(a.name).localeCompare(String(b.name))}
  var catalogs=(typeof universes!=='undefined'?universes:[])
    .filter(function(u){return u&&!u.custom&&!seen[u.id]});
  var matching=catalogs.filter(function(u){return apiAddCatalogMatchesSource(u,source)}).sort(byEnabledThenName);
  var matchingIds={};matching.forEach(function(u){matchingIds[u.id]=1});
  var other=catalogs.filter(function(u){return !matchingIds[u.id]}).sort(byEnabledThenName);
  function catalogOpt(u){return '<option value="catalog:'+esc(u.id)+'">'+esc(u.name)+'</option>'}
  function group(label,opts){return opts?'<optgroup label="'+esc(label)+'">'+opts+'</optgroup>':''}
  sel.innerHTML='<option value="">New list (its own list)</option>'
    +group('Recommended existing catalog',(recs||[]).map(function(r){
      return '<option value="catalog:'+esc(r.id)+'">'+esc(r.name)+' (recommended existing catalog)</option>'}).join(''))
    +group('Existing catalogs for this category',matching.map(catalogOpt).join(''))
    +group('My lists',l.filter(function(u){return !u.extendsCatalog}).map(function(u){
      return '<option value="'+esc(u.id)+'">'+esc(u.name)+'</option>'}).join(''))
    +group('All other existing catalogs',other.map(catalogOpt).join(''));
  var opts=sel.options||[];for(var i=0;i<opts.length;i++)if(opts[i].value===prev){sel.value=prev;break}}
(function(){var btn=document.getElementById('api-add-search');if(!btn)return;
  var qEl=document.getElementById('api-add-q'),srcEl=document.getElementById('api-add-source'),
      resEl=document.getElementById('api-add-results'),msg=document.getElementById('api-add-msg'),
      recEl=document.getElementById('api-add-recommend'),
      addBtn=document.getElementById('api-add-add'),nameEl=document.getElementById('api-add-name');
  var autoName='';renderApiAddTargets([],srcEl.value);
  function picked(){return apiAddResults.filter(function(r,i){
    var c=resEl.querySelector('[data-api-pick="'+i+'"]');return c&&c.checked})}
  function refreshRecommend(){
    var recs=apiAddRecommendCatalogs(qEl.value,picked());
    renderApiAddTargets(recs,srcEl.value);
    if(!recEl)return;
    var top=recs[0];
    if(top&&top.allAlready){
      /* e.g. both Clone Wars series are already Star Wars catalog
         entries: adding via API would only duplicate them, so dedupe
         skips it. Seasons/episodes come from the by-episode toggle on
         the existing entries, not from re-adding the series. */
      recEl.innerHTML='<p class="muted">Already in <strong>'+esc(top.name)+'</strong> ('
        +esc(top.reason)+'), so API List Add will not add duplicates there. '
        +(srcEl.value==='tv'
          ?'For seasons &amp; episodes, turn on <strong>TV / Streaming by episode</strong> in List Controls, open '+esc(top.name)+' &rarr; TV / Streaming, and expand <strong>Episodes</strong> under the series.</p><p>'
            +'<button class="btn" type="button" data-api-enable-episodes>Turn on episodes</button> '
          :'</p><p>')
        +'<button class="btn" type="button" data-api-rec="">Keep as its own list</button></p>';
    }else{
      recEl.innerHTML=recs.length
        ?'<p class="muted">Recommended: this could go in '
          +recs.map(function(r){return '<strong>'+esc(r.name)+'</strong> ('+esc(r.reason)+')'}).join(', ')
          +'. Add it there, or keep it as its own new list.</p><p>'
          +recs.map(function(r){return '<button class="btn" type="button" data-api-rec="'+esc(r.id)+'">Add to '+esc(r.name)+'</button>'}).join(' ')
          +' <button class="btn" type="button" data-api-rec="">Keep as its own list</button></p>'
        :'';
    }
    recEl.querySelectorAll('[data-api-enable-episodes]').forEach(function(b){
      b.addEventListener('click',function(){
        if(typeof prefs!=='undefined'&&prefs){prefs.tvByEpisode=true;
          var cb=document.getElementById('pref-tv-by-episode');if(cb)cb.checked=true;
          if(typeof savePrefs==='function')savePrefs();
          if(window.pushPrivate)window.pushPrivate()}
        msg.textContent='Episodes on: open the catalog TV / Streaming list and expand Episodes under the series.';
        render()})});
    recEl.querySelectorAll('[data-api-rec]').forEach(function(b){
      b.addEventListener('click',function(){
        var target=document.getElementById('api-add-target');
        target.value=b.getAttribute('data-api-rec')?'catalog:'+b.getAttribute('data-api-rec'):'';
        msg.textContent=b.getAttribute('data-api-rec')
          ?'Will add to that catalog (your local additions) when you press Add selected.'
          :'Will create its own new list when you press Add selected.'})})}
  function syncAdd(){addBtn.disabled=!picked().length;refreshRecommend()}
  srcEl.addEventListener('change',refreshRecommend);
  nameEl.addEventListener('blur',function(){nameEl.value=titleCaseListName(nameEl.value)});
  function search(){var q=qEl.value.trim();if(q.length<2){msg.textContent='Type at least 2 characters to search.';return}
    msg.textContent='Searching\u2026';resEl.innerHTML='';apiAddResults=[];syncAdd();
    fetch('/api/api-search?source='+encodeURIComponent(srcEl.value)+'&q='+encodeURIComponent(q))
      .then(function(r){if(!r.ok)throw new Error(r.status);return r.json()})
      .then(function(d){
        /* Albums: MusicBrainz search sheds load (503) and the proxy
           can be throttled; if it came back empty, ask Apple Music
           directly from this browser (CORS-open, no key). */
        if(srcEl.value==='album'&&!(d.results||[]).length)
          return fetch('https://itunes.apple.com/search?term='+encodeURIComponent(q)
            +'&media=music&entity=album&limit=25&country=US')
            .then(function(r){if(!r.ok)throw new Error(r.status);return r.json()})
            .then(function(a){var rs=apiAddNormalizeAppleAlbums(a);
              return rs.length?{results:rs,credit:'Apple Music'}:d});
        return d})
      .catch(function(e){
        if(srcEl.value!=='album')throw e;
        return fetch('https://itunes.apple.com/search?term='+encodeURIComponent(q)
          +'&media=music&entity=album&limit=25&country=US')
          .then(function(r){if(!r.ok)throw new Error(r.status);return r.json()})
          .then(function(a){return{results:apiAddNormalizeAppleAlbums(a),credit:'Apple Music'}})})
      .then(function(d){apiAddResults=d.results||[];
        if(!nameEl.value||nameEl.value===autoName){autoName=titleCaseListName(q);nameEl.value=autoName}
        resEl.innerHTML=apiAddResults.length?apiAddResults.map(function(r,i){
          return '<label class="checkline"><input type="checkbox" data-api-pick="'+i+'"> <span>'
            +esc(r.type==='album'&&r.artist?r.artist+' - '+r.title:r.title)
            +(r.year?' ('+r.year+')':'')
            +(r.subtitle?' <span class="muted">'+esc(r.subtitle)+'</span>':'')+'</span></label>'}).join('')
          +'<p class="muted">Source: '+esc(d.credit||'')+'</p>'
          :'<p class="muted">No results. Try another search.</p>';
        msg.textContent=apiAddResults.length?apiAddResults.length+' result(s); check the ones to add.':'';
        resEl.querySelectorAll('[data-api-pick]').forEach(function(c){c.addEventListener('change',syncAdd)});
        refreshRecommend()})
      .catch(function(){msg.textContent='Search failed; try again in a moment.'})}
  btn.addEventListener('click',search);
  qEl.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();search()}});
  addBtn.addEventListener('click',function(){var sel=picked();if(!sel.length)return;var openId=null,issuePayload=null;
    var target=document.getElementById('api-add-target').value;
    if(target.indexOf('catalog:')===0){
      var catalog=universes.filter(function(x){return x.id===target.slice(8)})[0];
      if(!catalog){msg.textContent='That catalog is gone; pick New list.';return}
      var l=[];try{l=JSON.parse(localStorage.getItem('progression-custom-lists-v1')||'[]')}catch(e){}
      var overlay=l.filter(function(x){return x.extendsCatalog===catalog.id})[0]
        ||apiAddCatalogOverlay(catalog,srcEl.value);
      var fresh=sel.filter(function(r){
        return !(catalog.dimensions||[]).some(function(d){
          return (d.entries||[]).some(function(e){
            return (r.id&&e.apiId&&r.id===e.apiId)
              ||((plainDashes(e.title).toLowerCase()===plainDashes(r.title).toLowerCase()
                   ||plainDashes(e.title).toLowerCase()===plainDashes((r.artist?r.artist+' - ':'')+r.title).toLowerCase())
                  &&(!r.year||!e.year||String(e.year)===String(r.year)))})})});
      var freshNew=apiAddFreshItems(apiAddExistingEntries(overlay),fresh);
      var n=apiAddAppend(overlay,srcEl.value,fresh,apiAddTargetDimName(catalog,srcEl.value));openId=saveCustom(overlay);
      if(n)issuePayload=apiAddIssuePayload(srcEl.value,'catalog',catalog.name,catalog.id,qEl.value.trim(),freshNew);
      msg.textContent=n?('Added '+n+' item(s) to '+catalog.name+' (your local additions; shared catalog unchanged).')
        :('Already in '+catalog.name+'; nothing added (duplicates are skipped).'
          +(srcEl.value==='tv'?' For seasons & episodes, turn on TV / Streaming by episode in List Controls and expand Episodes under the series in '+catalog.name+'.':''));
    }else if(target){var l2=[];try{l2=JSON.parse(localStorage.getItem('progression-custom-lists-v1')||'[]')}catch(e){}
      var u=l2.filter(function(x){return x.id===target})[0];if(!u){msg.textContent='That list is gone; pick New list.';return}
      var fresh2=apiAddFreshItems(apiAddExistingEntries(u),sel);
      var n2=apiAddAppend(u,srcEl.value,sel);openId=saveCustom(u);
      if(n2)issuePayload=apiAddIssuePayload(srcEl.value,'existing-list',u.name,'',qEl.value.trim(),fresh2);
      msg.textContent=n2?('Added '+n2+' item(s) to "'+u.name+'".'):'Already in "'+u.name+'"; nothing added.';
    }else{var name=titleCaseListName(nameEl.value.trim()||qEl.value.trim()||'My API List');
      nameEl.value=name;
      var nu=apiAddBuildList(name,srcEl.value,sel);openId=saveCustom(nu);
      issuePayload=apiAddIssuePayload(srcEl.value,'new-list',nu.name,'',qEl.value.trim(),apiAddFreshItems([],sel));
      msg.textContent='Added "'+nu.name+'" ('+sel.length+' item(s)); opening it below.'}
    renderCustom();refreshRecommend();openAddedList(openId);sendApiAddIssue(issuePayload,msg)})})();
document.getElementById('group-create').addEventListener('click',function(){
  var input=document.getElementById('group-name'),name=input.value.trim();
  if(!name){input.focus();return}
  var vis=(document.getElementById('group-visibility')||{}).value||'private';
  var joinMode=(document.getElementById('group-join-mode')||{}).value||'invite';
  groupAction({action:'create',name:name,visibility:vis,joinMode:joinMode},this,function(d){
    input.value='';
    return 'Created group “'+(d.group&&d.group.name||name)+'”.';
  });
});
document.getElementById('groups-info-btn').addEventListener('click',function(ev){
  ev.preventDefault();ev.stopPropagation();
  var p=document.getElementById('groups-info');if(p)p.hidden=!p.hidden;
});
document.getElementById('groups').addEventListener('change',function(ev){
  var cb=ev.target.closest&&ev.target.closest('[data-group-show]');if(!cb)return;
  setGroupHidden(cb.dataset.groupShow,!cb.checked);
  renderMyGroups();
});
/* Shared by Manage Groups (data-group-leave-all) and Profile &
   Recovery (data-leave-all-groups) so both buttons stay wired to the
   same confirmation and server action. */
function leaveAllGroups(btn){
  confirmDanger('Leave all groups?','Leave all '+groupState.myGroups.length+' group(s)? You can Request to Join again later.','Leave all',function(){
    groupAction({action:'leave-all'},btn,'Left all groups.');
  });
}
if(document.addEventListener)document.addEventListener('click',function(ev){
  var btn=ev.target&&ev.target.closest&&ev.target.closest('[data-leave-all-groups]');
  if(btn)leaveAllGroups(btn);
});
document.getElementById('groups').addEventListener('click',function(ev){
  if(!ev.target||!ev.target.closest)return;
  var retry=ev.target.closest('[data-group-retry]');if(retry){refreshGroups();return}
  var del=ev.target.closest('[data-group-delete]');
  if(del){
    var dg=groupState.myGroups.filter(function(x){return x.id===del.dataset.groupDelete})[0];
    confirmDanger('Delete group?','Permanently delete “'+(dg?dg.name:'this group')+'” for all '+(dg?(dg.members||[]).length:0)+' member(s)? This cannot be undone.','Delete group',function(){
      groupAction({action:'delete',groupId:del.dataset.groupDelete},del,'Group deleted.');
    });
    return;
  }
  var leave=ev.target.closest('[data-group-leave]');
  if(leave){
    var lg=groupState.myGroups.filter(function(x){return x.id===leave.dataset.groupLeave})[0];
    var note=(lg&&lg.isOwner&&lg.members&&lg.members.length<=1)?' You are the only member, so this will delete the group.':(lg&&lg.isOwner?' Ownership will transfer to the next member.':'');
    confirmDanger('Leave group?','Leave “'+(lg?lg.name:'this group')+'”?'+note,'Leave group',function(){
      groupAction({action:'leave',groupId:leave.dataset.groupLeave},leave,'Left group.');
    });
    return;
  }
  var leaveAll=ev.target.closest('[data-group-leave-all]');
  if(leaveAll){leaveAllGroups(leaveAll);return}
  var kick=ev.target.closest('[data-group-kick]');
  if(kick){
    confirmDanger('Remove member?','Remove this member from the group?','Remove',function(){
      groupAction({action:'kick',groupId:kick.dataset.groupKick,accountId:kick.dataset.account},kick,'Member removed.');
    });
    return;
  }
  var approve=ev.target.closest('[data-group-approve]');
  if(approve){groupAction({action:'approve',groupId:approve.dataset.groupApprove,accountId:approve.dataset.account},approve,'Request approved.');return}
  var reject=ev.target.closest('[data-group-reject]');
  if(reject){groupAction({action:'reject',groupId:reject.dataset.groupReject,accountId:reject.dataset.account},reject,'Request rejected.');return}
  var cancelReq=ev.target.closest('[data-group-cancel-req]');
  if(cancelReq){groupAction({action:'cancel-request',groupId:cancelReq.dataset.groupCancelReq},cancelReq,'Request cancelled.');return}
  var joinPub=ev.target.closest('[data-group-join-public]');
  if(joinPub){groupAction({action:'join',groupId:joinPub.dataset.groupJoinPublic,displayName:profile.name},joinPub,'Joined group.');return}
  var reqJoin=ev.target.closest('[data-group-request]');
  if(reqJoin){groupAction({action:'request',groupId:reqJoin.dataset.groupRequest,displayName:profile.name},reqJoin,'Join request sent.');return}
  var rot=ev.target.closest('[data-group-rotate]');
  if(rot){
    confirmDanger('Generate new invite link?','Old invite links for this group will stop working.','Generate new link',function(){
      groupAction({action:'rotate-invite',groupId:rot.dataset.groupRotate},rot,'New invite link generated.');
    });
    return;
  }
  var togVis=ev.target.closest('[data-group-toggle-vis]');
  if(togVis){
    var vg=groupState.myGroups.filter(function(x){return x.id===togVis.dataset.groupToggleVis})[0];
    if(vg)groupAction({action:'update',groupId:vg.id,visibility:vg.visibility==='public'?'private':'public'},togVis,'Group visibility updated.');
    return;
  }
  var togMode=ev.target.closest('[data-group-toggle-mode]');
  if(togMode){
    var mg=groupState.myGroups.filter(function(x){return x.id===togMode.dataset.groupToggleMode})[0];
    if(mg)groupAction({action:'update',groupId:mg.id,joinMode:mg.joinMode==='approval'?'invite':'approval'},togMode,'Join mode updated.');
    return;
  }
  var inv=ev.target.closest('[data-group-invite]');
  if(inv){
    var ig=groupState.myGroups.filter(function(x){return x.id===inv.dataset.groupInvite})[0];
    if(!ig||!ig.inviteCode)return;
    var url=inviteUrlFor(ig);
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(url).then(function(){
        setGroupsMsg('Invite link copied for “'+ig.name+'”.');
        inv.innerHTML='<span class="ms" aria-hidden="true">check</span> Copied';
        setTimeout(function(){inv.innerHTML='<span class="ms" aria-hidden="true">link</span> Copy invite link'},2000);
      },function(){setGroupsMsg('Copy link: '+url)});
    }else{
      setGroupsMsg('Invite link: '+url);
    }
  }
});
document.getElementById('main-groups').addEventListener('click',function(ev){
  if(!ev.target||!ev.target.closest)return;
  if(ev.target.closest('[data-open-manage-groups]')){openManageGroupsPanel();return}
  var vb=ev.target.closest('[data-view-member]');
  if(vb){
    var g=groupState.myGroups.filter(function(x){return x.id===vb.dataset.viewMember})[0];
    var m=g&&(g.members||[]).filter(function(x){return x.accountId===vb.dataset.account})[0];
    if(!m||!m.sharing)return;
    var person={profileId:m.profileId||m.accountId,profile:{name:m.displayName||'Group member',city:m.city||'',region:m.region||''},progress:m.progress||[],meta:m.meta||{}};
    confirmDanger('View '+(person.profile.name||'this member')+' here?','Their progress loads read-only. Your own profile remains separate and unchanged.','View profile',function(){
      applyCloudProfile(person);
    });
  }
});
function parsePendingInvite(){
  var m=(location.hash||'').match(/#join-group=([^:&]+):([^&]+)/);
  if(m){
    var inv={groupId:decodeURIComponent(m[1]),inviteCode:decodeURIComponent(m[2])};
    try{if(typeof sessionStorage!=='undefined')sessionStorage.setItem(PENDING_INVITE_KEY,JSON.stringify(inv))}catch(e){}
    return inv;
  }
  try{
    if(typeof sessionStorage!=='undefined'){
      var raw=sessionStorage.getItem(PENDING_INVITE_KEY);
      if(raw)return JSON.parse(raw);
    }
  }catch(e){}
  return null;
}
function clearPendingInvite(){
  try{if(typeof sessionStorage!=='undefined')sessionStorage.removeItem(PENDING_INVITE_KEY)}catch(e){}
  if((location.hash||'').indexOf('#join-group=')===0&&window.history&&history.replaceState){
    history.replaceState(null,'',location.pathname+location.search);
  }
}
function showPendingInviteBanner(){
  var el=document.getElementById('group-invite');if(!el)return;
  var inv=parsePendingInvite();
  if(!inv||!inv.groupId||!inv.inviteCode){el.innerHTML='';return}
  if(!isSignedIn()){
    el.innerHTML='<div class="personcard" style="padding:10px;margin:8px 0"><strong>You\'re invited to join a group</strong> - sign in to accept: '
      +'<button type="button" class="btn" id="inv-google">Google</button> '
      +'<button type="button" class="btn" id="inv-fb">Facebook</button> '
      +'<button type="button" class="btn" id="group-decline">Decline</button></div>';
    var ig=document.getElementById('inv-google');if(ig)ig.addEventListener('click',function(){location.href='/api/auth/start/google'});
    var ifb=document.getElementById('inv-fb');if(ifb)ifb.addEventListener('click',function(){location.href='/api/auth/start/facebook'});
    var gd=document.getElementById('group-decline');if(gd)gd.addEventListener('click',function(){clearPendingInvite();el.innerHTML=''});
    return;
  }
  el.innerHTML='<div class="personcard" style="padding:10px;margin:8px 0"><strong>You\'re invited to join a group</strong> '
    +'<button type="button" class="btn" id="group-join">Join group</button> '
    +'<button type="button" class="btn" id="group-decline">Decline</button></div>';
  var gj=document.getElementById('group-join');
  if(gj)gj.addEventListener('click',function(){
    groupAction({action:'join',groupId:inv.groupId,inviteCode:inv.inviteCode,displayName:profile.name},gj).then(function(res){
      if(res&&res.ok){
        clearPendingInvite();
        el.innerHTML='<p class="muted">'+(res.requested?'Join request sent for “'+esc(res.name||'group')+'”; awaiting owner approval.':'Joined “'+esc(res.name||'group')+'”!')+'</p>';
      }else{
        el.innerHTML='<p class="muted">'+esc((res&&res.error)||'Could not join group - invite link may have expired.')+'</p>';
      }
    });
  });
  var gd2=document.getElementById('group-decline');
  if(gd2)gd2.addEventListener('click',function(){clearPendingInvite();el.innerHTML=''});
}
showPendingInviteBanner();
renderAllGroupViews();


