'use strict';
/* ---- What is this app? ----
   For new people (Overall Progression 2% or less, own profile) this
   tile sits at the very top of the main page, above Current Profile
   and onboarding. Past 2% it leaves the main page and lives in
   Settings > Progress, Badges & Info, so it stays findable. The
   summary description expands when the tile is clicked. */
function whatIsAppAtTop(pctValue,viewing){
  return !viewing&&Number(pctValue)<=2;
}
function whatIsAppHtml(){
  return '<details class="dim" aria-label="What is this app?">'
    +'<summary class="sechead"><h2><span class="ms" aria-hidden="true">info</span> What is this app?</h2><span class="secchev" aria-hidden="true">chevron_right</span></summary>'
    +'<div class="what-is-app-body">'
    +'<p><strong>Progression tracks how much of the things you love you have finished.</strong> Pick lists (Star Wars, Marvel, Disney, the Beatles, board games, national parks, scripture...) and check off what you have done. Add your own lists by API or upload.</p>'
    +'<p><strong>What counts as a completion?</strong> Watched it, read it, listened to it, played it, visited it, finished it. Honestly, your call.</p>'
    +'<p>Your <strong>Overall Progression</strong> % and star score grow as you check things off, and <strong>Davy</strong> your starfish companion earns XP, levels, and costumes. No account needed to start.</p>'
    +'<p class="muted">New here? Use Get started with Davy below. This tile moves to Settings &gt; Progress, Badges &amp; Info once your Overall Progression passes 2%.</p>'
    +'</div></details>';
}
function renderWhatIsApp(){
  var el=document.getElementById('what-is-app-tile');
  if(!el)return;
  var viewing=typeof viewingProfile!=='undefined'&&!!viewingProfile;
  var ost=computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  var atTop=whatIsAppAtTop(ost.pct,viewing);
  /* dataset is a read-only getter in real browsers: assigning to it
     throws and kills the whole render (onboarding included). */
  if(!el.dataset.rendered){el.innerHTML=whatIsAppHtml();el.dataset.rendered='1'}
  el.hidden=false;
  var topEl=document.getElementById('main-tiles-top');
  var infoEl=document.getElementById('settings-progress-badges-info');
  if(atTop&&topEl&&topEl.insertBefore){
    if(el.parentNode!==topEl||topEl.firstChild!==el)topEl.insertBefore(el,topEl.firstChild);
  }else if(!atTop&&infoEl&&infoEl.appendChild&&el.parentNode!==infoEl){
    infoEl.appendChild(el);
  }
  el.dataset.placement=atTop?'top':'info';
}
/* ---- Onboarding (Get started) ----
   A tile below Current Profile for brand new users and anyone whose
   Overall Progression is under 5%. It can be turned off in Settings
   (Appearance & UI > Onboarding) or with the checkbox on the tile.
   Wizard: pick a path (Most popular combined with Davy's favorites /
   interests / pick my own lists), adjust the lists at a detailed level, then
   quick-mark what is already done (whole sublists or single items).
   Finishing makes the chosen lists the user's lists; checked
   progress is never deleted, even for lists left unselected. While
   the wizard is open this session it stays visible even if marking
   things done crosses 5%, so it never vanishes mid-flow. */
var ONBOARDING_PACKS={
  popular:{label:'Most popular',desc:'The lists most people start with: Star Wars, Marvel, Harry Potter, Disney, Friends, Beatles and more. Opens with these selected; add Davy\u2019s favorites with one checkbox.',
    catalogs:['star-wars','marvel','harry-potter','lord-of-the-rings','disney','pixar','friends','the-office','beatles','nintendo','james-bond','modern-board-games']}
};
/* Davy's favorites are the rest of the default profile: every list in
   DEFAULT_CATALOGS outside Most popular. Derived, not a second list to
   keep in sync, so changing the defaults changes his favorites too.
   DEFAULT_CATALOGS is assigned later in this file; read it at call
   time, never while this block first runs. */
