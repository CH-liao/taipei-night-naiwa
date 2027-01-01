import {researchStep} from '../public/research-guide.js'
import {targetX,rangeZ} from '../public/flight-range.js'
import {wakeProjection} from '../public/abyss-exhibits.js'
import {games} from '../public/venue-games.js'
import {stopAt} from '../public/exploration.js'
import {WEAPON} from '../public/arsenal.js'
import {trialTarget,abyssLocation,bayX,labs,floors,deckStations,interact} from '../public/abyss.js'
import {validProfile} from '../profile-validation.js'
import {isMelee,isThrowable,reserveLimit} from '../public/arsenal.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {navigate,setDestination} from '../public/navigation.js'
import {facilityTarget} from '../public/summon-ui.js'
import {consoles} from '../public/eclipse.js'
import {moveBody} from '../public/rules.js'
import {ground} from '../public/map.js'

function setup(){
  const w=new World(),p=w.add('qa','測試員')
  const step=(count,input={})=>{
    for(let i=0;i<count;i++){w.input(p.id,input);w.step(1/30)}
  }
  const at=(x,y,z)=>Object.assign(p,{x,y,z,airborne:false,swimming:false,vy:0})
  const act=(op='use',val)=>w.act(p.id,op,val)
  return {w,p,step,at,act}
}
test('M navigation chooses the real transfer pier and reaches both facilities',()=>{
  const room={tick:1},me={x:16,y:0,z:-8.1},state={craft:new Map()}
  for(const [target,pier] of [[facilityTarget('kraken'),'望海渡口'],[{x:-1750,z:530},'海軍北泊位'],[facilityTarget('voidwalker'),'']]){
    setDestination(room,target)
    navigate(room,me,state)
    const last=room.nav.path.at(-1)
    assert.ok(Math.hypot(last.x-target.x,last.z-target.z)<1)
    assert.equal(room.nav.transfer,pier?pier+'轉船或游泳':'')
  }
})
test('Eclipse consoles and return points have full body clearance',()=>{
  for(const [key,x,y,z,,,to] of consoles)for(const [u,h,v] of [[x,y,z],...to?[to]:[]]){
    assert.equal(ground(u,v,h),h,key)
    assert.ok(moveBody({x:u,y:h,z:v},0,0,.48,1.75),key)
  }
})
for(const [key,exit] of [['card','vertical'],['override','relay'],['breach','tunnel']]){
  test('Voidwalker '+key+' authorization, physical boarding and '+exit+' launch',()=>{
    const {w,p,step,at,act}=setup()
    function activate(op){
      const [,x,y,z]=consoles.find(c=>c[0]===op)
      at(x,y,z);step(21);act()
    }
    activate(key)
    const v=w.craft.find(v=>v.kind==='voidwalker')
    w.board(p,v,0,true)
    assert.ok(!p.vehicle)
    step(30);assert.ok(!p.pass)
    if(key==='override'){
      activate('testA')
      assert.equal(p.x,1572)
      step(21);act();assert.ok(!p.pass)
      step(21,{yaw:Math.atan2(12,4)});act()
    }else activate(key==='card'?'badge':'breaker')
    if(key!=='card'){
      assert.ok(!p.pass&&!p.nextLab)
      assert.match(w.events.at(-1).text,/2F/)
      activate('card');activate('badge')
    }
    assert.ok(p.pass&&p.readSchedule)
    step(21)
    at(1572,-65,-1418);act()
    assert.equal(p.x,1572)
    assert.ok(w.lab.vaultEnd>w.time)
    for(const [x,z] of [[1592.7,-1418],[1592.7,-1440.5],[1600,-1440.5]]){
      for(let i=0;i<190&&Math.hypot(x-p.x,z-p.z)>.18;i++){
        const yaw=Math.atan2(x-p.x,z-p.z)
        step(1,{x:Math.sin(yaw),z:Math.cos(yaw),yaw})
      }
      assert.ok(Math.hypot(x-p.x,z-p.z)<.2,JSON.stringify([x,z,p.x,p.z]))
    }
    assert.ok(p.x>1598&&p.y===-65,JSON.stringify([p.x,p.y,p.z]))
    at(1614,-65,-1444);step(22);act()
    at(1628,-65,-1438.6);step(2);act('enter')
    assert.ok(!p.transfer&&!p.vehicle)
    step(240);act('enter');step(110)
    assert.equal(p.vehicle,v.id)
    if(exit==='relay'){
    act();step(15,{z:1})
    assert.ok(v.y> -65&&v.y< -62&&v.launchAt>w.time&&v.z===-1444)
    step(22);assert.equal(v.warpSeq,1)
  }
    if(exit==='vertical')step(120,{jump:true})
    if(exit==='tunnel')step(175,{z:1})
    assert.ok(v.y>0,JSON.stringify([v.x,v.y,v.z]))
    assert.equal(v.hp,1500)
    assert.equal(p.vehicle,v.id)
  })
}
test('B3 release is timed, opens the bay and allows a submerged launch',()=>{
  const {w,p,step,at,act}=setup()
  at(-1530,-43,94);step(1);act()
  const countUnlocked=()=>{
    const none={add(){}}
    let released=0
    wakeProjection(w.craft.find(v=>v.id==='cabyss'),w.time,p,{
      walls:none,halos:none,mist:none,rims:{add(...a){if(a.at(-1)===0x63fff2)released++}}
    })
    return released
  }
  assert.equal(countUnlocked(),0)
  step(201);assert.ok(!p.vehicle)
  assert.equal(countUnlocked(),8)
  step(14)
  assert.equal(countUnlocked(),8)
  assert.ok(!p.vehicle)
  assert.equal(p.x,-1530)
  // Walk the actual corridors, including the doorway and the berth side aisle.
  for(const [x,z] of [[-1530,100],[-1457,100],[-1457,117],[-1461,117],[-1461,125]]){
    for(let i=0;i<620&&Math.hypot(x-p.x,z-p.z)>.28;i++){
      const yaw=Math.atan2(x-p.x,z-p.z)
      step(1,{x:Math.sin(yaw),z:Math.cos(yaw),yaw})
    }
    assert.ok(Math.hypot(x-p.x,z-p.z)<.3)
    assert.equal(p.y,-43)
  }
  act('enter');assert.ok(p.transfer)
  step(120);assert.equal(p.vehicle,'cabyss')
  step(90,{z:1})
  const v=w.craft.find(v=>v.id===p.vehicle)
  assert.ok(v.z>155&&v.y< -35)
  assert.equal(v.hp,2400)
  assert.ok(Math.abs(v.speed*3.6-170)<.01)
  step(60,{z:1})
  assert.ok(v.z>275&&v.y> -35&&v.y< -15)
  assert.equal(v.hp,2400)
})
for(const [kind,home,hp,damage] of [['kraken',[-1530,-43,94],2400,[25,60,75,40]],['voidwalker',[1560,0,-1407],1500,[30,70,85,60]]]){
 test(kind+' denies remote call, damage channels, occupied rebuild and 90 second timer',()=>{
  const {w,p,step,at,act}=setup()
  act('callCraft',kind)
  assert.equal(w.craft.filter(v=>v.kind===kind).length,0)
  at(...home);step(1)
  const v=w.craft.find(v=>v.kind===kind)
  const {x,y,z}=v
  for(const [i,name] of ['bullet','gatling','blast','collision'].entries()){
    const before=v.hp
    w.dent(v,100,null,null,name)
    assert.equal(before-v.hp,damage[i])
  }
  for(let i=0;i<91;i++)w.craftStep(v,[v],1)
  assert.equal(v.hp,hp-damage.reduce((a,b)=>a+b))
  w.dent(v,20000,null,null,'blast')
  assert.equal(v.respawn,90)
  w.craftStep(v,[v],89)
  assert.equal(v.hp,0)
  at(x,y,z)
  w.craftStep(v,[v],1)
  assert.equal(v.hp,0)
  at(...home)
  w.craftStep(v,[v],1/30)
  assert.equal(v.hp,hp)
  assert.deepEqual([v.x,v.y,v.z],[x,y,z])
  act('callCraft',kind)
  assert.equal(w.craft.filter(v=>v.kind===kind).length,1)
 })
}

