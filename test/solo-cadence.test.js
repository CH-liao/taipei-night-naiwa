import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {weapons,fireInterval,isMelee,isGun,isThrowable} from '../public/arsenal.js'
import {gunPreview} from '../public/gun-preview.js'
import {strikePeak} from '../public/stance.js'
import {stepSeconds as dt} from '../public/sync.js'
import {parkedCraft} from '../public/flight.js'

const intervals=[.36,.52,.12,.045,.4,7/60,.65,.55,.65,.72,.32,.215,.11,.06,.23,.09,.16,.975,.295,1/36,16/15,.34,.6,.725]
const heavyIntervals={0:.576,1:.832,9:1.152,10:.512}
const tick=s=>Math.ceil(s/dt-1e-8)||0
function range(k){
  const w=new World(),p=w.add('solo','試射')
  Object.assign(p,{x:-58,y:0,z:139,yaw:Math.PI/2})
  w.vehicles=[];w.craft=[];w.npcs=[];w.shops=[];w.items=[]
  w.act(p.id,'equip',k)
  const step=(fire=true,heavy=false)=>{
    w.input(p.id,{fire,heavy,aim:false,yaw:Math.PI/2,pitch:.55})
    w.step(dt)
    return w.snapshot().events.filter(e=>e.id===p.id)
  }
  return {w,p,step}
}
for(const [k,normal] of intervals.entries())test('single trigger timing · '+weapons[k].name,t=>{
  assert.equal(intervals.length,weapons.length)
  assert.equal(fireInterval(k),normal)
  for(const heavy of isMelee(k)?[false,true]:[false]){
    const {p,step}=range(k),mag=p.inventory[k],actual=[],contacts=[],ids=new Set()
    const period=heavy?heavyIntervals[k]:k===20?32/15:normal
    const repeat=isThrowable(k)?tick(period):0
    const target=k===19?90:k===20?2:isMelee(k)?(heavy?40:101):isThrowable(k)?3:Math.min(mag.ammo,20)
    const expected=Array.from({length:target},(_,i)=>repeat?i*repeat:
      k===19?tick(.45+i*period)-1:isMelee(k)?i*tick(period):tick(i*period))
    const last=expected.at(-1)+(isMelee(k)?8:0)
    let rays=0,overheat=0
    const stock=mag.ammo+mag.reserve
    for(let i=0;i<=last;i++){
      for(const e of step(i<=expected.at(-1)&&!heavy&&(!repeat||i%repeat===0),heavy&&i<=expected.at(-1))){
        if(e.type==='overheat')overheat++
        if(e.type==='swing'){
          assert.equal(e.peak,strikePeak(k,heavy,e.combo))
          assert.ok(!ids.has(e.strike));ids.add(e.strike)
          actual.push(i);contacts.push({strike:e.strike,at:i+Math.round(e.peak/dt)})
        }
        if(e.type!=='shot')continue
        rays++
        if(isMelee(k))assert.deepEqual(contacts.shift(),{strike:e.strike,at:i})
        else if(e.first)actual.push(i)
        if(isGun(k)){assert.ok(!ids.has(e.seq));ids.add(e.seq)}
      }
    }
    assert.deepEqual(actual,expected)
    assert.equal(contacts.length,0)
    assert.equal(rays,target*([4,14].includes(k)?7:1))
    assert.equal(overheat,0)
    if(k===19)assert.ok(Math.abs(p.heat-.25)<1e-8)
    if(!isMelee(k))assert.equal(stock-mag.ammo-mag.reserve,target)
    t.diagnostic(JSON.stringify({k,heavy,cooldownMs:fireInterval(k,heavy)*1000,firstTicks:actual.slice(0,6),rounds:target,rays}))
  }
})
test('fist taps do not auto-repeat and independent clicks need only the punch cooldown',()=>{
  for(const heavy of [false,true]){
    const {w,p,step}=range(0)
    const events=[]
    for(let n=1;n<=6;n++){
      for(let j=0;j<n;j++)events.push(...step(!heavy,heavy))
      for(let j=0;j<18;j++)events.push(...step(false))
    }
    assert.equal(events.filter(e=>e.type==='swing').length,6)
    assert.equal(events.filter(e=>e.type==='shot').length,6)
    const gap=tick(fireInterval(0,heavy))
    for(let n=0;n<3;n++){
      // An entire click can arrive between successive server ticks.
      w.input(p.id,{fire:!heavy,heavy})
      assert.equal(step(false).filter(e=>e.type==='swing').length,1)
      for(let j=1;j<gap;j++)assert.equal(step(false).filter(e=>e.type==='swing').length,0)
    }
  }
})
test('rotary double deadline still validates heat, ammo, release and a new trigger',()=>{
  for(const cause of ['heat','ammo','release','ordinary']){
    const {p,step}=range(19)
    p.spin=1
    step()
    p._.cooldown=.002
    if(cause==='ammo')p.inventory[19].ammo=1
    if(cause==='heat')p.heat=359/360
    const before=p.inventory[19].ammo
    const shots=step(cause!=='release').filter(e=>e.type==='shot')
    const count=cause==='ordinary'?2:cause==='release'?0:1
    assert.equal(shots.length,count)
    assert.equal(before-p.inventory[19].ammo,count)
    if(cause==='release'){
      for(let i=0;i<16;i++)step(false)
      p.spin=1
      assert.equal(step().filter(e=>e.type==='shot').length,1)
    }
  }
})
test('15–144 fps preplays, delayed confirmations and overheat keep one reservation per shot',()=>{
  for(const hz of [15,24,30,60,75,120,144]){
    const gun=gunPreview(),p={hp:100,weapon:19,heat:.75,inventory:{19:{ammo:300}}}
    let seq=0,spins=0
    const cues=[]
    for(let i=0;i<=hz*4;i++){
      const now=i*1000/hz
      gun.command({seq:i+1,fire:true})
      gun.frame(p,now,(cue,j)=>{
        assert.ok(now>=450&&j<=2)
        cues.push({cue,now})
      })
      if(gun.startSpin())spins++
      while(cues.length&&now-cues[0].now>=150){
        cues.shift()
        const e={type:'shot',seq:++seq,trigger:1,weapon:19}
        assert.ok(gun.accept(e)&&gun.confirm(e,now))
        assert.ok(!gun.accept(e))
        p.heat=.75+seq/360
        p.inventory[19].ammo--
      }
      assert.equal(gun.reserved(19),cues.length)
    }
    assert.deepEqual([seq,spins,p.inventory[19].ammo],[90,1,210])
  }
})
test('tank equipment and brackets never trigger a legacy pulse or turn the turret',()=>{
  const {w,p}=range(0),v=w.placeCar(p,'tank',[{x:410,z:-874,yaw:Math.PI/2}])
  w.board(p,v,0)
  const fire=()=>w.act(p.id,'equipment','mode')
  const yaw=v.turret
  fire()
  w.act(p.id,'equipment','+turret')
  assert.equal(v.turret,yaw)
  assert.ok(!v.cooldown)
  assert.equal(w.events.filter(e=>e.type==='burst').length,0)
})
for(const kind of ['hoverbike','hovercar'])test(kind+' · reacquisition starts immediately after launch',()=>{
  const {w,p}=range(0)
  const v=parkedCraft({kind,x:410,y:0,z:-874,yaw:Math.PI/2},26)
  w.craft.push(v)
  const rival=w.add('rival','rival')
  const target=w.placeCar(rival,'sedan',[{x:450,z:-874,yaw:Math.PI/2}])
  w.board(rival,target,0,true)
  w.board(p,v,0)
  const step=(n,fire=false)=>{
    for(let i=0;i<n;i++){
      w.input(p.id,{fire,coax:true,yaw:Math.PI/2,pitch:0})
      w.step(dt)
    }
  }
  step(2);assert.ok(v.lock>0&&v.lock<1)
  step(1);assert.equal(v.lock,1)
  step(1,true);assert.equal(v.rounds,7);assert.equal(v.gunWait,1)
  assert.equal(w.projectiles.length,1)
  step(1);assert.ok(v.lock>0&&v.lock<1)
  step(1);assert.equal(v.cooldown,0)
  assert.equal(w.events.filter(e=>e.type==='launch').length,1)
})