function onboardingDavyFavorites(){
  var popular=ONBOARDING_PACKS.popular.catalogs;
  var defaults=(typeof DEFAULT_CATALOGS!=='undefined'&&DEFAULT_CATALOGS)||[];
  return defaults.filter(function(id){
    return popular.indexOf(id)===-1&&!!onboardingCatalog(id);
  });
}
function onboardingDavyFavoritesState(){
  var favs=onboardingDavyFavorites();
  var sel=onboardingState.selected||{};
  var n=favs.filter(function(id){return !!sel[id]}).length;
  return {selected:n,total:favs.length,all:favs.length>0&&n===favs.length,some:n>0&&n<favs.length};
}
function onboardingSetDavyFavorites(on){
  onboardingState.davyFavorites=!!on;
  onboardingState.selected=onboardingState.selected||{};
  onboardingDavyFavorites().forEach(function(id){onboardingState.selected[id]=!!on});
  return onboardingDavyFavoritesState();
}
var ONBOARDING_INTERESTS=[
  {id:'sagas',label:'Movies & story sagas',desc:'Star Wars, Marvel, Lord of the Rings, Harry Potter, DC',catalogs:['star-wars','marvel','lord-of-the-rings','harry-potter','dc','dune','narnia','james-bond']},
  {id:'family',label:'Family & animation',desc:'Disney, Pixar, Studio Ghibli, Christmas classics',catalogs:['disney','pixar','studio-ghibli','harry-potter','narnia','christmas-classics']},
  {id:'tv',label:'TV & streaming',desc:'Friends, Seinfeld, The Office, Psych, X-Files, Doctor Who',catalogs:['friends','seinfeld','the-office','psych','x-files','the-simpsons','doctor-who','star-trek','stranger-things']},
  {id:'books',label:'Books & classics',desc:'Harry Potter, Dune, Stephen King, Shakespeare, Sherlock Holmes',catalogs:['harry-potter','lord-of-the-rings','dune','narnia','stephen-king','shakespeare','sherlock-holmes','classic-authors','percy-jackson']},
  {id:'music',label:'Music',desc:'Beatles, Queen, Michael Jackson, Madonna, Johnny Cash',catalogs:['beatles','queen','michael-jackson','madonna','elton-john','abba','johnny-cash','radiohead']},
  {id:'classical',label:'Classical & jazz',desc:'Bach, Mozart, Beethoven, Miles Davis, Ella Fitzgerald',catalogs:['bach','mozart','beethoven','miles-davis','louis-armstrong','duke-ellington','ella-fitzgerald']},
  {id:'games',label:'Video games',desc:'Nintendo, Blizzard, Final Fantasy, Kingdom Hearts',catalogs:['nintendo','blizzard','final-fantasy','kingdom-hearts']},
  {id:'board',label:'Board games',desc:'Classic and modern board games, Catan, Ticket to Ride',catalogs:['classic-board-games','modern-board-games','catan','ticket-to-ride']},
  {id:'places',label:'Places to visit',desc:'US National Parks, States of USA, Countries',catalogs:['national-parks','us-states','countries']},
  {id:'scripture',label:'Scripture',desc:'Bible and Latter-Day Saints scripture',catalogs:['bible','lds-scripture']}
];
var onboardingState={step:'path',path:'',interests:{},selected:null,search:'',markSearch:'',expanded:{},expandedDims:{},active:false,open:true,davyAnimStart:0,davyFavorites:false};
function onboardingEligible(pct,off,done,viewing,active){
  if(off||done||viewing)return false;
  return Number(pct)<5||!!active;
}
function onboardingCatalog(id){
  return (typeof universes!=='undefined'?universes:[]).filter(function(u){return u.id===id})[0]||null;
}
function onboardingSelectedIds(){
  var sel=onboardingState.selected||{};
  return Object.keys(sel).filter(function(id){return sel[id]&&onboardingCatalog(id)});
}
function onboardingSetSelected(ids){
  onboardingState.selected={};
  (ids||[]).forEach(function(id){if(onboardingCatalog(id))onboardingState.selected[id]=true});
}
function onboardingInterestCatalogs(interests){
  var seen={},out=[];
  ONBOARDING_INTERESTS.forEach(function(it){
    if(!interests||!interests[it.id])return;
    it.catalogs.forEach(function(id){if(!seen[id]&&onboardingCatalog(id)){seen[id]=1;out.push(id)}});
  });
  return out;
}
function onboardingCandidateIds(){
  if(onboardingState.path==='popular')
    return ONBOARDING_PACKS.popular.catalogs.filter(function(id){return !!onboardingCatalog(id)})
      .concat(onboardingDavyFavorites());
  if(onboardingState.path==='interests')return onboardingInterestCatalogs(onboardingState.interests);
  return (typeof universes!=='undefined'?universes:[]).map(function(u){return u.id});
}
/* The Davy in the onboarding header: starts as a little Baby
   starfish and animates through his changing levels, growing from
   tiny to full size, then loops. The phase is anchored to the first
   render this session so wizard re-renders do not restart him, and
   the animation is skipped when animations are off or the user
   prefers reduced motion (static current Davy instead). */