import {districtLabels} from '../public/world-sectors.js'
import {createSigns} from '../public/sign-sheet.js'
import {terrainHit} from '../public/rules.js'
import {indexFrame,delta,unpack} from '../public/sync.js'
test('production sign sheet includes every registered sign within 4096 pixels',t=>{
 const doc=globalThis.document
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
 t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
 const {texture,signs}=createSigns(districtLabels)
 assert.ok(texture.image.width<=4096&&texture.image.height<=4096)
 for(const text of districtLabels)assert.ok(signs.has(text),text)
 texture.dispose()
})
test('submerged shots cross open water and terminate at the same bed used for dive control',()=>{
 const origin={x:-1450,y:-43,z:180}
 assert.equal(terrainHit(origin,{x:0,y:0,z:1},40),Infinity)
 const range=terrainHit(origin,{x:0,y:-1,z:0},28)
 assert.ok(range>12&&range<15)
})
test('a packed trail sends additions and expiry and still recovers from a full snapshot',()=>{
 const client={},points=Array.from({length:52},(_,i)=>({end:6+i/10,a:{x:i,y:0,z:0},b:{x:i+1,y:0,z:0}}))
 let before
 for(const ribbon of [points.slice(0,50),points.slice(2,51),points.slice(4,52),[],points]){
   const frame={craft:[{id:'c1',ribbon}],events:[]}
   const packet=delta(frame,before,1,true,undefined,true)
   if(before&&ribbon.length===49)assert.ok(JSON.stringify(packet).length<220)
   unpack(JSON.parse(JSON.stringify(packet)),client)
   assert.deepEqual(client.craft.get('c1').ribbon,ribbon)
   before=indexFrame(frame)
 }
})
test('Kraken driver alone takes 22% from explosions, not fire, collapse or gunfire',()=>{
 const {w,p,step,at}=setup()
 at(-1530,-43,94);step(1)
 const v=w.craft.find(c=>c.kind==='kraken'),q=w.add('qa2','副駕')
 w.vehicles=[];w.craft=[v];w.actors=[p,q]
 Object.assign(v,{x:385,y:40,z:-940,yaw:0})
 w.abyssUnlock=w.time
 for(const [seat,a] of [p,q].entries()){
   a.clearance=v.generation
   w.board(a,v,seat,true)
   assert.equal(a.vehicle,v.id)
   Object.assign(a,{protect:0,armor:0,helmet:0})
 }
 const check=(run,driver,gunner=66)=>{
   p.hp=q.hp=100
   run()
   assert.deepEqual([100-p.hp,100-q.hp],[driver,gunner])
 }
 const blast=(extra={})=>w.projectileStep({x:v.x,y:v.y+2,z:v.z,weapon:WEAPON.GRENADE,
   rest:true,fuse:0,_:{gun:{radius:20,damage:100,collapse:100}},...extra},1/30)
 const both=contact=>[p,q].forEach(a=>w.hurt(a,100,null,0,contact))
 check(()=>blast(),22)
 assert.equal(v.hp,2400-75)
 check(()=>blast({field:'void'}),66)
 check(()=>blast({weapon:WEAPON.MOLOTOV}),66)
 check(()=>w.projectileStep({id:'b1',kind:'bolt',x:v.x,y:v.y+2,z:v.z-8,
   _:{dir:{x:0,y:0,z:1},life:2,missile:{speed:360,radius:100,crew:100,hull:1}}},1/30),21,62)
 for(const contact of [{cause:'crash'},{cause:'mounted'},{weapon:WEAPON.RIFLE}])
   check(()=>both(contact),66)
 v.seats.reverse();p.seat=1;q.seat=0
 check(()=>blast(),66,22)
 v.kind='voidwalker'
 check(()=>both({blast:WEAPON.ROCKET}),65,65)
})
test('an occupied berth permits a second on-site gunner and prevents duplication',()=>{
 const {w,p,step,at,act}=setup()
 at(-1530,-43,94);step(1);act();step(216)
 at(-1461,-43,125);step(2);act('enter');step(110)
 assert.equal(p.vehicle,'cabyss')
 const gunner=w.add('qa2','副駕')
 Object.assign(gunner,{x:-1531,y:-43,z:94})
 w.act(gunner.id,'use');step(1)
 assert.ok(!gunner.vehicle)
 Object.assign(gunner,{x:-1451,y:-43,z:129})
 w.act(gunner.id,'enter');step(112)
 assert.equal(gunner.seat,1)
 assert.equal(gunner.vehicle,p.vehicle)
 assert.equal(gunner.krakenGun,1)
 w.act(gunner.id,'equipment','next')
 step(2)
 assert.equal(gunner.krakenGun,3)
 assert.equal(p.krakenGun,0)
})

