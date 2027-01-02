'use strict';
/* ---- Games & Scores FP coins ----
   Balance + earned log live in prefs (private-synced, per account).
   Coins are for games only; they never change progress or XP. */
var FP_DAILY_CAP=300;
function fpCoinsBalance(p){var n=p?Number(p.fpCoins):0;return isFinite(n)&&n>0?Math.floor(n):0}
function fpNormalizeEarned(log){
  if(!Array.isArray(log))return [];
  return log.filter(function(e){return e&&typeof e==='object'&&typeof e.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&Number(e.coins)>0})
    .map(function(e){return {date:e.date,game:String(e.game||'fizz-academy'),level:Math.max(1,Math.min(9,Math.floor(Number(e.level)||1))),round:Math.max(0,Math.min(9,Math.floor(Number(e.round)||0))),stars:Math.max(0,Math.min(3,Math.floor(Number(e.stars)||0))),coins:Math.floor(Number(e.coins))}});
}
function fpAwardCoins(prefsObj,round,stars,dateStr,doubleCoins){
  /* Per round win, not per level: base 40 / 50 / 60 by round
     (30 + 10 per round) plus 5 per star earned that round.
     Repeating the same round the same day pays half. Daily cap 300. */
  prefsObj=prefsObj||{};
  round=Math.max(1,Math.min(9,Math.floor(Number(round)||1)));
  stars=Math.max(0,Math.min(3,Math.floor(Number(stars)||0)));
  dateStr=/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr||''))?String(dateStr):new Date().toISOString().slice(0,10);
  var log=fpNormalizeEarned(prefsObj.fpEarned);
  var today=log.filter(function(e){return e.date===dateStr});
  var earnedToday=today.reduce(function(a,e){return a+e.coins},0);
  var repeat=today.some(function(e){return e.game==='fizz-academy'&&e.round===round});
  var base=30+round*10+stars*5;if(doubleCoins)base*=2;
  if(repeat)base=Math.floor(base/2);
  var awarded=Math.max(0,Math.min(base,FP_DAILY_CAP-earnedToday));
  prefsObj.fpCoins=fpCoinsBalance(prefsObj)+awarded;
  if(awarded>0)log.push({date:dateStr,game:'fizz-academy',level:1,round:round,stars:stars,coins:awarded});
  prefsObj.fpEarned=log.slice(-200);
  var _before=fpLifetimeCoins(prefsObj)-awarded;
  var newTitles=COIN_TITLES.filter(function(x){return _before<x.coins&&fpLifetimeCoins(prefsObj)>=x.coins}).map(function(x){return x.label});
  return {newTitles:newTitles,awarded:awarded,balance:prefsObj.fpCoins,capped:awarded<base,repeat:repeat,round:round,stars:stars,earnedToday:earnedToday+awarded,dailyCap:FP_DAILY_CAP};
}
var DAVY_COIN_AWARDS={'davy-drop':20,'davy-battle':30,'davy-battle-3d':30,'davy-battle-3d-fp':30,'glyph-drop2':20};
function fpAwardGame(prefsObj,game,base,eventId,dateStr,nowMs){
  /* Davy games pay less than Soda Alchemy rounds. Shared daily cap.
     Anti-farm: same game repeats today pay half, then quarter (min 5),
     and a 60s per-game cooldown blocks rapid replays. Dedupe by id. */
  prefsObj=prefsObj||{};game=String(game||'');if(!DAVY_COIN_AWARDS[game])return null;
  var seen=Array.isArray(prefsObj.fpSeenWins)?prefsObj.fpSeenWins:[];
  var id=typeof eventId==='string'&&eventId?eventId:'';
  if(id&&seen.indexOf(id)>=0)return null;
  nowMs=Number(nowMs)||Date.now();
  prefsObj.fpGameCooldown=prefsObj.fpGameCooldown&&typeof prefsObj.fpGameCooldown==='object'?prefsObj.fpGameCooldown:{};
  if(nowMs-(Number(prefsObj.fpGameCooldown[game])||0)<60000)return {awarded:0,balance:fpCoinsBalance(prefsObj),cooldown:true,game:game,dailyCap:FP_DAILY_CAP,newTitles:[]};
  dateStr=/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr||''))?String(dateStr):new Date(nowMs).toISOString().slice(0,10);
  var log=fpNormalizeEarned(prefsObj.fpEarned),today=log.filter(function(e){return e.date===dateStr});
  var earnedToday=today.reduce(function(a,e){return a+e.coins},0);
  var repeats=today.filter(function(e){return e.game===game}).length;
  base=Math.max(0,Math.min(60,Math.floor(Number(base)||DAVY_COIN_AWARDS[game])));
  if(repeats===1)base=Math.max(5,Math.floor(base/2));else if(repeats>=2)base=Math.max(5,Math.floor(base/4));
  var awarded=Math.max(0,Math.min(base,FP_DAILY_CAP-earnedToday));
  prefsObj.fpCoins=fpCoinsBalance(prefsObj)+awarded;
  if(awarded>0)log.push({date:dateStr,game:game,level:1,round:0,stars:0,coins:awarded});
  prefsObj.fpEarned=log.slice(-200);prefsObj.fpGameCooldown[game]=nowMs;
  if(id){seen.push(id);prefsObj.fpSeenWins=seen.slice(-200)}
  var _before=fpLifetimeCoins(prefsObj)-awarded;
  var newTitles=COIN_TITLES.filter(function(x){return _before<x.coins&&fpLifetimeCoins(prefsObj)>=x.coins}).map(function(x){return x.label});
  return {newTitles:newTitles,awarded:awarded,balance:prefsObj.fpCoins,capped:awarded<base,repeat:repeats>0,game:game,earnedToday:earnedToday+awarded,dailyCap:FP_DAILY_CAP};
}
function fpAwardGameUi(game,base,eventId){
  if(typeof prefs==='undefined'||!prefs)return null;
  var res=fpAwardGame(prefs,game,base,eventId);if(!res)return null;
  if(res.awarded>0||res.capped){savePrefs();if(window.pushPrivate)pushPrivate();renderFreePlay()}
  var toast=document.getElementById('fp-toast');
  if(toast)toast.textContent=res.cooldown?'Coins cooling down for this game. Balance: '+res.balance.toLocaleString():res.awarded>0?('+'+res.awarded+' FP! Balance: '+res.balance.toLocaleString()+(res.newTitles.length?' New title: '+res.newTitles.join(', ')+'!':'')):'Daily FP cap reached ('+res.dailyCap+'). Balance: '+res.balance.toLocaleString();
  return res;
}
function fpAbsorbBattle3dCoins(){
  var raw=null;try{raw=localStorage.getItem('progression-davy-coins-pending-v1')}catch(e){}
  if(!raw)return;try{localStorage.removeItem('progression-davy-coins-pending-v1')}catch(e){}
  var q=[];try{q=JSON.parse(raw)||[]}catch(e){}
  if(Array.isArray(q))q.forEach(function(d){if(d)fpAwardGameUi(d.game||'davy-battle-3d',d.base,d.id)});
}
var FP_ACCOMPLISHMENT_MAX=100;
function fpAwardAccomplishment(prefsObj,d,dateStr){
  /* Soda Alchemy accomplishments pay a FLAT Progress Coin amount
     (first clear 25, first 3-star clear 15, first Hard clear 15,
     finale 100 - the game owns the table; this clamps any amount
     to a sane max). Rounds no longer pay Progress Coins at all.
     Same shared daily cap, earned log and coin titles as the old
     round wins; dedupe by event id happens in fpAwardWinOnce. */
  prefsObj=prefsObj||{};d=d||{};
  var amount=Math.max(0,Math.min(FP_ACCOMPLISHMENT_MAX,Math.floor(Number(d.amount)||0)));
  dateStr=/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr||''))?String(dateStr):new Date().toISOString().slice(0,10);
  var log=fpNormalizeEarned(prefsObj.fpEarned);
  var today=log.filter(function(e){return e.date===dateStr});
  var earnedToday=today.reduce(function(a,e){return a+e.coins},0);
  var awarded=Math.max(0,Math.min(amount,FP_DAILY_CAP-earnedToday));
  prefsObj.fpCoins=fpCoinsBalance(prefsObj)+awarded;
  if(awarded>0)log.push({date:dateStr,game:'fizz-academy',level:Math.max(1,Math.min(9,Math.floor(Number(d.gameLevel)||1))),round:0,stars:Math.max(0,Math.min(3,Math.floor(Number(d.stars)||0))),coins:awarded});
  prefsObj.fpEarned=log.slice(-200);
  var _before=fpLifetimeCoins(prefsObj)-awarded;
  var newTitles=COIN_TITLES.filter(function(x){return _before<x.coins&&fpLifetimeCoins(prefsObj)>=x.coins}).map(function(x){return x.label});
  return {newTitles:newTitles,awarded:awarded,balance:prefsObj.fpCoins,capped:awarded<amount,accomplishment:String(d.accomplishment||''),earnedToday:earnedToday+awarded,dailyCap:FP_DAILY_CAP};
}
function fpAwardWinOnce(prefsObj,d,dateStr){
  /* One award per win event id: the game both postMessages (overlay)
     and queues to localStorage (new-tab play), so dedupe by id. */
  prefsObj=prefsObj||{};d=d||{};
  var seen=Array.isArray(prefsObj.fpSeenWins)?prefsObj.fpSeenWins:[];
  var id=typeof d.id==='string'&&d.id?d.id:'';
  if(id&&seen.indexOf(id)>=0)return null;
  var res=d.accomplishment?fpAwardAccomplishment(prefsObj,d,dateStr):fpAwardCoins(prefsObj,d.round||3,d.stars,dateStr,!!d.doubleCoins); /* legacy level-win queue counts as final round */
  var clearedAll=!!d.allCleared;
  if(clearedAll){
    var wasCleared=!!prefsObj.fizzAcademyCleared;
    prefsObj.fizzAcademyCleared=true;
    if(!wasCleared)res.unlockedFizzman=true;
  }
  if(id){seen.push(id);prefsObj.fpSeenWins=seen.slice(-200)}
  return res;
}
function fpSpendOnce(prefsObj,d){
  /* Boost spends in Soda Alchemy: game postMessages (overlay) and
     queues to localStorage (new-tab), dedupe by id like wins. */
  prefsObj=prefsObj||{};d=d||{};
  var seen=Array.isArray(prefsObj.fpSeenSpends)?prefsObj.fpSeenSpends:[];
  var id=typeof d.id==='string'&&d.id?d.id:'';
  if(id&&seen.indexOf(id)>=0)return null;
  var amount=Math.min(1000,Math.max(0,Math.floor(Number(d.amount)||0)));
  shopNormalize(prefsObj);
  var deducted=Math.min(amount,fpCoinsBalance(prefsObj));
  prefsObj.fpCoins=fpCoinsBalance(prefsObj)-deducted;
  prefsObj.fpSpent+=deducted;
  if(id){seen.push(id);prefsObj.fpSeenSpends=seen.slice(-200)}
  return {deducted:deducted,amount:amount,balance:prefsObj.fpCoins,item:typeof d.item==='string'?d.item:''};
}
function mergeFpCoins(localPrefs,remotePrefs){
  var local=localPrefs||{},remote=remotePrefs||{};
  var seen={},log=[];
  fpNormalizeEarned(local.fpEarned).concat(fpNormalizeEarned(remote.fpEarned)).forEach(function(e){
    var k=e.date+'|'+e.game+'|'+e.level+'|'+e.round+'|'+e.stars+'|'+e.coins+'|'+log.filter(function(x){return x.date===e.date&&x.game===e.game&&x.level===e.level&&x.round===e.round&&x.coins===e.coins}).length;
    /* Union by entry identity; identical repeats on both sides collapse
       to the larger count via the running index in the key. */
    if(seen[k])return;seen[k]=1;log.push(e);
  });
  var _l=shopNormalize(Object.assign({},local)),_r=shopNormalize(Object.assign({},remote));
  var spent=Math.max(_l.fpSpent,_r.fpSpent);
  var bal=Math.max(0,Math.max(fpCoinsBalance(local)+_l.fpSpent,fpCoinsBalance(remote)+_r.fpSpent)-spent);
  function union(a,b){var o=a.slice();b.forEach(function(x){if(o.indexOf(x)<0)o.push(x)});return o}
  var boosts={};Object.keys(SHOP_BOOSTS).forEach(function(k){boosts[k]=Math.max(_l.shopBoosts[k]||0,_r.shopBoosts[k]||0)});
  var titles=union(_l.shopTitles,_r.shopTitles);
  return {fpCoins:bal,fpSpent:spent,fpSeenSpends:union(Array.isArray(local.fpSeenSpends)?local.fpSeenSpends:[],Array.isArray(remote.fpSeenSpends)?remote.fpSeenSpends:[]).slice(-200),fpEarned:log.slice(-200),fizzAcademyCleared:!!(local.fizzAcademyCleared||remote.fizzAcademyCleared),shopOwnedCostumes:union(_l.shopOwnedCostumes,_r.shopOwnedCostumes),shopTitles:titles,shopPrizes:union(_l.shopPrizes,_r.shopPrizes),shopBoosts:boosts,equippedTitle:(function(){var cand={fpCoins:bal,fpSpent:spent,shopTitles:titles};return titleUnlocked(cand,_l.equippedTitle)?_l.equippedTitle:(titleUnlocked(cand,_r.equippedTitle)?_r.equippedTitle:'')})()};
}
function fpCoinIconHtml(){
  return '<span class="fp-coin" aria-hidden="true"></span>';
}
function fpBalanceHtml(p,cls){
  var n=fpCoinsBalance(p).toLocaleString();return '<span class="fp-balance'+(cls?' '+cls:'')+'" role="img" aria-label="Progress Coins: '+n+'">'+fpCoinIconHtml()+'<span aria-hidden="true">'+n+'</span></span>';
}
function fpCoinsHtml(p){
  var n=fpCoinsBalance(p).toLocaleString();return '<p class="fp-balance" role="img" aria-label="Progress Coins: '+n+'">'+fpCoinIconHtml()+'<span aria-hidden="true">'+n+'</span></p>';
}