var ONBOARDING_DAVY_ORDER=['baby','page','squire','knight','mega','music','pirate','king','bard','graywizard','paladin','dragontamer','samurai','pharaoh','whitewizard'];
var ONBOARDING_DAVY_SCALES={baby:.48,page:.56,squire:.64,knight:.72,mega:.78,music:.82,pirate:.86,king:.9,bard:.93,graywizard:.96,paladin:.99,dragontamer:1.02,samurai:1.04,pharaoh:1.06,whitewizard:1.08};
var ONBOARDING_DAVY_SLOT=1.2;
function onboardingDavyArtHtml(id,delay){
  var v=DAVY_VERSIONS[id];if(!v)return '';
  var style='--davy-scale:'+(ONBOARDING_DAVY_SCALES[id]||1)+';animation-delay:'+delay+'s';
  if(typeof v.sheet==='number'){
    var col=v.sheet%8,row=Math.floor(v.sheet/8);
    return '<span class="davy-sprite" aria-hidden="true" style="background-position:'+(col/7*100)+'% '+(row/3*100)+'%;'+style+'"></span>';
  }
  return '<img src="'+esc(v.src)+'" alt="" aria-hidden="true" style="'+style+'">';
}
function onboardingDavyHtml(now,animate){
  if(animate===undefined){
    animate=!(typeof prefs!=='undefined'&&prefs&&prefs.mascotEnabled===false);
    try{if(animate&&typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)animate=false}catch(e){}
  }
  if(!animate){
    return '<figure class="onboarding-davy is-static"><span class="onboarding-davy-stage"><img src="assets/davy/baby_davy.webp" alt="Baby Davy"></span>'
      +'<figcaption><span>Level 0<br>Baby</span></figcaption></figure>';
  }
  var cycle=ONBOARDING_DAVY_ORDER.length*ONBOARDING_DAVY_SLOT;
  var t=Number(now)||Date.now();
  if(!onboardingState.davyAnimStart)onboardingState.davyAnimStart=t;
  var phase=((t-onboardingState.davyAnimStart)/1000)%cycle;
  if(phase<0)phase+=cycle;
  var imgs='',labels='';
  ONBOARDING_DAVY_ORDER.forEach(function(id,i){
    var v=DAVY_VERSIONS[id];if(!v)return;
    var delay=(i*ONBOARDING_DAVY_SLOT-phase).toFixed(3);
    imgs+=onboardingDavyArtHtml(id,delay);
    labels+='<span aria-hidden="true" style="animation-delay:'+delay+'s">Level '+v.unlockLevel+'<br>'+esc(v.short)+'</span>';
  });
  return '<figure class="onboarding-davy" role="img" style="--davy-cycle:'+cycle+'s;--davy-phase:'+(-phase).toFixed(3)+'s" '
    +'aria-label="Davy growing from Baby at Level 0 through Page, Squire, Star Knight, Mega Knight, Cool Guy Music, Pirate, King, Bard, Gray Wizard, Paladin, Dragon Tamer, Samurai and Egyptian Pharaoh to White Wizard at Level 117 as he levels up">'
    +'<span class="onboarding-davy-stage">'+imgs+'</span><figcaption>'+labels+'</figcaption></figure>';
}
function onboardingApplyLists(){
  var ids=onboardingSelectedIds();
  if(!ids.length||typeof prefs==='undefined'||!prefs)return false;
  prefs.enabledCatalogs=ids.slice();
  var rest=(prefs.catalogOrder||[]).filter(function(id){return ids.indexOf(id)===-1});
  prefs.catalogOrder=ids.concat(rest);
  if(typeof applyCatalogOrder==='function')applyCatalogOrder();
  current=ids[0];
  savePrefs();if(window.pushPrivate)pushPrivate();
  if(typeof renderCatalogEnabled==='function')renderCatalogEnabled();
  if(typeof renderCatalogOrder==='function')renderCatalogOrder();
  return true;
}
function onboardingDavyLevel(){
  var cst=computeStats(null,null,{enabledOnly:true});
  var sub=0;
  Object.keys(progress||{}).forEach(function(k){if(progress[k]&&String(k).split('/').length>3)sub++});
  return davyCompanion(cst.byCategory,cst.score,sub).level;
}
function onboardingCatalogRow(u){
  var on=!!(onboardingState.selected&&onboardingState.selected[u.id]);
  var meta=(u.domains||[]).map(domainName).join(' \u00b7 ')+' \u00b7 '+catalogEntryCount(u)+' items';
  return '<label class="onboarding-row" data-onboarding-row="'+esc((u.name+' '+meta).toLowerCase())+'">'
    +'<input type="checkbox" data-onboarding-catalog="'+esc(u.id)+'"'+(on?' checked':'')+'>'
    +'<span class="onboarding-row-main"><strong>'+esc(u.name)+'</strong><small>'+esc(meta)+'</small></span></label>';
}
function onboardingActionsHtml(nextAction,nextLabel,disabled,position){
  return '<div class="onboarding-actions onboarding-actions-'+position+'"><button class="btn" type="button" data-onboarding-action="back">Back</button><span class="spacer"></span>'
    +'<button class="btn" type="button" data-onboarding-action="'+nextAction+'"'+(disabled?' disabled':'')+'>'+nextLabel+'</button></div>';
}
function onboardingListsHtml(){
  var ids=onboardingCandidateIds();
  var head=onboardingState.path==='own'?'Pick your own lists'
    :onboardingState.path==='interests'?'Lists for your interests'
    :'Most popular + Davy\u2019s favorites';
  var favState=onboardingState.path==='popular'?onboardingDavyFavoritesState():null;
  var html='<div class="onboarding-step">Step 2 of 3 \u00b7 '+esc(head)+'</div>'
    +'<p class="muted">Check the lists you want to track. You can change lists anytime in Settings, and progress you already checked stays saved even if a list is not selected.</p>'
    +(favState?'<label class="onboarding-favorites"><input type="checkbox" data-onboarding-davy-favorites'+(favState.all?' checked':'')+'>'
      +'<span><strong>Add Davy\u2019s favorites</strong><small>'+favState.total+' more lists handpicked by Davy</small></span></label>':'')
    +'<input type="search" class="onboarding-search" data-onboarding-search placeholder="Search lists\u2026" aria-label="Search lists" value="'+esc(onboardingState.search)+'">'
    +onboardingActionsHtml('to-mark','Next: mark what I have done',!onboardingSelectedIds().length,'top')
    +'<div class="onboarding-list">';
  if(onboardingState.path==='own'){
    (typeof domains!=='undefined'?domains:[]).forEach(function(d){
      var members=ids.map(onboardingCatalog).filter(function(u){return u&&(u.domains||[]).indexOf(d.id)!==-1});
      if(!members.length)return;
      html+='<h3>'+esc(plainDashes(d.name))+'</h3>'+members.map(onboardingCatalogRow).join('');
    });
    var grouped={};
    ids.forEach(function(id){var u=onboardingCatalog(id);if(u&&(u.domains||[]).length)grouped[id]=1});
    var rest=ids.filter(function(id){return !grouped[id]}).map(onboardingCatalog).filter(Boolean);
    if(rest.length)html+='<h3>More lists</h3>'+rest.map(onboardingCatalogRow).join('');
  }else if(onboardingState.path==='popular'){
    var favIds=onboardingDavyFavorites();
    html+='<h3>Most popular</h3>'
      +ONBOARDING_PACKS.popular.catalogs.map(onboardingCatalog).filter(Boolean).map(onboardingCatalogRow).join('')
      +'<h3>Davy\u2019s favorites</h3>'
      +favIds.map(onboardingCatalog).filter(Boolean).map(onboardingCatalogRow).join('');
  }else{
    html+=ids.map(onboardingCatalog).filter(Boolean).map(onboardingCatalogRow).join('')
      ||'<p class="muted">No lists match yet. Go back and pick an interest.</p>';
  }
  html+='</div><p class="muted" data-onboarding-count></p>'
    +onboardingActionsHtml('to-mark','Next: mark what I have done',!onboardingSelectedIds().length,'bottom')
    +onboardingCustomHtml();
  return html;
}
function onboardingDimDone(u,dim){
  var entries=dim.entries||[],done=0;
  entries.forEach(function(e){if(progress[key(u.id,e._dimId||dim.id,e.id)])done++});
  return {done:done,total:entries.length};
}
function onboardingMarkHtml(){
  var ids=onboardingSelectedIds();
  var html='<div class="onboarding-step">Step 3 of 3 \u00b7 Mark what you have already done</div>'
    +'<p class="muted">Optional, but it wakes Davy up fast. Check a whole sublist, or open Items to check single movies, books, albums and more.</p>'
    +'<input type="search" class="onboarding-search" data-onboarding-mark-search placeholder="Search items\u2026" aria-label="Search items" value="'+esc(onboardingState.markSearch)+'">'
    +onboardingActionsHtml('finish','<span class="ms" aria-hidden="true">check</span> Finish onboarding',false,'top');
  ids.forEach(function(id){
    var u=onboardingCatalog(id);if(!u)return;
    var tot=0,done=0;
    (u.dimensions||[]).forEach(function(dim){var c=onboardingDimDone(u,dim);done+=c.done;tot+=c.total});
    html+='<details class="onboarding-catalog" data-onboarding-catalog-details="'+esc(u.id)+'"'+(onboardingState.expanded[u.id]?' open':'')+'>'
      +'<summary>'+esc(u.name)+' <span class="muted" data-onboarding-catalog-count="'+esc(u.id)+'">'+done+' of '+tot+' done</span></summary>';
    (u.dimensions||[]).forEach(function(dim){
      if(!(dim.entries||[]).length)return;
      var c=onboardingDimDone(u,dim);
      var dimKey=u.id+'/'+dim.id;
      var showItems=!!onboardingState.expandedDims[dimKey];
      html+='<div class="onboarding-dim"><label><input type="checkbox" data-onboarding-dim="'+esc(dimKey)+'"'+(c.total&&c.done===c.total?' checked':'')+'>'
        +'<span><strong>'+esc(dim.name)+'</strong> <span class="muted" data-onboarding-dim-count="'+esc(dimKey)+'">'+c.done+' of '+c.total+'</span></span></label>'
        +'<button class="btn" type="button" data-onboarding-items="'+esc(dimKey)+'" aria-expanded="'+showItems+'">'+(showItems?'Hide items':'Items')+'</button></div>';
      if(showItems){
        html+='<div class="onboarding-entries">'+dim.entries.map(function(e){
          var k=key(u.id,e._dimId||dim.id,e.id);
          return '<label class="onboarding-entry" data-onboarding-row="'+esc((e.title+' '+u.name+' '+dim.name).toLowerCase())+'">'
            +'<input type="checkbox" data-onboarding-entry="'+esc(k)+'"'+(progress[k]?' checked':'')+'>'
            +'<span>'+esc(e.title)+'</span>'+(e.year?'<small>'+esc(String(e.year))+'</small>':'')+'</label>';
        }).join('')+'</div>';
      }
    });
    html+='</details>';
  });
  html+=onboardingActionsHtml('finish','<span class="ms" aria-hidden="true">check</span> Finish onboarding',false,'bottom');
  return html;
}
function onboardingCustomHtml(){
  return '<div class="onboarding-custom">'
    +'<p class="muted">Don\u2019t see what you like? Add your own list:</p>'
    +'<div class="onboarding-actions"><button class="btn" type="button" data-onboarding-custom="api"><span class="ms" aria-hidden="true">travel_explore</span> Add via API</button>'
    +'<button class="btn" type="button" data-onboarding-custom="upload"><span class="ms" aria-hidden="true">upload_file</span> Upload a list</button></div></div>';
}
function openSettingsSection(id){
  var panel=document.getElementById('settings-panel');
  if(panel&&panel.hidden){var openBtn=document.getElementById('settings-open');
    if(openBtn&&openBtn.click)openBtn.click();else panel.hidden=false}
  var det=document.getElementById(id);if(!det)return;
  var node=det;
  while(node){if(node.tagName==='DETAILS')node.open=true;node=node.parentElement}
  if(det.scrollIntoView)det.scrollIntoView({behavior:'smooth',block:'start'});
  var focusEl=det.querySelector?det.querySelector('select,input,textarea,summary'):null;
  if(focusEl&&focusEl.focus)focusEl.focus({preventScroll:true});
}
function renderOnboarding(){
  var el=document.getElementById('onboarding-tile');
  if(!el)return;
  var viewing=typeof viewingProfile!=='undefined'&&!!viewingProfile;
  var ost=computeStats(null,null,{scoreOnly:true,enabledOnly:true});
  var show=onboardingEligible(ost.pct,
    typeof prefs!=='undefined'&&prefs&&prefs.onboardingOff,
    typeof prefs!=='undefined'&&prefs&&prefs.onboardingDone,
    viewing,onboardingState.active);
  el.hidden=!show;
  var statusEl=document.getElementById('onboarding-status');
  if(statusEl)statusEl.textContent=show
    ?'Showing now: Get started with Davy is below Current Profile (Overall Progression '+ost.pct+'%). What is this app? sits at the very top while Overall Progression is 2% or less, then moves to Settings > Progress, Badges & Info.'
    :('Not showing: '+(viewing?'you are viewing another profile (return to your profile to see it).'
      :(typeof prefs!=='undefined'&&prefs&&prefs.onboardingDone?'onboarding was finished on this account. Check Show onboarding above to bring it back while under 5%.'
      :(typeof prefs!=='undefined'&&prefs&&prefs.onboardingOff?'onboarding is turned off. Check Show onboarding above to bring it back while under 5%.'
      :'Overall Progression is '+ost.pct+'%, and the tile only shows under 5%.'))));
  if(!show){el.innerHTML='';return}
  /* Place ourselves on every render, not only when placeTiles runs:
     async sign-in/private pulls and tile shuffles move Current Profile
     around, and a tile left behind in a hidden container (Settings
     drawer / Info section) looks exactly like "not showing". Below
     Current Profile when it is on the main page, otherwise at the top
     of the main page, under What is this app? when that is up there. */
  var profEl=document.getElementById('profilecard');
  var topEl2=document.getElementById('main-tiles-top');
  var botEl2=document.getElementById('main-tiles');
  if(profEl&&profEl.parentNode&&profEl.parentNode.insertBefore&&(profEl.parentNode===topEl2||profEl.parentNode===botEl2)){
    if(el.parentNode!==profEl.parentNode||profEl.nextSibling!==el)
      profEl.parentNode.insertBefore(el,profEl.nextSibling);
  }else if(topEl2&&topEl2.insertBefore){
    var wiaEl=document.getElementById('what-is-app-tile');
    var anchorEl=(wiaEl&&wiaEl.parentNode===topEl2)?wiaEl.nextSibling:topEl2.firstChild;
    if(el.parentNode!==topEl2||anchorEl!==el)topEl2.insertBefore(el,anchorEl);
  }
  onboardingWire(el);
  var body='';
  if(onboardingState.step==='interests'){
    var anyInterest=ONBOARDING_INTERESTS.some(function(it){return onboardingState.interests[it.id]});
    body='<div class="onboarding-step">Step 1 of 3 \u00b7 What are your interests?</div>'
      +'<p class="muted">Pick a few. Davy will line up lists that match, and you can adjust them next.</p>'
      +onboardingActionsHtml('interests-next','Next: see my lists',!anyInterest,'top')
      +'<div class="onboarding-interests">'+ONBOARDING_INTERESTS.map(function(it){
        return '<label class="onboarding-interest"><input type="checkbox" data-onboarding-interest="'+esc(it.id)+'"'+(onboardingState.interests[it.id]?' checked':'')+'>'
          +'<span><strong>'+esc(it.label)+'</strong><small>'+esc(it.desc)+'</small></span></label>';
      }).join('')+'</div>'
      +onboardingActionsHtml('interests-next','Next: see my lists',!anyInterest,'bottom');
  }else if(onboardingState.step==='lists'){
    body=onboardingListsHtml();
  }else if(onboardingState.step==='mark'){
    body=onboardingMarkHtml();
  }else{
    body='<div class="onboarding-step">Step 1 of 3 \u00b7 How do you want to start?</div>'
      +'<div class="onboarding-paths">'
      +'<button class="btn onboarding-path" type="button" data-onboarding-path="popular"><strong>Most popular + Davy\u2019s favorites</strong><small>'+esc(ONBOARDING_PACKS.popular.desc)+'</small></button>'
      +'<button class="btn onboarding-path" type="button" data-onboarding-path="interests"><strong>What are your interests?</strong><small>Answer with a few taps and Davy lines up lists that match you.</small></button>'
      +'<button class="btn onboarding-path" type="button" data-onboarding-path="own"><strong>Pick my own lists</strong><small>Every list, grouped and searchable.</small></button>'
      +'</div>';
  }
  el.innerHTML='<details class="dim" aria-label="Onboarding"'+(onboardingState.open?' open':'')+'>'
    +'<summary class="sechead"><h2><span class="ms" aria-hidden="true">explore</span> Get started with Davy</h2><span class="secchev" aria-hidden="true">chevron_right</span></summary>'
    +'<div class="onboarding-head">'+onboardingDavyHtml()
    +'<div><strong>New here? Set up your lists in a minute.</strong>'
    +'<p class="muted">Your Overall Progression is '+ost.pct+'%. Pick lists you love, mark what you have already finished, and Davy starts growing.</p></div></div>'
    +body
    +'<label class="onboarding-off"><input type="checkbox" data-onboarding-off> Turn off onboarding</label>'
    +'</details>';
  onboardingSyncCounts(el);
  onboardingFilterRows(el,onboardingState.step==='mark'?onboardingState.markSearch:onboardingState.search);
}
function onboardingSyncCounts(el){
  el=el||document.getElementById('onboarding-tile');if(!el||!el.querySelector)return;
  var n=onboardingSelectedIds().length;
  var c=el.querySelector('[data-onboarding-count]');
  if(c)c.textContent=n+' list'+(n===1?'':'s')+' selected.';
  el.querySelectorAll('[data-onboarding-action="to-mark"]').forEach(function(next){next.disabled=!n});
  var favToggle=el.querySelector('[data-onboarding-davy-favorites]');
  if(favToggle){
    var favState=onboardingDavyFavoritesState();
    favToggle.checked=favState.all;
    favToggle.indeterminate=favState.some;
    onboardingState.davyFavorites=favState.all;
  }
  el.querySelectorAll('[data-onboarding-dim]').forEach(function(cb){
    var parts=cb.getAttribute('data-onboarding-dim').split('/');
    var u=onboardingCatalog(parts[0]);if(!u)return;
    var dim=(u.dimensions||[]).filter(function(d){return d.id===parts.slice(1).join('/')})[0];if(!dim)return;
    var counts=onboardingDimDone(u,dim);
    cb.checked=counts.total>0&&counts.done===counts.total;
    cb.indeterminate=counts.done>0&&counts.done<counts.total;
    var label=el.querySelector('[data-onboarding-dim-count="'+cb.getAttribute('data-onboarding-dim')+'"]');
    if(label)label.textContent=counts.done+' of '+counts.total;
  });
  el.querySelectorAll('[data-onboarding-catalog-count]').forEach(function(span){
    var u=onboardingCatalog(span.getAttribute('data-onboarding-catalog-count'));if(!u)return;
    var tot=0,done=0;
    (u.dimensions||[]).forEach(function(dim){var cc=onboardingDimDone(u,dim);done+=cc.done;tot+=cc.total});
    span.textContent=done+' of '+tot+' done';
  });
}
function onboardingFilterRows(el,q){
  if(!el||!el.querySelectorAll)return;
  q=String(q||'').trim().toLowerCase();
  el.querySelectorAll('[data-onboarding-row]').forEach(function(row){
    row.style.display=(!q||row.getAttribute('data-onboarding-row').indexOf(q)!==-1)?'':'none';
  });
}
function onboardingWire(el){
  if(!el||!el.addEventListener||el._onboardingWired)return;
  el._onboardingWired=true;
  el.addEventListener('toggle',function(ev){
    var d=ev.target;
    if(d&&d.getAttribute&&d.getAttribute('aria-label')==='Onboarding')onboardingState.open=!!d.open;
    if(d&&d.getAttribute&&d.getAttribute('data-onboarding-catalog-details'))
      onboardingState.expanded[d.getAttribute('data-onboarding-catalog-details')]=!!d.open;
  },true);
  el.addEventListener('input',function(ev){
    if(ev.target.hasAttribute&&ev.target.hasAttribute('data-onboarding-search')){
      onboardingState.search=ev.target.value;onboardingFilterRows(el,ev.target.value);
    }
    if(ev.target.hasAttribute&&ev.target.hasAttribute('data-onboarding-mark-search')){
      onboardingState.markSearch=ev.target.value;onboardingFilterRows(el,ev.target.value);
    }
  });
  el.addEventListener('change',function(ev){
    var t=ev.target;
    if(t.hasAttribute('data-onboarding-off')){
      if(t.checked&&typeof prefs!=='undefined'&&prefs){
        prefs.onboardingOff=true;onboardingState.active=false;
        savePrefs();if(window.pushPrivate)pushPrivate();
        if(typeof syncOnboardingOption==='function')syncOnboardingOption();
        renderOnboarding();
      }
      return;
    }
    if(t.hasAttribute('data-onboarding-interest')){
      onboardingState.interests[t.getAttribute('data-onboarding-interest')]=!!t.checked;
      var any=ONBOARDING_INTERESTS.some(function(it){return onboardingState.interests[it.id]});
      el.querySelectorAll('[data-onboarding-action="interests-next"]').forEach(function(next){next.disabled=!any});
      return;
    }
    if(t.hasAttribute('data-onboarding-davy-favorites')){
      onboardingSetDavyFavorites(!!t.checked);
      onboardingDavyFavorites().forEach(function(id){
        var box=el.querySelector('[data-onboarding-catalog="'+id+'"]');
        if(box)box.checked=!!t.checked;
      });
      onboardingSyncCounts(el);
      return;
    }
    if(t.hasAttribute('data-onboarding-catalog')){
      onboardingState.selected=onboardingState.selected||{};
      onboardingState.selected[t.getAttribute('data-onboarding-catalog')]=!!t.checked;
      onboardingSyncCounts(el);
      return;
    }
    if(t.hasAttribute('data-onboarding-entry')||t.hasAttribute('data-onboarding-dim')){
      var levelBefore=onboardingDavyLevel();
      if(t.hasAttribute('data-onboarding-entry')){
        var k=t.getAttribute('data-onboarding-entry');
        if(t.checked)progress[k]=true;else delete progress[k];
      }else{
        var parts=t.getAttribute('data-onboarding-dim').split('/');
        var u=onboardingCatalog(parts[0]);
        var dim=u&&(u.dimensions||[]).filter(function(d){return d.id===parts.slice(1).join('/')})[0];
        if(dim)dim.entries.forEach(function(e){
          var kk=key(u.id,e._dimId||dim.id,e.id);
          if(t.checked)progress[kk]=true;else delete progress[kk];
          var box=el.querySelector('[data-onboarding-entry="'+kk+'"]');
          if(box)box.checked=!!t.checked;
        });
      }
      save();if(typeof scheduleAutoSync==='function')scheduleAutoSync();
      onboardingSyncCounts(el);
      currentDavyLevel=onboardingDavyLevel();
      if(typeof maybeCelebrateDavyLevelUp==='function')maybeCelebrateDavyLevelUp(levelBefore);
    }
  });
  el.addEventListener('click',function(ev){
    var customBtn=ev.target.closest('[data-onboarding-custom]');
    if(customBtn){
      openSettingsSection(customBtn.getAttribute('data-onboarding-custom')==='api'
        ?'settings-api-list-add':'settings-upload-list');
      return;
    }
    var pathBtn=ev.target.closest('[data-onboarding-path]');
    if(pathBtn){
      onboardingState.active=true;onboardingState.open=true;
      onboardingState.path=pathBtn.getAttribute('data-onboarding-path');
      if(onboardingState.path==='interests'){onboardingState.step='interests'}
      else if(onboardingState.path==='own'){
        onboardingSetSelected((typeof prefs!=='undefined'&&prefs&&prefs.enabledCatalogs)||[]);
        onboardingState.step='lists';
      }else{
        /* Combined Most popular + Davy's favorites opens with Most
           popular selected and the favorites checkbox off. */
        onboardingState.davyFavorites=false;
        onboardingSetSelected(ONBOARDING_PACKS.popular.catalogs);
        onboardingState.step='lists';
      }
      renderOnboarding();
      return;
    }
    var itemsBtn=ev.target.closest('[data-onboarding-items]');
    if(itemsBtn){
      var dk=itemsBtn.getAttribute('data-onboarding-items');
      onboardingState.expandedDims[dk]=!onboardingState.expandedDims[dk];
      renderOnboarding();
      return;
    }
    var btn=ev.target.closest('[data-onboarding-action]');
    if(!btn)return;
    var action=btn.getAttribute('data-onboarding-action');
    if(action==='back'){
      onboardingState.step=onboardingState.step==='mark'?'lists':'path';
      renderOnboarding();
    }else if(action==='interests-next'){
      onboardingSetSelected(onboardingInterestCatalogs(onboardingState.interests));
      onboardingState.step='lists';renderOnboarding();
    }else if(action==='to-mark'){
      if(!onboardingSelectedIds().length)return;
      onboardingApplyLists();
      onboardingState.step='mark';
      render();
      if(window.placeTiles)placeTiles();
    }else if(action==='finish'){
      onboardingApplyLists();
      if(typeof prefs!=='undefined'&&prefs){prefs.onboardingDone=true;savePrefs();if(window.pushPrivate)pushPrivate()}
      onboardingState.active=false;onboardingState.step='path';
      if(typeof syncOnboardingOption==='function')syncOnboardingOption();
      render();
      if(window.placeTiles)placeTiles();
      expandMyCatalogs();
      var head=document.getElementById('lists-header');
      if(head&&head.scrollIntoView)head.scrollIntoView({behavior:'smooth',block:'start'});
    }
  });
}

