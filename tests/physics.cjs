const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const root=require('path').resolve(__dirname,'..'),context={console,Math,localStorage:{getItem:()=>null,setItem(){}},window:{soundEngine:{playJump(){},playBounce(){}}}};context.window.gameSettings={reduceMotion:true};vm.createContext(context);
for(const file of ['config','player','level','campaign'])vm.runInContext(fs.readFileSync(root+'/js/'+file+'.js','utf8'),context);
const Level=context.window.Level,Player=context.window.Player;let assertions=0;
function check(v,message){assert.ok(v,message);assertions++;}
function make(stage){const l=new Level();l.init(stage);l.triggerHazardRespawn=p=>p.isRespawning=true;context.window.gameInstance={particles:{spawnBurst(){}}};return l;}
for(let stage=0;stage<6;stage++){
 const l=make(stage);const reached=new Set([0]);const stars=new Set();let changed=true;
 while(changed){changed=false;
  for(const source of [...reached]){
   const p=l.platforms[source];
   for(let x=p.x+2;x<=p.x+p.w-8;x+=Math.min(30,Math.max(10,p.w/4))){
    for(const direction of [-1,0,1])for(const speed of [0,260,370])for(const jumping of [true,false]){
     const player=new Player(x,p.y-48);player.isGrounded=true;player.keys={jump:jumping,jumpPressed:jumping,right:direction>0,left:direction<0,run:speed===370};player.vx=direction*speed;
     if(p.isMushroom){player.vy=-760;player.keys.jumpPressed=false;player.isGrounded=false;player.bounceGrace=.6;}
     let airborne=false;
     for(let frame=0;frame<230;frame++){
      player.update(1/120,l);
      for(const s of l.collectiblesData)if(Math.hypot(player.x+19-s.x,player.y+24-s.y)<42)stars.add(s.id);
      if(!player.isGrounded)airborne=true;
      if(player.isRespawning)break;
      if(player.isGrounded&&airborne){const index=l.platforms.indexOf(player.support);if(!reached.has(index)){reached.add(index);changed=true;}break;}
     }
    }
   }
  }
 }
 for(const s of l.collectiblesData)check(stars.has(s.id),'Chapter '+stage+' unreachable '+s.id);
 check([...reached].some(i=>{const p=l.platforms[i];return p.x<=2310&&p.x+p.w>=2310&&p.y===820;}),'Chapter '+stage+' unreachable exit');
 console.log('Chapter '+(stage+1)+': all 5 fragments, optional memory and exit reachable without powers; platforms '+reached.size+'/'+l.platforms.length);
}
const l=make(0);
let player=new Player(100,772);player.isGrounded=true;player.keys={jump:true,jumpPressed:true};let high=player.y;
for(let i=0;i<100;i++){player.update(1/120,l);high=Math.min(high,player.y);}check(772-high>110,'full jump height');
player=new Player(100,772);player.isGrounded=true;player.keys={jump:false,jumpPressed:true};let low=player.y;
for(let i=0;i<100;i++){player.update(1/120,l);low=Math.min(low,player.y);}check(772-low<35,'short jump cut');
player=new Player(100,700);player.keys.jumpPressed=true;player.update(.008,l);for(let i=0;i<25;i++)player.update(.008,l);check(player.buffer===0,'expired buffer must clear');
player=new Player(250,772);player.isGrounded=false;player.coyote=.1;player.keys={jump:true,jumpPressed:true};player.update(.008,l);check(player.vy< -500,'coyote jump');
player=new Player(100,820);player.vy=850;player.update(.033,l);check(player.y>820,'no teleport snapping from below');
player=new Player(420,690);player.vy=850;player.update(.033,l);check(player.y===692,'swept landing prevents tunneling');
const mushroom=make(1);player=new Player(310,735);player.vy=300;player.update(.03,mushroom);check(player.vy===-760,'automatic mushroom bounce');
const water=make(3);player=new Player(500,820);player.update(.008,water);check(player.isRespawning,'water causes respawn');
player=new Player(100,772);player.setStars(20);check(player.useStarPower(),'power available');check(!player.useStarPower(),'cooldown blocks repeat');for(let i=0;i<730;i++)player.update(1/120,l);check(player.powerReady,'power recharges');
const corrupt=vm.runInContext("readProgress()",context);check(corrupt.unlocked===0,'missing save fallback');
console.log(assertions+' assertions passed');