/* Coin titles: auto-unlock by lifetime coins earned (balance + spent,
   so spending never loses a title). Bought titles below still work. */
var COIN_TITLES=[
 {id:'sipScout',label:'Sip Scout',coins:0},
 {id:'fizzFinder',label:'Fizz Finder',coins:100},
 {id:'bubbleBandit',label:'Bubble Bandit',coins:250},
 {id:'sodaInventor',label:'Soda Inventor',coins:500},
 {id:'juniorBrewmaster',label:'Junior Brewmaster',coins:750},
 {id:'brewmaster',label:'Brewmaster',coins:1000},
 {id:'sodaAlchemist',label:'Soda Alchemist',coins:1500},
 {id:'goldenGuzzler',label:'Golden Guzzler',coins:2000},
 {id:'carbonationCaptain',label:'Carbonation Captain',coins:2750},
 {id:'treasureTapper',label:'Treasure Tapper',coins:3500},
 {id:'fizzTycoon',label:'Fizz Tycoon',coins:5000},
 {id:'grandBrewmaster',label:'Grand Brewmaster',coins:6250},
 {id:'headSodaMaster',label:'Head Soda Master',coins:7500},
 {id:'sodaGrandmaster',label:'Soda Grandmaster',coins:8750},
 {id:'supremeSip',label:'Supreme Sip',coins:10000}];
