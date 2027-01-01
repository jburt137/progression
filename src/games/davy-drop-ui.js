'use strict';
/* ---- Davy Drop game UI: near-fullscreen block matching ----
   The header names the current item and shows its color + shape chip;
   the board is text-free colored blocks. Tap the matching block, then
   sort it Yes / Maybe / Not now. No falling, no timer. */
var davyDropState=null;
var DAVY_BLOCK_COLORS=['light red','red','light green','green','light blue','blue','pale blue'];
function davyBlockColorName(i){return DAVY_BLOCK_COLORS[i]||'color'}
var DAVY_BLOCK_SHAPES=[{glyph:'\u2605',name:'star'},{glyph:'\u2665',name:'heart'},
  {glyph:'\u25CF',name:'circle'},{glyph:'\u25B2',name:'triangle'}];
function davyDropBlockStyle(i){
  /* 6 colors x 4 shapes dealt so every color+shape pair is unique for
     a 12-block round, while each color and each shape repeat: matching
     takes both, not just color. */
  i=Math.max(0,Math.floor(Number(i)||0));
  return {color:i%6,shape:(i%4+Math.floor(i/6))%4};
}
function davyDropSavePrefs(){if(typeof savePrefs==='function')savePrefs();if(typeof window!=='undefined'&&window.pushPrivate)window.pushPrivate()}
function davyDropReact(){if(typeof window!=='undefined'&&window.davyReact)window.davyReact()}
function davyDropEl(){return typeof document!=='undefined'&&document.getElementById?document.getElementById('davy-drop'):null}
function gameFocusReturn(sel){
  if(typeof document==='undefined'||!document.querySelector)return;
  var b=document.querySelector(sel);
  if(b&&b.focus)b.focus({preventScroll:true});
}
function davyDropClose(){
  var st=davyDropState;
  if(st&&st.timer)clearTimeout(st.timer);
  davyDropState=null;
  var el=davyDropEl();if(el){el.hidden=true;el.innerHTML=''}
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.remove('davy-drop-open');
  gameFocusReturn('[data-davy-drop-open]');
}
function davyDropOpen(weakest){
  var el=davyDropEl();if(!el)return;
  el.hidden=false;
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.add('davy-drop-open');
  davyDropState={phase:'setup',timeFilter:'any',weakest:weakest||'',pool:[],board:[],idx:0,
    matched:false,wrong:-1,sorted:{},stacks:{yes:[],maybe:[],notnow:[]},
    combo:0,bestCombo:0,spawnedAt:0,timer:null,winner:null,finalists:null};
  renderDavyDrop();
}
function davyDropStart(){
  var st=davyDropState;if(!st)return;
  st.pool=davyDropPool({universes:universes,progress:progress,enabled:prefs.enabledCatalogs,
    hiddenDimensions:prefs.hiddenDimensions,snoozed:prefs.nextSnoozed,downweighted:prefs.nextDownweighted,
    weakestStat:st.weakest,timeFilter:st.timeFilter,limit:12});
  st.pool.forEach(function(c,i){var s=davyDropBlockStyle(i);c._ddColor=s.color;c._ddShape=s.shape});
  /* Shuffle where blocks sit so the match is a visual search. */
  st.board=st.pool.map(function(c,i){return i});
  for(var i=st.board.length-1;i>0;i--){
    var j=Math.floor(Math.random()*(i+1)),tmp=st.board[i];st.board[i]=st.board[j];st.board[j]=tmp;
  }
  st.idx=0;st.matched=false;st.wrong=-1;st.sorted={};
  st.combo=0;st.bestCombo=0;st.winner=null;st.finalists=null;st.coinAwarded=false;
  st.stacks={yes:[],maybe:[],notnow:[]};
  st.phase=st.pool.length?'playing':'empty';
  st.spawnedAt=Date.now();
  renderDavyDrop();
}
function davyBlockHtml(c,cls){
  return '<span class="davy-drop-chipblock dd-c'+c._ddColor+(cls?' '+cls:'')+'" aria-hidden="true">'
    +DAVY_BLOCK_SHAPES[c._ddShape].glyph+'</span>';
}
function davyDropStackHtml(id,label){
  var st=davyDropState,items=st.stacks[id];
  return '<div class="davy-drop-stack '+id+'"><h5>'+label+' · '+items.length+'</h5><div class="davy-drop-pile">'
    +items.map(function(c){
      return '<span class="davy-drop-mini dd-c'+c._ddColor+'" title="'+esc(c.title)+'" aria-hidden="true">'
        +DAVY_BLOCK_SHAPES[c._ddShape].glyph+'</span>'}).join('')+'</div></div>';
}
function davyDropStacksHtml(){
  return '<div class="davy-drop-stacks">'+davyDropStackHtml('yes','Yes')
    +davyDropStackHtml('maybe','Maybe')+davyDropStackHtml('notnow','Not now')+'</div>';
}
function davyDropTopHtml(title,progress){
  return '<div class="davy-drop-top"><h4>'+esc(title)+'</h4>'
    +(progress?'<span class="davy-drop-progress">'+esc(progress)+'</span>':'')
    +'<button class="btn davy-drop-quit" type="button" data-drop-close aria-label="Close Davy Drop">'
    +'<span class="ms" aria-hidden="true">close</span></button></div>';
}
function renderDavyDrop(){
  var el=davyDropEl(),st=davyDropState;if(!el||!st)return;
  if(st.phase==='setup'){
    var deco=[0,1,2,3,4,5,6].map(function(i){
      return '<span class="davy-drop-chipblock dd-c'+i+'" aria-hidden="true">'
        +DAVY_BLOCK_SHAPES[i%4].glyph+'</span>'}).join('');
    el.innerHTML='<div class="davy-drop" role="dialog" aria-modal="true" aria-label="Davy Drop">'
      +davyDropTopHtml('Davy Drop - What\'s next?','')
      +'<p class="muted">The header names a real next item from your lists and shows its block. '
      +'Tap the matching color and shape on the board, then sort it Yes, Maybe, or Not now. '
      +'The top Yes blocks face off and one gets crowned your next thing. About a minute, no spoilers.</p>'
      +'<div class="davy-drop-deco" aria-hidden="true">'+deco+'</div>'
      +'<p><strong>How much time do you have?</strong></p>'
      +'<div class="davy-drop-chips" role="group" aria-label="How much time do you have">'
      +['short','tonight','any'].map(function(t){return '<button class="btn davy-drop-chip" type="button" data-drop-time="'+t+'" aria-pressed="'+(st.timeFilter===t)+'">'+DAVY_DROP_TIME[t].label+'</button>'}).join('')
      +'</div><div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-drop-start>Start matching</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-drop-close>Close</button></div></div>';
    return;
  }
  if(st.phase==='empty'){
    el.innerHTML='<div class="davy-drop" role="dialog" aria-modal="true" aria-label="Davy Drop">'
      +davyDropTopHtml('Davy Drop','')
      +'<p class="muted">No blocks to match for that time filter - everything matching is done, snoozed, or in lists that are turned off. Try Any, or enable more lists in List Controls.</p>'
      +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-drop-again>Back</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-drop-close>Close</button></div></div>';
    return;
  }
  if(st.phase==='playing'){
    var c=st.pool[st.idx];
    var styleName=davyBlockColorName(c._ddColor)+' '+DAVY_BLOCK_SHAPES[c._ddShape].name;
    var board=st.board.map(function(poolIdx,pos){
      var b=st.pool[poolIdx],choice=st.sorted[poolIdx];
      var cls='davy-block dd-c'+b._ddColor
        +(choice?' sorted':'')
        +(st.matched&&poolIdx===st.idx?' matched':'')
        +(st.wrong===poolIdx?' wrong':'');
      var label=choice?(b.title+' - sorted '+choice)
        :(davyBlockColorName(b._ddColor)+' '+DAVY_BLOCK_SHAPES[b._ddShape].name+' block');
      return '<button class="'+cls+'" type="button" data-drop-block="'+poolIdx+'"'
        +((choice||st.matched)?' disabled':'')
        +' aria-label="'+esc(label)+'">'+DAVY_BLOCK_SHAPES[b._ddShape].glyph+'</button>';
    }).join('');
    el.innerHTML='<div class="davy-drop" role="dialog" aria-modal="true" aria-label="Davy Drop matching board">'
      +davyDropTopHtml('Davy Drop','Block '+(st.idx+1)+' of '+st.pool.length+(st.combo>1?' · Combo x'+st.combo:''))
      +'<div class="davy-drop-head">'+davyBlockHtml(c)
      +'<div class="davy-drop-head-text"><div class="davy-drop-head-kicker">'
      +(st.matched?'Matched - sort it':'Match this block')+'</div>'
      +'<div class="davy-drop-head-title">'+esc(c.title)+'</div>'
      +'<div class="davy-drop-head-meta">'+esc(c.catalog)+' · '+esc(c.dim)
      +(c.year?' · '+esc(c.year):'')+(c.wildcard?' · wildcard':'')
      +' · '+esc(styleName)+'</div></div></div>'
      +'<div class="davy-drop-board" data-drop-board aria-label="Matching blocks. Find the '+esc(styleName)+' block for '+esc(c.title)+'.">'
      +board+'</div>'
      +'<div class="davy-drop-controls">'
      +'<button class="btn" type="button" data-drop-choice="yes"'+(st.matched?'':' disabled')+'>Yes</button>'
      +'<button class="btn" type="button" data-drop-choice="maybe"'+(st.matched?'':' disabled')+'>Maybe</button>'
      +'<button class="btn" type="button" data-drop-choice="notnow"'+(st.matched?'':' disabled')+'>Not now</button></div>'
      +davyDropStacksHtml()+'</div>';
    if(st.matched){
      var yes=el.querySelector('[data-drop-choice="yes"]');
      if(yes&&yes.focus)yes.focus({preventScroll:true});
    }
    return;
  }
  if(st.phase==='final'){
    var fins=davyDropFinalists(st.stacks);
    st.finalists=fins;
    el.innerHTML='<div class="davy-drop" role="dialog" aria-modal="true" aria-label="Davy Drop final match">'
      +davyDropTopHtml('Final match','')
      +'<p class="muted">Your top Yes blocks face off. Tap the one you actually want next.</p>'
      +'<div class="davy-drop-final">'+fins.map(function(c,i){
        return '<button class="davy-drop-finalist" type="button" data-drop-final="'+i+'">'
          +'<span class="davy-block dd-c'+c._ddColor+'" aria-hidden="true">'+DAVY_BLOCK_SHAPES[c._ddShape].glyph+'</span>'
          +'<strong>'+esc(c.title)+'</strong>'
          +'<span class="muted">'+esc(c.catalog)+' · '+esc(c.dim)+(c.year?' · '+esc(c.year):'')+'</span></button>'}).join('')
      +'</div>'+davyDropStacksHtml()+'</div>';
    return;
  }
  if(st.phase==='done'){
    var w=st.winner;
    if(!w){
      el.innerHTML='<div class="davy-drop" role="dialog" aria-modal="true" aria-label="Davy Drop">'
        +davyDropTopHtml('Davy Drop','')
        +'<p class="muted">Everything landed in Not now. Fair enough - Davy will offer different blocks next time.</p>'
        +davyDropStacksHtml()
        +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-drop-again>Match again</button>'
        +'<button class="btn davy-drop-bigbtn" type="button" data-drop-close>Close</button></div></div>';
      return;
    }
    var perfect=!st.stacks.maybe.length;
    el.innerHTML='<div class="davy-drop" role="dialog" aria-modal="true" aria-label="Davy Drop winner">'
      +davyDropTopHtml('Your next thing','')
      +'<div class="davy-drop-hero">'+davyBlockHtml(w)+'</div>'
      +'<div class="davy-drop-winner">'+esc(w.title)+'</div>'
      +'<p class="muted">'+esc(w.catalog)+' · '+esc(w.dim)+(w.year?' · '+esc(w.year):'')+'<br>'+esc(w.reason)
      +(perfect?'<br>Perfect stack - no Maybes.':'')+(st.bestCombo>2?'<br>Best combo x'+st.bestCombo+'.':'')
      +'<br>Finish it to feed Davy'+(w.stat?' ('+esc(w.stat)+')':'')+'.</p>'
      +davyDropStacksHtml()
      +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-drop-start-this>Start this</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-drop-again>Match again</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-drop-snooze>Snooze 7 days</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-drop-close>Close</button></div></div>';
  }
}
function davyDropMatch(poolIdx){
  var st=davyDropState;if(!st||st.phase!=='playing'||st.matched)return;
  if(poolIdx!==st.idx){
    st.wrong=poolIdx;st.combo=0;
    renderDavyDrop();
    return;
  }
  st.wrong=-1;st.matched=true;
  davyDropReact();
  renderDavyDrop();
}
function davyDropChoose(choice){
  var st=davyDropState;if(!st||st.phase!=='playing'||!st.matched)return;
  var c=st.pool[st.idx];if(!c)return;
  var fast=Date.now()-st.spawnedAt<6000;
  if(choice!=='maybe'&&fast){st.combo++;st.bestCombo=Math.max(st.bestCombo,st.combo)}
  else if(choice==='maybe')st.combo=0;
  st.stacks[choice].push(c);
  st.sorted[st.idx]=choice;
  if(choice==='notnow'){
    prefs.nextDownweighted=prefs.nextDownweighted||{};
    prefs.nextDownweighted[c.key]=(Number(prefs.nextDownweighted[c.key])||0)+1;
    davyDropSavePrefs();
  }
  if(choice==='yes')davyDropReact();
  st.idx++;st.matched=false;st.wrong=-1;st.spawnedAt=Date.now();
  if(st.idx>=st.pool.length){
    var fins=davyDropFinalists(st.stacks);
    if(fins.length>=2)st.phase='final';
    else{st.phase='done';st.winner=fins[0]||null;if(st.winner){davyDropReact();if(!st.coinAwarded){st.coinAwarded=true;fpAwardGameUi('davy-drop',20+Math.min(10,st.bestCombo*2),'drop-'+Date.now())}}}
  }
  renderDavyDrop();
}
function davyDropPin(c){
  prefs.nextUp={key:c.key,title:c.title,catalogId:c.catalogId,catalog:c.catalog,dim:c.dim};
  davyDropSavePrefs();
}
function davyDropJump(c){
  if(!c)return;
  davyDropPin(c);
  davyDropClose();
  expandMyCatalogs();
  current=c.catalogId;
  if(typeof render==='function')render();
  setTimeout(function(){
    var cb=document.getElementById('cb-'+c.key);
    if(cb&&cb.scrollIntoView){cb.scrollIntoView({behavior:'smooth',block:'center'});if(cb.focus)cb.focus({preventScroll:true})}
  },80);
}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',function(ev){
    var t=ev.target;if(!t||!t.closest)return;
    var open=t.closest('[data-davy-drop-open]');
    if(open){davyDropOpen(open.dataset.weakest);return}
    if(t.closest('[data-next-clear]')){
      delete prefs.nextUp;davyDropSavePrefs();
      var pin=t.closest('[data-next-pin]');if(pin)pin.remove();
      return;
    }
    if(t.closest('[data-next-start]')&&prefs.nextUp){davyDropJump(prefs.nextUp);return}
    if(t.closest('[data-drop-close]')){davyDropClose();return}
    var st=davyDropState;if(!st)return;
    var timeBtn=t.closest('[data-drop-time]');
    if(timeBtn){st.timeFilter=timeBtn.dataset.dropTime;renderDavyDrop();return}
    if(t.closest('[data-drop-start]')){davyDropStart();return}
    if(t.closest('[data-drop-again]')){st.phase='setup';renderDavyDrop();return}
    var block=t.closest('[data-drop-block]');
    if(block){davyDropMatch(Number(block.dataset.dropBlock));return}
    var choice=t.closest('[data-drop-choice]');
    if(choice){davyDropChoose(choice.dataset.dropChoice);return}
    var fin=t.closest('[data-drop-final]');
    if(fin&&st.finalists){st.winner=st.finalists[Number(fin.dataset.dropFinal)];st.phase='done';davyDropReact();if(!st.coinAwarded){st.coinAwarded=true;fpAwardGameUi('davy-drop',20+Math.min(10,st.bestCombo*2),'drop-'+Date.now())}renderDavyDrop();return}
    if(t.closest('[data-drop-start-this]')&&st.winner){davyDropJump(st.winner);return}
    if(t.closest('[data-drop-snooze]')&&st.winner){
      prefs.nextSnoozed=prefs.nextSnoozed||{};
      prefs.nextSnoozed[st.winner.key]=Date.now()+7*24*60*60*1000;
      if(prefs.nextUp&&prefs.nextUp.key===st.winner.key)delete prefs.nextUp;
      davyDropSavePrefs();st.phase='setup';renderDavyDrop();return;
    }
  });
  document.addEventListener('keydown',function(ev){
    var st=davyDropState;
    if(ev.key==='Escape'&&(st||(davyDropEl()&&!davyDropEl().hidden))){davyDropClose();return}
    if(!st)return;
    if(st.phase!=='playing'||!st.matched)return;
    if(ev.key==='y'||ev.key==='Y')davyDropChoose('yes');
    else if(ev.key==='m'||ev.key==='M')davyDropChoose('maybe');
    else if(ev.key==='n'||ev.key==='N')davyDropChoose('notnow');
  });
}
