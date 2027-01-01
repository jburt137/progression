'use strict';
/* ---- Davy companion (mini-game layer, derived - nothing stored) ----
   Checked entries feed Davy: books/reading = Mind (Intelligence /
   Mana), movies + TV / Streaming = Heart (Stamina / Story), albums /
   works = Rhythm (Speed / Mood). XP is the existing entry score / 10
   (10 XP per completion, more for repeats/dates), plus 1 XP per
   checked sub-item (episode / song / movement / chapter). Level
   thresholds grow quadratically so early levels come fast and later
   ones stay meaningful. Everything recomputes from progress, so
   unchecking, sync, reset, and account switching just work. */
/* Davy forms and costumes: same animations, different art and an
   original synthesized theme song each. Costumes unlock every
   3 levels starting at Level 0: Baby 0, Page 3, Squire 6,
   Star Knight 9, Mega Knight 12, Cool Guy Music 15, Pirate 18,
   King 21, then 32 sheet costumes (Renaissance Inventor 24 to
   White Wizard 117) in story order: humble roles, skilled trades,
   heroic fighters, wizards by power, then royal, cosmic, and
   White Wizard last. Sheet costumes share the same animations;
   each costume has its own theme. The
   choice lives in
   prefs.mascotVersion and private-syncs with the rest of prefs;
   with no unlocked choice saved, Davy wears his starter form for
   his level. Locked forms are preview-only (art + theme), so a
   saved locked choice falls back to the starter form until its
   level. All forms share the .sk-img animation classes, so
   hop/swing/spin/wiggle/boop and idle float work on every one. */
