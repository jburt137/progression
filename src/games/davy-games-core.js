'use strict';
/* ---- Davy Drop: block matching that picks What's Next ----
   Pool = next unchecked entry in each started sublist (in order, so
   no spoilers) plus a few wildcards from unstarted enabled lists.
   Weighted toward Davy's weakest stat; snoozed items are excluded
   and Not-now items are down-weighted. Pure given opts, for tests. */
var DAVY_DROP_TIME={
  short:{label:'15 min',cats:['tv-streaming','albums','short-stories','comic-books']},
  tonight:{label:'Tonight',cats:['movies','albums','books','plays']},
  any:{label:'Any',cats:null}
};
function davyStatForCategory(cat){
  for(var i=0;i<DAVY_STATS.length;i++)if(DAVY_STATS[i].cats.indexOf(cat)!==-1)return DAVY_STATS[i].id;
  return '';
}
function davyDropPool(opts){
  opts=opts||{};
  var lists=opts.universes||[],prog=opts.progress||{},enabled=opts.enabled||null;
  var hidden=opts.hiddenDimensions||{},snoozed=opts.snoozed||{},down=opts.downweighted||{};
  var now=Number(opts.now)||Date.now(),limit=Math.max(1,Number(opts.limit)||12);
  var rand=typeof opts.random==='function'?opts.random:Math.random;
  var time=DAVY_DROP_TIME[opts.timeFilter]||DAVY_DROP_TIME.any;
  var started=[],wild=[];
  lists.forEach(function(u){
    if(enabled&&enabled.indexOf(u.id)===-1)return;
    (u.dimensions||[]).forEach(function(dim){
      if(hidden[u.id+'/'+dim.id])return;
      var entries=(dim.entries||[]).slice().sort(function(a,b){return (a.order||0)-(b.order||0)});
      if(!entries.length)return;
      var done=0,upcoming=[];
      var depth=Math.max(1,Number(opts.depth)||1);
      entries.forEach(function(e){
        var k=u.id+'/'+(e._dimId||dim.id)+'/'+e.id;
        if(prog[k])done++;else if(upcoming.length<depth)upcoming.push({e:e,k:k});
      });
      if(!upcoming.length)return;
      upcoming.forEach(function(next,depthIdx){
        var cat=scoreCategory(dim,next.e);
        if(time.cats&&time.cats.indexOf(cat)===-1)return;
        if(Number(snoozed[next.k])>now)return;
        var stat=davyStatForCategory(cat);
        var weight=opts.battle?10+(done>0?2:0)-depthIdx-Math.min(6,(Number(down[next.k])||0)*2)
          :10+(done>0?6:0)+(opts.weakestStat&&stat===opts.weakestStat?7:0)
          +Math.round(done/entries.length*4)-Math.min(8,(Number(down[next.k])||0)*3)-depthIdx*2;
        var cand={key:next.k,catalogId:u.id,catalog:u.name,dimId:next.e._dimId||dim.id,dim:dim.name,
          title:next.e.title,year:next.e.year||'',category:cat,stat:stat,weight:Math.max(1,weight),
          wildcard:done===0,reason:done>0?('Next in '+u.name+' - '+dim.name+' ('+done+' of '+entries.length+' done)')
            :('Wildcard from '+u.name+' - '+dim.name)};
        (done>0?started:wild).push(cand);
      });
    });
  });
  /* A few wildcards keep it surprising; started lists do the deciding. */
  var pool=started.slice();
  var wildTake=Math.min(wild.length,Math.max(1,Math.ceil(limit/(opts.battle?2:4))));
  var wildCopy=wild.slice();
  for(var w=0;w<wildTake&&wildCopy.length;w++){
    pool.push(wildCopy.splice(Math.floor(rand()*wildCopy.length),1)[0]);
  }
  if(pool.length<limit){ /* small libraries: fill from remaining wildcards */
    while(pool.length<limit&&wildCopy.length)pool.push(wildCopy.splice(Math.floor(rand()*wildCopy.length),1)[0]);
  }
  /* Weighted draw without replacement, at most 2 blocks per catalog. */
  var out=[],perCatalog={};
  while(out.length<limit&&pool.length){
    var total=pool.reduce(function(a,c){return a+c.weight},0),roll=rand()*total,pick=0;
    for(var i=0;i<pool.length;i++){roll-=pool[i].weight;if(roll<=0){pick=i;break}}
    var cand2=pool.splice(pick,1)[0];
    if((perCatalog[cand2.catalogId]||0)>=2&&pool.length)continue;
    perCatalog[cand2.catalogId]=(perCatalog[cand2.catalogId]||0)+1;
    out.push(cand2);
  }
  return out;
}
function davyDropFinalists(stacks){
  stacks=stacks||{};
  var yes=stacks.yes||[],maybe=stacks.maybe||[];
  if(yes.length>=2)return yes.slice(-2); /* top two Yes blocks */
  if(yes.length===1)return yes.slice();
  if(maybe.length)return maybe.slice(-1);
  return [];
}
/* ---- Davy Battle: underwater sea-creature duels for Next Choices ----
   Uses assets/battle/battle-creatures-lv1..lv4.webp (10x10 grid = 100 sea creature
   sprites cycling across 20 species) for both challengers and cheering
   underwater spectators. Yes = Davy wins & adds to Next Choices;
   Maybe = tie clash; No = challenger hits Davy & downweights item. */
