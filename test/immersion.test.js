import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {firstPersonKit,steeringHands} from '../public/first-person.js'
import {rearMirror} from '../public/mirror.js'
import {parkClearance,seatPose,vehicleStats,atShelf,useTarget,weapons} from '../public/rules.js'
import {isMelee,isGun} from '../public/arsenal.js'
import {frogPose} from '../public/shape.js'
import {trackDrops,lossNote,missingHint} from '../public/recovery.js'
import {mapView,mapPoint,zoomMap,nearbyPlayer,navigate} from '../public/navigation.js'
import {delta,unpack,indexFrame} from '../public/sync.js'
import {sheltered,roofs,rainCovers} from '../public/weather.js'
import {strikePeak} from '../public/stance.js'
import {Vector3} from 'three'

for(const k of weapons.keys())test('near lens · '+weapons[k].name+' · rig and action clocks',()=>{
  const kit=firstPersonKit(),w=new World(),p=w.add('p1','甲')
  const step=(age,o={})=>{
    const v=kit.update({...p,weapon:k,age,...o},age+1,1/60,1.6,o.flash)
    kit.scene.updateMatrixWorld()
    kit.scene.traverse(x=>assert.ok(x.matrixWorld.elements.every(Number.isFinite)))
    return v
  }
  const base=step(0)
  assert.equal(!!base.tool,k!==0)
  if(isMelee(k)){
    const z=base.right.hand.position.z
    const x=step(strikePeak(k,false,0),{action:'punch',combo:0})
    assert.ok(x.stance.strike>.98&&x.right.hand.position.z<z-.3)
    assert.ok(step(.7,{aim:true}).stance.guarded)
  }else if(isGun(k)){
    const y=base.clip.position.y
    assert.ok(step(.01,{action:'shoot',flash:{weapon:k}}).flare.visible)
    assert.ok(!step(.12,{muzzleGap:.08,flash:{weapon:k}}).flare.visible)
    const cycle=weapons[k].reload/(k===4||k===21?6:1)
    assert.ok(step(.6,{reload:cycle*.5}).clip.position.y<y-.205)
    assert.equal(step(2.7).clip.position.y,y)
    const after=step(3,{aim:true})
    assert.ok(after.tool.localToWorld(new Vector3(0,.14,0)).project(kit.camera).y<-.01)
  }else{
    assert.ok(step(.4,{primed:true}).stance.charge>.95)
    assert.ok(!step(.1,{action:'throw'}).tool.visible)
    assert.ok(step(.38,{action:'cancel'}).tool.visible)
  }
})
for(const kind of Object.keys(vehicleStats).filter(x=>x!=='bike'))test(kind+' left seat, steering contact and rear-only lens',()=>{
  const hands=steeringHands(),mirror=rearMirror()
  const car={kind,x:0,z:127,y:0,yaw:0,hp:200}
  assert.ok(seatPose(car,0).x>0&&seatPose(car,1).x<0)
  assert.ok(frogPose({...car,vehicle:'v',seat:0,action:'enter',age:0}).x>0)
  assert.ok(frogPose({...car,vehicle:'v',seat:1,action:'enter',age:0}).x<0)
  assert.ok(mirror.update(car,true))
  assert.ok(mirror.frustum.containsPoint(new Vector3(0,.8,116)))
  assert.ok(!mirror.frustum.containsPoint(new Vector3(0,.8,140)))
  assert.ok(!mirror.update(car,false))
  for(const steer of [-1,0,1]){
    const {left,right}=hands.update({...car,steer})
    const low=['apex','viper','nova','gt','sport'].includes(kind)
    const c=new Vector3(low?.414:.49,vehicleStats[kind].seatY+(low?.49:.71),vehicleStats[kind].seatZ+(low?.209:.45))
    for(const [side,d] of [[left,1],[right,-1]]){
      assert.ok(Math.abs(c.distanceTo(side.hand.position)-.19)<.00001)
      const angle=steer*.93+(low?0:d*.265)
      const rise=d*.19*Math.sin(angle)
      const target=c.clone().add(new Vector3(d*.19*Math.cos(angle),rise*Math.cos(.361),rise*Math.sin(.361)))
      assert.ok(target.distanceTo(side.hand.position)<1e-6)
    }
  }
})
test('parking clearance excludes self, reports nearer front than rear and reverses on heading change',()=>{
  const v={id:'v',x:0,z:127,y:0,yaw:0,kind:'sedan',hp:280}
  const state={vehicles:new Map([['v',v],['x',{...v,id:'x',z:132}],['y',{...v,id:'y',z:121}]]),
    npcs:new Map(),players:new Map(),poles:new Map(),craft:new Map()}
  const [front,back]=parkClearance(v,state)
  assert.ok(front<1&&back>1&&front>0)
  const reversed=parkClearance({...v,yaw:Math.PI},state)
  assert.ok(Math.abs(reversed[0]-back)<.2&&Math.abs(reversed[1]-front)<.2)
})

