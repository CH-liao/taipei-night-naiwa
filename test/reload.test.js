import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {weapons,isGun,reloadDuration,reloadPhase,insertedRound} from '../public/arsenal.js'
import {cadence} from '../public/gun-preview.js'
import {heldClip} from '../public/stance.js'
import {stepSeconds as dt,wireNumber} from '../public/sync.js'

// Final wall-clock seconds. Fractional ticks must not round up a whole step.
const baseline=[
  [2,13/15,.12],[3,17/15,.045],[4,23/15,.4],[5,4/3,7/60],[6,26/15,.65],
  [11,1.1,.215],[12,31/30,.11],[13,193/150,.06],[14,1.8,.23],[15,1.22,.09],
  [16,49/30,.16],[17,71/30,.975],[18,118/75,.295],[19,49/15,1/36],[20,32/15,16/15],[21,2,.34]
]
const ticks=seconds=>Math.ceil(seconds/dt-1e-8)
const shells=k=>k===4||k===21
function stage(k,ammo=0,reserve=weapons[k].clip+3){
  const w=new World(),p=w.add('a','甲'),cop=w.npcs.find(n=>n.role==='cop')
  const car=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats[0])
  w.vehicles=[];w.craft=[];w.shops=[];w.npcs=[];w.items=[];w.actors=[p]
  Object.assign(p,{x:0,y:0,z:139,protect:0})
  w.act(p.id,'equip',k)
  const mag=Object.assign(p.inventory[k],{ammo,reserve})
  const step=(n=1,fire=false)=>{
    for(let i=0;i<n;i++){
      w.input(p.id,{fire,yaw:Math.PI/2,pitch:.45})
      w.step(dt)
    }
  }
  const shots=()=>w.events.filter(e=>e.type==='shot'&&e.first)
  return {p,w,mag,step,shots,car,cop}
}

test('all firearms use fixed independent shot intervals and reload clocks and unchanged rotary spool',()=>{
  assert.deepEqual([...weapons.keys()].filter(isGun),baseline.map(([k])=>k))
  assert.equal(weapons[19].spinUp,.45)
  for(const [k,duration,rate] of baseline){
    assert.equal(weapons[k].reload,duration)
    assert.equal(weapons[k].rate,rate)
    const seconds=k===20?duration:rate
    assert.ok(Math.abs(cadence(k)-seconds*1000)<1e-8)
  }
})
for(const [k,duration] of baseline)test('reload timing · '+weapons[k].name+' · manual and dry fire',()=>{
  const capacity=weapons[k].clip
  for(const manual of [true,false]){
    const {p,w,mag,step,shots}=stage(k)
    if(manual)w.act(p.id,'reload')
    else step(1,true)
    assert.equal(p.reload,duration)
    for(let i=1;i<=ticks(duration);i++){
      const left=p.reload
      w.act(p.id,'reload')
      assert.equal(p.reload,left)
      step()
      const loaded=shells(k)?Math.floor(i*dt*capacity/duration+1e-8):i===ticks(duration)?capacity:0
      assert.equal(mag.ammo,loaded)
      assert.equal(mag.reserve,capacity+3-loaded)
      assert.equal(!!p.reload,i<ticks(duration))
    }
    assert.equal(shots().length,0)
    w.act(p.id,'reload')
    assert.equal(p.reload,0)
  }
})
test('Shift during manual and automatic reload preserves timing and ammo across every firearm',()=>{
  for(const [k] of baseline)for(const manual of [false,true]){
    const capacity=weapons[k].clip,start=manual?Math.floor(capacity/2):0
    const {w,p,mag,shots}=stage(k,start)
    const duration=reloadDuration(k,mag),total=mag.ammo+mag.reserve
    if(manual)w.act(p.id,'reload')
    else w.step(dt)
    assert.equal(p.reload,duration)
    for(let i=1;i<=ticks(duration);i++){
      w.input(p.id,{z:1,sprint:i%8>=2})
      w.step(dt)
      assert.ok(Math.abs(p.reload-Math.max(0,duration-i*dt))<1e-7,weapons[k].name+' tick '+i)
      assert.equal(mag.ammo+mag.reserve,total)
    }
    assert.equal(mag.ammo,capacity)
    assert.equal(shots().length,0)
  }
})