var DAVY_BATTLE_SPECIES=[
  {id:'clownfish',name:'Reef Dart',evolutions:['Coral Fish','Reef Dart','Plasma Dart','Solaris Fin'],bio:'Cuts sharp neon loops through the trench',bios:[
    'Cuts sharp neon loops through the trench',
    'Never skips the opening credits',
    'Collects rare relics by release year',
    'First to arrive at every reef premiere',
    'Knows every trivia question by heart']},
  {id:'pufferfish',name:'Spike Orb',evolutions:['Puffer','Spike Orb','Plasma Mine','Supernova Orb'],bio:'Puffs its plasma spines when hype peaks',bios:[
    'Puffs its plasma spines when hype peaks',
    'Ricochets off coral like a sea-mine',
    'Gasps dramatically at every plot twist',
    'Hides secret bookmarks in its spikes',
    'Looks spiky, still roots for Davy']},
  {id:'octopus',name:'Inkling Shade',evolutions:['Octopus','Inkling Shade','Void Kraken','Astral Cephalon'],bio:'Juggles eight shadow lists at once',bios:[
    'Juggles eight shadow lists at once',
    'High-fives the whole arena in one go',
    'Reads three chapters in pitch darkness',
    'Keeps a different playlist per tentacle',
    'Never drops a single collectible']},
  {id:'jellyfish',name:'Neon Drift',evolutions:['Jelly','Neon Drift','Pulse Medusa','Nebula Sovereign'],bio:'Pulses with electric pink light in the fog',bios:[
    'Pulses with electric pink light in the fog',
    'Glows brighter during boss battles',
    'Hums synthwave beats under the waves',
    'Drifts smoothly through huge backlogs',
    'Always makes a glowing late entrance']},
  {id:'crab',name:'Claw-Bit',evolutions:['Crab','Claw-Bit','Siege Carapace','Titan Crusher'],bio:'Clacks armored pincers to the battle beat',bios:[
    'Clacks armored pincers to the battle beat',
    'Strafes sideways straight to the finale',
    'Guards the arena perimeter with honor',
    'Rates everything five out of five claws',
    'Throws a sharp victory pinch salute']},
  {id:'starfish',name:'Nova Star',evolutions:['Starfish','Nova Star','Quasar Star','Celestial Pentarch'],bio:'Davy\'s edgy cosmic reef rival',bios:[
    'Davy\'s edgy cosmic reef rival',
    'Spins like a shuriken across the seabed',
    'Tracks every falling deep-sea comet',
    'Practices heroic poses in the mist',
    'Brings extra star power to every duel']},
  {id:'whale',name:'Trench Levi',evolutions:['Whale','Trench Levi','Abyssal Dreadnought','Cosmic Leviathan'],bio:'Sings deep bass ballads heard for miles',bios:[
    'Sings deep bass ballads heard for miles',
    'Loves three-hour director\'s cuts',
    'Makes a seismic entrance every round',
    'Remembers every classic from 1974',
    'Armored giant of the deep backlog']},
  {id:'turtle',name:'Hex-Shell',evolutions:['Turtle','Hex-Shell','Rune Bastion','Citadel Titan'],bio:'Unstoppable rune-shell strategist',bios:[
    'Unstoppable rune-shell strategist',
    'Steady pace, 100% completion rate',
    'Deflects spoilers with hexagonal armor',
    'Keeps vintage classics locked in its shell',
    'Always finishes what it starts']},
  {id:'seahorse',name:'Crest Rider',evolutions:['Seahorse','Crest Rider','Rift Lancer','Astral Hippokamp'],bio:'Dashes through timelines with a glowing crest',bios:[
    'Dashes through timelines with a glowing crest',
    'Gallops proudly through saga lore',
    'Polite rival with a sharp battle bow',
    'Curates only the finest soundtracks',
    'Never breaks stride in a tough duel']},
  {id:'shark',name:'Fin-Blade',evolutions:['Shark','Fin-Blade','Razor Megalodon','Apex Void-Jaws'],bio:'Looks fierce, secretly loves soundtracks',bios:[
    'Looks fierce, secretly loves soundtracks',
    'Grooves to every end-credits song',
    'Ranks sequels in a waterproof log',
    'Chomps through trilogies in one weekend',
    'Grins wide whenever a boss shows up']},
  {id:'stingray',name:'Volt Ray',evolutions:['Ray','Volt Ray','Storm Wing','Tempest Manta'],bio:'Skims the wet floor on electric wings',bios:[
    'Skims the wet floor on electric wings',
    'Glides effortlessly between genres',
    'Crackles with cyan sparks when cheering',
    'Leaves a trail of neon static sand',
    'Smoothest drifter in the tide pool']},
  {id:'snail',name:'Spiral Pod',evolutions:['Snail','Spiral Pod','Crystal Spire','Nebula Spire'],bio:'Carries a glowing crystal archive on its back',bios:[
    'Carries a glowing crystal archive on its back',
    'Savors every single bonus episode',
    'Leaves a neon trail of lore notes',
    'Takes the scenic route to 100%',
    'Never loses its place in a chapter']},
  {id:'shrimp',name:'Zap Skitter',evolutions:['Shrimp','Zap Skitter','Bolt Dasher','Thunder Scythe'],bio:'Zips across the reef with energy claws',bios:[
    'Zips across the reef with energy claws',
    'Always first in line for plot twists',
    'Small in size, huge in battle voltage',
    'Finishes short arcs before breakfast',
    'Sparks confetti out of nowhere']},
  {id:'otter',name:'Reef Prowler',evolutions:['Otter','Reef Prowler','Kelp Stalker','Phantom Vanguard'],bio:'Sharp-eyed scout of the glowing kelp',bios:[
    'Sharp-eyed scout of the glowing kelp',
    'Tracks hidden gems nobody else spotted',
    'Hosts late-night marathon watch parties',
    'Claps fiercely when the bass drops',
    'Never leaves a teammate behind']},
  {id:'squid',name:'Phantom Dart',evolutions:['Squid','Phantom Dart','Void Torpedo','Abyssal Architeuth'],bio:'Writes glowing reviews in void ink',bios:[
    'Writes glowing reviews in void ink',
    'Zooms backward in a flash of violet',
    'Sketches fan art on cavern walls',
    'Tracks lore theories across ten tabs',
    'Master of dramatic smoke-screen exits']},
  {id:'clam',name:'Glimmer Maw',evolutions:['Clam','Glimmer Maw','Pearl Citadel','Astral Oracle'],bio:'Guards a hovering neon pearl inside',bios:[
    'Guards a hovering neon pearl inside',
    'Opens up only for worthy challengers',
    'Polishes its glowing core all day',
    'Whispers spoiler-free hints to Davy',
    'Snaps shut on weak filler episodes']},
  {id:'urchin',name:'Thorn-Core',evolutions:['Urchin','Thorn-Core','Crystal Pulsar','Star-Burst Core'],bio:'Spiky neon crystal outside, chill inside',bios:[
    'Spiky neon crystal outside, chill inside',
    'Rocks the sharpest spines in the sea',
    'Rolls into battle like a plasma orb',
    'Collects indie albums and rare vinyl',
    'Gives surprisingly careful high-fives']},
  {id:'narwhal',name:'Lance Fin',evolutions:['Narwhal','Lance Fin','Prism Impale','Starlight Sovereign'],bio:'Pierces the mist with a glowing crystal horn',bios:[
    'Pierces the mist with a glowing crystal horn',
    'Uses its lance as a conductor baton',
    'Sparkles under every volumetric beam',
    'Targets the exact next item on your list',
    'Believes every saga deserves a sequel']},
  {id:'angelfish',name:'Prism Fin',evolutions:['Tang','Prism Fin','Laser Wing','Radiant Empress'],bio:'Slices through the spotlight on angular fins',bios:[
    'Slices through the spotlight on angular fins',
    'Twirls through the coral laser beams',
    'Knows every director\'s filmography',
    'Matches its stripes to the arena lights',
    'Never forgets a classic soundtrack']},
  {id:'axolotl',name:'Frill-Spark',evolutions:['Axolotl','Frill-Spark','Surge Frill','Plasma Drake'],bio:'Crackles with neon frills during boss fights',bios:[
    'Crackles with neon frills during boss fights',
    'Smirks through every single arena clash',
    'Zero stress, maximum sea-arena voltage',
    'Recruits rivals after every rematch',
    'Cheering loudest when the boss arrives']},
  /* 16 Alien abyssal sea monsters (assets/battle/battle-creatures-exotic.webp, cells 100..115) */
  {id:'anglerfish',name:'Void Lure',bio:'Stalks unfinished backlogs with a hovering rune eye',bios:[
    'Stalks unfinished backlogs with a hovering rune eye',
    'Grins through the abyssal fog before every twist',
    'Hunts down forgotten seasons at 2 AM',
    'Draws challengers in with neon-cyan starlight',
    'Never blinks during a boss marathon']},
  {id:'dumbo',name:'Hexa-Drift',bio:'Three-eyed shadow drifter phasing through the arena',bios:[
    'Three-eyed shadow drifter phasing through the arena',
    'Watches three timelines at once without breaking stride',
    'Leaves magenta static trails across the seabed',
    'Floats silently until the soundtrack drops',
    'Reads spoiler-heavy wikis for fun']},
  {id:'vampiresquid',name:'Eclipse Wraith',bio:'Hooded void-phantom commanding eight shadow tendrils',bios:[
    'Hooded void-phantom commanding eight shadow tendrils',
    'Binge-watches dark sci-fi mysteries exclusively',
    'Vanishes into ink portals whenever defeated',
    'Gives dramatic monologues before every round',
    'Collects cursed collector-edition box sets']},
  {id:'seaangel',name:'Prism Seraph',bio:'Geometric alien crystal entity pulsing with neon energy',bios:[
    'Geometric alien crystal entity pulsing with neon energy',
    'Refracts volumetric arena beams into laser grids',
    'Hovers motionless until the final boss theme hits',
    'Ranks entire franchises by pure aesthetic',
    'Powered by a glowing magenta core crystal']},
  {id:'seadragon',name:'Thorn Wyrm',bio:'Horned abyssal serpent slicing through deep currents',bios:[
    'Horned abyssal serpent slicing through deep currents',
    'Guards ancient fantasy sagas in the trench',
    'Coils around the arena pillars during battles',
    'Never skips a single lore-heavy cutscene',
    'Fierce rival who secretly respects 100% runs']},
  {id:'mantisshrimp',name:'Volt Striker',bio:'Cyber-alien brawler packing twin crimson energy gauntlets',bios:[
    'Cyber-alien brawler packing twin crimson energy gauntlets',
    'Punches straight through 80-hour RPG backlogs',
    'Shadow-boxes to synthwave between rounds',
    'Locks onto the next challenge with visor optics',
    'Pure high-voltage tournament energy']},
  {id:'bluedragon',name:'Rift Glider',bio:'Six-winged lightning wyvern tearing across the deep',bios:[
    'Six-winged lightning wyvern tearing across the deep',
    'Darts through entire discographies at Mach speed',
    'Crackles with electric cobalt arcs on every clash',
    'Never misses a hype anime battle opening',
    'Leaves shockwaves across the wet arena floor']},
  {id:'leafsheep',name:'Spore Stalker',bio:'Bone-armored reef crawler bristling with neon crystal spikes',bios:[
    'Bone-armored reef crawler bristling with neon crystal spikes',
    'Skitters out of toxic trenches for indie albums',
    'Charges its lime-green spines when the beat drops',
    'Looks menacing, still cheers for good picks',
    'Tracks obscure cult classics nobody else knows']},
  {id:'nautilus',name:'Chrono Spiral',bio:'Armored ammonite-portal housing a swirling cyan vortex',bios:[
    'Armored ammonite-portal housing a swirling cyan vortex',
    'Warps straight to the next episode across time',
    'Has archived every saga since the Cambrian era',
    'Pulls random deep-cut picks out of its rift',
    'Speaks only in cryptic countdowns']},
  {id:'ribboneel',name:'Plasma Coil',bio:'High-voltage violet serpent crackling with golden arcs',bios:[
    'High-voltage violet serpent crackling with golden arcs',
    'Strikes fast whenever a new season drops',
    'Illuminates the entire fog bank in one coil',
    'Thrives on cliffhangers and electric guitar solos',
    'Never runs out of battle stamina']},
  {id:'hammerhead',name:'Cyber-Jaw',bio:'Blade-headed reef hunter with a glowing crimson visor',bios:[
    'Blade-headed reef hunter with a glowing crimson visor',
    'Scans your entire watchlist in 0.2 seconds',
    'Cruises the arena perimeter looking for tough foes',
    'Zero mercy for bloated filler arcs',
    'Built for high-speed sci-fi marathons']},
  {id:'hermitcrab',name:'Mimic Vault',bio:'Spiked iron-chest crab guarding a cursed coin hoard',bios:[
    'Spiked iron-chest crab guarding a cursed coin hoard',
    'Snaps shut on anyone touching its rare vinyl',
    'Upgrades its armor every time you clear a list',
    'Clacks armored claws to heavy metal riffs',
    'Knows every hidden dungeon and secret ending']},
  {id:'horseshoe',name:'Aegis Shell',bio:'Horned obsidian tank etched with a glowing plasma rune',bios:[
    'Horned obsidian tank etched with a glowing plasma rune',
    'Unstoppable defender of retro gaming classics',
    'Shrugs off direct hits with ancient rune plating',
    'Charges straight into long-overdue trilogies',
    'Carries a razor tail for dramatic finishers']},
  {id:'lionfish',name:'Nova Spine',bio:'Crimson-spiked abyssal predator radiating razor quills',bios:[
    'Crimson-spiked abyssal predator radiating razor quills',
    'Brings chaotic boss-fight energy to every match',
    'Rates movies strictly on action and soundtrack',
    'Flares its spines whenever Davy lands a Yes',
    'Lives for intense tournament rematches']},
  {id:'sunfish',name:'Orbital Disc',bio:'Cryptic slate monolith orbited by floating crystal shards',bios:[
    'Cryptic slate monolith orbited by floating crystal shards',
    'Stares into your backlog with one glowing eye',
    'Transmits mysterious signals from deep space',
    'Rotates silently while calculating your next pick',
    'Definitely not from planet Earth']},
  {id:'walrus',name:'Abyssal Fang',bio:'Horned tusked sea-brute draped in a tattered void-scarf',bios:[
    'Horned tusked sea-brute draped in a tattered void-scarf',
    'Veteran of a thousand late-night boss battles',
    'Carves completion tallies into icy trench walls',
    'Gruff exterior, fiercely loyal Battle Team anchor',
    'Respects only those who finish what they start']}
];
var DAVY_BATTLE_CLASSIC_CELLS=100;
var DAVY_BATTLE_TOTAL_CELLS=DAVY_BATTLE_CLASSIC_CELLS+(DAVY_BATTLE_SPECIES.length-20);
var DAVY_BATTLE_EVO_MAX=4;
function davyBattleEvoStage(level){
  var n=Math.floor(Number(level)||1);
  return Math.max(1,Math.min(DAVY_BATTLE_EVO_MAX,n));
}
function davyBattleEvoName(sp,stage){
  if(!sp)return '';
  if(Array.isArray(sp.evolutions)&&sp.evolutions.length){
    var idx=Math.max(0,Math.min(sp.evolutions.length-1,davyBattleEvoStage(stage)-1));
    return sp.evolutions[idx]||sp.name;
  }
  return sp.name;
}
function davyBattleSheetForStage(stage){
  var s=davyBattleEvoStage(stage);
  if(s===1)return 'lv1';
  if(s===3)return 'lv3';
  if(s===4)return 'lv4';
  return 'classic';
}
function davyBattleRoundEvo(roundIdx,totalRounds){
  var tot=Math.max(1,Number(totalRounds)||8);
  var nonBoss=Math.max(1,tot-1);
  var frac=Math.max(0,Math.min(0.999,(Number(roundIdx)||0)/nonBoss));
  return davyBattleEvoStage(Math.floor(frac*DAVY_BATTLE_EVO_MAX)+1);
}
var DAVY_BATTLE_TITLES=[
  ['Abyssal','Vortex','Cobalt','Tidal','Phantom'],
  ['Neon','Plasma','Turbo','Razor','Hyper'],
  ['Shadow','Velvet','Mystic','Astral','Pulse'],
  ['Crimson','Chrome','Rift','Gilded','Apex'],
  ['Cosmic','Obsidian','Nova','Void','Cyber']
];
function davyBattleCellFor(speciesIdx,variant){
  var total=DAVY_BATTLE_SPECIES.length;
  var s=((speciesIdx%total)+total)%total;
  if(s>=20)return 100+(s-20);
  var v=((variant%5)+5)%5;
  return v*20+(((s-v*3)%20+20)%20);
}
function davyBattlePickCells(count,rand,opts){
  var r=typeof rand==='function'?rand:Math.random;
  var bossAt=opts&&typeof opts.bossAt==='number'?opts.bossAt:-1;
  var reg=[];for(var i=0;i<20;i++)reg.push(i);
  for(var i2=reg.length-1;i2>0;i2--){
    var j=Math.floor(r()*(i2+1)),tmp=reg[i2];reg[i2]=reg[j];reg[j]=tmp;
  }
  var bossCount=Math.max(0,DAVY_BATTLE_SPECIES.length-20);
  var out=[],regIdx=0;
  for(var k=0;k<count;k++){
    if(k===bossAt&&bossCount>0){
      out.push(100+Math.floor(r()*bossCount));
    }else{
      out.push(davyBattleCellFor(reg[regIdx%20],Math.floor(r()*5)));
      regIdx++;
    }
  }
  return out;
}
function davyBattleCharacter(item,cellIdx,rand,opts){
  var r=typeof rand==='function'?rand:Math.random;
  var cell=typeof cellIdx==='number'&&cellIdx>=0?Math.floor(cellIdx)%DAVY_BATTLE_TOTAL_CELLS:Math.floor(r()*DAVY_BATTLE_TOTAL_CELLS);
  var w=item&&Number(item.weight)||10;
  var stars=w>=20?3:(w>=14?2:1);
  if(cell>=100){
    var exIdx=cell-100;
    var exSp=DAVY_BATTLE_SPECIES[20+exIdx]||DAVY_BATTLE_SPECIES[20];
    var exVar=Math.floor(r()*5);
    var exPrefix=DAVY_BATTLE_TITLES[exVar][(20+exIdx)%5];
    var exBio=(exSp.bios&&exSp.bios[exVar%exSp.bios.length])||exSp.bio;
    return {id:exSp.id+'-'+cell,species:exSp.id,variant:exVar,sheet:'exotic',isBoss:true,evo:null,evoName:exSp.name,
      name:exPrefix+' '+exSp.name,bio:exBio,stars:3,
      cell:cell,col:exIdx%4,row:Math.floor(exIdx/4)};
  }
  var variant=Math.floor(cell/20);
  var speciesIdx=(cell+variant*3)%20;
  var base=DAVY_BATTLE_SPECIES[speciesIdx];
  var evo=opts&&opts.evo!=null?davyBattleEvoStage(opts.evo):2;
  var evoName=davyBattleEvoName(base,evo);
  var sheet=davyBattleSheetForStage(evo);
  var prefix=DAVY_BATTLE_TITLES[variant][speciesIdx%5];
  var bio=(base.bios&&base.bios[variant%base.bios.length])||base.bio;
  return {id:base.id+'-'+cell,species:base.id,variant:variant,sheet:sheet,isBoss:false,evo:evo,evoName:evoName,
    name:prefix+' '+evoName,bio:bio,stars:stars,
    cell:cell,col:cell%10,row:Math.floor(cell/10)};
}
function davyBattleOutcome(stacks){
  stacks=stacks||{};
  var yes=stacks.yes||[],maybe=stacks.maybe||[],no=stacks.no||[];
  if(yes.length>0)return {result:'win',title:'Davy Wins!',
    subtitle:'Davy won over '+yes.length+' sea challenger'+(yes.length===1?'':'s')+' - pick your next thing to work on!',
    choices:yes.slice()};
  if(maybe.length>0)return {result:'tie',title:'It\'s a Tie!',
    subtitle:'No clear winner - Davy and '+maybe.length+' sea challenger'+(maybe.length===1?'':'s')+' clashed to a friendly draw.',
    choices:maybe.slice()};
  return {result:'defeat',title:'Davy is Defeated!',
    subtitle:'All '+no.length+' sea challenger'+(no.length===1?'':'s')+' pushed Davy back! Fair enough - try a rematch for fresh picks.',
    choices:[]};
}
/* Draw one battle's challengers: shuffle the wider candidate pool,
   prefer items that were not in the previous battle, and only reuse
   previous items when the pool is too small to fill the roster. */