function fpLifetimeCoins(p){p=p||{};return fpCoinsBalance(p)+Math.max(0,Math.floor(Number(p.fpSpent)||0))}
function coinTitleById(id){for(var i=0;i<COIN_TITLES.length;i++)if(COIN_TITLES[i].id===id)return COIN_TITLES[i];return null}
function coinTitlesUnlocked(p){var life=fpLifetimeCoins(p);return COIN_TITLES.filter(function(x){return life>=x.coins})}
function coinTitleTier(p){var u=coinTitlesUnlocked(p);return u.length?u[u.length-1]:COIN_TITLES[0]}
function coinTitleNext(p){var life=fpLifetimeCoins(p);for(var i=0;i<COIN_TITLES.length;i++)if(life<COIN_TITLES[i].coins)return COIN_TITLES[i];return null}
function titleLabelById(id){var c=coinTitleById(id);if(c)return c.label;return (typeof SHOP_TITLES!=='undefined'&&SHOP_TITLES[id])?SHOP_TITLES[id].label:''}
function titleUnlocked(p,id){p=p||{};var c=coinTitleById(id);if(c&&fpLifetimeCoins(p)>=c.coins)return true;return Array.isArray(p.shopTitles)&&p.shopTitles.indexOf(id)>=0&&!!titleLabelById(id)}
var SHOP_BOOSTS={miniVent:{label:'Mini Vent',price:5,desc:'Tiny pressure relief.'},bubbleHint:{label:'Bubble Hint',price:10,desc:'A little hint.'},sugarRush:{label:'Sugar Rush',price:15,desc:'Small speed boost.'},cosmosGiggle:{label:'Cosmos Giggle',price:20,desc:'Distract Cosmos briefly.'},fizzShieldMini:{label:'Mini Fizz Shield',price:25,desc:'Block one small mistake.'},coinSparkle:{label:'Coin Sparkle',price:30,desc:'Sparkle bonus next win.'},pressureFreeze:{label:'Pressure Freeze',price:50,desc:'Freeze pressure for a round.'},hintReveal:{label:'Hint Reveal',price:60,desc:'Reveal the next ingredient.'},cosmosSlow:{label:'Cosmos Slow',price:80,desc:'Slow Cosmos down for a round.'},doubleCoins:{label:'Double Coins',price:120,desc:'Double coins on your next round win.'}};
var SHOP_TITLES={strawTester:{label:'Straw Tester',price:5},bubbleWatcher:{label:'Bubble Watcher',price:10},sodaHelper:{label:'Soda Helper',price:15},fizzFriend:{label:'Fizz Friend',price:20},picklePal:{label:'Pickle Pal',price:25},juniorSipper:{label:'Junior Sipper',price:30},sodaSommelier:{label:'Soda Sommelier',price:75},bubbleBaron:{label:'Bubble Baron',price:100},pickleWhisperer:{label:'Pickle Whisperer',price:125},fizzWizard:{label:'Fizz Wizard',price:150},carbonationRoyalty:{label:'Carbonation Royalty',price:200},dirtySodaLegend:{label:'Dirty Soda Legend',price:250},supremeSip:{label:'Supreme Sip',price:300}};
var SHOP_PRIZES={paperStraw:{label:'Paper Straw',price:5,level:1,desc:'Level 1 toy. Bendable.'},bottleCap:{label:'Bottle Cap',price:10,level:1,desc:'Level 1 toy. Shiny.'},bubbleWand:{label:'Bubble Wand',price:15,level:2,desc:'Level 2 toy. Makes bubbles.'},tinySoda:{label:'Tiny Soda',price:20,level:2,desc:'Level 2 toy. One sip.'},windupDavy:{label:'Wind-up Davy',price:25,level:3,desc:'Level 3 toy. Waddles.'},glowIce:{label:'Glow Ice Cube',price:30,level:3,desc:'Level 3 toy. Glows softly.'},goldenStraw:{label:'Golden Straw',price:75,level:4,desc:'Purely fancy. Sips in style.'},tinyUmbrella:{label:'Tiny Umbrella',price:100,level:4,desc:'For very small rain.'},discoIce:{label:'Disco Ice Cube',price:150,level:5,desc:'It sparkles. It grooves.'},invisibleSoda:{label:'Invisible Soda',price:200,level:5,desc:'You cannot see it. Trust us.'},cosmosIou:{label:'Cosmos IOU',price:300,level:6,desc:'Doctor Cosmos owes you one.'}};
var SHOP_BOOSTS_KEY='progression-boosts';
var SHOP_ICONS={
paperStraw:['#0e7490','<path d="M10 22 L20 6 l4 2 L15 24z" fill="#f9a8d4"/><path d="M13 17 l5 2M16 12 l5 2" stroke="#fff" stroke-width="2"/>'],
bottleCap:['#b45309','<circle cx="16" cy="16" r="9" fill="#facc15" stroke="#92400e" stroke-width="3" stroke-dasharray="3 2"/><circle cx="16" cy="16" r="4" fill="#fef08a"/>'],
bubbleWand:['#7c3aed','<circle cx="13" cy="12" r="7" fill="none" stroke="#67e8f9" stroke-width="3"/><path d="M18 17 L26 26" stroke="#f9a8d4" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="8" r="3" fill="#a5f3fc"/>'],
tinySoda:['#be185d','<rect x="10" y="6" width="12" height="21" rx="3" fill="#ec4899"/><rect x="10" y="12" width="12" height="5" fill="#67e8f9"/><circle cx="16" cy="22" r="2" fill="#fff"/>'],
windupDavy:['#0f766e','<path d="M16 5 l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#fef08a" stroke="#92400e"/><circle cx="14" cy="15" r="1.5" fill="#111"/><circle cx="19" cy="15" r="1.5" fill="#111"/><path d="M24 8 h5M27 5v6" stroke="#e5e7eb" stroke-width="2"/>'],
glowIce:['#0369a1','<rect x="8" y="8" width="16" height="16" rx="4" fill="#7dd3fc" stroke="#e0f2fe" stroke-width="2"/><path d="M11 11 l6 6M21 11 l-4 4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>'],
goldenStraw:['#92400e','<path d="M10 24 L21 5 l4 2 L15 26z" fill="#facc15"/><path d="M13 18 l5 2M17 11 l5 2" stroke="#fff7cc" stroke-width="2"/><path d="M7 8 l2 2M25 22 l2 2" stroke="#fef08a" stroke-width="2"/>'],
tinyUmbrella:['#db2777','<path d="M5 17 a11 11 0 0 1 22 0z" fill="#f472b6"/><path d="M16 6v15a4 4 0 0 0 8 0" fill="none" stroke="#67e8f9" stroke-width="3" stroke-linecap="round"/>'],
discoIce:['#6d28d9','<rect x="8" y="8" width="16" height="16" rx="4" fill="#a78bfa"/><path d="M8 14h16M8 20h16M14 8v16M20 8v16" stroke="#f9a8d4" stroke-width="2"/><circle cx="11" cy="11" r="1.6" fill="#fff"/>'],
invisibleSoda:['#334155','<rect x="10" y="6" width="12" height="21" rx="3" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="4 3"/><circle cx="14" cy="13" r="1.5" fill="#e2e8f0"/><circle cx="19" cy="19" r="1.5" fill="#e2e8f0"/>'],
cosmosIou:['#581c87','<rect x="6" y="9" width="20" height="14" rx="2" fill="#fef3c7"/><path d="M9 14h10M9 18h7" stroke="#7c3aed" stroke-width="2"/><circle cx="23" cy="20" r="4" fill="#ec4899"/>'],
miniVent:['#155e75','<path d="M6 12h13a4 4 0 1 0-4-4M5 18h17a4 4 0 1 1-4 4" fill="none" stroke="#67e8f9" stroke-width="3" stroke-linecap="round"/>'],
bubbleHint:['#0e7490','<circle cx="15" cy="15" r="9" fill="#164e63" stroke="#67e8f9" stroke-width="2"/><text x="16" y="21" text-anchor="middle" font-size="14" font-weight="700" fill="#f9a8d4">?</text><circle cx="25" cy="7" r="3" fill="#a5f3fc"/>'],
sugarRush:['#be123c','<path d="M18 3 L8 18h7l-3 11 12-16h-8z" fill="#facc15" stroke="#f97316" stroke-width="1.5"/>'],
cosmosGiggle:['#6b21a8','<circle cx="16" cy="16" r="10" fill="#c084fc"/><circle cx="12" cy="14" r="1.6" fill="#111"/><circle cx="20" cy="14" r="1.6" fill="#111"/><path d="M10 19a7 7 0 0 0 12 0z" fill="#fff"/><path d="M16 3v4M23 6l-2 3" stroke="#f9a8d4" stroke-width="2"/>'],
fizzShieldMini:['#0f766e','<path d="M16 4l9 3v8c0 6-4 10-9 13C11 25 7 21 7 15V7z" fill="#34d399" stroke="#ccfbf1" stroke-width="2"/><circle cx="13" cy="14" r="2" fill="#fff"/><circle cx="19" cy="19" r="1.5" fill="#fff"/>'],
coinSparkle:['#92400e','<circle cx="15" cy="17" r="8" fill="#facc15" stroke="#d97706" stroke-width="2"/><path d="M15 12l1.5 3.5L20 17l-3.5 1.5L15 22l-1.5-3.5L10 17l3.5-1.5z" fill="#fff7cc"/><path d="M25 5v6M22 8h6" stroke="#fef08a" stroke-width="2"/>'],
pressureFreeze:['#075985','<path d="M16 4v24M6 10l20 12M26 10L6 22M16 4l-4 4M16 4l4 4M16 28l-4-4M16 28l4-4" stroke="#bae6fd" stroke-width="2.5" stroke-linecap="round"/>'],
hintReveal:['#9d174d','<path d="M3 16s5-8 13-8 13 8 13 8-5 8-13 8S3 16 3 16z" fill="#fbcfe8"/><circle cx="16" cy="16" r="5" fill="#db2777"/><circle cx="16" cy="16" r="2" fill="#111"/>'],
cosmosSlow:['#3730a3','<circle cx="16" cy="17" r="10" fill="#e0e7ff"/><path d="M16 11v6l5 3" stroke="#4338ca" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M11 4h10" stroke="#f9a8d4" stroke-width="3" stroke-linecap="round"/>'],
doubleCoins:['#854d0e','<circle cx="12" cy="18" r="8" fill="#facc15" stroke="#ca8a04" stroke-width="2"/><circle cx="21" cy="12" r="8" fill="#fde047" stroke="#ca8a04" stroke-width="2"/><text x="21" y="16" text-anchor="middle" font-size="10" font-weight="800" fill="#854d0e">2</text>']};
function shopIconHtml(id){var x=SHOP_ICONS[id];if(!x)return '';return '<span class="shop-icon" style="--shop-icon-bg:'+x[0]+'" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false">'+x[1]+'</svg></span>'}