var DAVY_VERSIONS={
  baby:{src:'assets/davy/baby_davy.webp',label:'Baby Davy',short:'Baby',theme:'Baby Davy Lullaby',unlockLevel:0,stage:'Levels 0 to 2'},
  page:{src:'assets/davy/page_davy.webp',label:'Page Davy',short:'Page',theme:'Page Davy Trail Tune',unlockLevel:3,stage:'Levels 3 to 5'},
  squire:{src:'assets/davy/squire_davy.webp',label:'Squire Davy',short:'Squire',theme:'Squire Davy Training March',unlockLevel:6,stage:'Levels 6 to 8'},
  knight:{src:'assets/davy/star_knight_header.webp',label:'Star Knight Davy',short:'Star Knight',theme:'Star Knight Fanfare',unlockLevel:9,stage:'Level 9'},
  mega:{src:'assets/davy/mega_knight_davy.webp',label:'Mega Knight Davy',short:'Mega Knight',theme:'Mega Knight Anthem',unlockLevel:12},
  music:{src:'assets/davy/music_davy.webp',label:'Cool Guy Music Davy',short:'Music',theme:'Cool Guy Music Groove',unlockLevel:15},
  pirate:{src:'assets/davy/pirate_davy.webp',label:'Pirate Davy',short:'Pirate',theme:'Pirate Davy Shanty',unlockLevel:18},
  king:{src:'assets/davy/king_davy.webp',label:'King Davy',short:'King',theme:'King Davy Royal March',unlockLevel:21},
  explorer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:24,label:'Renaissance Inventor Davy',short:'Renaissance Inventor',theme:'Renaissance Inventor\'s Clockwork Sketch',unlockLevel:24},
  bard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:16,label:'Bard Davy',short:'Bard',theme:'Bard\'s Wandering Ballad',unlockLevel:27},
  alchemist:{src:'assets/davy/davy-costumes-sheet.webp',sheet:17,label:'Alchemist Davy',short:'Alchemist',theme:'Alchemist\'s Bubbling Waltz',unlockLevel:30},
  cowboy:{src:'assets/davy/davy-costumes-sheet.webp',sheet:26,label:'Cowboy Sheriff Davy',short:'Cowboy Sheriff',theme:'Cowboy Sheriff\'s Dusty Two-Step',unlockLevel:33},
  druid:{src:'assets/davy/davy-costumes-sheet.webp',sheet:15,label:'Druid Davy',short:'Druid',theme:'Druid\'s Forest Round',unlockLevel:36},
  graywizard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:1,label:'Gray Wizard Davy',short:'Gray Wizard',theme:'Gray Wizard\'s Misty Processional',unlockLevel:39},
  archer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:11,label:'Elven Archer Davy',short:'Elven Archer',theme:'Elven Archer\'s Leafwind Reel',unlockLevel:42},
  blacksmith:{src:'assets/davy/davy-costumes-sheet.webp',sheet:12,label:'Dwarven Blacksmith Davy',short:'Dwarven Blacksmith',theme:'Dwarven Blacksmith\'s Anvil March',unlockLevel:45},
  engineer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:31,label:'Steampunk Engineer Davy',short:'Steampunk Engineer',theme:'Steampunk Engineer\'s Gearbox Groove',unlockLevel:48},
  scholar:{src:'assets/davy/davy-costumes-sheet.webp',sheet:29,label:'Astronomer Davy',short:'Astronomer',theme:'Astronomer\'s Star Chart Nocturne',unlockLevel:51},
  trailblazer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:7,label:'Don Quixote Davy',short:'Don Quixote',theme:'Don Quixote\'s Windmill Charge',unlockLevel:54},
  jester:{src:'assets/davy/davy-costumes-sheet.webp',sheet:8,label:'Court Jester Davy',short:'Court Jester',theme:'Court Jester\'s Tumbling Jig',unlockLevel:57},
  verdantwizard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:4,label:'Green Wizard Davy',short:'Green Wizard',theme:'Green Wizard\'s Verdant Spiral',unlockLevel:60},
  musketeer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:28,label:'Musketeer Davy',short:'Musketeer',theme:'Musketeer\'s Feathered Flourish',unlockLevel:63},
  viking:{src:'assets/davy/davy-costumes-sheet.webp',sheet:21,label:'Viking Davy',short:'Viking',theme:'Viking\'s North Sea Row',unlockLevel:66},
  roman:{src:'assets/davy/davy-costumes-sheet.webp',sheet:22,label:'Roman Centurion Davy',short:'Roman Centurion',theme:'Roman Centurion\'s Legion Cadence',unlockLevel:69},
  shadowknight:{src:'assets/davy/davy-costumes-sheet.webp',sheet:9,label:'Black Knight Davy',short:'Black Knight',theme:'Black Knight\'s Iron Oath',unlockLevel:72},
  paladin:{src:'assets/davy/davy-costumes-sheet.webp',sheet:10,label:'Paladin Davy',short:'Paladin',theme:'Paladin\'s Dawn Aegis',unlockLevel:75},
  azurewizard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:2,label:'Blue Wizard Davy',short:'Blue Wizard',theme:'Blue Wizard\'s Azure Current',unlockLevel:78},
  buccaneer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:13,label:'Pirate Captain Davy',short:'Pirate Captain',theme:'Pirate Captain\'s Treasure Hornpipe',unlockLevel:81},
  captain:{src:'assets/davy/davy-costumes-sheet.webp',sheet:14,label:'Sea Captain Davy',short:'Sea Captain',theme:'Sea Captain\'s Harbor Bell Waltz',unlockLevel:84},
  hermit:{src:'assets/davy/davy-costumes-sheet.webp',sheet:6,label:'Old Wise Man Davy',short:'Old Wise Man',theme:'Old Wise Man\'s Lantern Path',unlockLevel:87},
  warlock:{src:'assets/davy/davy-costumes-sheet.webp',sheet:18,label:'Necromancer Davy',short:'Necromancer',theme:'Necromancer\'s Velvet Crypt',unlockLevel:90},
  witchhunter:{src:'assets/davy/davy-costumes-sheet.webp',sheet:27,label:'Plague Doctor (Cute) Davy',short:'Plague Doctor',theme:'Plague Doctor\'s Herbal Round',unlockLevel:93},
  firemage:{src:'assets/davy/davy-costumes-sheet.webp',sheet:3,label:'Red Wizard Davy',short:'Red Wizard',theme:'Red Wizard\'s Ember Ascendant',unlockLevel:96},
  astronaut:{src:'assets/davy/davy-costumes-sheet.webp',sheet:30,label:'Astronaut Davy',short:'Astronaut',theme:'Astronaut\'s Orbital Lullaby',unlockLevel:99},
  highking:{src:'assets/davy/davy-costumes-sheet.webp',sheet:0,label:'Wise Middle Age King Davy',short:'Wise Middle Age King',theme:'Wise Middle Age King\'s Council Hymn',unlockLevel:102},
  dragontamer:{src:'assets/davy/davy-costumes-sheet.webp',sheet:19,label:'Dragon Tamer Davy',short:'Dragon Tamer',theme:'Dragon Tamer\'s Skybond Call',unlockLevel:105},
  detective:{src:'assets/davy/davy-costumes-sheet.webp',sheet:25,label:'Sherlock Detective Davy',short:'Sherlock Detective',theme:'Sherlock Detective\'s Magnifying Minuet',unlockLevel:108},
  samurai:{src:'assets/davy/davy-costumes-sheet.webp',sheet:20,label:'Samurai Davy',short:'Samurai',theme:'Samurai\'s Cherry Blossom Stance',unlockLevel:111},
  pharaoh:{src:'assets/davy/davy-costumes-sheet.webp',sheet:23,label:'Egyptian Pharaoh Davy',short:'Egyptian Pharaoh',theme:'Egyptian Pharaoh\'s Golden Nile Procession',unlockLevel:114},
  whitewizard:{src:'assets/davy/davy-costumes-sheet.webp',sheet:5,label:'White Wizard Davy',short:'White Wizard',theme:'White Wizard\'s First Light',unlockLevel:117},
  fizzman:{src:'assets/davy/fizzman_davy.webp',label:'Finnegan Fizzman Davy',short:'Fizzman',theme:'Fizzman Bubble Pop',unlockMode:'fizz-clear',unlockDesc:'Beat all 9 levels of Soda Alchemy'},
  cosmos:{src:'assets/davy/cosmos_davy.webp',label:'Dr. Cosmos Davy',short:'Dr. Cosmos',theme:'Dr. Cosmos Star Waltz',unlockMode:'fizz-shop',shopPrice:2500,unlockDesc:'Beat Soda Alchemy, then buy in Coin Shop (2,500 coins)'}
};
/* Theme songs are tiny original WebAudio melodies, no audio files.
   notes/bass are [frequencyHz, startBeat, lengthBeats]; beat is
   seconds per beat. Played on costume pick and from Play theme. */