var DAVY_BATTLE_RECENT_KEY='progression-davy-battle-recent-v1';
var DAVY_BATTLE_RECENT_MAX=100;
function davyBattleRecentKeys(){
  try{var v=JSON.parse(localStorage.getItem(DAVY_BATTLE_RECENT_KEY)||'[]');
    return Array.isArray(v)?v.filter(function(k){return typeof k==='string'}).slice(-DAVY_BATTLE_RECENT_MAX):[]}
  catch(e){return[]}
}
function davyBattleRememberKeys(keys){
  var merged=davyBattleRecentKeys().concat(keys||[]);
  var seen={},out=[];
  for(var i=merged.length-1;i>=0;i--){if(!seen[merged[i]]){seen[merged[i]]=1;out.unshift(merged[i])}}
  out=out.slice(-DAVY_BATTLE_RECENT_MAX);
  try{localStorage.setItem(DAVY_BATTLE_RECENT_KEY,JSON.stringify(out))}catch(e){}
  return out;
}
var lastDavyBattleKeys=[];
/* Battle selection: near-uniform across ALL unchecked items in enabled
   catalogs (not just the next few per dimension, which made the same
   small slice cycle). Stratified by catalog: catalogs are shuffled and
   dealt round-robin, one random item per catalog per round, so a huge
   catalog cannot dominate and one battle spans many lists. The last
   ~100 battle items (persisted, shared with 3D) are excluded first;
   repeats only fill in, oldest-seen first, when fresh items run out.
   No started/weakest/depth weighting. Davy Drop keeps its own pool. */
