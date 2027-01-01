'use strict';
/* ---- Glyph Drop 2 game UI: falling glyphs, Tetris-style ----
   Blocks fall down a 6-column well (Yes to Not now). Move with
   tap, swipe, buttons, or arrow keys; landing sorts the item, and
   matching the glyph on top of that column stack clears both. */
var glyphDrop2State=null;
function glyphDrop2El(){return typeof document!=='undefined'&&document.getElementById?document.getElementById('glyph-drop2'):null}
function glyphDrop2Reduced(){
  try{return typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}
}
function glyphDrop2StopTimer(st){if(st&&st.timer){clearInterval(st.timer);st.timer=null}}
function glyphDrop2Close(){
  var st=glyphDrop2State;glyphDrop2StopTimer(st);
  glyphDrop2State=null;
  var el=glyphDrop2El();if(el){el.hidden=true;el.innerHTML=''}
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.remove('glyph-drop2-open');
  gameFocusReturn('[data-glyph-drop2-open]');
}
function glyphDrop2Open(){
  var el=glyphDrop2El();if(!el)return;
  el.hidden=false;
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.add('glyph-drop2-open');
  glyphDrop2State={phase:'setup',pool:[],idx:0,col:2,row:0,paused:false,
    speed:glyphDrop2SpeedName(typeof prefs!=='undefined'&&prefs?prefs.glyphDrop2Speed:null,glyphDrop2Reduced()),
    stacks:glyphDrop2EmptyCols(),sorted:glyphDrop2EmptyCols(),glyphHistory:[],
    score:0,matches:0,combo:0,bestCombo:0,message:'',timer:null,
    lastTapAt:0,lastTapCol:-1,confetti:false,columnFull:false,touchX:null};
  renderGlyphDrop2();
}
function glyphDrop2Spawn(st){
  var c=st.pool[st.idx];if(!c)return;
  st.glyphHistory=Array.isArray(st.glyphHistory)?st.glyphHistory:[];
  var g=glyphDrop2Glyph(st.stacks,Math.random,st.glyphHistory);
  st.glyphHistory.push(g);
  c._ddColor=g.color;c._ddShape=g.shape;
  st.col=2;st.row=0;
}
function glyphDrop2Start(){
  var st=glyphDrop2State;if(!st)return;
  glyphDrop2StopTimer(st);
  st.pool=glyphDrop2Pool({universes:universes,progress:progress,enabled:prefs.enabledCatalogs,
    hiddenDimensions:prefs.hiddenDimensions,snoozed:prefs.nextSnoozed,
    recent:davyBattleRecentKeys(),timeFilter:'any',limit:GLYPH_DROP2_ROUND});
  if(st.pool.length)davyBattleRememberKeys(st.pool.map(function(c){return c.key}));
  st.idx=0;st.paused=false;st.score=0;st.matches=0;st.combo=0;st.bestCombo=0;
  st.message='';st.confetti=false;st.columnFull=false;
  st.stacks=glyphDrop2EmptyCols();
  st.sorted=glyphDrop2EmptyCols();
  st.glyphHistory=[];
  st.phase=st.pool.length>=GLYPH_DROP2_ROUND?'playing':'empty';
  if(st.phase==='playing')glyphDrop2Spawn(st);
  renderGlyphDrop2();
  glyphDrop2ArmTimer();
}
function glyphDrop2ArmTimer(){
  var st=glyphDrop2State;if(!st)return;
  glyphDrop2StopTimer(st);
  if(st.phase!=='playing'||st.paused)return;
  st.timer=setInterval(function(){glyphDrop2Tick()},glyphDrop2FallMs(st.idx,glyphDrop2Reduced(),st.speed));
}
function glyphDrop2LandingRow(st,col){
  return GLYPH_DROP2_ROWS-1-st.stacks[GLYPH_DROP2_COLS[col]].length;
}
function glyphDrop2Tick(){
  var st=glyphDrop2State;
  if(!st||st.phase!=='playing'||st.paused)return;
  if(typeof document!=='undefined'&&document.hidden){glyphDrop2Pause(true);return}
  if(st.row>=glyphDrop2LandingRow(st,st.col)){glyphDrop2LandNow();return}
  st.row++;
  glyphDrop2PaintFalling();
  if(st.row>=glyphDrop2LandingRow(st,st.col))glyphDrop2LandNow();
}
function glyphDrop2PaintFalling(){
  var st=glyphDrop2State,el=glyphDrop2El();if(!st||!el||!el.querySelector)return;
  var f=el.querySelector('[data-gd2-falling]');if(!f)return;
  f.style.left='calc('+(st.col*16.666)+'% + 3px)';
  f.style.top='calc((100% - 40px) * '+(st.row/GLYPH_DROP2_ROWS)+' + 2px)';
  GLYPH_DROP2_COLS.forEach(function(c,i){
    var colEl=el.querySelector('[data-gd2-col="'+i+'"]');
    if(colEl&&colEl.classList)colEl.classList.toggle('active',i===st.col);
  });
}
function glyphDrop2Move(dir){
  var st=glyphDrop2State;if(!st||st.phase!=='playing'||st.paused)return;
  st.col=glyphDrop2MoveCol(st.col,dir);
  glyphDrop2PaintFalling();
}
function glyphDrop2SoftDrop(){
  var st=glyphDrop2State;if(!st||st.phase!=='playing'||st.paused)return;
  st.score+=1;glyphDrop2Tick();
}
function glyphDrop2HardDrop(){
  var st=glyphDrop2State;if(!st||st.phase!=='playing'||st.paused)return;
  st.score+=Math.max(0,glyphDrop2LandingRow(st,st.col)-st.row)*2;
  glyphDrop2LandNow();
}
function glyphDrop2LandNow(){
  var st=glyphDrop2State;if(!st||st.phase!=='playing')return;
  glyphDrop2StopTimer(st);
  var choice=GLYPH_DROP2_COLS[st.col];
  var ev=glyphDrop2Land(st,choice);if(!ev)return;
  glyphDrop2ApplyChoice(prefs,ev.item,choice,Date.now());
  davyDropSavePrefs();
  st.columnFull=ev.columnFull;
  st.confetti=ev.matched&&!glyphDrop2Reduced()&&
    !(typeof prefs!=='undefined'&&prefs&&prefs.mascotEnabled===false);
  var choiceMsg={yes:'Yes! Pinned as Next.',near:'Near future. Saved upcoming, back in 3 days.',
    maybe:'Maybe. Snoozed a day.',snoozeweek:'Snoozed a week.',
    distant:'Distant future. Back in 30 days.',notnow:'Not now. Snoozed 2 weeks.'};
  st.message=ev.matched?('MATCH! +'+ev.points+(ev.combo>1?' Combo x'+ev.combo:'')):choiceMsg[choice];
  if(typeof window!=='undefined'&&window.playDavyBattleSfx)
    window.playDavyBattleSfx(ev.matched||choice==='yes'||choice==='near'?'yes':(choice==='maybe'||choice==='snoozeweek'?'maybe':'no'));
  if(ev.done){
    st.phase='done';st.paused=false;if(!st.coinAwarded){st.coinAwarded=true;fpAwardGameUi('glyph-drop2',Math.min(30,10+Math.floor((st.score||0)/50)),'glyph-'+Date.now())}
    if(st.sorted.yes.length)davyDropReact();
  }else{
    glyphDrop2Spawn(st);
  }
  renderGlyphDrop2();
  glyphDrop2ArmTimer();
}
function glyphDrop2Pause(on){
  var st=glyphDrop2State;if(!st||st.phase!=='playing')return;
  st.paused=typeof on==='boolean'?on:!st.paused;
  renderGlyphDrop2();
  glyphDrop2ArmTimer();
}
function glyphDrop2ConfettiHtml(){
  var colors=['var(--game-r)','var(--game-g)','var(--game-b)'],out='';
  for(var i=0;i<36;i++)
    out+='<i style="--x:'+(Math.random()*100).toFixed(1)+'%;--c:'+colors[i%3]
      +';--drift:'+(Math.random()*16-8).toFixed(1)+'vw;--rot:'+Math.floor(Math.random()*540-270)
      +'deg;--dur:'+(1.4+Math.random()).toFixed(2)+'s;--delay:'+(Math.random()*.3).toFixed(2)+'s"></i>';
  return '<div class="davy-confetti" aria-hidden="true">'+out+'</div>';
}
function glyphDrop2SpeedHtml(st){
  return '<div class="gd2-speed" role="group" aria-label="Fall speed">'
    +'<span class="gd2-speed-label">Speed</span>'
    +['slow','medium','fast'].map(function(k){
      return '<button class="btn davy-drop-chip" type="button" data-gd2-speed="'+k
        +'" aria-pressed="'+(st.speed===k)+'">'+GLYPH_DROP2_SPEEDS[k].label+'</button>';
    }).join('')+'</div>';
}
function glyphDrop2SetSpeed(k){
  var st=glyphDrop2State;if(!st||!GLYPH_DROP2_SPEEDS[k])return;
  st.speed=k;
  if(typeof prefs!=='undefined'&&prefs){prefs.glyphDrop2Speed=k;davyDropSavePrefs()}
  renderGlyphDrop2();glyphDrop2ArmTimer();
}
function glyphDrop2TopHtml(progress){
  return '<div class="davy-drop-top"><h4>Glyph Drop 2</h4>'
    +(progress?'<span class="davy-drop-progress">'+esc(progress)+'</span>':'')
    +'<button class="btn davy-drop-quit" type="button" data-gd2-close aria-label="Close Glyph Drop 2">'
    +'<span class="ms" aria-hidden="true">close</span></button></div>';
}
function glyphDrop2WellHtml(st){
  var labels=GLYPH_DROP2_LABELS;
  var cols=GLYPH_DROP2_COLS.map(function(c,i){
    return '<button class="gd2-col '+c+(st.col===i?' active':'')+'" type="button" data-gd2-col="'+i
      +'" aria-label="Move falling block to '+labels[c]+' column"></button>';
  }).join('');
  var stacks=GLYPH_DROP2_COLS.map(function(c){
    return '<div class="gd2-stack '+c+'" aria-hidden="true">'+st.stacks[c].map(function(item){
      return '<span class="gd2-cell dd-c'+item._ddColor+'" title="'+esc(item.title)+'">'
        +DAVY_BLOCK_SHAPES[item._ddShape].glyph+'</span>';
    }).join('')+'</div>';
  }).join('');
  var cur=st.pool[st.idx],falling='';
  if(cur&&st.phase==='playing')
    falling='<span class="gd2-falling dd-c'+cur._ddColor+'" data-gd2-falling aria-hidden="true" style="left:calc('
      +(st.col*16.666)+'% + 3px);top:calc((100% - 40px) * '+(st.row/GLYPH_DROP2_ROWS)+' + 2px)">'
      +DAVY_BLOCK_SHAPES[cur._ddShape].glyph+'</span>';
  return '<div class="gd2-well" data-gd2-well aria-label="Falling glyph well. Columns are Yes, Near future, Maybe, Snooze a week, Distant future, and Not now.">'
    +'<div class="gd2-cols">'+cols+'</div>'+stacks+falling
    +'<div class="gd2-labels" aria-hidden="true">'+GLYPH_DROP2_COLS.map(function(c){
      return '<span class="'+c+'">'+GLYPH_DROP2_SHORT[c]+'</span>'}).join('')+'</div></div>';
}
function renderGlyphDrop2(){
  var el=glyphDrop2El(),st=glyphDrop2State;if(!el||!st)return;
  if(st.phase==='setup'){
    var deco=[0,1,2,3,4,5].map(function(i){
      return '<span class="davy-drop-chipblock dd-c'+i+'" aria-hidden="true">'
        +DAVY_BLOCK_SHAPES[i%4].glyph+'</span>'}).join('');
    el.innerHTML='<div class="gd2" role="dialog" aria-modal="true" aria-label="Glyph Drop 2">'
      +glyphDrop2TopHtml('')
      +'<p class="muted">Glyph blocks fall like Tetris. Steer each real item from your lists '
      +'into Yes, Near future, Maybe, Snooze a week, Distant future, or Not now before it lands. '
      +'Match the color and shape on top of a '
      +'column stack to clear both blocks and build a combo. A column stacked 6 high ends '
      +'the round. 18 blocks, speed rises as you go.</p>'
      +'<div class="davy-drop-deco" aria-hidden="true">'+deco+'</div>'
      +'<p class="muted">Tap a column, swipe, use the buttons, arrow keys / A and D, or keys 1-6. '
      +'Down arrow soft-drops, Space hard-drops. Yes pins Next now. Near future saves it upcoming '
      +'(back in 3 days). Maybe snoozes a day, Snooze a week 7 days, Distant future 30 days, '
      +'Not now 2 weeks and downweighted.</p>'
      +glyphDrop2SpeedHtml(st)
      +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-gd2-start>Start dropping</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-gd2-close>Close</button></div></div>';
    return;
  }
  if(st.phase==='empty'){
    el.innerHTML='<div class="gd2" role="dialog" aria-modal="true" aria-label="Glyph Drop 2">'
      +glyphDrop2TopHtml('')
      +'<p class="muted">Glyph Drop 2 needs '+GLYPH_DROP2_ROUND+' items to play and only '+st.pool.length+' are available right now. Please add more list items to play games.</p>'
      +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-gd2-close>Close</button></div></div>';
    return;
  }
  if(st.phase==='done'){
    var w=glyphDrop2Winner(st.sorted);
    el.innerHTML='<div class="gd2" role="dialog" aria-modal="true" aria-label="Glyph Drop 2 summary">'
      +(st.confetti?glyphDrop2ConfettiHtml():'')
      +glyphDrop2TopHtml('Score '+st.score)
      +'<p class="gd2-msg">'+(st.columnFull?'Column full - round over!':'Round complete!')+'</p>'
      +'<div class="gd2-score"><span>Score '+st.score+'</span><span>Matches '+st.matches+'</span>'
      +'<span>Best combo x'+Math.max(1,st.bestCombo)+'</span></div>'
      +'<div class="gd2-score">'+GLYPH_DROP2_COLS.map(function(c){
        return '<span>'+GLYPH_DROP2_LABELS[c]+' '+st.sorted[c].length+'</span>'}).join('')+'</div>'
      +(st.sorted.near.length?'<p class="muted">Near future: <strong>'
        +st.sorted.near.map(function(x){return esc(x.title)}).join(', ')+'</strong></p>':'')
      +glyphDrop2WellHtml(st)
      +(w?'<p class="muted">Next up: <strong>'+esc(w.title)+'</strong> ('+esc(w.catalog)+' - '+esc(w.dim)+')</p>'
        :'<p class="muted">Nothing picked for soon. Davy will drop different glyphs next time.</p>')
      +'<div class="davy-drop-actions">'
      +(w?'<button class="btn davy-drop-bigbtn" type="button" data-gd2-start-this>Start this</button>':'')
      +'<button class="btn davy-drop-bigbtn" type="button" data-gd2-start>Play again</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-gd2-close>Close</button></div></div>';
    st.confetti=false;
    return;
  }
  var c=st.pool[st.idx];if(!c)return;
  var styleName=davyBlockColorName(c._ddColor)+' '+DAVY_BLOCK_SHAPES[c._ddShape].name;
  var level=Math.floor(st.idx/6)+1;
  el.innerHTML='<div class="gd2" role="dialog" aria-modal="true" aria-label="Glyph Drop 2 falling blocks">'
    +(st.confetti?glyphDrop2ConfettiHtml():'')
    +glyphDrop2TopHtml('Block '+(st.idx+1)+' of '+st.pool.length+' - Level '+level)
    +'<div class="davy-drop-head" aria-live="polite">'+davyBlockHtml(c)
    +'<div class="davy-drop-head-text"><div class="davy-drop-head-kicker">'
    +(st.paused?'Paused':'Falling - steer it')+'</div>'
    +'<div class="davy-drop-head-title">'+esc(c.title)+'</div>'
    +'<div class="davy-drop-head-meta">'+esc(c.catalog)+' - '+esc(c.dim)
    +(c.year?' - '+esc(c.year):'')+' - '+esc(styleName)+'</div></div></div>'
    +'<div class="gd2-score"><span>Score '+st.score+'</span><span>Matches '+st.matches+'</span>'
    +(st.combo>1?'<span>Combo x'+st.combo+'</span>':'')
    +'<span>'+GLYPH_DROP2_COLS.map(function(c){
      return GLYPH_DROP2_SHORT[c]+' '+st.sorted[c].length}).join(' - ')+'</span></div>'
    +glyphDrop2WellHtml(st)
    +'<p class="gd2-msg" aria-live="polite">'+esc(st.message)+'</p>'
    +(st.paused?glyphDrop2SpeedHtml(st):'')
    +'<div class="gd2-controls">'
    +'<button class="btn" type="button" data-gd2-left aria-label="Move block left"><span class="ms" aria-hidden="true">arrow_back</span></button>'
    +'<button class="btn" type="button" data-gd2-drop aria-label="Drop block now">Drop</button>'
    +'<button class="btn" type="button" data-gd2-right aria-label="Move block right"><span class="ms" aria-hidden="true">arrow_forward</span></button>'
    +'<button class="btn" type="button" data-gd2-pause aria-pressed="'+st.paused+'" aria-label="'
    +(st.paused?'Resume Glyph Drop 2':'Pause Glyph Drop 2')+'"><span class="ms" aria-hidden="true">'
    +(st.paused?'play_arrow':'pause')+'</span></button></div></div>';
  st.confetti=false;
}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',function(ev){
    var t=ev.target;if(!t||!t.closest)return;
    if(t.closest('[data-glyph-drop2-open]')){glyphDrop2Open();return}
    if(t.closest('[data-gd2-close]')){glyphDrop2Close();return}
    var st=glyphDrop2State;if(!st)return;
    var speedBtn=t.closest('[data-gd2-speed]');
    if(speedBtn){glyphDrop2SetSpeed(speedBtn.dataset.gd2Speed);return}
    if(t.closest('[data-gd2-start]')){glyphDrop2Start();return}
    if(t.closest('[data-gd2-start-this]')){
      var w=glyphDrop2Winner(st.sorted);
      if(w){glyphDrop2Close();davyDropJump(w)}
      return;
    }
    if(t.closest('[data-gd2-left]')){glyphDrop2Move(-1);return}
    if(t.closest('[data-gd2-right]')){glyphDrop2Move(1);return}
    if(t.closest('[data-gd2-drop]')){glyphDrop2HardDrop();return}
    if(t.closest('[data-gd2-pause]')){glyphDrop2Pause();return}
    var colBtn=t.closest('[data-gd2-col]');
    if(colBtn&&st.phase==='playing'&&!st.paused){
      var col=Number(colBtn.dataset.gd2Col),now=Date.now();
      if(st.lastTapCol===col&&now-st.lastTapAt<350){st.lastTapAt=0;glyphDrop2HardDrop();return}
      st.lastTapCol=col;st.lastTapAt=now;st.col=col;glyphDrop2PaintFalling();
    }
  });
  document.addEventListener('keydown',function(ev){
    var st=glyphDrop2State;
    if(ev.key==='Escape'&&(st||(glyphDrop2El()&&!glyphDrop2El().hidden))){glyphDrop2Close();return}
    if(!st)return;
    if(st.phase!=='playing')return;
    if(ev.key==='p'||ev.key==='P'){glyphDrop2Pause();return}
    if(st.paused)return;
    if(ev.key>='1'&&ev.key<='6'){ev.preventDefault();st.col=Number(ev.key)-1;glyphDrop2PaintFalling()}
    else if(ev.key==='ArrowLeft'||ev.key==='a'||ev.key==='A'){ev.preventDefault();glyphDrop2Move(-1)}
    else if(ev.key==='ArrowRight'||ev.key==='d'||ev.key==='D'){ev.preventDefault();glyphDrop2Move(1)}
    else if(ev.key==='ArrowDown'||ev.key==='s'||ev.key==='S'){ev.preventDefault();glyphDrop2SoftDrop()}
    else if(ev.key===' '){ev.preventDefault();glyphDrop2HardDrop()}
  });
  document.addEventListener('pointerdown',function(ev){
    var st=glyphDrop2State;if(!st||st.phase!=='playing')return;
    var t=ev.target;if(t&&t.closest&&t.closest('[data-gd2-well]'))st.touchX=ev.clientX;
  });
  document.addEventListener('pointerup',function(ev){
    var st=glyphDrop2State;if(!st||st.phase!=='playing'||st.paused||st.touchX==null)return;
    var dx=ev.clientX-st.touchX;st.touchX=null;
    if(Math.abs(dx)>=36)glyphDrop2Move(dx<0?-1:1);
  });
  document.addEventListener('visibilitychange',function(){
    if(document.hidden)glyphDrop2Pause(true);
  });
}