var DAVY_THEMES={
  baby:{beat:.26,wave:'sine',notes:[[659,0,1],[784,1,1],[880,2,2],[784,4,1],[659,5,1],[587,6,2],[659,8,3]],bass:[[262,0,4],[196,4,4],[262,8,3]]},
  page:{beat:.18,wave:'triangle',notes:[[523,0,.75],[587,.75,.75],[659,1.5,.75],[784,2.25,.75],[659,3,1],[587,4,1],[523,5,2],[587,7,.75],[659,7.75,1.25]],bass:[[131,0,2],[175,2,2],[131,4,2],[196,6,3]]},
  squire:{beat:.17,wave:'square',notes:[[392,0,.5],[392,.5,.5],[523,1,1],[587,2,1],[659,3,1],[587,4,.5],[523,4.5,.5],[587,5,1],[784,6,2]],bass:[[98,0,2],[131,2,2],[98,4,2],[147,6,2]]},
  knight:{beat:.19,wave:'triangle',notes:[[523,0,1],[659,1,1],[784,2,1],[1047,3,2],[784,5,1],[1047,6,3]],bass:[[131,0,3],[196,3,3],[262,6,3]]},
  pirate:{beat:.17,wave:'square',notes:[[587,0,.75],[659,.75,.75],[784,1.5,.75],[659,2.25,.75],[587,3,1],[494,4,1],[587,5,2],[880,7,1],[784,8,2]],bass:[[147,0,2],[147,2,2],[196,4,2],[147,6,4]]},
  king:{beat:.24,wave:'triangle',notes:[[392,0,1],[523,1,1],[659,2,2],[587,4,1],[659,5,1],[784,6,3],[659,9,1],[784,10,3]],bass:[[98,0,3],[131,3,3],[98,6,3],[131,9,4]]},
  music:{beat:.16,wave:'sawtooth',notes:[[440,0,.5],[523,.5,.5],[659,1,.5],[523,1.5,.5],[587,2,.5],[659,2.5,.5],[784,3,1],[659,4,.5],[587,4.5,.5],[523,5,1.5]],bass:[[110,0,.5],[110,1,.5],[131,2,.5],[98,3,.5],[110,4,.5],[147,5,1.5]]},
  mega:{beat:.21,wave:'triangle',notes:[[392,0,1],[523,1,1],[659,2,1],[784,3,2],[659,5,1],[784,6,1],[1047,7,3],[784,10,1],[1047,11,4]],bass:[[98,0,3],[131,3,3],[98,6,4],[131,10,5]]},
  fizzman:{beat:.15,wave:'square',notes:[[523,0,.5],[659,.5,.5],[784,1,.5],[1047,1.5,.75],[880,2.5,.5],[1047,3,.5],[1175,3.5,1],[1047,4.5,.5],[784,5,.5],[880,5.5,.5],[1047,6,1.5]],bass:[[131,0,1],[196,1,1],[175,2,1.5],[196,3.5,1.5],[131,5,2.5]]},
  cosmos:{beat:.22,wave:'sine',notes:[[523,0,1],[659,1,1],[988,2,1],[880,3,2],[784,5,1],[659,6,1],[784,7,1],[1047,8,3]],bass:[[131,0,3],[165,3,3],[196,6,2],[262,8,3]]}
};