function shopCostumePrice(id){var v=(typeof DAVY_VERSIONS!=='undefined')?DAVY_VERSIONS[id]:null;if(!v)return 0;if(typeof v.shopPrice==='number')return v.shopPrice;var lv=Number(v.unlockLevel)||0;return Math.min(600,Math.max(150,150+Math.round(Math.max(0,lv-12)/105*450/10)*10))}
function shopCostumeAvailable(p,id){var v=(typeof DAVY_VERSIONS!=='undefined')?DAVY_VERSIONS[id]:null;if(!v)return false;if(v.unlockMode==='fizz-clear')return false;if(v.unlockMode==='fizz-shop')return !!(p&&p.fizzAcademyCleared);return typeof v.unlockLevel==='number'&&v.unlockLevel>0}
function shopNormalize(p){p=p||{};if(!Array.isArray(p.shopOwnedCostumes))p.shopOwnedCostumes=[];if(!Array.isArray(p.shopTitles))p.shopTitles=[];if(!Array.isArray(p.shopPrizes))p.shopPrizes=[];if(!p.shopBoosts||typeof p.shopBoosts!=='object')p.shopBoosts={};Object.keys(SHOP_BOOSTS).forEach(function(k){p.shopBoosts[k]=Math.max(0,Math.floor(Number(p.shopBoosts[k])||0))});if(typeof p.equippedTitle!=='string'||!titleUnlocked(p,p.equippedTitle))p.equippedTitle='';p.fpSpent=Math.max(0,Math.floor(Number(p.fpSpent)||0));p.fizzAcademyCleared=!!p.fizzAcademyCleared;return p}
function shopItem(kind,id,p){if(kind==='boost')return SHOP_BOOSTS[id];if(kind==='title')return coinTitleById(id)?null:SHOP_TITLES[id];if(kind==='prize')return SHOP_PRIZES[id];if(kind==='costume'&&typeof DAVY_VERSIONS!=='undefined'&&DAVY_VERSIONS[id]){var v=DAVY_VERSIONS[id];if(v.unlockMode==='fizz-clear')return null;if(v.unlockMode==='fizz-shop'&&!(p&&p.fizzAcademyCleared))return null;return{label:v.label,price:shopCostumePrice(id)}}return null}
function shopBuy(p,kind,id){p=shopNormalize(p||{});var it=shopItem(kind,id,p);if(!it)return{ok:false,reason:'unknown'};if(kind==='costume'&&p.shopOwnedCostumes.indexOf(id)>=0)return{ok:false,reason:'owned'};if(kind==='title'&&p.shopTitles.indexOf(id)>=0)return{ok:false,reason:'owned'};if(kind==='prize'&&p.shopPrizes.indexOf(id)>=0)return{ok:false,reason:'owned'};if(fpCoinsBalance(p)<it.price)return{ok:false,reason:'insufficient',price:it.price,balance:fpCoinsBalance(p)};p.fpCoins=fpCoinsBalance(p)-it.price;p.fpSpent+=it.price;if(kind==='costume')p.shopOwnedCostumes.push(id);else if(kind==='title'){p.shopTitles.push(id);if(!p.equippedTitle)p.equippedTitle=id}else if(kind==='prize')p.shopPrizes.push(id);else if(kind==='boost')p.shopBoosts[id]++;return{ok:true,price:it.price,balance:p.fpCoins,label:it.label}}
function shopWriteBoosts(p){try{localStorage.setItem(SHOP_BOOSTS_KEY,JSON.stringify(shopNormalize(p||{}).shopBoosts))}catch(e){}}
function shopReadBoosts(p){p=shopNormalize(p||{});try{var raw=localStorage.getItem(SHOP_BOOSTS_KEY);if(raw){var b=JSON.parse(raw)||{};Object.keys(SHOP_BOOSTS).forEach(function(k){if(typeof b[k]!=='undefined')p.shopBoosts[k]=Math.max(0,Math.floor(Number(b[k])||0))})}}catch(e){}return p.shopBoosts}
function shopTitleLabel(p){p=shopNormalize(p||{});return p.equippedTitle?titleLabelById(p.equippedTitle):''}
function availableTitles(p){p=shopNormalize(p||{});var seen={},rows=[];coinTitlesUnlocked(p).forEach(function(x){seen[x.id]=1;rows.push({id:x.id,label:x.label})});p.shopTitles.forEach(function(id){if(!seen[id]&&titleLabelById(id)){seen[id]=1;rows.push({id:id,label:titleLabelById(id)})}});return rows}
function profileTitleHtml(p){p=shopNormalize(p||{});var rows=availableTitles(p);if(rows.length>1){return '<div class="profile-title-row"><label for="profile-title-select">Title</label><select class="profile-title-select" id="profile-title-select" data-profile-title-select aria-label="Choose your profile title"><option value=""'+(!p.equippedTitle?' selected':'')+'>No title</option>'+rows.map(function(r){return '<option value="'+r.id+'"'+(p.equippedTitle===r.id?' selected':'')+'>'+r.label+'</option>'}).join('')+'</select></div>'}return p.equippedTitle?'<div class="profile-title">'+titleLabelById(p.equippedTitle)+'</div>':''}
function coinShopHtml(p){p=shopNormalize(p||{});var bal=fpCoinsBalance(p);
 function btn(kind,id,price,owned,label){return owned?'<button class="btn" type="button" disabled>'+(label||'Owned')+'</button>':'<button class="btn" type="button" data-shop-buy="'+kind+':'+id+'"'+(bal<price?' disabled title="Not enough coins"':'')+'>Buy '+price+'</button>'}
 var costumes=(typeof DAVY_VERSIONS!=='undefined'?Object.keys(DAVY_VERSIONS):[]).filter(function(id){return shopCostumeAvailable(p,id)}).map(function(id){var v=DAVY_VERSIONS[id],owned=p.shopOwnedCostumes.indexOf(id)>=0,price=shopCostumePrice(id),sub=v.unlockMode==='fizz-shop'?'Soda Alchemy Champion exclusive':('Level '+v.unlockLevel+' or buy early');return '<li class="shop-row"><div class="shop-main"><h4>'+String(v.label)+'</h4><p class="muted">'+sub+'</p>'+(owned?'<button class="btn" type="button" data-shop-wear="'+id+'">Wear</button>':btn('costume',id,price,false))+'</div></li>'}).join('');
 var boosts=Object.keys(SHOP_BOOSTS).map(function(id){var it=SHOP_BOOSTS[id];return '<li class="shop-row">'+shopIconHtml(id)+'<div class="shop-main"><h4>'+it.label+'</h4><p class="muted">'+it.desc+' Owned: '+(p.shopBoosts[id]||0)+'</p>'+btn('boost',id,it.price,false)+'</div></li>'}).join('');
 var titles=Object.keys(SHOP_TITLES).filter(function(id){return id!=='supremeSip'}).map(function(id){var it=SHOP_TITLES[id],owned=p.shopTitles.indexOf(id)>=0;return '<li class="shop-row"><div class="shop-main"><h4>'+it.label+'</h4><p class="muted">Profile title</p>'+(owned?'<button class="btn" type="button" data-shop-equip-title="'+id+'"'+(p.equippedTitle===id?' disabled':'')+'>'+(p.equippedTitle===id?'Equipped':'Equip')+'</button>':btn('title',id,it.price,false))+'</div></li>'}).join('');
 var life=fpLifetimeCoins(p),nextT=coinTitleNext(p);
 var coinTitles='<p class="muted">Lifetime coins: '+life.toLocaleString()+(nextT?' \u00b7 Next: '+nextT.label+' at '+nextT.coins.toLocaleString()+' ('+(nextT.coins-life).toLocaleString()+' to go)':' \u00b7 Top title reached')+'</p><ul class="shop-list">'+COIN_TITLES.map(function(x){var un=life>=x.coins;return '<li class="shop-row"><div class="shop-main"><h4>'+x.label+'</h4><p class="muted">'+(x.coins?x.coins.toLocaleString()+' lifetime coins':'Starting title')+'</p>'+(un?'<button class="btn" type="button" data-shop-equip-title="'+x.id+'"'+(p.equippedTitle===x.id?' disabled':'')+'>'+(p.equippedTitle===x.id?'Equipped':'Equip')+'</button>':'<button class="btn" type="button" disabled>Locked</button>')+'</div></li>'}).join('')+'</ul>';
 var prizes=Object.keys(SHOP_PRIZES).map(function(id){var it=SHOP_PRIZES[id],owned=p.shopPrizes.indexOf(id)>=0;return '<li class="shop-row">'+shopIconHtml(id)+'<div class="shop-main"><h4>'+it.label+'</h4><p class="muted">'+it.desc+'</p>'+btn('prize',id,it.price,owned)+'</div></li>'}).join('');
 function sec(icon,t,body,open){return '<details class="shop-section"'+(open?' open':'')+'><summary><span class="ms" aria-hidden="true">'+icon+'</span><span>'+t+'</span><span class="secchev" aria-hidden="true">chevron_right</span></summary>'+body+'</details>'}
 return '<details class="coin-shop" aria-label="Progress Coin Shop"><summary><span class="ms" aria-hidden="true">storefront</span><strong>Progress Coin Shop</strong> '+fpBalanceHtml(p)+'<span class="secchev" aria-hidden="true">chevron_right</span></summary><p class="muted">Entry items from 5 coins. Costumes early, boosts, level toys, titles.</p>'+sec('toys','Funny prize toys (level toys)','<ul class="shop-list">'+prizes+'</ul>',true)+sec('bolt','Game boosts','<ul class="shop-list">'+boosts+'</ul>')+sec('badge','Buy titles','<ul class="shop-list">'+titles+'</ul>')+sec('workspace_premium','Coin titles',coinTitles)+sec('checkroom','Davy costumes','<ul class="shop-list">'+costumes+'</ul>')+'<p class="fp-toast" id="shop-toast" role="status" aria-live="polite"></p></details>'}