for(const k of [4,21])test('reload one round at a time · '+weapons[k].name+' · interrupt, partial reserve, hold and switch',()=>{
  const {w,p,mag,step,shots}=stage(k,2,3)
  const period=weapons[k].reload/6
  w.act(p.id,'reload')
  assert.equal(p.reload,weapons[k].reload/2)
  step(ticks(period)+1)
  assert.deepEqual(mag,{ammo:3,reserve:2})
  w.act(p.id,'equip',2)
  step(10)
  assert.equal(p.reload,0)
  assert.deepEqual(mag,{ammo:3,reserve:2})
  w.act(p.id,'equip',k)
  w.act(p.id,'reload')
  step(ticks(period))
  step(1,true)
  assert.equal(shots().length,1)
  assert.equal(p.reload,0)
  assert.deepEqual(mag,{ammo:3,reserve:1})
  w.act(p.id,'reload')
  step(ticks(period))
  assert.deepEqual(mag,{ammo:4,reserve:0})
  assert.equal(p.reload,0)
  const auto=stage(k)
  auto.step(ticks(weapons[k].reload),true)
  assert.equal(auto.shots().length,0)
  auto.step(1,true)
  assert.equal(auto.shots().length,1)
  assert.deepEqual(auto.mag,{ammo:5,reserve:3})
})
test('reload snapshots at 15 and 30 Hz produce one insertion per round with identical hand and HUD phases',()=>{
  for(const [k] of baseline)for(const stride of [1,2]){
    const {p,w,mag,step}=stage(k)
    w.act(p.id,'reload')
    let before=wireNumber('reload',p.reload),count=0
    assert.ok(reloadPhase(k,before)<.003)
    for(let i=0;p.reload&&i<110;i+=stride){
      const reserve=mag.reserve
      step(stride)
      const next=wireNumber('reload',p.reload)
      const phase=reloadPhase(k,next)
      assert.ok(phase>=0&&phase<=1)
      assert.equal(heldClip({weapon:k,reload:next}).time,phase)
      if(insertedRound(k,before,next,mag.reserve<reserve))count++
      assert.ok(!insertedRound(k,next,next))
      before=next
    }
    assert.equal(count,shells(k)?6:1,'weapon '+k+' stride '+stride)
    assert.equal(p.reload,0)
    assert.equal(reloadDuration(k,mag),0)
  }
})
test('reload insertion cue at 15 Hz distinguishes cancellation from firing the last shell immediately',()=>{
  const {w,p,mag,step,shots}=stage(4,0,6)
  w.act(p.id,'reload')
  // With 15 Hz snapshots the last threshold falls between ticks 44 and 46.
  step(44,true)
  const previous=wireNumber('reload',p.reload)
  assert.deepEqual(mag,{ammo:5,reserve:1})
  assert.ok(!insertedRound(4,previous,0,false))
  step(2,true)
  assert.equal(shots().length,1)
  assert.deepEqual(mag,{ammo:5,reserve:0})
  assert.ok(insertedRound(4,previous,p.reload,mag.reserve<1))
})
test('reload cancellation on boarding or death cannot finish the pending magazine',()=>{
  for(const cause of ['board','death']){
    const {p,w,car,mag,step}=stage(19,10,220)
    w.act(p.id,'reload')
    step(97)
    if(cause==='board'){
      w.vehicles=[car]
      w.board(p,car,0)
      assert.equal(p.vehicle,car.id)
    }else{
      w.hurt(p,200,null,0)
      assert.equal(p.hp,0)
    }
    assert.equal(p.reload,0)
    step(3)
    assert.deepEqual(mag,{ammo:10,reserve:220})
  }
})
test('reload a fired rocket automatically by tick 64 and never sooner',()=>{
  const {p,mag,step,shots}=stage(20,1,2)
  step(1,true)
  step(63,true)
  assert.ok(p.reload>0)
  assert.equal(shots().length,1)
  assert.deepEqual(mag,{ammo:0,reserve:2})
  step(1,true)
  assert.equal(shots().length,2)
  assert.deepEqual(mag,{ammo:0,reserve:1})
})
test('reload police sidearm every sixth shot without shortening ordinary police intervals',()=>{
  const {p,w,cop}=stage(2)
  p.dispatch=5
  p.wanted=3
  p._.zone={x:p.x,y:p.y,z:p.z}
  Object.assign(cop,{x:-8,y:0,z:p.z,yaw:Math.PI/2,action:'aim'})
  Object.assign(cop._,{suspect:p.id,shots:4,cooldown:0})
  w.actors=[p,cop]
  w.police(cop,dt)
  assert.equal(cop._.cooldown,1.18)
  cop._.cooldown=0
  w.police(cop,dt)
  assert.equal(cop._.cooldown,1.2)
  cop.age=.24
  w.police(cop,dt)
  assert.equal(cop.action,'reload')
})
