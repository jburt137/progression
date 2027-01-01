'use strict';
/* ---- Davy Battle game UI: blocky arena duels ----
   Each challenger is a random blocky character representing a real next
   item from your lists. Yes = Davy wins the clash and adds the character
   to your Next Choices; Maybe = tie clash; No = challenger hits Davy and
   item is downweighted. All Nos = Defeat, Maybes only = Tie, any Yes = Win. */
var davyBattleState=null;
function davyBattleEl(){return typeof document!=='undefined'&&document.getElementById?document.getElementById('davy-battle'):null}
function davyBattleClose(){
  var st=davyBattleState;
  if(st&&st.timer)clearTimeout(st.timer);
  if(typeof window!=='undefined'&&window.stopDavyBattleMusic)window.stopDavyBattleMusic();
  davyBattleState=null;
  var el=davyBattleEl();if(el){el.hidden=true;el.innerHTML=''}
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.remove('davy-battle-open');
  gameFocusReturn('[data-davy-battle-open]');
}
function battleTeamEl(){
  if(typeof document==='undefined'||!document.getElementById)return null;
  var el=document.getElementById('davy-battle-team');
  if(!el&&document.createElement&&document.body&&document.body.appendChild){
    el=document.createElement('div');el.id='davy-battle-team';el.hidden=true;
    document.body.appendChild(el);
  }
  return el;
}
function battleTeamClose(){
  var el=battleTeamEl();if(el){el.hidden=true;el.innerHTML=''}
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.remove('davy-battle-team-open');
  gameFocusReturn('[data-battle-team-open]');
}
function battleTeamOpen(){
  absorbPendingBattleTeam();
  var el=battleTeamEl();if(!el)return;
  var team=(typeof prefs!=='undefined'&&prefs)?prefs.battleTeam:{};
  var collected=battleTeamCollectedCount(team);
  el.hidden=false;
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.add('davy-battle-team-open');
  el.innerHTML='<div class="davy-team" role="dialog" aria-modal="true" aria-label="Battle Team collection">'
    +'<div class="davy-drop-top"><h4>Battle Team</h4>'
    +'<span class="davy-drop-progress">'+collected+'/'+DAVY_BATTLE_SPECIES.length+' collected</span>'
    +'<button class="btn davy-drop-quit" type="button" data-battle-team-close aria-label="Close Battle Team">'
    +'<span class="ms" aria-hidden="true">close</span></button></div>'
    +battleTeamHtml(team)
    +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-battle-team-close>Close</button></div></div>';
  var closeBtn=el.querySelector?el.querySelector('[data-battle-team-close]'):null;
  if(closeBtn&&closeBtn.focus)closeBtn.focus();
}
function davyBattleOpen(weakest){
  if(davyDropState)davyDropClose();
  var el=davyBattleEl();if(!el)return;
  el.hidden=false;
  if(typeof document!=='undefined'&&document.body&&document.body.classList)
    document.body.classList.add('davy-battle-open');
  var previewSpecs=[2,3,4,7,17,19].map(function(cell,i){return davyBattleCharacter(null,cell,null,{evo:(i%4)+1})});
  davyBattleState={phase:'setup',timeFilter:'any',weakest:weakest||'',pool:[],spectators:previewSpecs,
    idx:0,clash:'',statusText:'',stacks:{yes:[],maybe:[],no:[]},timer:null,outcome:null,musicMuted:false};
  renderDavyBattle();
}
function davyBattleStart(){
  var st=davyBattleState;if(!st)return;
  if(st.timer){clearTimeout(st.timer);st.timer=null}
  var raw=davyBattlePool({universes:universes,progress:progress,enabled:prefs.enabledCatalogs,
    hiddenDimensions:prefs.hiddenDimensions,snoozed:prefs.nextSnoozed,
    timeFilter:st.timeFilter,limit:8,recent:davyBattleRecentKeys()});
  lastDavyBattleKeys=raw.map(function(c){return c.key});
  davyBattleRememberKeys(lastDavyBattleKeys);
  /* Guarantee distinct regular species across rounds 1..N-1 & spectators, with a Final Boss on the last round! */
  var pickedCells=davyBattlePickCells(raw.length+6,null,{bossAt:raw.length>0?raw.length-1:-1});
  st.pool=raw.map(function(item,k){
    var copy=Object.assign({},item);
    copy.character=davyBattleCharacter(item,pickedCells[k],null,{evo:davyBattleRoundEvo(k,raw.length)});
    return copy;
  });
  st.spectators=pickedCells.slice(st.pool.length,st.pool.length+6).map(function(cell,i){
    return davyBattleCharacter(null,cell,null,{evo:(i%4)+1});
  });
  st.idx=0;st.clash='';st.statusText='';st.outcome=null;
  st.stacks={yes:[],maybe:[],no:[]};
  st.phase=st.pool.length?'playing':'empty';
  if(st.phase==='playing'&&!st.musicMuted&&typeof window!=='undefined'&&window.startDavyBattleMusic)
    window.startDavyBattleMusic();
  renderDavyBattle();
}
function davyBattleStars(n){
  var out='';for(var i=0;i<(Number(n)||1);i++)out+='\u2605';return out;
}
function davyBattleTopHtml(title,progress){
  var st=davyBattleState,muted=st&&st.musicMuted;
  return '<div class="davy-drop-top"><h4>'+esc(title)+'</h4>'
    +(progress?'<span class="davy-drop-progress">'+esc(progress)+'</span>':'')
    +(st&&st.phase==='playing'?'<button class="btn davy-drop-quit" type="button" data-battle-music-toggle aria-pressed="'+(!muted)+'" aria-label="'+(muted?'Unmute battle music':'Mute battle music')+'" title="'+(muted?'Unmute battle music':'Mute battle music')+'"><span class="ms" aria-hidden="true">'+(muted?'volume_off':'volume_up')+'</span></button>':'')
    +'<button class="btn davy-drop-quit" type="button" data-battle-close aria-label="Close Davy Battle">'
    +'<span class="ms" aria-hidden="true">close</span></button></div>';
}
function davyBattleStacksHtml(){
  var st=davyBattleState;if(!st)return '';
  function col(id,cls,label){
    var items=st.stacks[id]||[];
    return '<div class="davy-drop-stack '+cls+'"><h5>'+label+' \u00b7 '+items.length+'</h5><div class="davy-drop-pile">'
      +items.map(function(c){
        return davyBattleSpriteHtml(c.character,'davy-battle-mini-sprite',c.character.name+' \u2014 '+c.title);
      }).join('')+'</div></div>';
  }
  return '<div class="davy-drop-stacks">'+col('yes','yes','Yes (Win)')+col('maybe','maybe','Maybe (Tie)')+col('no','notnow','No (Hit)')+'</div>';
}
function davyBattleChoiceCardsHtml(choices,kind){
  if(!choices||!choices.length)return '';
  return '<div class="davy-battle-roster">'+choices.map(function(c,i){
    var ch=c.character;
    return '<div class="davy-battle-choicecard">'
      +'<div class="davy-battle-choicehead">'+davyBattleSpriteHtml(ch,'davy-battle-choice-sprite',ch.name)
      +'<div class="davy-battle-choiceinfo">'
      +'<strong>'+esc(c.title)+'</strong>'
      +'<div class="muted">'+esc(ch.name)+' ('+davyBattleStars(ch.stars)+') \u00b7 '+esc(c.catalog)+' \u00b7 '+esc(c.dim)+(c.year?' \u00b7 '+esc(c.year):'')+'</div>'
      +'</div></div>'
      +'<div class="davy-battle-choicebtns">'
      +'<button class="btn" type="button" data-battle-start-idx="'+i+'" data-battle-kind="'+kind+'">Start this</button>'
      +'<button class="btn" type="button" data-battle-snooze-idx="'+i+'" data-battle-kind="'+kind+'">Snooze 7 days</button>'
      +'</div></div>';
  }).join('')+'</div>';
}
function renderDavyBattle(){
  var el=davyBattleEl(),st=davyBattleState;if(!el||!st)return;
  var davyName=davyImgLabel();
  if(st.phase==='setup'){
    var previewChar=davyBattleCharacter({weight:16},105);
    el.innerHTML='<div class="davy-battle" role="dialog" aria-modal="true" aria-label="Davy Battle">'
      +davyBattleTopHtml('Davy Battle \u2014 Sea Arena','')
      +'<div class="davy-battle-stage">'
      +'<div class="davy-battle-bg">'+davyBattleSeaSvg(true)+'</div>'
      +davyBattleSpectatorsHtml(st.spectators)
      +'<div class="davy-battle-hud"><span class="davy-battle-pill">'+esc(davyName)+' \u00b7 Level '+currentDavyLevel+'</span><span class="davy-battle-pill">8 Sea Challengers</span></div>'
      +'<div class="davy-battle-podium">'
      +'<div class="davy-battle-fighter">'+davyArtHtml(davyVersion(),'davy-battle-davy-img')+'<div class="davy-battle-pad"></div></div>'
      +'<div class="davy-battle-fighter">'+davyBattleSpriteHtml(previewChar)+'<div class="davy-battle-pad foe"></div></div>'
      +'</div>'
      +'<div class="davy-battle-banner"><div class="davy-battle-banner-top"><span class="davy-battle-stars">\u2605\u2605</span><span class="davy-battle-charname">'+esc(previewChar.name)+'</span></div>'
      +'<div class="davy-battle-bio">'+esc(previewChar.bio)+'</div></div>'
      +'</div>'
      +'<p class="muted">Davy battles random sea creatures - each one represents a real next item from your lists. '
      +'Pick <strong>Yes</strong> for Davy to win them over as your next choices, <strong>Maybe</strong> for a tie clash, or <strong>No</strong> to push back. '
      +'All Nos = Davy is defeated; only Maybes = a tie; any Yes = Davy wins and recruits each defeated creature to his Battle Team!</p>'
      +'<p><strong>How much time do you have?</strong></p>'
      +'<div class="davy-drop-chips" role="group" aria-label="How much time do you have">'
      +['short','tonight','any'].map(function(t){return '<button class="btn davy-drop-chip" type="button" data-battle-time="'+t+'" aria-pressed="'+(st.timeFilter===t)+'">'+DAVY_DROP_TIME[t].label+'</button>'}).join('')
      +'</div><div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-battle-start>Enter Sea Arena</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-battle-close>Close</button></div></div>';
    return;
  }
  if(st.phase==='empty'){
    el.innerHTML='<div class="davy-battle" role="dialog" aria-modal="true" aria-label="Davy Battle">'
      +davyBattleTopHtml('Davy Battle','')
      +'<p class="muted">No challengers available for that time filter - everything matching is done, snoozed, or in lists that are turned off. Try Any, or enable more lists in List Controls.</p>'
      +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-battle-again>Back</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-battle-close>Close</button></div></div>';
    return;
  }
  if(st.phase==='playing'){
    var c=st.pool[st.idx],ch=c.character;
    var busy=!!st.clash;
    var isBoss=!!ch.isBoss;
    el.innerHTML='<div class="davy-battle" role="dialog" aria-modal="true" aria-label="Davy Battle arena">'
      +davyBattleTopHtml('Davy Battle',isBoss?('FINAL BOSS \u00b7 Round '+(st.idx+1)+' of '+st.pool.length):('Round '+(st.idx+1)+' of '+st.pool.length))
      +'<div class="davy-battle-stage'+(isBoss?' boss-round':'')+(st.clash?' clash-'+st.clash:'')+'">'
      +'<div class="davy-battle-bg">'+davyBattleSeaSvg(st.clash==='yes')+'</div>'
      +davyBattleSpectatorsHtml(st.spectators)
      +'<div class="davy-battle-hud">'
      +'<span class="davy-battle-pill">'+esc(davyName)+' \u00b7 Level '+currentDavyLevel+'</span>'
      +'<span class="davy-battle-pill">Yes '+st.stacks.yes.length+' \u00b7 Maybe '+st.stacks.maybe.length+' \u00b7 No '+st.stacks.no.length+'</span>'
      +'</div>'
      +'<div class="davy-battle-podium">'
      +'<div class="davy-battle-fighter">'+davyArtHtml(davyVersion(),'davy-battle-davy-img')+'<div class="davy-battle-pad"></div></div>'
      +'<div class="davy-battle-fighter">'+davyBattleSpriteHtml(ch)+'<div class="davy-battle-pad foe"></div></div>'
      +'</div>'
      +'<div class="davy-battle-status" role="status" aria-live="polite">'+esc(st.statusText||(isBoss?('WARNING: Abyssal Boss '+ch.name+' emerged!'):('A wild '+ch.name+' swam up!')))+'</div>'
      +'<div class="davy-battle-banner">'
      +'<div class="davy-battle-banner-top">'+(isBoss?'<span class="davy-battle-boss-badge">FINAL BOSS</span>':(ch.evo?'<span class="davy-battle-evo-badge evo-'+ch.evo+'">Lv.'+ch.evo+'</span>':''))+'<span class="davy-battle-stars">'+davyBattleStars(ch.stars)+'</span><span class="davy-battle-charname">'+esc(ch.name)+'</span></div>'
      +'<div class="davy-battle-bio">'+esc(ch.bio)+'</div>'
      +'</div></div>'
      +'<div class="davy-battle-itemcard">'
      +'<div class="davy-battle-item-kicker">Battle for your next item</div>'
      +'<div class="davy-battle-item-title">'+esc(c.title)+'</div>'
      +'<div class="davy-battle-item-meta">'+esc(c.catalog)+' \u00b7 '+esc(c.dim)+(c.year?' \u00b7 '+esc(c.year):'')+(c.wildcard?' \u00b7 wildcard':'')+'</div>'
      +'</div>'
      +'<div class="davy-battle-controls">'
      +'<button class="btn" type="button" data-battle-choice="yes"'+(busy?' disabled':'')+'>Yes<small>Davy wins!</small></button>'
      +'<button class="btn" type="button" data-battle-choice="maybe"'+(busy?' disabled':'')+'>Maybe<small>Tie clash</small></button>'
      +'<button class="btn" type="button" data-battle-choice="no"'+(busy?' disabled':'')+'>No<small>Take a hit</small></button>'
      +'</div>'
      +davyBattleStacksHtml()+'</div>';
    return;
  }
  if(st.phase==='done'){
    var out=st.outcome||davyBattleOutcome(st.stacks);
    var spotlight=out.choices[0]||(st.stacks.no[st.stacks.no.length-1]||null);
    var spotChar=spotlight?spotlight.character:davyBattleCharacter(null,0);
    el.innerHTML='<div class="davy-battle" role="dialog" aria-modal="true" aria-label="Davy Battle result">'
      +davyBattleTopHtml(out.title,'')
      +'<div class="davy-battle-stage outcome-'+out.result+'">'
      +'<div class="davy-battle-bg">'+davyBattleSeaSvg(out.result==='win')+'</div>'
      +davyBattleSpectatorsHtml(st.spectators)
      +'<div class="davy-battle-hud"><span class="davy-battle-pill">'+esc(out.title)+'</span><span class="davy-battle-pill">Yes '+st.stacks.yes.length+' \u00b7 Maybe '+st.stacks.maybe.length+' \u00b7 No '+st.stacks.no.length+'</span></div>'
      +'<div class="davy-battle-podium">'
      +'<div class="davy-battle-fighter">'+davyArtHtml(davyVersion(),'davy-battle-davy-img')+'<div class="davy-battle-pad"></div></div>'
      +'<div class="davy-battle-fighter">'+davyBattleSpriteHtml(spotChar)+'<div class="davy-battle-pad foe"></div></div>'
      +'</div>'
      +'<div class="davy-battle-banner">'
      +'<div class="davy-battle-banner-top"><span class="davy-battle-charname">'+esc(out.title)+'</span></div>'
      +'<div class="davy-battle-bio">'+esc(out.subtitle)+'</div>'
      +'</div></div>'
      +(out.result==='win'?battleTeamAwardHtml(st.teamAwards||[]):'')
      +(out.result==='win'?'<p><strong>Your Next Choices</strong> - tap any sea creature Davy won over to jump straight to it:</p>'+davyBattleChoiceCardsHtml(out.choices,'yes')
        :(out.result==='tie'?'<p><strong>Tie Bench</strong> - still tempted by one of your Maybes? Pick one or rematch:</p>'+davyBattleChoiceCardsHtml(out.choices,'maybe')
          :'<p class="muted">Davy will rest up and bring different sea challengers for the rematch.</p>'))
      +davyBattleStacksHtml()
      +'<div class="davy-drop-actions"><button class="btn davy-drop-bigbtn" type="button" data-battle-again>Rematch</button>'
      +'<button class="btn davy-drop-bigbtn" type="button" data-battle-close>Close</button></div></div>';
  }
}
function davyBattleChoose(choice){
  var st=davyBattleState;if(!st||st.phase!=='playing'||st.clash)return;
  var c=st.pool[st.idx];if(!c)return;
  if(choice!=='yes'&&choice!=='maybe'&&choice!=='no')return;
  st.stacks[choice].push(c);
  if(choice==='no'){
    prefs.nextDownweighted=prefs.nextDownweighted||{};
    prefs.nextDownweighted[c.key]=(Number(prefs.nextDownweighted[c.key])||0)+1;
    davyDropSavePrefs();
    st.statusText=c.character.name+' pushes Davy back!';
    if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleSfx)window.playDavyBattleSfx('no');
  }else if(choice==='maybe'){
    st.statusText='Tie clash with '+c.character.name+'!';
    if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleSfx)window.playDavyBattleSfx('maybe');
  }else{
    davyDropReact();
    st.statusText='Davy wins! '+c.character.name+' joins your Next Choices!';
    if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleSfx)window.playDavyBattleSfx('yes');
  }
  st.clash=choice;
  renderDavyBattle();
  var reduced=false;
  try{reduced=typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  var advance=function(){
    if(!davyBattleState||davyBattleState!==st)return;
    st.timer=null;st.clash='';st.statusText='';st.idx++;
    if(st.idx>=st.pool.length){
      st.outcome=davyBattleOutcome(st.stacks);
      if(!st.teamAwarded){
        st.teamAwarded=true;
        var teamResult=davyBattleTeamAwards(
          (typeof prefs!=='undefined'&&prefs)?prefs.battleTeam:{},st.outcome,st.stacks);
        st.teamAwards=teamResult.awards;
        if(teamResult.awards.length&&typeof prefs!=='undefined'&&prefs){
          prefs.battleTeam=teamResult.team;
          davyDropSavePrefs();
        }
      }
      st.phase='done';
      if(typeof window!=='undefined'&&window.stopDavyBattleMusic)window.stopDavyBattleMusic();
      if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleEndJingle)
        window.playDavyBattleEndJingle(st.outcome.result);
      if(st.outcome.result==='win')davyDropReact();if(!st.coinAwarded){st.coinAwarded=true;fpAwardGameUi('davy-battle',st.outcome.result==='win'?30:(st.outcome.result==='tie'?15:5),'battle-'+Date.now())}
    }else if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleSfx){
      window.playDavyBattleSfx('appear');
    }
    renderDavyBattle();
  };
  if(reduced)advance();
  else st.timer=setTimeout(advance,480);
}
if(typeof document!=='undefined'&&document.addEventListener){
  document.addEventListener('click',function(ev){
    var t=ev.target;if(!t||!t.closest)return;
    var open=t.closest('[data-davy-battle-open]');
    if(open){davyBattleOpen(open.dataset.weakest);return}
    if(t.closest('[data-battle-team-open]')){battleTeamOpen();return}
    if(t.closest('[data-battle-team-close]')){battleTeamClose();return}
    if(t.closest('[data-battle-close]')){davyBattleClose();return}
    var st=davyBattleState;if(!st)return;
    var timeBtn=t.closest('[data-battle-time]');
    if(timeBtn){st.timeFilter=timeBtn.dataset.battleTime;renderDavyBattle();return}
    if(t.closest('[data-battle-start]')){davyBattleStart();return}
    if(t.closest('[data-battle-music-toggle]')){
      st.musicMuted=!st.musicMuted;
      if(st.musicMuted){if(typeof window!=='undefined'&&window.stopDavyBattleMusic)window.stopDavyBattleMusic()}
      else if(st.phase==='playing'){if(typeof window!=='undefined'&&window.startDavyBattleMusic)window.startDavyBattleMusic()}
      renderDavyBattle();return;
    }
    if(t.closest('[data-battle-again]')){
      if(typeof window!=='undefined'&&window.stopDavyBattleMusic)window.stopDavyBattleMusic();
      st.phase='setup';renderDavyBattle();return;
    }
    var chBtn=t.closest('[data-battle-choice]');
    if(chBtn){davyBattleChoose(chBtn.dataset.battleChoice);return}
    var startIdx=t.closest('[data-battle-start-idx]');
    if(startIdx){
      var list=st.stacks[startIdx.dataset.battleKind]||[];
      var picked=list[Number(startIdx.dataset.battleStartIdx)];
      if(picked){
        if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleSfx)window.playDavyBattleSfx('pick');
        davyBattleClose();davyDropJump(picked);
      }
      return;
    }
    var snoozeIdx=t.closest('[data-battle-snooze-idx]');
    if(snoozeIdx){
      var kind=snoozeIdx.dataset.battleKind;
      var sList=st.stacks[kind]||[],idxNum=Number(snoozeIdx.dataset.battleSnoozeIdx);
      var item=sList[idxNum];
      if(item){
        if(!st.musicMuted&&typeof window!=='undefined'&&window.playDavyBattleSfx)window.playDavyBattleSfx('snooze');
        prefs.nextSnoozed=prefs.nextSnoozed||{};
        prefs.nextSnoozed[item.key]=Date.now()+7*24*60*60*1000;
        if(prefs.nextUp&&prefs.nextUp.key===item.key)delete prefs.nextUp;
        sList.splice(idxNum,1);
        st.outcome=davyBattleOutcome(st.stacks);
        davyDropSavePrefs();
        renderDavyBattle();
      }
      return;
    }
  });
  document.addEventListener('keydown',function(ev){
    var teamEl=document.getElementById?document.getElementById('davy-battle-team'):null;
    if(ev.key==='Escape'&&teamEl&&!teamEl.hidden){battleTeamClose();return}
    var st=davyBattleState;
    if(ev.key==='Escape'&&(st||(davyBattleEl()&&!davyBattleEl().hidden))){davyBattleClose();return}
    if(!st)return;
    if(st.phase!=='playing'||st.clash)return;
    if(ev.key==='y'||ev.key==='Y')davyBattleChoose('yes');
    else if(ev.key==='m'||ev.key==='M')davyBattleChoose('maybe');
    else if(ev.key==='n'||ev.key==='N')davyBattleChoose('no');
  });
}
if(typeof location!=='undefined'&&location.hash==='#battle-team'){
  setTimeout(function(){battleTeamOpen()},350);
}