test('hover coupe tracks a slow bike but can miss a fast crossing bike',()=>{
  for(const pace of [0,1,6]){
    const {w,p}=range(0)
    const a=parkedCraft({kind:'hoverbike',x:450,y:0,z:-874,yaw:0},26)
    const v=parkedCraft({kind:'hovercar',x:410,y:0,z:-874,yaw:Math.PI/2},25)
    w.craft=[v,a];w.actors=[p]
    Object.assign(a,{x:450,y:0,z:-874,protect:0})
    w.board(p,v,0,true)
    const before=a.hp
    w.board(w.add('rival','rival'),a,0,true)
    w.input(p.id,{coax:true,yaw:v.yaw,pitch:0})
    a.protect=1
    w.flightLock(v,p,w.craft,dt)
    assert.equal(v.target,null)
    a.protect=0
    for(let i=0;i<26;i++)w.flightLock(v,p,w.craft,dt)
    assert.equal(v.target,a.id)
    assert.equal(v.lock,1)
    p._.launch=true
    w.flightLock(v,p,w.craft,dt)
    const g=w.projectiles[0]
    assert.equal(g.target,a.id)
    let track=0
    for(let i=0;i<300;i++){
      a.z+=pace*dt
      if(!w.boltStep(g,dt))break
      track=Math.max(track,Math.abs(g._.dir.z))
    }
    if(pace)assert.ok(track>(pace===1?.03:.12)&&track<.3)
    assert.equal(w.events.find(e=>e.type==='burst').target,pace<6?a.id:null)
    assert.equal(a.hp<before,pace<6)
    if(pace===6)assert.equal(g.target,null)
  }
})