function davyBattlePool(opts){
  opts=opts||{};
  var lists=opts.universes||[],prog=opts.progress||{},enabled=opts.enabled||null;
  var hidden=opts.hiddenDimensions||{},snoozed=opts.snoozed||{};
  var now=Number(opts.now)||Date.now(),limit=Math.max(1,Number(opts.limit)||8);
  var rand=typeof opts.random==='function'?opts.random:Math.random;
  var time=DAVY_DROP_TIME[opts.timeFilter]||DAVY_DROP_TIME.any;
  var recentRank={};(opts.recent||[]).forEach(function(k,i){recentRank[k]=i+1});
  var byCatalog={},catalogOrder=[],seenKey={};
  lists.forEach(function(u){
    if(enabled&&enabled.indexOf(u.id)===-1)return;
    (u.dimensions||[]).forEach(function(dim){
      if(hidden[u.id+'/'+dim.id])return;
      var entries=(dim.entries||[]).slice().sort(function(a,b){return (a.order||0)-(b.order||0)});
      var done=0,nextKey=null;
      entries.forEach(function(e){
        var k=u.id+'/'+(e._dimId||dim.id)+'/'+e.id;
        if(prog[k])done++;else if(!nextKey)nextKey=k;
      });
      entries.forEach(function(e){
        var k=u.id+'/'+(e._dimId||dim.id)+'/'+e.id;
        if(prog[k]||seenKey[k])return;
        var cat=scoreCategory(dim,e);
        if(time.cats&&time.cats.indexOf(cat)===-1)return;
        if(Number(snoozed[k])>now)return;
        seenKey[k]=1;
        if(!byCatalog[u.id]){byCatalog[u.id]=[];catalogOrder.push(u.id)}
        byCatalog[u.id].push({key:k,catalogId:u.id,catalog:u.name,dimId:e._dimId||dim.id,dim:dim.name,
          title:e.title,year:e.year||'',category:cat,stat:davyStatForCategory(cat),
          weight:k===nextKey?14:10,wildcard:done===0,
          reason:(k===nextKey?'Next in ':'From ')+u.name+' - '+dim.name});
      });
    });
  });
  function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(rand()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}return a}
  var freshByCat={},repeats=[];
  catalogOrder.forEach(function(id){
    freshByCat[id]=shuffle(byCatalog[id].filter(function(c){return !recentRank[c.key]}));
    byCatalog[id].forEach(function(c){if(recentRank[c.key])repeats.push(c)});
  });
  repeats.sort(function(a,b){return recentRank[a.key]-recentRank[b.key]});
  var out=[],round=0;
  while(out.length<limit){
    var cats=shuffle(catalogOrder.filter(function(id){return freshByCat[id].length>round}));
    if(!cats.length)break;
    for(var i=0;i<cats.length&&out.length<limit;i++)out.push(freshByCat[cats[i]][round]);
    round++;
  }
  for(var r=0;out.length<limit&&r<repeats.length;r++)out.push(repeats[r]);
  return shuffle(out);
}
function davyBattleDraw(candidates,limit,prevKeys,rand){
  var r=typeof rand==='function'?rand:Math.random;
  var prev={};(prevKeys||[]).forEach(function(k,i){prev[k]=i+1});
  var shuffled=(candidates||[]).slice();
  for(var i=shuffled.length-1;i>0;i--){
    var j=Math.floor(r()*(i+1)),tmp=shuffled[i];shuffled[i]=shuffled[j];shuffled[j]=tmp;
  }
  var fresh=shuffled.filter(function(c){return !prev[c.key]});
  /* Repeats only when fresh run out, oldest-seen first. */
  var repeats=shuffled.filter(function(c){return prev[c.key]})
    .sort(function(a,b){return prev[a.key]-prev[b.key]});
  return fresh.concat(repeats).slice(0,Math.max(1,Number(limit)||8));
}