for(const [who,expired] of [['self',false],['other',false],['none',true]])test('legacy death retrieval · '+who+' · two views, reconnect and invalidation',()=>{
  const w=new World(),p=w.add('p1','同名'),b=w.add('p2','同名')
  w.items=[]
  p.weapon=5;p.protect=0;p.inventory[5].ammo=19;b.inventory[5]=null
  // Legacy recovery snapshots include a dropped weapon. Today's starter
  // kit is reissued on respawn. Exercise the backward-compatible map data.
  w.drop(p)
  const item5=w.items.find(i=>i.weapon===5)
  Object.assign(item5,{lostBy:p.id,expiresTick:1800})
  w.hurt(p,200,null,0)
  p.death.dropTick=0
  const first=structuredClone(w.snapshot()),peers=[{},{}],room={tick:0},messages=[]
  for(const peer of peers)unpack({...structuredClone(first),full:true},peer)
  const refresh=spawn=>trackDrops(room,peers[0].players.get(p.id),peers[0],s=>messages.push(s),spawn)
  refresh(false)
  assert.equal(room.drops.length,1)
  assert.match(lossNote(room,p),/步槍.*60/)
  const item=room.drops[0]
  const other={tick:0}
  trackDrops(other,b,peers[1],()=>{},true)
  assert.equal(other.drops.length,0)
  assert.ok(w.restore(w.disconnect(p.id)))
  p.hp=100;p.respawn=0;p.death=null
  room.tick=120
  room.pin={...item,loss:item.id};navigate(room,p,peers[0])
  assert.ok(room.nav)
  assert.match(missingHint(5,room.drops),/定位/)
  if(expired){w.time=60;w.step(1/30);room.tick=1801}
  else{
    const actor=who==='self'?p:b
    Object.assign(actor,{x:item.x,y:item.y,z:item.z})
    w.act(actor.id,'use');w.act(actor.id,'use')
    assert.equal(actor.inventory[5].ammo,19)
  }
  const msg=delta(w.snapshot(),indexFrame(first),2,true)
  for(const peer of peers){
    unpack(structuredClone(msg),peer)
    assert.equal(peer.items.has(item.id),false)
    assert.equal([...peer.players.values()].filter(a=>a.inventory[5]).length,+!expired)
  }
  refresh(false)
  assert.equal(room.drops.length,0)
  assert.ok(!room.pin&&!room.nav)
  if(expired)assert.match(messages.at(-1),/過期/)
  assert.match(missingHint(5,room.drops),/軍需店/)
})
test('zoom retains point under cursor on both map extents',()=>{
  for(const wide of [true,false]){
    const r={wide},p=mapPoint(mapView(r),.61,.4)
    for(let j=0;j<15;j++){
      zoomMap(r,1.3,.61,.4)
      assert.deepEqual(mapPoint(mapView(r),.61,.4),p)
    }
    assert.equal(r.zoom,8)
    zoomMap(r,.01)
    assert.equal(r.zoom,1)
  }
})
test('strangers disappear behind a wall, a car, during protection and outside local range',()=>{
  const a={x:0,z:127,y:0,hp:100},b={...a,z:133},s={vehicles:new Map()}
  assert.ok(nearbyPlayer(a,b,s))
  assert.ok(!nearbyPlayer(a,{...b,protect:1},s))
  assert.ok(!nearbyPlayer(a,{...b,x:32},s))
  assert.ok(!nearbyPlayer({...a,x:16,z:-14},{...b,x:23,z:-14},s))
  s.vehicles.set('v',{x:0,z:130,y:0,yaw:0,hp:280,id:'v',kind:'suv'})
  assert.ok(!nearbyPlayer(a,b,s))
})
test('rain tile retains all overlapping roofs across both lens positions and cell seams',()=>{
  for(const roof of roofs)for(const dx of [-1,0,1])for(const dz of [-1,0,1]){
    const x=roof.x+dx*(roof.w/2+11.06),z=roof.z+dz*(roof.d/2+11.06)
    assert.ok(rainCovers({x,z}).includes(roof))
  }
})
test('rain shelter includes both sides of the counter and the entrance awning, not street or roof top',()=>{
  for(const z of [-17,-13.75,-12,-11.01,-10.5])assert.ok(sheltered({x:16,z,y:1.48}))
  assert.ok(!sheltered({x:16,z:-9,y:1.48}))
  assert.ok(!sheltered({x:16,z:-14.5,y:15}))
})
test('shelf sales charge exactly once, require a living clerk and cannot start a robbery at a distance',()=>{
  const w=new World(),p=w.add('p1','甲'),shop=w.shops[0]
  Object.assign(p,{x:19,z:-17,hp:58,y:0})
  assert.ok(atShelf(p,shop))
  assert.ok(useTarget(p,unpack({...w.snapshot(),full:true},{})).open)
  const money=p.money
  w.act(p.id,'buy','food')
  assert.equal(p.hp,88)
  assert.equal(p.money,money-35)
  w.act(p.id,'rob')
  assert.ok(!shop.robber)
  w.find(shop.clerk).hp=0
  w.act(p.id,'buy','food')
  assert.equal(p.money,money-35)
  assert.ok(!atShelf({...p,x:21.1},shop))
})
for(const [aim,scatter,life] of [[true,0,0],[false,.5,0],[false,0,65]])test('clerk chest/belly edge · ADS '+aim+' · sample '+scatter,t=>{
  const w=new World(),p=w.add('p1','甲'),n=w.npcs.find(a=>a.role==='clerk')
  Object.assign(p,{x:n.x,z:n.z+6.5,y:0,weapon:2,yaw:Math.PI,pitch:-.082,aim,protect:0})
  w.vehicles=[];w.actors=[p,n]
  t.mock.method(Math,'random',()=>scatter)
  w.attack(p,{fire:true,aim})
  assert.equal(n.hp,life)
  assert.equal(w.events.filter(e=>e.type==='kill').length,+!life)
})