test('B3 armory respects magazine limits, thrown stacks, profile format and 40 s cooldown',()=>{
  const {w,p,at,step,act}=setup()
  const valid=()=>validProfile({starterClaimed:true,arsenalVersion:1,rev:1,money:0,
    armor:p.armor,helmet:p.helmet,inventory:p.inventory,weapon:p.weapon,slots:p.slots,garage:[]})
  at(-1570,-43,78)
  step(1)
  assert.ok(valid())
  act()
  assert.ok(valid())
  assert.equal(p._.supplyAt,w.time+40)
  for(const slot of p.inventory)if(slot)slot.reserve=0
  act()
  assert.ok(p.inventory.every(slot=>!slot||slot.reserve===0))
  w.time=p._.supplyAt
  act()
  for(const [k,slot] of p.inventory.entries())if(slot){
    const top=isMelee(k)?0:reserveLimit(k)-(isThrowable(k)?slot.ammo:0)
    assert.equal(slot.reserve,top,String(k))
  }
  assert.ok(valid())
})

test('platform equipment has solid cabinets without closing the approach or the lift well',()=>{
  assert.equal(deckStations.length,2)
  for(const {x,y,z} of deckStations){
    assert.ok(!moveBody({x,y,z},0,0,.48,1.75))
    const approach={x:-1528,y,z}
    assert.ok(moveBody(approach,0,0,.48,1.75))
    assert.equal(interact(approach)[0],z===32?'gear':'lift')
  }
})

test('passengers clear the platform, observation windows and every floor slab throughout transit',()=>{
  const {p,at,step,act}=setup()
  for(const [x,y,z] of [[-1530,.4,45],[-1530,-19,105],[-1530,-31,105],[-1530,-43,105],
    [-1530,.4,32],[-1610,-43,78],[-1536,-19,105],[-1450,-19,78],[-1610,-19,78]]){
    at(x,y,z);step(22);act()
    if(p.transit?.type==='podReady'){step(21);act();assert.equal(p.transit.type,'escape')}
    const kind=p.transit?.type
    assert.ok(kind)
    const swim=kind==='dive'||kind==='tube'
    for(let i=0;p.transit&&i<(swim?600:300);i++){
      if(p.transit.type==='afloat')act()
      step(1,swim?{z:1}:{})

      assert.ok(moveBody({x:p.x,y:p.y,z:p.z},0,0,.48,1.75,undefined,true),kind+' '+i)
    }
    assert.ok(!p.transit)
  }
})

test('furnishings block a walking capsule without closing the elevator aisle',()=>{
  for(const [x,y,z] of [
    [974.12,0,-1602],[1256,118,1654],[606,6,-1605],[305,14,-1613],[-992,0,1123],[606,0,-1605],[1071,0,-1569],[1593,0,133],[553,7,-45],
    [1842,0,395],[-601,3,1177],[1195,118,1680],[676.3,0,-1648],[-1721,6,486],[442.3,0,-685],
    [-1533,-19,71],[-1521,-19,110],[-1578,-43,73],[-1577,-31,82],[-1602,-19,73],[-1563,-31,82],[-1525,-19,84]
  ])assert.ok(!moveBody({x,y,z},0,0,.48,1.75,undefined,true),[x,y,z].join(','))
  for(let z=66;z<86;z+=.2)assert.ok(moveBody({x:-1530,y:-19,z},0,0,.48,1.75,undefined,true))
})
test('both mall flights reach the mezzanine from the atrium on foot',()=>{
  const {p,at,step}=setup()
  for(const z of [-1604,-1596]){
    at(291,0,z)
    for(let j=0;j<220&&p.x<312;j++)step(1,{x:1,yaw:Math.PI/2})
    assert.ok(p.x>309&&Math.abs(p.y-7)<.06,[p.x,p.y,z].join(','))
    for(let j=0;j<240&&p.x>291;j++)step(1,{x:-1,yaw:-Math.PI/2})
    assert.ok(p.x<292&&Math.abs(p.y)<.06,[p.x,p.y,z].join(','))
  }
})
test('B3 aimed torpedo exercise scores a lead and never commandeers the submarine',()=>{
  const {w,p,at,step,act}=setup()
  at(-1610,-43,95);step(2,{yaw:Math.PI-.39});act()
  assert.ok(p.trial)
  step(40);assert.ok(!p.trialHits)
  step(1,{yaw:Math.PI-Math.atan((trialTarget(w.time+1.2333)+1610)/22)})
  act();step(40)
  assert.equal(p.trialHits,1)
  assert.ok(!p.vehicle&&Math.abs(p.x+1610)<1)
  assert.ok(w.craft.find(v=>v.id==='cdeep').seats.every(s=>!s))
})
test('open sea, pools, flooded interiors and both directions on the dive rope swim 30% faster',()=>{
  const {w,p,at,step,act}=setup()
  for(const [x,y,z] of [[-1530,-1.7,4],[150,-1.06,1770],[-1490,-31,77]]){
    for(const sprint of [false,true]){
      at(x,y,z)
      p.swimming=true
      if(y===-31)w.repairAt=w.time+14
      step(1)
      const before=p.x
      step(15,{x:1,sprint})
      assert.ok(p.swimming)
      assert.ok(Math.abs(p.x-before-(sprint?4.94:3.38)/2)<.001,[x,z,sprint,p.x-before])
    }
  }
  at(-1610,-1.7,53)
  step(1);p.swimming=true;act()
  assert.equal(p.transit?.type,'dive')
  step(12,{z:1})
  for(const z of [1,-1]){
    const {x:a,y:b,z:c}=p
    step(1,{z})
    assert.ok(Math.abs(Math.hypot(p.x-a,p.y-b,p.z-c)-12.48/30)<1e-6)
  }
})