/* ---- Glyph Drop 2: falling glyph blocks, Tetris-style sorting ----
   18 unchecked items fall one at a time into six decision columns:
   Yes, Near future, Maybe, Snooze a week, Distant future, Not now.
   Landing sorts the item; matching the color+shape glyph on top of
   that column stack clears both blocks and builds a combo. A column
   stacked 6 high ends the round. Pure logic for tests. */
var GLYPH_DROP2_COLS=['yes','near','maybe','snoozeweek','distant','notnow'];
var GLYPH_DROP2_LABELS={yes:'Yes',near:'Near future',maybe:'Maybe',
  snoozeweek:'Snooze a week',distant:'Distant future',notnow:'Not now'};
var GLYPH_DROP2_SHORT={yes:'Yes',near:'Near',maybe:'Maybe',
  snoozeweek:'Snooze 7d',distant:'Distant',notnow:'Not now'};
var GLYPH_DROP2_ROWS=9,GLYPH_DROP2_MAX_STACK=6,GLYPH_DROP2_ROUND=18;
var GLYPH_DROP2_SPEEDS={slow:{label:'Slow',base:1050,step:120,floor:500},medium:{label:'Medium',base:700,step:140,floor:260},fast:{label:'Fast',base:450,step:80,floor:200}};
function glyphDrop2Pool(opts){
  opts=opts||{};opts.limit=opts.limit||GLYPH_DROP2_ROUND;
  return davyBattlePool(opts);
}
function glyphDrop2Glyph(stacks,rand,history){
  var r=typeof rand==='function'?rand:Math.random;
  var hist=Array.isArray(history)?history:[];
  var prev=hist[hist.length-1],prev2=hist[hist.length-2];
  var toneCounts=[0,0,0,0,0,0,0];
  hist.forEach(function(g){if(g&&toneCounts[g.color]!=null)toneCounts[g.color]++});
  /* No tone may take over a round: at most 7 of 18 blocks (~39%). */
  var toneCap=Math.ceil(GLYPH_DROP2_ROUND*0.4)-1;
  function allowed(g,allowPrevRepeat){
    if(!g||toneCounts[g.color]>=toneCap)return false;
    if(prev&&g.color===prev.color&&g.shape===prev.shape){
      /* A copied stack top may repeat the previous block once so the
         player can match it, but never a third identical block. */
      if(!allowPrevRepeat)return false;
      if(prev2&&prev2.color===g.color&&prev2.shape===g.shape)return false;
    }
    return true;
  }
  var seen={},tops=[];
  GLYPH_DROP2_COLS.forEach(function(c){
    var a=(stacks&&stacks[c])||[],t=a[a.length-1];
    if(!t||typeof t._ddColor!=='number')return;
    var g={color:t._ddColor,shape:t._ddShape},k=g.color+'/'+g.shape;
    /* Dedupe tops: identical stacks must not multiply the copy odds,
       which is how one glyph used to chain across every column. */
    if(!seen[k]&&allowed(g,true)){seen[k]=1;tops.push(g)}
  });
  /* Bias: about a quarter of the time copy a stack top so a match is
     possible if the player lands there; the rest is a fresh glyph. */
  if(tops.length&&r()<0.28)
    return tops[Math.min(tops.length-1,Math.floor(r()*tops.length))];
  /* Fresh glyphs favor the least-used tones and shapes so a round
     spreads across the palette instead of clustering by chance. */
  var minTone=Math.min.apply(null,toneCounts);
  var tones=[];
  for(var color=0;color<7;color++)
    if(toneCounts[color]<=minTone+1&&toneCounts[color]<toneCap)tones.push(color);
  var pickTone=tones[Math.min(tones.length-1,Math.floor(r()*tones.length))];
  var shapeCounts=[0,0,0,0];
  hist.forEach(function(g){if(g&&shapeCounts[g.shape]!=null)shapeCounts[g.shape]++});
  var shapes=[0,1,2,3].filter(function(shape){
    return allowed({color:pickTone,shape:shape},false);
  }).sort(function(a,b){return shapeCounts[a]-shapeCounts[b]});
  var minShape=shapeCounts[shapes[0]];
  shapes=shapes.filter(function(shape){return shapeCounts[shape]<=minShape+1});
  var pickShape=shapes[Math.min(shapes.length-1,Math.floor(r()*shapes.length))];
  return {color:pickTone,shape:pickShape};
}
function glyphDrop2MoveCol(col,dir){
  return Math.max(0,Math.min(GLYPH_DROP2_COLS.length-1,(Number(col)||0)+(dir<0?-1:1)));
}
function glyphDrop2SpeedName(speed,reduced){
  if(speed&&GLYPH_DROP2_SPEEDS[speed])return speed;
  return reduced?'slow':'medium';
}
function glyphDrop2FallMs(idx,reduced,speed){
  var cfg=GLYPH_DROP2_SPEEDS[glyphDrop2SpeedName(speed,reduced)];
  var level=Math.floor(Math.max(0,Number(idx)||0)/6);
  return Math.max(cfg.floor,cfg.base-level*cfg.step);
}
function glyphDrop2ApplyChoice(prefsObj,c,choice,now){
  if(!prefsObj||!c)return prefsObj;
  var t=Number(now)||Date.now(),day=24*60*60*1000;
  function snooze(days,down){
    prefsObj.nextSnoozed=prefsObj.nextSnoozed||{};
    prefsObj.nextSnoozed[c.key]=t+days*day;
    if(down){prefsObj.nextDownweighted=prefsObj.nextDownweighted||{};
      prefsObj.nextDownweighted[c.key]=(Number(prefsObj.nextDownweighted[c.key])||0)+down;}
  }
  function dropNear(){
    if(Array.isArray(prefsObj.nextNearFuture))
      prefsObj.nextNearFuture=prefsObj.nextNearFuture.filter(function(x){return x&&x.key!==c.key});
  }
  function dropPin(){if(prefsObj.nextUp&&prefsObj.nextUp.key===c.key)delete prefsObj.nextUp;}
  if(choice==='yes'){
    prefsObj.nextUp={key:c.key,title:c.title,catalogId:c.catalogId,catalog:c.catalog,dim:c.dim};
    if(prefsObj.nextSnoozed)delete prefsObj.nextSnoozed[c.key];
    dropNear();
  }else if(choice==='near'){
    dropNear();
    prefsObj.nextNearFuture=Array.isArray(prefsObj.nextNearFuture)?prefsObj.nextNearFuture:[];
    prefsObj.nextNearFuture.push({key:c.key,title:c.title,catalogId:c.catalogId,catalog:c.catalog,dim:c.dim});
    if(prefsObj.nextNearFuture.length>12)prefsObj.nextNearFuture=prefsObj.nextNearFuture.slice(-12);
    snooze(3,0);dropPin();
  }else if(choice==='maybe'){
    snooze(1,1);dropNear();
  }else if(choice==='snoozeweek'){
    snooze(7,1);dropNear();dropPin();
  }else if(choice==='distant'){
    snooze(30,2);dropNear();dropPin();
  }else if(choice==='notnow'){
    snooze(14,2);dropNear();dropPin();
  }
  return prefsObj;
}
function glyphDrop2Land(st,choice){
  if(!st||GLYPH_DROP2_COLS.indexOf(choice)===-1)return null;
  var c=st.pool[st.idx];if(!c)return null;
  var stack=st.stacks[choice],top=stack[stack.length-1];
  var matched=!!(top&&top._ddColor===c._ddColor&&top._ddShape===c._ddShape);
  st.sorted[choice].push(c);
  var points;
  if(matched){
    stack.pop();st.combo++;st.matches++;
    points=100*st.combo;
  }else{
    st.combo=0;stack.push(c);points=10;
  }
  st.bestCombo=Math.max(st.bestCombo,st.combo);
  st.score+=points;st.idx++;
  var columnFull=stack.length>=GLYPH_DROP2_MAX_STACK;
  var done=columnFull||st.idx>=st.pool.length;
  return {item:c,choice:choice,matched:matched,points:points,combo:st.combo,
    columnFull:columnFull,done:done};
}
function glyphDrop2EmptyCols(){
  var o={};GLYPH_DROP2_COLS.forEach(function(c){o[c]=[]});return o;
}
function glyphDrop2Winner(sorted){
  sorted=sorted||{};
  var yes=sorted.yes||[],near=sorted.near||[],maybe=sorted.maybe||[];
  return yes[yes.length-1]||near[near.length-1]||maybe[maybe.length-1]||null;
}
/* ---- Davy game gating: a game only shows once the player has
   enough playable items for a full round (Jared: don't show a game
   until they have enough items to play it). Playable = unchecked,
   in an enabled list, in a shown sublist, not snoozed. Thresholds
   are the full round sizes. Battle Team shows once a teammate is
   collected or battles are unlocked. Pure, for tests. */