const moving=make(4),platform=moving.platforms.find(p=>p.moving);
player=new Player(platform.x+40,platform.y-48);player.isGrounded=true;player.support=platform;
const startX=player.x,platformX=platform.x;
moving.update(.01);player.update(.01,moving);
check(Math.abs((player.x-startX)-(platform.x-platformX))<.001,'moving platform carries player');
player=new Player(500,1200);player.setStars(20);player.useStarPower();player.update(.008,l);check(player.isRespawning,'power never causes endless falling');
context.localStorage.getItem=()=>'{bad json';check(vm.runInContext('readProgress()',context).unlocked===0,'corrupt save fallback');
context.localStorage.getItem=()=>JSON.stringify({version:1,unlocked:99});check(vm.runInContext('readProgress()',context).unlocked===0,'invalid chapter save fallback');
console.log(assertions+' total physics assertions passed');

vm.runInContext(fs.readFileSync(root+'/js/collectibles.js','utf8'),context);
const drops=new context.window.CollectiblesManager();
const guidePlayer=new Player(10,100), portal={x:2310,y:820};
const sparks={spawnStarBurst(){}}, chime={playCollect(){}};
const pickup=(id,distance,isSecret=false)=>({id,x:guidePlayer.x+19+distance,y:guidePlayer.y+24,isSecret});
drops.init([pickup('s0',74),pickup('secret',55,true),pickup('s1',170)]);
check(drops.guideTarget(guidePlayer,portal).id==='s0','guide ignores closer hidden memory');
guidePlayer.setStars(19);
guidePlayer.useStarPower();
drops.update(1/120,guidePlayer,sparks,chime);
check(!drops.stars[0].isFlyingToPlayer,'level two does not attract a distant fragment');
guidePlayer.setStars(20);
drops.update(1/120,guidePlayer,sparks,chime);
check(drops.stars[0].isFlyingToPlayer && !drops.stars[1].isFlyingToPlayer,'level three only attracts nearby gold');
check(drops.guideTarget(guidePlayer,portal).id==='s1','guide advances before the pickup animation ends');
for(let i=0;i<70;i++) drops.update(1/120,guidePlayer,sparks,chime);
check(drops.mainCollected===1 && !drops.secretsCollected,'one pickup counted once');
guidePlayer.powerActive=false;
check(guidePlayer.attractionRadius===42,'range resets after the effect expires');
drops.stars[2].collected=true;
drops.mainCollected=5;
check(drops.guideTarget(guidePlayer,portal)===portal,'full constellation points to the portal');
const launch=new Player(120,772);
Object.assign(launch,{support:{moving:true,dx:20},buffer:.09,coyote:.1,isGrounded:true});
launch.setStars(20);
launch.useStarPower();
launch.update(1/120,l);
check(launch.x===120 && launch.vy < -600,'a stale platform or buffered jump cannot replace the impulse');
console.log(assertions+' assertions including pendant guidance passed');

const journal=vm.runInContext('freshProgress()',context);
const pages=()=>context.memoryPages(journal);
check(pages().filter(p=>p.open).length===1,'future hints stay hidden');
journal.unlocked=5;
for(const id of [5,1,3,0,4,2])journal.records[id]={stars:['secret']};
check(pages().filter(p=>p.got).map(p=>p.line[0]).join('')==='AURORA','six memories in story order');
console.log(assertions+' total assertions including memory pages');


{
 const p=new Player(100,52);
 const platform={x:0,y:100,w:600,h:30,moving:true,dx:2};
 const lvl={platforms:[platform],waterZones:[]};
 p.isGrounded=true;p.support=platform;
 p.update(1/60,lvl);
 assert.equal(p.stride,0);
 p.keys.right=true;
 p.update(1/60,lvl);
 assert.ok(p.stride>0);
 p.y=50;p.vy=400;p.isGrounded=false;
 p.update(1/60,lvl);
 assert.equal(p.landing,.16);
 for(let i=0;i<12;i++)p.update(1/60,lvl);
 assert.equal(p.landing,0);
 console.log('PASS moving platform, footsteps and landing recovery');
}