test('a breach uses local swimming, two valves drain it early and exit clears the warning',()=>{
  const {w,p,at,step,act}=setup()
  at(-1490,-31,89);step(1)
  function shoot(y,fuse){
    const g={id:'rocket',kind:'rocket',weapon:WEAPON.ROCKET,by:p.id,x:-1490,y,z:88,
      fuse,_:{owner:p,dir:{x:0,y:0,z:-1}}}
    for(let j=0;j<30&&w.projectileStep(g,1/30);j++){}
  }
  shoot(-30.4,2)
  shoot(-29.4,.01)
  assert.ok(!w.repairAt)
  shoot(-29.4,2)
  assert.ok(w.repairAt>w.time)
  at(-1490,-31,77);w.time+=9
  step(20,{z:1})
  assert.ok(p.swimming&&p.z>78&&Math.abs(p.y+31)<.1)
  assert.equal(p.action,'swim')
  for(const x of [-1503,-1477]){at(x,-31,87);step(1);act();step(20)}
  assert.equal(w.valves,3)
  step(46);assert.ok(!p.flood&&!p.swimming)
  at(-1490,-31,89);shoot(-29.4,2);w.time+=9;step(1)
  assert.ok(p.swimming)
  Object.assign(p,{x:16,y:0,z:-8});step(1)
  assert.ok(!p.swimming&&!p.flood)
})

test('water park slide and dive follow the track into a swimmable pool',()=>{
  for(const [z,mode]of [[1683,'slide'],[1749,'diveBoard']]){
    const {p,at,act,step}=setup()
    at(150,0,z);step(1);act()
    assert.equal(p.transit.type,mode)
    step(76)
    assert.ok(p.y>5.8)
    step(84)
    assert.ok(p.swimming&&!p.transit&&p.hp===100)
  }
  const {p,at,act,step}=setup()
  at(234,0,1710);step(1);act();step(90)
  assert.ok(p.ring&&p.x>239)
  act();assert.ok(!p.ring)
})

test('the ninth echo needs a bearing, reveals the creature and expires',()=>{
  const {w,p,step,at,act}=setup()
  at(-1607.5,-19,70);step(2,{yaw:Math.PI});act()
  assert.ok(!p.echoFound)
  step(23,{yaw:Math.atan2(-2.5,-4.76)});act();step(1)
  assert.ok(p.echoFound&&p.echo>w.time)
  step(280);assert.ok(!p.echo)
})
for(const mine of [true,false])test((mine?'mine':'fan')+' return after timed lockout, no relocation through walls',()=>{
  const {w,p,step,at,act}=setup()
  const x=mine?1516:1560,z=mine?-1444:-1393
  const walk=(u,v)=>{
    for(let j=0;j<250&&Math.hypot(p.x-u,p.z-v)>.27;j++){
      const yaw=Math.atan2(u-p.x,v-p.z)
      step(1,{x:Math.sin(yaw),z:Math.cos(yaw),yaw})
    }
    step(4)
    assert.ok(Math.hypot(p.x-u,p.z-v)<.45,[u,v,p.x,p.y,p.z].join(','))
  }
  at(x,0,z);step(1);act()
  for(let i=0;i<81;i++){
    step(1)
    assert.ok(moveBody({...p},0,0,.48,1.75,undefined,true))
  }
  walk(mine?1516:1547,mine?-1435:z);act()
  walk(mine?1516:1532,mine?-1422:z)
  walk(1532,mine?-1422:-1411)
  w.time+=31;step(2)
  walk(mine?1516:1532,mine?-1422:z)
  walk(mine?1516:1536,mine?-1423:z);act()
  walk(x,z);act();step(81)
  assert.equal(p.y,0)
})

test('activity pads have usable headroom and timing games never debit the player',()=>{
  const {w,p,at,act}=setup()
  for(const [id,x,y,z] of games){
    at(x,y,z)
    assert.ok(moveBody({x,y,z},0,0,.48,1.75),id)
    assert.equal(ground(x,z,y),y,id)
    assert.equal(stopAt(p)?.activity,id)
  }
  at(1590,0,133)
  const cash=p.money
  w.time=0;act();assert.equal(p.chips,5)
  w.time=1.5;act();assert.equal(p.chips,5)
  assert.equal(p.money,cash)
  p.hp=37;at(547,0,-46);w.time=4;act()
  assert.equal(p.hp,100)
})
test('metro boarding, tunnel and arrival all use the actual carriage position',()=>{
  const {w,p,at,act,step}=setup()
  at(403,-14,-1650);w.time=29;step(1);act()
  assert.equal(p.transit.type,'metro')
  for(let i=0;i<940&&p.transit;i++){
    step(1)
    assert.ok(moveBody({...p},0,0,.48,1.75),p.x)
  }
  assert.ok(!p.transit&&p.x===659&&p.y===-14)
})

