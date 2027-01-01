'use strict';
/* ---- Recommendations: personal + group ---- */
function recCategory(u,dim,e){
  var t=((e.type||'')+' '+dim.name+' '+(u.domains||[]).join(' ')).toLowerCase();
  if(/album|music|song/.test(t))return '🎧 Listen next';
  if(/movie|tv|streaming|film|show/.test(t))return '📺 Watch next';
  if(/book|comic|scripture|novel|story|stories/.test(t))return '📖 Read next';
  if(/game/.test(t))return '🎮 Play next';
  if(/place|park|countr|state/.test(t))return '🧭 Visit next';
  return '✨ Progress next';
}

var RECKEY='progression-rec-feedback-v1', recFeedback={};
try{recFeedback=JSON.parse(localStorage.getItem(RECKEY)||'{}')}catch(e){recFeedback={}}
function algo(){var s=document.getElementById('rec-algo');return s?s.value:'linear'}
function algoScore(c){
  var a=algo(), fb=recFeedback[c.key]||0, catFb=recFeedback['cat:'+c.cat]||0, listFb=recFeedback['list:'+c.catalog]||0;
  var pctDone=c.total?c.myDone/c.total:0;
  if(a==='linear')return -c.idx+(c.idx===c.myDone?100:0);
  if(a==='group-popular')return c.groupDone*10-c.idx*0.01;
  if(a==='completionist')return pctDone*100-c.idx*0.01;
  if(a==='discovery')return Math.random()*100;
  if(a==='bandit'){
    var explore=Math.random()<0.2?Math.random()*30:0; /* epsilon-greedy exploration */
    return c.score+fb*15+catFb*5+listFb*5+explore;
  }
  if(a==='neural'){
    /* tiny local 1-layer model: weighted features, weights nudged by feedback */
    var w=recFeedback.__weights||{group:2.0,started:1.5,close:1.0,early:0.5};
    var x=[c.members?c.groupDone/c.members:0,c.myDone>0?1:0,pctDone,1/(1+c.idx)];
    return 10*(w.group*x[0]+w.started*x[1]+w.close*x[2]+w.early*x[3])+fb*10+catFb*3;
  }
  return c.score+pctDone*5+fb*5; /* balanced */
}
var ALGO_NOTES={
 'linear':'Strict order: the next unchecked item in each list you started.',
 'group-popular':'Whatever the most people in your group already finished.',
 'bandit':'Exploit what you 👍, explore something new ~20% of the time. Tap 👍/👎 to teach it.',
 'neural':'Experimental local model: feature weights update from your 👍/👎.',
 'completionist':'Lists closest to 100% first: finish what you almost finished.',
 'discovery':'Random picks from your enabled lists. Serendipity mode.',
 'balanced':'Blend of order, group popularity, and closeness to done.'
};