test('a cold 300-round belt heats to 5/6, without changing the cooldown or fire rate',()=>{
  const {p,step}=range(19)
  let shots=0
  for(let n=0;n<280&&shots<300;n++)shots+=step().filter(e=>e.type==='shot').length
  assert.equal(shots,300)
  assert.ok(Math.abs(p.heat-5/6)<1e-7&&!p.overheat)
  step(false)
  assert.ok(Math.abs(p.heat-(5/6-.24*dt))<1e-7)
})

test('rotary has a 15% increase over the 1.15 multiplier only against vehicles',()=>{
  const {p,w}=range(19)
  const tank=w.loanVehicle('tank',{x:300,z:-940,yaw:0,y:0})
  w.vehicles=[tank]
  Object.assign(p,{spin:1,x:290,z:-940,y:0})
  const base=w.directDamage(tank,'body',19,10)
  assert.equal(base,12)
  assert.equal(w.directDamage({role:'local'},'arm',19,10),12*.8)
  w.input(p.id,{fire:true,yaw:Math.PI/2,pitch:-.04,aim:true})
  w.step(dt)
  assert.ok(Math.abs(tank._.lastStructuralLoss-9.36)<1e-7)
})

test('homing launches use the same eight-shot clock even when lock reacquires early',()=>{
  for(const kind of ['hoverbike','hovercar']){
    const {w,p}=range(0)
    const v=parkedCraft({kind,x:410,y:0,z:-874,yaw:Math.PI/2},26)
    w.craft=[v]
    w.vehicles=[w.loanVehicle('tank',{x:450,y:0,z:-874,yaw:Math.PI/2})]
    w.board(p,v,0,true)
    const launches=[]
    for(let i=0;i<330;i++){
      w.input(p.id,{fire:i>=25,coax:true,yaw:Math.PI/2,pitch:0})
      w.step(dt)
      if(w.events.some(e=>e.type==='launch'))launches.push(i)
      w.projectiles=[] // Keep the target alive for the whole magazine.
      w.events=[]
    }
    assert.deepEqual(launches,[25,55,85,115,145,175,205,235,325],kind)
  }
})