test('local lobby before the first network snapshot renders every field pass safely',async()=>{
  const {fieldView}=await import('../public/field-view.js')
  const {Scene,PerspectiveCamera}=await import('three')
  const camera=new PerspectiveCamera(),effects=fieldView(new Scene(),camera)
  for(const xyz of [[10,1,-4],[234,5,1770],[-1610,-18,70],[1572,-25,-1461]]){
    camera.position.set(...xyz)
    effects({},0)
    effects({players:new Map(),craft:new Map()},1)
  }
})

test('B4 blast door stays clear of people and has an independent inside release',()=>{
  const {w,p,step,at,act}=setup()
  const east={x:1,yaw:Math.PI/2},west={x:-1,yaw:-Math.PI/2}
  at(1592,-65,-1440.5);step(50,east)
  assert.ok(p.x<1595)
  at(1572,-65,-1418);step(23);act()
  assert.ok(!w.lab.vaultEnd)
  p.pass=true;step(23);act();step(30)
  at(1595.5,-65,-1440.5);w.time=w.lab.vaultEnd-.1;step(20)
  assert.ok(p.lab.vaultOpen)
  step(36,east);assert.ok(p.x>1599)
  step(72);assert.ok(!p.lab.vaultOpen)
  at(1600,-65,-1444);act();step(30)
  at(1598,-65,-1440.5);step(54,west)
  assert.ok(p.x<1593&&p.y===-65)
})

test('optics bench responds to user aim in five modes, does not spawn a vehicle or consume ammunition',()=>{
  const {w,p,step,act,at}=setup()
  at(1548,7,-1418);step(5)
  const ammo=JSON.stringify(p.inventory),craft=w.craft.length
  for(let m=0;m<5;m++){
    act()
    assert.equal(w.lab.demo,m)
    step(1,{fire:true,yaw:0});assert.equal(w.lab.hit,false)
    step(28)
    if(m===4){
      const entry=targetX(w.time+1)<1543?1548:1538
      step(1,{fire:true,yaw:Math.atan2(entry-p.x,rangeZ-p.z)})
      assert.equal(w.lab.gateX,entry)
      assert.equal(w.lab.score,4)
      step(28)
    }
    step(1,{fire:true,yaw:Math.atan2(targetX(w.time+(m===2?.25:0))-p.x,rangeZ-p.z)})
    assert.equal(w.lab.score,m+1)
    step(28)
  }
  assert.equal(JSON.stringify(p.inventory),ammo)
  assert.equal(w.craft.length,craft)
  step(33,{z:1})
  assert.ok(!w.rangePilot&&!p.lab.demoEnd)
})

test('the sealed B4 door stops rounds and an opened one clears the firing lane',()=>{
  const {w,p,step,at,act}=setup()
  const origin={x:1593,y:-63.4,z:-1440.5},direction={x:1,y:0,z:0}
  at(1572,-65,-1418);step(5)
  assert.ok(w.trace(p,origin,direction,6).end.x<1595.6)
  p.pass=true;act();step(30)
  assert.ok(w.trace(p,origin,direction,6).end.x>1598.9)
})
test('both laboratory shifts use physical clear work aisles on each deck',()=>{
  const {w,step,at}=setup()
  at(1560,0,-1407);step(3)
  const staff=w.npcs.filter(n=>n._.station)
  assert.equal(staff.length,14)
  assert.equal(new Set(staff.map(n=>n.y)).size,7)
  for(const n of staff){
    const a=n._.home
    assert.equal(n._.postSite.id,'lab')
    for(let x=a.x;x<=n._.station.end;x+=.2)
      assert.ok(moveBody({x,y:a.y,z:a.z},0,0,.46,1.72))
  }
})

test('indoor staff movement never treats absent broken poles as street level',()=>{
  const {w,p,step,at}=setup()
  for(const [x,y,z] of [[1560,-65,-1407],[1560,-16,-1407],[-1530,-19,97],[-1530,-31,97],[-1530,-43,97]]){
    at(x,y,z);step(13)
    const staff=w.npcs.filter(n=>n._.indoor&&n._.home?.y===y&&n.job==='researcher')
    assert.ok(staff.length>0)
    for(const n of staff){
      w.moveNpc(n,0,1.2,1/30,'walk')
      assert.equal(n.y,y)
    }
  }
})

test('escape pod waits for a launch, floats offshore and disembarks only onto a clear deck',()=>{
  const {w,p,at,step,act}=setup()
  at(-1450,-19,78);step(22);act();step(42)
  assert.equal(p.transit.type,'podReady')
  act();step(130);assert.equal(p.transit.type,'afloat')
  const h=p.y
  step(30);assert.ok(Math.abs(h-p.y)>.02)
  const free=w.free
  w.free=()=>false;act()
  assert.equal(p.transit.type,'afloat')
  w.free=free;step(24);act();step(30)
  assert.ok(!p.transit&&!p.swimming&&p.y===.4&&p.hp===100)
})

test('B2 release makes specimens flee and lunge, and leaves a clear escape beside the shutter',()=>{
  const {w,p,at,act,step}=setup()
  at(1548,-16,-1418);step(3);act();step(44)
  assert.equal(p.lab.shutter,true)
  const before=p.lab.specimens
  assert.equal(before.length,6)
  at(before[4],-16,before[5]);step(9)
  assert.ok(p._.nextBump>w.time)
  assert.notDeepEqual(p.lab.specimens,before)
  at(1550,-16,-1422.8);step(30,{x:1,yaw:Math.PI/2})
  assert.ok(p.x<1552)
  at(1550,-16,-1420.8);step(30,{x:1,yaw:Math.PI/2})
  assert.ok(p.x>1552)
  w.time=w.lab.bio+.1;step(2)
  assert.ok(!p.lab.specimens&&!p.lab.shutter)
})

test('B2 freight lift edge and mothership pad are separate even when coasting to a stop',()=>{
  const {p,at,step,act}=setup()
  for(const z of [-1409.82,-1409.66,-1408,-1407]){
    at(1558.82,-16,z);step(1)
    assert.equal(stopAt(p)?.y,-26)
    assert.equal(researchStep(p,0).key,'E')
  }
  act();assert.equal(p.y,-26)
  at(1554,-16,-1407);step(25);assert.ok(stopAt(p)?.hangar)
  act();assert.equal(p.x,1659);assert.equal(researchStep(p,0).key,'E')
  step(22);act();assert.equal(p.y,0)
  at(1480,-16,-1444);step(22);assert.equal(researchStep(p,0).key,'E')
})