function playerInventoryHtml(p){p=shopNormalize(p||{});
 var costumes=p.shopOwnedCostumes.filter(function(id){return typeof DAVY_VERSIONS!=='undefined'&&DAVY_VERSIONS[id]}).map(function(id){return '<li class="shop-row subitem inventory-subitem"><div class="shop-main"><h4>'+String(DAVY_VERSIONS[id].label)+'</h4><p class="muted">Costume</p><button class="btn" type="button" data-shop-wear="'+id+'">Wear</button></div></li>'}).join('')||'<p class="muted">No bought costumes yet. Level costumes still unlock free.</p>';
 var boosts=Object.keys(SHOP_BOOSTS).filter(function(id){return p.shopBoosts[id]>0}).map(function(id){return '<li class="shop-row subitem inventory-subitem">'+shopIconHtml(id)+'<div class="shop-main"><h4>'+SHOP_BOOSTS[id].label+'</h4><p class="muted">Boost x '+p.shopBoosts[id]+'</p></div></li>'}).join('')||'<p class="muted">No boosts yet.</p>';
 var toys=p.shopPrizes.filter(function(id){return SHOP_PRIZES[id]}).map(function(id){return '<li class="shop-row subitem inventory-subitem"><button class="toy-play" type="button" data-toy-play="'+id+'" aria-label="Play with '+SHOP_PRIZES[id].label+'">'+shopIconHtml(id)+'<h4>'+SHOP_PRIZES[id].label+'</h4><p class="muted">Toy. '+SHOP_PRIZES[id].desc+' Tap to play.</p></button></li>'}).join('')||'<p class="muted">No toys yet.</p>';
 var seenT={},titleRows=[];
 coinTitlesUnlocked(p).forEach(function(x){seenT[x.id]=1;titleRows.push({id:x.id,label:x.label,src:x.coins?('Coin title \u00b7 '+x.coins.toLocaleString()+' lifetime coins'):'Coin title \u00b7 starting title'})});
 p.shopTitles.forEach(function(id){if(!seenT[id]&&titleLabelById(id)){seenT[id]=1;titleRows.push({id:id,label:titleLabelById(id),src:'Bought title'})}});
 var titles=titleRows.map(function(r){return '<li class="shop-row subitem inventory-subitem"><div class="shop-main"><h4>'+r.label+'</h4><p class="muted">'+r.src+'</p><button class="btn" type="button" data-shop-equip-title="'+r.id+'"'+(p.equippedTitle===r.id?' disabled':'')+'>'+(p.equippedTitle===r.id?'Equipped':'Equip')+'</button></div></li>'}).join('')||'<p class="muted">No titles yet.</p>';
 var nextT2=coinTitleNext(p);if(nextT2)titles+='<p class="muted">Next coin title: '+nextT2.label+' at '+nextT2.coins.toLocaleString()+' lifetime coins ('+(nextT2.coins-fpLifetimeCoins(p)).toLocaleString()+' to go).</p>';
 function sec2(icon,t,body,open){var n=(body.match(/<li /g)||[]).length;return '<details class="shop-section inventory-group"'+(open?' open':'')+'><summary><span class="ms" aria-hidden="true">'+icon+'</span><span>'+t+' <span class="muted">\u00b7 '+n+(n===1?' item':' items')+'</span></span><span class="secchev" aria-hidden="true">chevron_right</span></summary><ul class="shop-list inventory-sublist">'+body+'</ul></details>'}
 return '<details class="player-inventory" aria-label="Player Inventory"><summary><span class="ms" aria-hidden="true">inventory_2</span><strong>Player Inventory</strong><span class="secchev" aria-hidden="true">chevron_right</span></summary>'+sec2('toys','Toys',toys,true)+sec2('bolt','Boosts',boosts)+sec2('badge','Titles',titles)+sec2('checkroom','Costumes',costumes)+'</details>'}