var DAVY_GAME_MIN_ITEMS={drop:12,glyph:18,battle:8,battle3d:8};
function davyPlayableItemCount(opts){
  opts=opts||{};
  var lists=opts.universes||[],prog=opts.progress||{},enabled=opts.enabled||null;
  var hidden=opts.hiddenDimensions||{},snoozed=opts.snoozed||{};
  var now=Number(opts.now)||Date.now(),seen={},count=0;
  lists.forEach(function(u){
    if(enabled&&enabled.indexOf(u.id)===-1)return;
    (u.dimensions||[]).forEach(function(dim){
      if(hidden[u.id+'/'+dim.id])return;
      (dim.entries||[]).forEach(function(e){
        var k=u.id+'/'+(e._dimId||dim.id)+'/'+e.id;
        if(prog[k]||seen[k])return;
        if(Number(snoozed[k])>now)return;
        seen[k]=1;count++;
      });
    });
  });
  return count;
}
function davyGamesUnlocked(count,battleTeamCount){
  var n=Math.max(0,Number(count)||0);
  var battle=n>=DAVY_GAME_MIN_ITEMS.battle;
  return {count:n,
    drop:n>=DAVY_GAME_MIN_ITEMS.drop,
    glyph:n>=DAVY_GAME_MIN_ITEMS.glyph,
    battle:battle,
    battle3d:n>=DAVY_GAME_MIN_ITEMS.battle3d,
    battleTeam:(Number(battleTeamCount)||0)>0||battle};
}
/* ---- Battle Team: win a battle, recruit the defeated creatures ----
   Collection lives in prefs.battleTeam (private-synced, per account):
   {speciesId:{count,firstWonAt,lastWonAt,cell}}. Each distinct species
   defeated in a winning battle is recruited once; winning it again
   levels that teammate up (count = level). Davy Battle 3D is a separate
   page, so it writes increments to a pending localStorage key and the
   main app absorbs them into prefs on next render. */