test('divers can pause and swim backwards around shaft bends to either entrance',()=>{
  for(const [x,y,z] of [[-1530,.4,32],[-1610,-43,78]]){
    const {p,at,act,step}=setup()
    at(x,y,z);step(23);act();step(118,{z:1})
    const location=[p.x,p.y,p.z]
    step(240);assert.deepEqual([p.x,p.y,p.z],location)
    for(let i=0;i<125&&p.transit;i++)step(1,{z:-1})
    assert.ok(!p.transit)
    assert.deepEqual([p.x,p.y,p.z],[x,y,z])
  }
})
test('reversing to the sea entrance explains early E without extending or queuing it',()=>{
  const {w,p,step,act,at}=setup()
  at(-1610,-1,53);step(22)
  assert.equal(interact(p)[0],'dive')
  act();step(15,{z:1})
  for(let i=0;i<25&&p.transit;i++)step(1,{z:-1})
  assert.equal(interact(p)[0],'dive')
  for(let tick=0;tick<20;tick++){
    if([0,6,15,19].includes(tick)){
      const start=w.events.length
      act()
      assert.ok(w.events.slice(start).some(e=>e.id===p.id&&e.text?.includes('稍候再按 E')))
    }
    step(1)
    assert.ok(!p.transit)
  }
  act();assert.equal(p.transit?.type,'dive')
})
test('outbound lock lights flank the open channel at a steady cadence',async()=>{
  const {abyssArt}=await import('../public/abyss-art.js')
  const {decor}=await import('../public/world-regions.js')
  const a=decor.find(q=>q.kind==='explore'&&q.x===-1450&&q.z===126)
  const lights=[],noop=()=>{}
  abyssArt(a,{box:noop,detail:noop,panel:noop,light:(x,y,z,w,h,d,c)=>{
    if(z>137&&c===0x37e0d2)lights.push([x,y,z])
  }})
  for(const side of [-1,1]){
    const row=lights.filter(([x])=>side*(x+1450)>=10)
    assert.deepEqual(row.map(q=>q[2]),[144,156,168,180,192])
    assert.ok(row.every(([,y])=>y>-43&&y< -34))
  }
})
test('indoor rain cover leaves the rooftop landing open',async()=>{
  const {sheltered}=await import('../public/weather.js')
  assert.ok(sheltered({x:1548,y:8.48,z:-1418}))
  assert.ok(!sheltered({x:1548,y:23.48,z:-1418}))
})

test('actual exploration panels across all sectors are registered before the atlas is baked',async()=>{
 const {explorationArt}=await import('../public/exploration-art.js')
 const {decor}=await import('../public/world-regions.js')
 const T=await import('three')
 const noop=()=>{},used=new Set()
 const k={group:new T.Group(),shared:{cube:new T.BoxGeometry(),glow:new T.MeshBasicMaterial()},
  animate:tick=>tick(1),box:noop,detail:noop,light:noop,round:noop,arc:noop,beam:noop,incline:noop,brace:noop,
  tri:(a,b,c)=>assert.ok([...a,...b,...c].every(Number.isFinite)),
  panel:(x,y,z,w,h,text)=>used.add(text)}
 for(const a of decor)if(a.kind==='explore')explorationArt(a,k)
 assert.ok(used.has('母艦升降台'))
 const registered=new Set(districtLabels)
 assert.deepEqual([...used].filter(text=>!registered.has(text)),[])
})

test('B2 field stays inside the room and the airborne operator can change modes and descend',()=>{
 const {w,p,at,step,act}=setup()
 const q=w.add('guest','同行者')
 Object.assign(q,{x:1560,y:-16,z:-1407,airborne:false,vy:0})
 at(1572,-16,-1418)
 step(3);act();step(23)
 assert.equal(p.lab.gravity,1)
 act();step(70)
 assert.equal(p.lab.gravity,2)
 assert.ok(p.y> -11.5&&p.y+1.75<=-9.6)
 assert.equal(q.y,-16)
 assert.equal(q.airborne,false)
 act();step(30,{crouch:true})
 assert.equal(p.lab.gravity,3)
 const down=p.y
 assert.ok(down< -12)
 step(30,{jump:true})
 assert.ok(p.y>down+1)
 act();step(205)
 assert.equal(p.lab.gravity,4)
 assert.equal(p.hp,100)
 act();step(60)
 assert.equal(p.lab.gravity,0)
 assert.equal(p.y,-16)
 assert.equal(q.y,-16)
})
test('hand grenade previews follow the local B2 field, including a pulse change mid-throw',async()=>{
 const {launchThrow,stepThrow,throwPreview}=await import('../public/rules.js')
 const {w,p,at}=setup()
 at(1572,-16,-1418)
 const options={weapon:WEAPON.GRENADE,yaw:Math.PI/2,pitch:-.1,time:2.94}
 const initial=[]
 for(const gravity of [0,1,2,3,4]){
  w.time=options.time
  p.lab=w.lab={gravity}
  const {points}=throwPreview(p,w,options)
  const g=launchThrow(p,options)
  for(let i=1;i<=6;i++){
   stepThrow(g,w)
   assert.equal(g.y,points[i].y)
   w.time+=1/30
  }
  initial.push(g.y)
 }
 assert.ok(initial[2]>initial[3]&&initial[3]>initial[1]&&initial[1]>initial[0])
 assert.ok(initial[4]>initial[0]&&initial[4]<initial[2])
})