function renderRecommendations(){
  var sel=document.getElementById('rec-scope'),out=document.getElementById('rec-results'),head=document.getElementById('rec-heading');
  if(!sel||!out)return;
  var cur=sel.value||'personal';
  var myGrps=groupState.myGroups||[];
  sel.innerHTML='<option value="personal">Just me (personal)</option>'
    +(myGrps.length?'<option value="all-groups">All my groups</option>':'')
    +myGrps.map(function(g){return '<option value="group:'+esc(g.id)+'">Group: '+esc(g.name)+'</option>'}).join('');
  sel.value=(sel.options&&[].some.call(sel.options,function(o){return o.value===cur}))?cur:'personal';
  var scope=sel.value, isGroup=scope!=='personal';
  head.textContent=isGroup?'Where should we progress next?':'Where should I progress next?';
  var seenAccounts={}, members=[];
  function addGroupMembers(g){
    (g.members||[]).forEach(function(m){
      if(!m.sharing||m.accountId===groupState.me||seenAccounts[m.accountId])return;
      seenAccounts[m.accountId]=true;
      members.push(m);
    });
  }
  if(scope==='all-groups')myGrps.forEach(addGroupMembers);
  else if(isGroup){var hit=myGrps.filter(function(g){return 'group:'+g.id===scope})[0];if(hit)addGroupMembers(hit)}
  var counts={};
  members.forEach(function(m){(m.progress||[]).forEach(function(k){counts[k]=(counts[k]||0)+1})});
  var enabled=(typeof prefs!=='undefined'&&prefs.enabledCatalogs)?prefs.enabledCatalogs:null;
  var cands=[];
  universes.forEach(function(u){
    if(enabled&&enabled.indexOf(u.id)===-1)return;
    u.dimensions.forEach(function(dim){
      var entries=dim.entries.slice().sort(function(a,b){return (a.order||0)-(b.order||0)});
      var myDone=entries.filter(function(e){return progress[key(u.id,e._dimId||dim.id,e.id)]}).length;
      entries.forEach(function(e,idx){
        var k=key(u.id,e._dimId||dim.id,e.id);
        if(progress[k])return;
        var groupDone=counts[k]||0;
        var score=0,reason='';
        if(isGroup){
          if(!members.length)return;
          score=groupDone*10+(myDone>0?2:0)-idx*0.01;
          if(groupDone===0&&myDone===0&&['linear','group-popular','completionist'].indexOf(algo())!==-1)return;
          reason=groupDone>0?(groupDone+' of '+members.length+' in your group finished this'):'Next in a list you started';
        }else{
          if(myDone===0&&['linear','completionist'].indexOf(algo())!==-1)return;
          score=10-idx*0.01+(idx===myDone?5:0);
          reason='Next in '+u.name+' ('+myDone+' of '+entries.length+' done)';
        }
        cands.push({score:score,cat:recCategory(u,dim,e),title:e.title,year:e.year,catalog:u.name,dim:dim.name,reason:reason,key:k,idx:idx,myDone:myDone,total:entries.length,groupDone:groupDone,members:members.length});
      });
    });
  });
  var note=document.getElementById('rec-algo-note');if(note)note.textContent=(typeof ALGO_NOTES!=='undefined'&&ALGO_NOTES[algo()])||'';
  cands.forEach(function(c){c.score=algoScore(c)});
  cands.sort(function(a,b){return b.score-a.score});
  if(isGroup&&!members.length){out.innerHTML='<p class="empty">Add people to a group first (Settings → Groups), then recommendations use their progress.</p>';return}
  if(!cands.length){out.innerHTML='<p class="empty">Check off a few items first; recommendations build on lists you have started'+(isGroup?' and what your group finished':'')+'.</p>';return}
  var cats={};
  cands.forEach(function(c){if(!cats[c.cat])cats[c.cat]=[];if(cats[c.cat].length<3)cats[c.cat].push(c)});
  out.innerHTML=Object.keys(cats).map(function(cat){
    return '<h4>'+esc(cat)+'</h4><ul class="personstats">'+cats[cat].map(function(c){
      return '<li><span><strong>'+esc(c.title)+'</strong>'+(c.year?' ('+c.year+')':'')+'<br><span class="muted">'+esc(c.catalog)+' · '+esc(c.dim)+': '+esc(c.reason)+'</span></span><span><button type="button" class="btn" data-rec-fb="1" data-rec-key="'+esc(c.key)+'" data-rec-cat="'+esc(c.cat)+'" data-rec-list="'+esc(c.catalog)+'" aria-label="Good recommendation">👍</button> <button type="button" class="btn" data-rec-fb="-1" data-rec-key="'+esc(c.key)+'" data-rec-cat="'+esc(c.cat)+'" data-rec-list="'+esc(c.catalog)+'" aria-label="Bad recommendation">👎</button></span></li>';
    }).join('')+'</ul>';
  }).join('');
}

document.getElementById('rec-algo').addEventListener('change',renderRecommendations);
document.getElementById('rec-results').addEventListener('click',function(ev){
  var b=ev.target.closest('[data-rec-fb]');if(!b)return;
  var v=Number(b.dataset.recFb);
  recFeedback[b.dataset.recKey]=(recFeedback[b.dataset.recKey]||0)+v;
  recFeedback['cat:'+b.dataset.recCat]=(recFeedback['cat:'+b.dataset.recCat]||0)+v;
  recFeedback['list:'+b.dataset.recList]=(recFeedback['list:'+b.dataset.recList]||0)+v;
  var w=recFeedback.__weights||{group:2.0,started:1.5,close:1.0,early:0.5};
  w.started=Math.max(0,w.started+v*0.1);w.close=Math.max(0,w.close+v*0.05);
  recFeedback.__weights=w;
  try{localStorage.setItem(RECKEY,JSON.stringify(recFeedback))}catch(e){}
  if(typeof universes!=='undefined')renderRecommendations();
});

document.getElementById('rec-scope').addEventListener('change',renderRecommendations);
document.getElementById('rec-refresh').addEventListener('click',renderRecommendations);
if(typeof universes!=='undefined')renderRecommendations();

document.getElementById('people-search').addEventListener('input',function(){renderPeople(peopleProfiles)});
document.getElementById('people-expand').addEventListener('click',function(){
  document.querySelectorAll('#people details.personcard').forEach(function(d){d.open=true});
});
document.getElementById('people-collapse').addEventListener('click',function(){
  document.querySelectorAll('#people details.personcard').forEach(function(d){d.open=false});
});
function loadPeople(){
  renderPeople(peopleProfiles,peopleProfiles.some(function(p){return p.demo===true})
    ?'Showing bundled demo people until stored profiles load.'
    :'Showing bundled stored profiles.');
  if(!/^https?:$/.test(window.location.protocol)||typeof fetch!=='function')return;
  fetch('/api/profiles',{headers:{accept:'application/json'}})
    .then(function(r){return r.json().then(function(data){return {ok:r.ok,data:data}})})
    .then(function(result){
      if(result.ok&&result.data&&Array.isArray(result.data.profiles)){
        peopleProfiles=result.data.profiles;
        renderPeople(peopleProfiles,'Stored people loaded from GitHub profile files.');
      }
    })
    .catch(function(){/* Preview/file/GitHub Pages fallback stays visible. */});
}