var DAVY_BATTLE_TEAM_PENDING_KEY='progression-davy-battle-team-pending-v1';
function normalizeBattleTeam(raw){
  var out={};
  if(!raw||typeof raw!=='object')return out;
  DAVY_BATTLE_SPECIES.forEach(function(sp){
    var e=raw[sp.id];if(!e||typeof e!=='object')return;
    var count=Math.max(0,Math.floor(Number(e.count)||0));
    if(!count)return;
    out[sp.id]={count:count,
      firstWonAt:typeof e.firstWonAt==='string'?e.firstWonAt:'',
      lastWonAt:typeof e.lastWonAt==='string'?e.lastWonAt:'',
      cell:Math.max(0,Math.min(DAVY_BATTLE_TOTAL_CELLS-1,Math.floor(Number(e.cell)||0)))};
  });
  return out;
}
function mergeBattleTeam(a,b){
  /* Sync merge: union of species, max count, earliest first win,
     latest last win. Never loses a teammate to a stale device. */
  var left=normalizeBattleTeam(a),right=normalizeBattleTeam(b),out={};
  DAVY_BATTLE_SPECIES.forEach(function(sp){
    var x=left[sp.id],y=right[sp.id];
    if(!x&&!y)return;
    if(!x){out[sp.id]=y;return}
    if(!y){out[sp.id]=x;return}
    var first=[x.firstWonAt,y.firstWonAt].filter(Boolean).sort()[0]||'';
    var last=[x.lastWonAt,y.lastWonAt].filter(Boolean).sort().slice(-1)[0]||'';
    out[sp.id]={count:Math.max(x.count,y.count),firstWonAt:first,lastWonAt:last,
      cell:(y.lastWonAt>x.lastWonAt?y:x).cell};
  });
  return out;
}
function battleTeamCollectedCount(team){return Object.keys(normalizeBattleTeam(team)).length}
function battleTeamSpeciesCell(speciesIdx){
  if(speciesIdx>=20)return 100+(speciesIdx-20);
  for(var cell=0;cell<100;cell++){
    if((cell+Math.floor(cell/20)*3)%20===speciesIdx)return cell;
  }
  return 0;
}
function davyBattleTeamAwards(team,outcome,stacks,nowIso){
  /* Only a win recruits, and only the Yes (defeated) challengers.
     Tie/defeat recruit nobody. Returns {team,awards} without mutating
     the input team. */
  var next=normalizeBattleTeam(team),awards=[];
  if(!outcome||outcome.result!=='win')return {team:next,awards:awards};
  var now=nowIso||new Date().toISOString(),seen={};
  ((stacks&&stacks.yes)||[]).forEach(function(c){
    var ch=c&&c.character;if(!ch||!ch.species||seen[ch.species])return;
    var sp=DAVY_BATTLE_SPECIES.filter(function(x){return x.id===ch.species})[0];
    if(!sp)return;
    seen[ch.species]=1;
    var prev=next[sp.id];
    var spIdx=DAVY_BATTLE_SPECIES.indexOf(sp);
    var isBossSp=spIdx>=20;
    var nextCount=(prev?prev.count:0)+1;
    var evo=isBossSp?null:davyBattleEvoStage(nextCount);
    var prevEvo=(!isBossSp&&prev)?davyBattleEvoStage(prev.count):0;
    var evolved=!!(!isBossSp&&prevEvo>0&&evo>prevEvo);
    var displayName=isBossSp?sp.name:davyBattleEvoName(sp,evo);
    var prevName=evolved?davyBattleEvoName(sp,prevEvo):'';
    var entry={count:nextCount,
      firstWonAt:(prev&&prev.firstWonAt)||now,lastWonAt:now,
      cell:typeof ch.cell==='number'?ch.cell:(prev?prev.cell:battleTeamSpeciesCell(spIdx))};
    next[sp.id]=entry;
    awards.push({species:sp.id,name:displayName,cell:entry.cell,count:entry.count,isNew:!prev,
      evo:evo,evolved:evolved,prevName:prevName,sheet:isBossSp?'exotic':davyBattleSheetForStage(evo)});
  });
  return {team:next,awards:awards};
}
function absorbPendingBattleTeam(){
  /* 3D page pending increments -> prefs.battleTeam (additive, then the
     pending key is cleared so a reload cannot double-count). */
  if(typeof prefs==='undefined'||!prefs)return false;
  var pending=null;
  try{
    if(typeof localStorage==='undefined'||!localStorage.getItem)return false;
    pending=JSON.parse(localStorage.getItem(DAVY_BATTLE_TEAM_PENDING_KEY)||'null');
  }catch(e){return false}
  if(!pending||typeof pending!=='object'||!Object.keys(pending).length)return false;
  var team=normalizeBattleTeam(prefs.battleTeam),changed=false;
  DAVY_BATTLE_SPECIES.forEach(function(sp){
    var e=pending[sp.id];if(!e||typeof e!=='object')return;
    var add=Math.max(0,Math.floor(Number(e.count)||0));if(!add)return;
    var prev=team[sp.id];
    team[sp.id]={count:(prev?prev.count:0)+add,
      firstWonAt:[prev&&prev.firstWonAt,e.firstWonAt].filter(function(x){return typeof x==='string'&&x}).sort()[0]||'',
      lastWonAt:[prev&&prev.lastWonAt,e.lastWonAt].filter(function(x){return typeof x==='string'&&x}).sort().slice(-1)[0]||'',
      cell:Math.max(0,Math.min(DAVY_BATTLE_TOTAL_CELLS-1,Math.floor(Number(e.cell)||0)))};
    changed=true;
  });
  try{localStorage.removeItem(DAVY_BATTLE_TEAM_PENDING_KEY)}catch(e){}
  if(!changed)return false;
  prefs.battleTeam=team;
  if(typeof savePrefs==='function')savePrefs();
  if(typeof window!=='undefined'&&window.pushPrivate)window.pushPrivate();
  return true;
}
function battleTeamDateLabel(iso){
  if(!iso)return '';
  var d=new Date(iso);
  if(isNaN(d.getTime()))return '';
  try{return d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'})}
  catch(e){return String(iso).slice(0,10)}
}
function davyBattleCellObj(cell,name,evo){
  var c=Math.max(0,Math.min(DAVY_BATTLE_TOTAL_CELLS-1,Math.floor(Number(cell)||0)));
  if(c>=100){
    var ex=c-100;
    return {cell:c,sheet:'exotic',col:ex%4,row:Math.floor(ex/4),name:name,evo:null};
  }
  var stage=evo!=null?davyBattleEvoStage(evo):2;
  return {cell:c,sheet:davyBattleSheetForStage(stage),col:c%10,row:Math.floor(c/10),name:name,evo:stage};
}
function battleTeamAwardHtml(awards){
  if(!awards||!awards.length)return '';
  var anyNew=awards.some(function(a){return a.isNew});
  var title=anyNew?(awards.filter(function(a){return a.isNew}).length>1?'New teammates won!':'New teammate won!')
    :(awards.length>1?'Teammates leveled up!':'Teammate leveled up!');
  return '<section class="davy-team-award" aria-label="'+esc(title)+'"><h5>'+esc(title)+'</h5>'
    +'<div class="davy-team-award-row">'+awards.map(function(a){
      var ch=davyBattleCellObj(a.cell,a.name,a.evo);
      return '<div class="davy-team-award-item">'+davyBattleSpriteHtml(ch,'davy-team-award-sprite',a.name)
        +'<strong>'+esc(a.name)+'</strong><span class="muted">'
        +(a.isNew?'Joined the Battle Team!':(a.evolved?('Evolved from '+esc(a.prevName)+'!'):'Teammate leveled up!'))
        +' Level '+a.count+' \u00b7 won x'+a.count+'</span></div>';
    }).join('')+'</div>'
    +'<p class="muted">See them in Davy companion &gt; Battle Team.</p></section>';
}
function battleTeamHtml(team){
  var norm=normalizeBattleTeam(team);
  var collected=battleTeamCollectedCount(norm),total=DAVY_BATTLE_SPECIES.length;
  var pct=total?Math.round(collected/total*100):0;
  var cards=DAVY_BATTLE_SPECIES.map(function(sp,i){
    var e=norm[sp.id];
    var isBossSp=i>=20;
    if(e){
      var evo=isBossSp?null:davyBattleEvoStage(e.count);
      var displayName=isBossSp?sp.name:davyBattleEvoName(sp,evo);
      var ch=davyBattleCellObj(e.cell,displayName,evo);
      var first=battleTeamDateLabel(e.firstWonAt);
      var evoChainHtml=(!isBossSp&&Array.isArray(sp.evolutions))?('<div class="davy-team-evo-chain">'
        +sp.evolutions.map(function(en,ei){
          return '<span class="'+(ei+1===evo?'cur':(ei+1<evo?'done':'next'))+'">'+esc(en)+'</span>';
        }).join(' \u2192 ')+'</div>'):'';
      return '<article class="davy-team-card collected'+(isBossSp?' boss':(' evo-'+evo))+'" aria-label="'+esc(displayName)+', '+(isBossSp?'Boss ':'')+'Battle Team teammate, Level '+e.count+'">'
        +davyBattleSpriteHtml(ch,'davy-team-sprite',displayName)
        +'<div class="davy-team-name">'+esc(displayName)+(isBossSp?'<span class="davy-team-boss-tag">BOSS</span>':'<span class="davy-team-evo-tag evo-'+evo+'">Lv.'+evo+(evo>=DAVY_BATTLE_EVO_MAX?' MAX':'')+'</span>')+'</div>'
        +'<div class="davy-team-meta">Level '+e.count+' \u00b7 won x'+e.count
        +(first?'<br>First won '+esc(first):'')+'<br>'+esc(sp.bio)+'</div>'+evoChainHtml+'</article>';
    }
    var cell=battleTeamSpeciesCell(i);
    var locked=davyBattleCellObj(cell,'Unknown teammate',isBossSp?null:1);
    return '<article class="davy-team-card locked'+(isBossSp?' boss':'')+'" aria-label="Unknown '+(isBossSp?'Boss ':'')+'Battle Team teammate, not recruited yet">'
      +'<span class="davy-team-q" aria-hidden="true">?</span>'
      +davyBattleSpriteHtml(locked,'davy-team-sprite','Unknown teammate')
      +'<div class="davy-team-name">???'+(isBossSp?'<span class="davy-team-boss-tag">BOSS</span>':'')+'</div>'
      +'<div class="davy-team-meta">Not recruited yet<br>'+(isBossSp?'Defeat this Final Boss to recruit it.':'Win a battle against this creature to recruit it.')+'</div></article>';
  }).join('');
  return '<div class="davy-team">'
    +'<p><strong>Battle Team '+collected+'/'+total+'</strong> \u00b7 '
    +(collected?'Davy recruits every distinct creature he defeats in a winning battle. Win one again to level up and evolve it through Levels 1\u20134!'
      :'No teammates yet. Win a Davy Battle and every distinct creature Davy defeats joins the Battle Team.')
    +'</p><div class="davy-team-progress" role="progressbar" aria-label="Battle Team collected" aria-valuemin="0" aria-valuemax="'+total+'" aria-valuenow="'+collected+'"><i style="width:'+pct+'%"></i></div>'
    +'<div class="davy-team-grid">'+cards+'</div></div>';
}

function davyBattleSpriteHtml(ch,cls,title){
  if(!ch)return '';
  var isExotic=ch.sheet==='exotic'||(typeof ch.cell==='number'&&ch.cell>=100);
  var col=isExotic?(typeof ch.col==='number'?ch.col:(ch.cell-100)%4):(ch.col||0);
  var row=isExotic?(typeof ch.row==='number'?ch.row:Math.floor((ch.cell-100)/4)):(ch.row||0);
  var div=isExotic?3:9;
  var x=(col*100/div).toFixed(4)+'%',y=(row*100/div).toFixed(4)+'%';
  var sheetCls=isExotic?' exotic':(ch.sheet==='lv1'?' lv1':(ch.sheet==='lv3'?' lv3':(ch.sheet==='lv4'?' lv4':'')));
  return '<span class="davy-battle-sprite'+sheetCls+' '+(cls||'davy-battle-foe-sprite')+'" style="background-position:'+x+' '+y+'"'
    +(title?' title="'+esc(title)+'"':'')+' aria-hidden="true"></span>';
}
function davyBattleSpectatorsHtml(specs){
  if(!specs||!specs.length)return '';
  var left=specs.slice(0,3),right=specs.slice(3,6);
  return '<div class="davy-battle-spectators" aria-hidden="true">'
    +'<div class="davy-battle-spec-group">'+left.map(function(s){return davyBattleSpriteHtml(s,'davy-battle-spec',s.name)}).join('')+'</div>'
    +'<div class="davy-battle-spec-group">'+right.map(function(s){return davyBattleSpriteHtml(s,'davy-battle-spec',s.name)}).join('')+'</div>'
    +'</div>';
}
function davyBattleSeaSvg(confettiOn){
  return '<svg viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
    /* Sunbeams streaming from ocean surface */
    +'<g opacity=".22">'
    +'<polygon points="30,0 85,0 135,165 65,165" fill="#e0f2fe"/>'
    +'<polygon points="150,0 215,0 250,165 170,165" fill="#e0f2fe"/>'
    +'<polygon points="280,0 345,0 375,165 305,165" fill="#e0f2fe"/>'
    +'</g>'
    /* Water surface ripples at top */
    +'<path d="M0 14 Q25 6 50 14 T100 14 T150 14 T200 14 T250 14 T300 14 T350 14 T400 14 L400 0 L0 0 Z" fill="#7db4ff" opacity=".55"/>'
    /* Distant underwater reef hills */
    +'<path d="M0 150 Q65 112 135 142 T275 136 T400 148 L400 165 L0 165 Z" fill="#0c4a6e" opacity=".55"/>'
    /* Swaying kelp & coral */
    +'<path d="M22 158 Q12 128 24 102 Q34 82 22 64" fill="none" stroke="#30d158" stroke-width="7" stroke-linecap="round"/>'
    +'<path d="M40 160 Q50 134 38 110 Q28 92 40 76" fill="none" stroke="#7ee2a0" stroke-width="6" stroke-linecap="round"/>'
    +'<path d="M362 158 Q372 128 360 100 Q350 82 362 66" fill="none" stroke="#30d158" stroke-width="7" stroke-linecap="round"/>'
    +'<path d="M380 160 Q370 134 382 112" fill="none" stroke="#7ee2a0" stroke-width="6" stroke-linecap="round"/>'
    /* Coral clusters */
    +'<path d="M74 156 L74 128 M74 142 L64 132 M74 138 L84 128" stroke="#ff8a80" stroke-width="7" stroke-linecap="round"/>'
    +'<path d="M322 156 L322 126 M322 140 L311 130 M322 136 L333 128" stroke="#ff453a" stroke-width="7" stroke-linecap="round"/>'
    +'<circle cx="195" cy="154" r="10" fill="#ff8a80" opacity=".85"/><circle cx="208" cy="156" r="7" fill="#d6e9ff" opacity=".85"/>'
    /* Sandy seabed wave */
    +'<path d="M0 152 Q100 142 200 152 T400 150 L400 220 L0 220 Z" fill="#d4a359"/>'
    +'<path d="M0 160 Q110 152 210 162 T400 158 L400 220 L0 220 Z" fill="#c28e42" opacity=".7"/>'
    /* Sea bubbles */
    +'<g fill="rgba(224,242,254,.45)" stroke="rgba(255,255,255,.7)" stroke-width="1.5">'
    +'<circle cx="52" cy="48" r="5"/><circle cx="64" cy="32" r="3"/><circle cx="132" cy="54" r="4"/>'
    +'<circle cx="268" cy="44" r="5"/><circle cx="280" cy="28" r="3"/><circle cx="342" cy="52" r="4"/>'
    +'</g>'
    /* Celebratory sea confetti & extra bubbles on win */
    +(confettiOn?'<g opacity=".92"><rect x="44" y="18" width="9" height="9" fill="#ff453a" transform="rotate(20 48 22)"/><rect x="122" y="26" width="8" height="8" fill="#2f8cff" transform="rotate(-15 126 30)"/><rect x="210" y="14" width="9" height="9" fill="#30d158" transform="rotate(35 214 18)"/><rect x="292" y="24" width="8" height="8" fill="#ff8a80" transform="rotate(15 296 28)"/><rect x="352" y="18" width="9" height="9" fill="#7db4ff" transform="rotate(-25 356 22)"/><circle cx="172" cy="38" r="5" fill="#e0f2fe"/><circle cx="246" cy="42" r="4" fill="#e0f2fe"/></g>':'')
    +'</svg>';
}