test('fixed B3 gates redirect both ways, preserve the fuse and block occupied exits',async()=>{
 const {launchThrow,stepThrow,throwPreview}=await import('../public/rules.js')
 const {rayThrough}=await import('../wormhole.js')
 const {trainingGates}=await import('../public/eclipse.js')
 const {w,p,at,step}=setup()
 for(const [i,a] of trainingGates.entries()){
  const b=trainingGates[1-i]
  at(a.x,-26,a.z+4);step(1)
  const opt={weapon:WEAPON.GRENADE,yaw:Math.PI,pitch:-.04}
  const preview=throwPreview(p,w,opt)
  const g=launchThrow(p,opt),fuse=g.fuse,speed=g.vz
  for(let n=1;n<=5;n++){
   stepThrow(g,w)
   assert.equal(preview.points[n].x,g.x)
   assert.equal(preview.points[n].z,g.z)
  }
  assert.equal(g.warpSeq,1)
  assert.equal(g.x,b.x)
  assert.ok(g.z>b.z+2&&g.z<b.z+3)
  assert.equal(g.vz,-speed)
  assert.ok(Math.abs(g.fuse-fuse+5/30)<1e-8)
  const start={x:a.x,y:-24.55,z:a.z+4},d={x:0,y:0,z:-1}
  const hit=rayThrough(w,start,d,{end:{...start,z:a.z-1}},12,10)
  assert.equal(hit.remaining,8)
  assert.equal(hit.direction.z,1)
  assert.equal(hit.origin.x,b.x)
  const wall={end:{...start,z:a.z+1}}
  assert.equal(rayThrough(w,start,d,wall,12,10),wall)
 }
 const q=w.add('guardTest','出口')
 Object.assign(q,{x:1548,y:-26,z:-1430})
 const blocked=launchThrow(p,{weapon:WEAPON.GRENADE,yaw:Math.PI,pitch:-.04})
 for(let i=0;i<5;i++)stepThrow(blocked,w)
 assert.ok(!blocked.warpSeq&&blocked.vz>0)
})
test('B3 sample carriage waits for clear berth, arrives once and can be returned',async()=>{
 const {samplePosition,demoClock}=await import('../public/eclipse.js')
 const {w,p,at,step,act}=setup()
 const other=w.add('r','對站')
 Object.assign(other,{x:1572,y:-26,z:-1461})
 at(1548,-26,-1429)
 step(20,{crouch:true});act()
 assert.ok(!w.lab.sampleEnd)
 other.x+=3
 step(21,{crouch:true});act()
 assert.equal(w.lab.sampleSide,1)
 assert.equal(samplePosition(w.lab,w.time).x,1548.9)
 step(65)
 assert.equal(samplePosition(w.lab,w.time).x,1571.1)
 assert.equal(p.x,1548)
 act();assert.equal(p.x,1572)
 step(25,{crouch:true});act()
 assert.equal(w.lab.sampleSide,0)
 at(1548,-26,-1418);step(25);act()
 const start=demoClock(w.lab,w.time)
 step(30)
 assert.ok(Math.abs(demoClock(w.lab,w.time)-start-.08)<1e-6)
 act();step(30)
 assert.ok(Math.abs(demoClock(w.lab,w.time)-start-1.08)<1e-6)
})

test('B3 guidance matches the active beam, retries locally and returns to a travel gate on timeout',async()=>{
 const {guideText}=await import('../public/research-guide.js')
 const {labHint}=await import('../public/eclipse.js')
 const {w,p,at,step,act}=setup()
 at(1572,-26,-1461)
 p.nextLab='testB';p.taskEnd=w.time+12
 step(1,{yaw:Math.PI});act()
 for(const hint of [guideText(p,w.time),labHint(p,w.time)]){
  assert.match(hint,/金色接收器.*回傳光束/)
  assert.doesNotMatch(hint,/B → A/)
 }
 assert.equal(p.x,1572)
 assert.ok(!p.pass)
 w.time=p.taskEnd+.01;step(2)
 assert.match(labHint(p,w.time),/B → A/)
 act()
 assert.equal(p.x,1548)
})

test('B3 quick C+E explicitly routes cargo without waiting a tick for crouch or release',()=>{
  const {p,w,at,act,step}=setup()
  at(1548,-26,-1429);step(20)
  act('use','sample')
  assert.equal(p.x,1548)
  assert.equal(w.lab.sampleSide,1)
  step(70,{crouch:true})
  act('use','travel')
  assert.equal(p.x,1572)
})
test('coarse countryside cells remain under the entire secret research campus and marine decks',async()=>{
  const {ridge}=await import('../public/weather.js')
  const {airBounds:b}=await import('../public/map.js')
  const dx=(b.maxX-b.minX+550)/76,dz=(b.maxZ-b.minZ+550)/88
  let count=0
  for(let i=-38;i<=38;i++)for(let j=-44;j<=44;j++){
    const x=i*dx,z=j*dz
    if(x>=1456-dx&&x<=1710+dx&&z>=-1485-dz&&z<=-1330+dz||
       x>=-1630-dx&&x<=-1430+dx&&z>=18-dz&&z<=137+dz){
       assert.ok(ridge(x,z)< -66);count++
    }
  }
  assert.ok(count>20)
})
test('dry cabin optics, local flood surface, sea lock, open water and high vault acoustics',async()=>{
  const {cabinFog}=await import('../public/fleet-craft-depths.js')
  const {acoustics}=await import('../public/sfx.js')
  const dock={repairAt:20},state={craft:new Map([['cabyss',dock]])}
  const fog=(x,y,z)=>cabinFog({x,y,z},state,10,.041)
  for(const [x,y,z]of [[-1610,-17.52,70],[-1530,-29.52,102],[-1530,-41.52,94]]){
    assert.ok(fog(x,y,z)<.01)
    assert.ok(acoustics({x,y,z},0,{x,y,z}).room)
  }
  assert.equal(fog(-1610,-17.52,61),.041)
  assert.equal(fog(-1490,-30.25,77),.041)
  assert.ok(fog(-1490,-29.4,77)<.01)
  dock.hatch=19
  assert.equal(fog(-1450,-41,125),.041)
  dock.hatch=0
  assert.ok(fog(-1450,-41,125)<.01)
  for(const x of [1614,1628])for(const y of [-65,55]){
    const p={x,y,z:-1444}
    assert.equal(acoustics(p,0,p).room,y<0)
  }
})
test('deck meshes follow the original shaft cutouts and provide upward normals and contact shading',async()=>{
  const {deckGeometry,deckPatches,deckShading}=await import('../public/research-decks.js')
  const {decor}=await import('../public/world-regions.js')
  const rooms=decor.filter(a=>a.kind==='explore'&&['lab','abyss','tube','vault','prototype','drain','mine','bay'].includes(a.id))
  assert.ok(rooms.length>=30)
  for(const a of rooms){
    const shade=deckShading(a),geom=deckGeometry(a,shade),{normal,uv1}=geom.attributes
    assert.ok(normal.count>0&&normal.count===uv1.count)
    for(let i=0;i<normal.count;i++)assert.ok(normal.getY(i)>.99)
    assert.equal(geom.index.count,deckPatches(a).length*6)
    if(a.id==='vault')assert.ok(shade.ao.image.data.some(n=>n<90))
    if(a.id==='abyss'&&a.x===-1530&&a.y> -43){
      const z=a.y>0?45:105
      assert.ok(!deckPatches(a).some(([u,v,w,d])=>Math.abs(u-a.x)<w*.5&&Math.abs(v-z)<d*.5))
    }
    geom.dispose()
  }
})