/* Sheet-costume themes: one original melody per costume, generated
   deterministically from a per-costume seed with a curated root,
   scale, tempo, and timbre per family (wizards slow and lydian,
   fighters dorian, royal major, spooky minor). No audio files and
   no borrowed melodies; the same seed always sings the same tune. */
var DAVY_THEME_FAMILIES={
  explorer:[62,'major',.19,'triangle'],bard:[57,'dorian',.21,'triangle'],
  alchemist:[65,'lydian',.24,'sine'],cowboy:[55,'major',.18,'triangle'],
  druid:[60,'lydian',.23,'sine'],graywizard:[53,'dorian',.26,'sine'],
  archer:[67,'lydian',.17,'triangle'],blacksmith:[50,'dorian',.2,'square'],
  engineer:[58,'mixolydian',.16,'square'],scholar:[64,'lydian',.27,'sine'],
  trailblazer:[59,'major',.17,'triangle'],jester:[66,'mixolydian',.15,'square'],
  verdantwizard:[62,'lydian',.24,'sine'],musketeer:[63,'major',.17,'triangle'],
  viking:[52,'minor',.2,'sawtooth'],roman:[55,'dorian',.19,'square'],
  shadowknight:[51,'minor',.22,'sawtooth'],paladin:[60,'major',.21,'triangle'],
  azurewizard:[65,'lydian',.25,'sine'],buccaneer:[57,'mixolydian',.16,'square'],
  captain:[58,'major',.22,'triangle'],hermit:[56,'dorian',.28,'sine'],
  warlock:[50,'minor',.27,'sawtooth'],witchhunter:[59,'minor',.23,'triangle'],
  firemage:[61,'phrygian',.2,'sawtooth'],astronaut:[69,'lydian',.29,'sine'],
  highking:[55,'major',.25,'triangle'],dragontamer:[64,'mixolydian',.19,'triangle'],
  detective:[62,'dorian',.18,'triangle'],samurai:[57,'pentatonic',.24,'sine'],
  pharaoh:[56,'phrygian',.26,'triangle'],whitewizard:[67,'lydian',.3,'sine']
};
var DAVY_SCALES={major:[0,2,4,5,7,9,11],dorian:[0,2,3,5,7,9,10],
  mixolydian:[0,2,4,5,7,9,10],lydian:[0,2,4,6,7,9,11],
  minor:[0,2,3,5,7,8,10],phrygian:[0,1,3,5,7,8,10],pentatonic:[0,2,4,7,9]};