var TOY_ANIMS={paperStraw:['sip','Davy takes a bendy sip and burps bubbles!','bubble','FIZZ!'],goldenStraw:['sip','A fancy golden sip. Maximum sparkle!','star','BLING!'],tinySoda:['sip','One tiny sip. One enormous burp!','bubble','BURP!'],bottleCap:['flip','Davy flips for the shiny cap!','star','PING!'],bubbleWand:['bubble','Davy floats away in a bubble!','bubble','POP!'],windupDavy:['waddle','Wind-up Davy waddles at full speed!','confetti','WADDLE!'],glowIce:['glow','Davy glows like a tiny disco moon!','star','GLOW!'],discoIce:['disco','Disco Davy grooves dangerously well!','confetti','BOOGIE!'],tinyUmbrella:['twirl','Davy twirls through very small rain!','drop','WHOOSH!'],invisibleSoda:['vanish','Where did Davy go? Poof!','puff','POOF!'],cosmosIou:['bow','Cosmos owes Davy one. Davy takes a bow!','confetti','IOU!']};
/* Unique synthesized sound per toy (WebAudio, no files). Called only
   from the toy tap, so autoplay policy is satisfied. Respects the
   Davy sound setting (prefs.mascotSound) when prefs is loaded. */
var toyAudioCtx=null;
function playToySound(id){
 if(typeof prefs!=='undefined'&&prefs&&prefs.mascotSound===false)return;
 try{
  var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  if(!toyAudioCtx)toyAudioCtx=new AC();
  var ctx=toyAudioCtx;if(ctx.state==='suspended')ctx.resume();
  var t=ctx.currentTime+0.02,master=ctx.createGain();master.gain.value=0.18;master.connect(ctx.destination);
  function tone(type,f0,f1,at,dur,vol){var o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t+at);o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+at+dur);g.gain.setValueAtTime(0,t+at);g.gain.linearRampToValueAtTime(vol,t+at+0.012);g.gain.exponentialRampToValueAtTime(0.001,t+at+dur);o.connect(g);g.connect(master);o.start(t+at);o.stop(t+at+dur+0.05)}
  function noise(at,dur,vol,fType,f0,f1){var len=Math.max(1,Math.floor(ctx.sampleRate*dur)),buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);for(var i=0;i<len;i++)d[i]=Math.random()*2-1;var src=ctx.createBufferSource();src.buffer=buf;var flt=ctx.createBiquadFilter();flt.type=fType;flt.frequency.setValueAtTime(f0,t+at);flt.frequency.exponentialRampToValueAtTime(Math.max(40,f1),t+at+dur);var g=ctx.createGain();g.gain.setValueAtTime(0,t+at);g.gain.linearRampToValueAtTime(vol,t+at+0.015);g.gain.exponentialRampToValueAtTime(0.001,t+at+dur);src.connect(flt);flt.connect(g);g.connect(master);src.start(t+at);src.stop(t+at+dur+0.05)}
  if(id==='paperStraw'){/* bendy straw slurp + bubble burp */noise(0,0.35,0.25,'bandpass',900,2400);tone('sine',420,900,0,0.3,0.35);tone('sine',180,90,0.38,0.16,0.7);tone('sine',700,1200,0.42,0.09,0.3)}
  else if(id==='bottleCap'){/* metal cap ping + spin rattle */tone('square',2093,2093,0,0.28,0.22);tone('sine',3136,3136,0,0.34,0.3);tone('sine',1568,1568,0.02,0.2,0.2);[0.3,0.38,0.45,0.51].forEach(function(at,i){tone('square',1800-i*250,1200-i*200,at,0.05,0.14)})}
  else if(id==='bubbleWand'){/* rising bubbles, then POP */[520,660,820,1040].forEach(function(f,i){tone('sine',f,f*1.7,i*0.11,0.13,0.4)});tone('square',1100,240,0.5,0.09,0.4);noise(0.5,0.08,0.3,'highpass',1800,3200)}
  else if(id==='tinySoda'){/* can crack, fizz, enormous burp */noise(0,0.07,0.5,'highpass',2500,4000);tone('square',2400,900,0,0.06,0.2);noise(0.06,0.4,0.22,'highpass',3200,5200);tone('sawtooth',130,65,0.5,0.34,0.55);tone('sine',95,55,0.5,0.36,0.8)}
  else if(id==='windupDavy'){/* ratchet wind-up clicks + waddle steps */for(var i=0;i<7;i++)tone('square',1500+i*160,900, i*0.055,0.035,0.16);[0.45,0.62,0.79,0.96].forEach(function(at,i){tone('sine',i%2?300:240,120,at,0.09,0.6)});tone('triangle',880,1320,1.12,0.16,0.35)}
  else if(id==='glowIce'){/* icy shimmer chime */[1319,1760,2217,2637].forEach(function(f,i){tone('sine',f,f,i*0.09,0.42,0.3)});noise(0,0.5,0.06,'highpass',6000,9000)}
  else if(id==='goldenStraw'){/* fancy sparkle arpeggio + sip */[1047,1319,1568,2093,2637].forEach(function(f,i){tone('triangle',f,f,i*0.07,0.3,0.4)});noise(0.4,0.25,0.14,'bandpass',1600,3000);tone('sine',600,1100,0.4,0.22,0.3)}
  else if(id==='tinyUmbrella'){/* whoosh open + tiny rain patter */noise(0,0.3,0.4,'bandpass',500,2600);tone('sine',500,1500,0,0.22,0.3);for(var j=0;j<9;j++)noise(0.34+j*0.07,0.035,0.16,'highpass',3800,5200)}
  else if(id==='discoIce'){/* funk bass riff + hats */[98,98,147,98,131,98,165,196].forEach(function(f,i){tone('sawtooth',f,f,i*0.13,0.11,0.45)});for(var k=0;k<8;k++)noise(k*0.13+0.065,0.04,0.14,'highpass',7000,9000);tone('square',784,784,1.05,0.12,0.25);tone('square',1047,1047,1.17,0.16,0.25)}
  else if(id==='invisibleSoda'){/* ghostly poof, vanishing pitch */noise(0,0.45,0.4,'lowpass',2400,180);tone('sine',1400,220,0,0.5,0.3);tone('sine',90,45,0.05,0.3,0.5)}
  else if(id==='cosmosIou'){/* paper stamp thump + sad trombone-ish IOU */tone('sine',160,55,0,0.18,0.9);noise(0,0.1,0.3,'lowpass',900,300);[392,370,349,311].forEach(function(f,i){tone('sawtooth',f,f*0.96,0.25+i*0.2,0.19,0.22)})}
  else{tone('sine',660,990,0,0.15,0.5)}
 }catch(err){}
}
function playToyAnimation(id){var it=SHOP_PRIZES[id];if(!it)return;playToySound(id);var a=TOY_ANIMS[id]||['disco','Davy plays with the '+it.label+'!','confetti','WOW!'];var old=document.querySelector('.toy-stage');if(old)old.remove();var wrap=document.createElement('div');wrap.className='toy-stage';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-label',it.label);var colors=['#f2c14e','#ff4fa3','#4fc3f7','#7ee787','#b388ff','#ff8a65'];var parts='';for(var i=0;i<34;i++){var ang=(i/34)*Math.PI*2+((i%5)*.13),dist=78+((i*37)%105),dx=Math.round(Math.cos(ang)*dist),dy=Math.round(Math.sin(ang)*dist*.78-42);parts+='<span class="toy-particle p-'+a[2]+'" style="--dx:'+dx+'px;--dy:'+dy+'px;--rot:'+((i*53)%520-260)+'deg;--pc:'+colors[i%colors.length]+';animation-delay:'+((i%9)*.045)+'s" aria-hidden="true">'+(a[2]==='note'?'♪':'')+'</span>'}var sparks='';for(var j=0;j<12;j++)sparks+='<span class="toy-spark" style="left:'+(5+j*8)+'%;bottom:'+(24+(j%4)*34)+'px;animation-delay:'+(j*.09)+'s" aria-hidden="true">\u2726</span>';wrap.innerHTML='<div class="toy-stage-card motion-'+a[0]+'"><div class="toy-stage-scene"><span class="toy-flash"></span><span class="toy-ring"></span><span class="toy-ring r2"></span>'+parts+sparks+'<span class="toy-burst-word">'+a[3]+'</span><div class="toy-stage-davy">'+davyArtHtml(davyVersion())+'</div><div class="toy-stage-toy">'+shopIconHtml(id)+'</div></div><strong>'+it.label+'</strong><p class="muted">'+a[1]+'</p><button class="btn" type="button" data-toy-close>Close</button></div>';document.body.appendChild(wrap);var close=function(){wrap.remove()};wrap.addEventListener('click',function(e){if(e.target===wrap||e.target.closest('[data-toy-close]'))close()});setTimeout(function(){if(wrap.parentNode)close()},3600)}
function fpPlayOverlaySvg(){
  return '<span class="fp-play-overlay" aria-hidden="true"><svg viewBox="0 0 36 36" focusable="false"><path d="M11.5 8.8c0-1.15 1.24-1.87 2.24-1.3l14.1 8.2c.99.58.99 2.02 0 2.6l-14.1 8.2c-1 .57-2.24-.15-2.24-1.3V8.8Z" fill="#fff" stroke="#000" stroke-opacity="0.45" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round"/></svg></span>';
}
function gamesScoresHtml(p){
  return '<details class="profile-subtile games-scores" id="free-play" aria-label="Free Play Games">'
    +'<summary class="profile-subtile-head"><h3><span class="ms" aria-hidden="true">sports_esports</span> Free Play Games</h3>'
    +fpBalanceHtml(p,'fp-balance-head')
    +'<span class="secchev" aria-hidden="true">chevron_right</span></summary>'
    +'<p class="muted">No lists needed.</p>'
    +'<div class="free-play-card">'
    +'<button class="btn fp-play-thumb" type="button" data-free-play-open aria-label="Play Soda Alchemy">'
    +'<img src="free-play/fizz-academy/assets/key-visual.webp" alt="Finnegan the Fizzman and teen Doctor Cosmos at the Soda Academy" loading="lazy">'
    +fpPlayOverlaySvg()+'</button>'
    +'<div class="free-play-main"><h3>Soda Alchemy</h3>'
    +'<p class="muted">Progress Coins for accomplishments: first clear 25, 3 stars 15, Hard clear 15, finale 100. Rounds pay Fizz Coins inside the game. Davy games pay too: Drop 20, Battle 30, Glyph 20. Repeats pay less. Daily cap 300 shared.</p>'
    +'<p class="fp-toast" id="fp-toast" role="status" aria-live="polite"></p>'
    +'</div></div>'
    +'<div class="free-play-card">'
    +'<button class="btn fp-play-thumb" type="button" data-free-play-open="free-play/davy-battle-3d/index.html" data-free-play-title="Davy Battle 3D" aria-label="Play Davy Battle 3D Free Play">'
    +'<img class="fp-thumb-davy" src="assets/davy/fizzman_davy.webp" alt="Finnegan Fizzman Davy in the 3D Sea Arena" loading="lazy">'
    +fpPlayOverlaySvg()+'</button>'
    +'<div class="free-play-main"><h3>Davy Battle 3D</h3>'
    +'<p class="muted">Battle sea monsters in the 3D Wet Sea Arena - no lists needed. Pays up to 60 FP.</p>'
    +'</div></div>'+playerInventoryHtml(p)+coinShopHtml(p)+'</details>';
}