test('north port silhouettes, schools and search beams retire when outside, with no added open-sea draw',async()=>{
  const {fieldView}=await import('../public/field-view.js')
  const {Scene,PerspectiveCamera}=await import('three')
  const scene=new Scene(),camera=new PerspectiveCamera(),render=fieldView(scene,camera)
  camera.position.set(-1610,-17.5,70)
  render({},1)
  const [fish,beams,relief]=scene.children.slice(-3)
  assert.deepEqual([fish.count,beams.count,relief.count],[24,6,3])
  render({players:new Map([['a',{echo:7}]])},3)
  assert.equal(beams.count,1)
  for(const [level,y] of floors.entries())for(const [bay,name] of labs[level].entries()){
    const x=bayX(bay)
    camera.position.set(x,y+1.5,88)
    assert.equal(abyssLocation(camera.position),'B'+(level+1)+' '+name)
    render({},3)
    assert.equal(fish.count,bay?8:24)
    assert.ok(beams.count>=2)
    assert.equal(relief.count,3)
    assert.ok(Math.abs(fish.instanceMatrix.array[12]-x)<20)
  }
  camera.position.z=40
  render({},4)
  assert.equal(abyssLocation(camera.position),undefined)
  assert.equal(abyssLocation({x:-1530,y:50,z:35}),undefined)
  for(const m of [fish,beams,relief])assert.ok(!m.visible&&!m.count)
})

test('reading the duty roster sends the uniformed director around the desk to the badge',()=>{
  const {w,step,at,act}=setup()
  at(1572,7,-1418);step(4);act()
  const director=w.npcs.find(n=>n.uniform==='director')
  assert.ok(director)
  assert.ok(w.archiveUntil>w.time)
  step(320)
  assert.ok(Math.hypot(director.x-1588.45,director.z+1437)<.35,JSON.stringify([director.x,director.z]))
  assert.equal(director.action,'survey')
  assert.equal(w.snapshot().npcs.find(n=>n.id===director.id).uniform,'director')
})
test('sea watch maintains active duties, responds to leaks and does not open umbrellas indoors',()=>{
  const {w,step,at}=setup()
  at(-1530,-31,97);step(4)
  const staff=w.npcs.filter(n=>n._.postSite==='abyss'&&n.y===-31)
  assert.equal(staff.length,3)
  const working=new Set()
  for(let i=0;i<84;i++){
    step(3)
    for(const n of staff){
      if(n.action==='stock'||n.action==='survey')working.add(n.id)
      assert.ok(!n.umbrella)
    }
  }
  assert.equal(working.size,3)
  w.repairAt=w.time+22;step(10)
  assert.ok(staff.every(n=>['flee','scared'].includes(n.action)))
})

test('B4 checks the exit again after charging and sends an explicit reset before retry',()=>{
 const {w,p,step,at,act}=setup()
 at(1614,-65,-1444);p.pass=true;step(2);act();step(245)
 const v=w.craft.find(v=>v.id==='cclassified')
 w.board(p,v,0,true);step(3);act()
 assert.ok(v.launchAt>w.time)
 const until=v.launchAt
 step(21);act();assert.equal(v.launchAt,until)
 const blocker={...v,id:'block',y:58,seats:[],hp:1500}
 const check=w.craftBayClear.bind(w)
 w.craftBayClear=(out,bodies,ignore)=>check(out,[...bodies,blocker],ignore)
 step(16)
 assert.equal(v.launchAt,0)
 assert.ok(v.y< -60&&!v.warpSeq)
 w.craftBayClear=check
 step(20);act();step(38)
 assert.equal(v.launchAt,0)
 assert.ok(v.y>=57&&p.y>55&&v.hp===1500)
})

test('vertical launch aligns the hull before it reaches the shaft and deck cutout',()=>{
 const {w,p,step,at,act}=setup()
 at(1614,-65,-1444);p.pass=true;step(2);act();step(245)
 const v=w.craft.find(v=>v.id==='cclassified')
 w.board(p,v,0,true)
 Object.assign(v,{x:1633,z:-1449,yaw:Math.PI/4})
 let crossed=0
 for(let i=0;i<155;i++){
   step(1,{jump:true})
   if(v.y> -35&&v.y<0){
     crossed++
     assert.ok(Math.abs(v.x-1628)<=3.01&&Math.abs(v.z+1444)<=3.01)
   }
 }
 assert.ok(crossed>20&&v.y>10&&v.hp===1500)
})