function davyThemeFor(id){
  if(DAVY_THEMES[id])return DAVY_THEMES[id];
  var v=DAVY_VERSIONS[id],fam=DAVY_THEME_FAMILIES[id];
  if(!v||!fam)return DAVY_THEMES.knight;
  var root=fam[0],scale=DAVY_SCALES[fam[1]],seed=(v.unlockLevel+1)*2654435761>>>0;
  function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
  function freq(degree){
    var oct=Math.floor(degree/scale.length),step=scale[((degree%scale.length)+scale.length)%scale.length];
    return Math.round(440*Math.pow(2,(root+step+12*oct-69)/12));
  }
  var rhythms=[[.5,.5,1,.5,.5,1,1,2],[1,.5,.5,1,1,.5,.5,2],[.75,.75,.5,1,.5,.5,1,2],[1,1,.5,.5,.5,.5,1,2]];
  var rhythm=rhythms[Math.floor(rnd()*rhythms.length)],notes=[],bass=[],at=0,degree=2+Math.floor(rnd()*3);
  rhythm.forEach(function(len,i){
    if(i===rhythm.length-1)degree=scale.length;
    else if(i>0)degree=Math.max(0,Math.min(scale.length+2,degree+Math.floor(rnd()*5)-2));
    notes.push([freq(degree),at,len]);at+=len;
  });
  for(var b=0;b<at;b+=2)bass.push([freq(b%4===0?-scale.length:-scale.length+4),b,2]);
  DAVY_THEMES[id]={beat:fam[2],wave:fam[3],notes:notes,bass:bass,generated:true};
  return DAVY_THEMES[id];
}
Object.keys(DAVY_THEME_FAMILIES).forEach(function(id){davyThemeFor(id)});
var currentDavyLevel=0;
function davyCostumeUnlocked(id,level,p){
  var v=DAVY_VERSIONS[id];if(!v)return false;
  var pr=p||((typeof prefs!=='undefined'&&prefs)?prefs:null);
  var owned=!!(pr&&Array.isArray(pr.shopOwnedCostumes)&&pr.shopOwnedCostumes.indexOf(id)>=0);
  if(v.unlockMode==='fizz-clear')return !!(pr&&pr.fizzAcademyCleared)||owned;
  if(v.unlockMode==='fizz-shop')return owned;
  var lv=Number(level);if(!isFinite(lv))lv=currentDavyLevel;
  return typeof v.unlockLevel!=='number'||lv>=v.unlockLevel||owned;
}
function davyUnlockAtLevel(level){
  var ids=Object.keys(DAVY_VERSIONS);
  for(var i=0;i<ids.length;i++)if(DAVY_VERSIONS[ids[i]].unlockLevel===level)return ids[i];
  return null;
}
function davyNextUnlock(level){
  var best=null;
  Object.keys(DAVY_VERSIONS).forEach(function(id){
    var v=DAVY_VERSIONS[id];
    if(typeof v.unlockLevel==='number'&&level<v.unlockLevel&&(!best||v.unlockLevel<DAVY_VERSIONS[best].unlockLevel))best=id;
  });
  return best;
}
function davyStarterVersion(level){
  var lv=Number(level);if(!isFinite(lv))lv=currentDavyLevel;
  if(lv<3)return 'baby';
  if(lv<6)return 'page';
  if(lv<9)return 'squire';
  return 'knight';
}
function davyVersion(level){
  var v=(typeof prefs!=='undefined'&&prefs)?prefs.mascotVersion:null;
  return (DAVY_VERSIONS[v]&&davyCostumeUnlocked(v,level))?v:davyStarterVersion(level);
}
function davyNextPreviewVersion(level){
  var lv=Number(level);if(!isFinite(lv))lv=currentDavyLevel;
  return davyUnlockAtLevel(lv+1)||davyVersion(lv+1);
}
function davySpritePos(id){
  var v=DAVY_VERSIONS[id];if(!v||typeof v.sheet!=='number')return null;
  var col=v.sheet%8,row=Math.floor(v.sheet/8);
  return {col:col,row:row,x:(col/7*100),y:(row/3*100)};
}
function davyArtHtml(id,cls){
  var v=DAVY_VERSIONS[id]||DAVY_VERSIONS.baby,pos=davySpritePos(id);
  if(pos)return '<span class="davy-sprite'+(cls?' '+cls:'')+'" role="img" aria-label="'+v.label+'" style="background-position:'+pos.x+'% '+pos.y+'%"></span>';
  return '<img'+(cls?' class="'+cls+'"':'')+' src="'+v.src+'" alt="'+v.label+'">';
}
function davyImgSrc(){return DAVY_VERSIONS[davyVersion()].src}
function davyImgLabel(){return DAVY_VERSIONS[davyVersion()].label}
function davySectionIsOpen(p,id){return !!(p&&p.davySections&&p.davySections[id]===true)}
function davyThemeName(id){var v=DAVY_VERSIONS[id]||DAVY_VERSIONS[davyVersion()];return v.theme}
function davyCostumeButtonsHtml(level,full){
  var cur=davyVersion(level);
  var pr=(typeof prefs!=='undefined'&&prefs)?prefs:null;
  return Object.keys(DAVY_VERSIONS).map(function(id){
    var v=DAVY_VERSIONS[id],locked=!davyCostumeUnlocked(id,level,pr);
    var lockText,unlockedPrefix;
    if(v.unlockMode==='fizz-clear'){
      lockText='Beat Soda Alchemy';
      unlockedPrefix='Soda Alchemy';
    }else if(v.unlockMode==='fizz-shop'){
      var pStr=(Number(v.shopPrice)||2500).toLocaleString();
      lockText=(pr&&pr.fizzAcademyCleared)?('Coin Shop ('+pStr+')'):'Beat Soda Alchemy \u2192 Shop';
      unlockedPrefix='Coin Shop';
    }else{
      lockText='Unlocks Level '+v.unlockLevel;
      unlockedPrefix='Level '+v.unlockLevel;
    }
    var small=locked?lockText:(unlockedPrefix+' \u00b7 '+v.theme);
    var aria=locked?(v.label+': '+lockText+'. Tap to preview.'):('Wear '+v.label+' costume');
    return '<button class="btn mascot-version'+(locked?' locked':'')+'" type="button" data-mascot-version="'+id+'" aria-pressed="'+(id===cur)+'" aria-label="'+aria+'" title="'+(locked?lockText:v.label)+'">'+davyArtHtml(id)+'<strong>'+(full?v.label:v.short)+'</strong><small>'+small+'</small></button>';
  }).join('');
}
var DAVY_STATS=[
  {id:'mind',name:'Mind',label:'Intelligence / Mana',icon:'auto_stories',channel:'rgb-b',
   cats:['books','comic-books','short-stories','scripture','plays'],
   source:'Books & reading',quest:'finish a book, comic, or story',mood:'Bookish & bright'},
  {id:'heart',name:'Heart',label:'Stamina / Story',icon:'movie',channel:'rgb-r',
   cats:['movies','tv-streaming'],
   source:'Movies & TV / Streaming',quest:'watch a movie or series entry',mood:'Story-charged'},
  {id:'rhythm',name:'Rhythm',label:'Speed / Mood',icon:'library_music',channel:'rgb-g',
   cats:['albums'],
   source:'Albums / Works',quest:'listen to an album or work',mood:'Grooving'}
];
function davyLevelFor(xp,scale){
  /* Levels start at 0: Level L begins at scale*L*L XP, so Baby is
     Level 0 at 0 XP and each costume level (every 3) needs
     25*L*L total XP. */
  var level=Math.floor(Math.sqrt(Math.max(0,xp)/scale));
  var cur=scale*level*level,next=scale*(level+1)*(level+1);
  return {level:level,cur:cur,next:next,toNext:Math.max(0,next-xp),
    pct:next>cur?Math.round((xp-cur)/(next-cur)*1000)/10:0};
}
function davyTitle(level){
  if(level>=114)return 'Legend Beyond the Stars';
  if(level>=99)return 'Living Legend';
  if(level>=84)return 'Grand Legend';
  if(level>=69)return 'Eternal Legend';
  if(level>=54)return 'Cosmic Legend';
  if(level>=39)return 'Star Legend';
  if(level>=24)return 'Legend of the Lists';
  if(level>=12)return 'Mega Knight';
  if(level>=9)return 'Grand Star Knight';
  if(level>=6)return 'Squire';
  if(level>=3)return 'Page';
  return 'Baby Star Pup';
}
function davyCompanion(byCategory,totalScore,subitemCount){
  var cats=byCategory||{};
  var stats=DAVY_STATS.map(function(def){
    var done=0,runs=0,score=0;
    def.cats.forEach(function(c){
      var b=cats[c];if(!b)return;
      done+=Number(b.done)||0;runs+=Number(b.runs)||0;score+=Number(b.score)||0;
    });
    var xp=Math.round(score/10);
    var lv=davyLevelFor(xp,10);
    return {id:def.id,name:def.name,label:def.label,icon:def.icon,channel:def.channel,
      source:def.source,quest:def.quest,mood:def.mood,done:done,runs:runs,xp:xp,
      level:lv.level,pct:lv.pct,toNext:lv.toNext};
  });
  var bonus=Math.max(0,Math.floor(Number(subitemCount)||0));
  var xp=Math.round((Number(totalScore)||0)/10)+bonus;
  var lv=davyLevelFor(xp,25);
  var strongest=stats.slice().sort(function(a,b){return b.xp-a.xp})[0];
  var weakest=stats.slice().sort(function(a,b){return a.xp-b.xp})[0];
  var mood;
  if(!xp)mood='Sleepy - check something off to wake Davy';
  else if(weakest.xp>0&&strongest.xp<=weakest.xp*1.25)mood='In harmony - books, screen, and music in balance';
  else mood=strongest.mood+' - '+strongest.source.toLowerCase()+' is feeding Davy most';
  var itemsToLevel=Math.max(1,Math.ceil(lv.toNext/10));
  var nextTitleLevel=null;
  [3,6,9,12,24,39,54,69,84,99,114].forEach(function(t){if(nextTitleLevel===null&&lv.level<t)nextTitleLevel=t});
  var unlockNextId=davyUnlockAtLevel(lv.level+1);
  var nextUnlockId=davyNextUnlock(lv.level);
  return {xp:xp,bonusXp:bonus,level:lv.level,title:davyTitle(lv.level),pct:lv.pct,levelStartXp:lv.cur,nextLevelXp:lv.next,levelXp:xp-lv.cur,levelSpan:lv.next-lv.cur,weakest:weakest.id,
    nextLevel:lv.level+1,nextLevelTitle:davyTitle(lv.level+1),
    nextTitleLevel:nextTitleLevel,nextTitle:nextTitleLevel?davyTitle(nextTitleLevel):null,
    starterId:davyStarterVersion(lv.level),nextPreviewId:davyNextPreviewVersion(lv.level),
    costumeId:davyVersion(lv.level),costumeLabel:DAVY_VERSIONS[davyVersion(lv.level)].label,costumeTheme:DAVY_VERSIONS[davyVersion(lv.level)].theme,
    nextPreviewLabel:DAVY_VERSIONS[davyNextPreviewVersion(lv.level)].label,nextPreviewTheme:DAVY_VERSIONS[davyNextPreviewVersion(lv.level)].theme,
    unlockNextId:unlockNextId,
    nextUnlockId:nextUnlockId,
    nextUnlockLevel:nextUnlockId?DAVY_VERSIONS[nextUnlockId].unlockLevel:null,
    nextUnlockLabel:nextUnlockId?DAVY_VERSIONS[nextUnlockId].label:null,
    nextUnlockTheme:nextUnlockId?DAVY_VERSIONS[nextUnlockId].theme:null,
    nextUnlockXp:nextUnlockId?25*Math.pow(DAVY_VERSIONS[nextUnlockId].unlockLevel,2):null,
    toNextCostumeXp:nextUnlockId?Math.max(0,25*Math.pow(DAVY_VERSIONS[nextUnlockId].unlockLevel,2)-xp):0,
    allCostumesUnlocked:!nextUnlockId,
    megaUnlocked:lv.level>=12,megaUnlocksNext:lv.level===11,
    toNext:lv.toNext,itemsToLevel:itemsToLevel,mood:mood,stats:stats,
    quest:'Next quest: '+weakest.quest+' to grow '+weakest.name+
      ' (about '+itemsToLevel+' more completion'+(itemsToLevel===1?'':'s')+
      ' to Level '+(lv.level+1)+').'};
}

/* ---- Davy level-up celebration ----
   Only a completion change in the list can trigger this: the change
   handler captures Davy's level before checking something off and
   compares it after the re-render. Loading the app, signing in,
   syncing, importing, or restoring a higher level never celebrates,
   because none of those is reaching a new level in the moment. */
function davyLevelUpInfo(fromLevel,davy){
  var from=Math.floor(Number(fromLevel)||0),level=davy?Math.floor(Number(davy.level)||0):0;
  if(!isFinite(from)||from<0||level<=from)return null;
  /* Latest form or costume unlocked on the way up (a select-all can
     jump several levels at once, past an unlock level). */
  var unlockId=null;
  Object.keys(DAVY_VERSIONS).forEach(function(id){
    var at=DAVY_VERSIONS[id].unlockLevel;
    if(at>from&&at<=level&&(!unlockId||at>DAVY_VERSIONS[unlockId].unlockLevel))unlockId=id;
  });
  var unlock=unlockId?DAVY_VERSIONS[unlockId]:null;
  var title=davy.title||davyTitle(level),prevTitle=davyTitle(from);
  var themeCostume=unlock||DAVY_VERSIONS[davyVersion(level)];
  return {fromLevel:from,level:level,title:title,prevTitle:prevTitle,
    titleChanged:title!==prevTitle,
    themeName:themeCostume?themeCostume.theme:null,
    message:'Congrats! You reached Level '+level+'!',
    unlockId:unlockId,
    unlockLabel:unlock?unlock.label:null,
    unlockText:unlock?(unlock.label+(unlock.unlockLevel>=12?' costume':'')+' unlocked!'):null};
}
var davyLevelUpTimer=null;
function celebrateDavyLevelUp(info){
  if(!info||typeof document==='undefined'||!document.body||!document.createElement)return false;
  var old=document.getElementById?document.getElementById('davy-level-up'):null;
  if(old&&old.remove)old.remove();
  if(davyLevelUpTimer)clearTimeout(davyLevelUpTimer);
  var animationsOn=typeof prefs==='undefined'||!prefs||prefs.mascotEnabled!==false;
  var reducedMotion=false;
  try{reducedMotion=typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){}
  var wrap=document.createElement('div');
  wrap.id='davy-level-up';
  var confetti='';
  if(animationsOn&&!reducedMotion){
    var colors=['#ff453a','#30d158','#2f8cff','#ff8a80','#7ee2a0','#7db4ff'];
    for(var i=0;i<90;i++){
      confetti+='<i style="--x:'+(Math.random()*100).toFixed(1)+'%;--c:'+colors[i%colors.length]
        +';--delay:'+(Math.random()*0.7).toFixed(2)+'s;--dur:'+(2.4+Math.random()*1.6).toFixed(2)
        +'s;--drift:'+Math.round(Math.random()*160-80)+'px;--rot:'+Math.round(360+Math.random()*720)+'deg"></i>';
    }
    confetti='<div class="davy-confetti" aria-hidden="true">'+confetti+'</div>';
  }
  var art=DAVY_VERSIONS[info.unlockId||davyVersion(info.level)]||DAVY_VERSIONS.baby;
  wrap.innerHTML=confetti
    +'<div class="davy-level-up-card" role="status" aria-live="polite">'
    +davyArtHtml(info.unlockId||davyVersion(info.level))
    +'<div class="davy-level-up-title">'+esc(info.message)+'</div>'
    +'<div class="davy-level-up-sub">Davy is now Level '+info.level+' \u00b7 '+esc(info.title)+'.'
    +(info.titleChanged?'<br>New title: <strong>'+esc(info.title)+'</strong>':'')
    +(info.unlockText?'<br><strong>'+esc(info.unlockText)+'</strong>':'')
    +(info.themeName?'<br>Theme: '+esc(info.themeName):'')
    +'</div><button class="btn" type="button" data-davy-level-up-close>Yay!</button></div>';
  document.body.appendChild(wrap);
  var close=function(){
    if(davyLevelUpTimer)clearTimeout(davyLevelUpTimer);
    davyLevelUpTimer=null;
    if(wrap.remove)wrap.remove();
  };
  var btn=wrap.querySelector?wrap.querySelector('[data-davy-level-up-close]'):null;
  if(btn&&btn.addEventListener)btn.addEventListener('click',close);
  davyLevelUpTimer=setTimeout(close,6000);
  if(typeof window!=='undefined'&&window.playDavyLevelUpDing)window.playDavyLevelUpDing();
  return true;
}
function maybeCelebrateDavyLevelUp(fromLevel){
  if(typeof viewingProfile!=='undefined'&&viewingProfile)return false;
  var info=davyLevelUpInfo(fromLevel,{level:currentDavyLevel,title:davyTitle(currentDavyLevel)});
  return info?celebrateDavyLevelUp(info):false;
}

