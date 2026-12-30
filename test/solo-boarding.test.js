import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {transferPlan,transferPose} from '../public/boarding.js'
import {makeCar} from '../public/cars.js'
import {carShell,doorAngle,seatPose,fleetSpecs} from '../public/rules.js'
import {stepSeconds as dt} from '../public/sync.js'

function scene(){
  const w=new World(),p=w.add('p','試駕')
  const v=w.vehicles.find(v=>v.kind==='sedan'&&!v.seats.some(Boolean))
  Object.assign(v,{x:0,z:144,yaw:0,y:0,speed:0,lateral:0})
  w.npcs=[];w.craft=[];w.vehicles=[v]
  Object.assign(p,{x:2.5,z:144,y:0,yaw:-Math.PI/2,protect:0})
  const step=n=>{for(let i=0;i<n;i++)w.step(dt)}
  return {p,w,v,step}
}

test('F reserves a seat, walks to its door, waits for the full animation and reverses on exit',()=>{
  const {w,p,v,step}=scene()
  w.act(p.id,'enter')
  const plan=p.transfer
  assert.ok(plan&&!plan.out)
  assert.equal(plan.duration,3/rate)
  const ticks=Math.ceil(plan.duration/dt)
  assert.equal(p.vehicle,null)
  assert.equal(v.seats[0],null)
  assert.equal(v._.boarding[0],p.id)
  assert.deepEqual(w.snapshot().players[0].transfer,plan)
  step(28)
  assert.ok(p.x<2.4&&p.x>1.15)
  w.act(p.id,'enter')
  w.input(p.id,{z:1,fire:true,jump:true,aim:true,yaw:0})
  w.act(p.id,'dodge')
  assert.equal(p.transfer,plan)
  step(17)
  assert.ok(v.door1>0)
  assert.equal(v.speed,0)
  assert.ok(!p.aim&&!p._.input.fire)
  assert.ok(!w.events.some(e=>e.type==='shot'))
  step(ticks-46)
  assert.equal(p.vehicle,null)
  step(1)
  assert.equal(v.seats[0],p.id)
  assert.equal(p.transfer,null)
  assert.equal(p.vehicle,v.id)
  assert.equal(v._.boarding[0],null)
  w.act(p.id,'enter')
  const exit=p.transfer.foot
  step(ticks-1)
  assert.equal(p.vehicle,v.id)
  assert.equal(v.seats[0],p.id)
  step(1)
  assert.deepEqual([p.vehicle,p.transfer,v.seats[0]],[null,null,null])
  assert.ok(Math.hypot(p.x-exit.x,p.z-exit.z)<.01)
  assert.ok(w.free(p,{...p}))
})

test('boarding and exiting expose the player, even during remaining spawn protection',()=>{
  for(const out of [false,true]){
    const {w,p,v,step}=scene()
    if(out){w.board(p,v,0,true);step(18)}
    p.protect=3
    w.act(p.id,'enter')
    assert.equal(!!p.transfer.out,out)
    step(Math.floor(p.transfer.duration/dt*(out?.94:.06)))
    assert.ok(p.transfer)
    assert.equal(p.protect,0)
    const before=p.hp
    w.hurt(p,40,null,0,{weapon:2,part:'head'})
    assert.equal(before-p.hp,32)
    w.hurt(p,300,null,0,{weapon:2,part:'body'})
    assert.equal(p.hp,0)
    assert.ok(!p.transfer&&!v._.boarding?.[0]&&!v.seats[0])
  }
})

test('reservation clears on disconnect, invalidated transfer or death',()=>{
  for(const what of ['offline','away','dead']){
    const {w,p,v,step}=scene()
    w.act(p.id,'enter')
    step(51)
    assert.ok(p.transfer)
    if(what==='offline')w.disconnect(p.id)
    if(what==='away'){v.z+=4;step(1)}
    if(what==='dead')w.hurt(p,1000,null,0,{cause:'crash'})
    assert.equal(p.transfer,null,what)
    assert.equal(v._.boarding[0],null,what)
    assert.equal(v.seats[0],null,what)
  }
})

test('a suddenly obstructed exit retains the occupied seat',()=>{
  const {w,p,v,step}=scene()
  w.board(p,v,0)
  step(18)
  w.act(p.id,'enter')
  assert.ok(p.transfer?.out)
  step(Math.floor(82/rate))
  w.free=()=>false
  step(10)
  assert.equal(p.vehicle,v.id)
  assert.equal(p.transfer,null)
  assert.equal(v.seats[0],p.id)
})

test('all models share finite boarding poses with reversible endpoints at rotated headings',()=>{
  const styles=new Set()
  for(const [kind,spec] of Object.entries(fleetSpecs)){
    const v={id:'v',x:22,y:1,z:188,kind,yaw:1.4,mode:true,deploy:1}
    const foot={x:v.x+1.2,z:v.z-spec.w/2-1,y:1,yaw:1.3}
    for(const seat of kind==='apc'?[0,2]:[0]){
      const end=seatPose(v,seat)
      for(const out of [true,false]){
        const target=kind==='apc'&&seat===2?{x:v.x-Math.sin(v.yaw)*(spec.d/2+2.16),
          z:v.z-Math.cos(v.yaw)*(spec.d/2+2.16),y:v.y,yaw:v.yaw}:foot
        const plan=transferPlan(v,seat,target,out,99)
        styles.add(plan.style)
        const direct=rate*(plan.duration*(kind==='stealth'?1/.7:kind==='hive'&&!out?1.3:1)-(plan.route?.seconds||plan.lead?.seconds||0))
        if(kind==='frigate')assert.ok(Math.abs(direct-5.8)<1e-6)
        else if(kind==='apc'&&plan.style!=='ramp'||kind==='tank')assert.ok(Math.abs(direct-4.04)<1e-6)
        else if(kind==='salvo'||kind==='mammoth')assert.ok(Math.abs(direct-3.76)<1e-6)
        else if(kind==='yacht')assert.ok(direct>=5.4&&direct<=5.6,'allow each of eight stairs a loaded step')
        else if(out&&['hive','mirage','b2','stealth','gunship','skyfort','ufo2','mech'].includes(kind)){
          const seconds={mirage:3.68,hive:4.52,b2:4.48,stealth:3.68,gunship:3.81,skyfort:4.52,ufo2:3.63,mech:3.72}
          assert.ok(Math.abs(direct-seconds[kind])<1e-6,kind+' release timing')
          // The added time is spent opening the cockpit, never slowing the steps.
          const footTime=plan.start+(direct-3.2*.5)/rate*(kind==='stealth'?.7:1)
          assert.ok(Math.abs(transferPose(plan,v,footTime).phase-.5)<1e-6,kind+' step timing')
        }else assert.ok(direct>=2.6-1e-8&&direct<=3.3+1e-8)
        for(let i=0;i<=100;i++){
          const at=transferPose(plan,v,99+i*plan.duration/100)
          assert.ok([at.x,at.y,at.z,at.yaw,at.seatMix].every(Number.isFinite),kind)
          if(i===0||i===100){
            const point=(i===0)===out?end:target
            assert.ok(Math.hypot(at.x-point.x,at.y-point.y,at.z-point.z)<1e-5,kind)
          }
        }
      }
    }
  }
  assert.deepEqual([...styles].sort(),['bike','boat','climb','craft','door','pack','ramp'])
})

test('door remains open for the entire crossing, with clearance on both legs of the trip',()=>{
  const {p,w,v,step}=scene()
  const car=makeCar(v.kind),hinge=car.getObjectByName('door1')
  const {doorStart,doorEnd,hingeX}=carShell(v.kind)
  for(const out of [false,true]){
    w.act(p.id,'enter')
    assert.equal(p.transfer.out,out)
    for(let i=0;i<90;i++){
      step(1)
      car.userData.update(v,w.time,dt,2)
      const a=doorAngle(v.door1,1,v)
      assert.ok(hinge.rotation.y===a)
      if(i*rate>=31&&i*rate<=57)assert.ok(hinge.visible&&Math.abs(a)>1.2)
      const x=p.x-v.x-hingeX,z=p.z-v.z-doorEnd
      const r=Math.max(0,Math.min(doorEnd-doorStart,-Math.sin(a)*x-Math.cos(a)*z))
      assert.ok(Math.hypot(x+r*Math.sin(a),z+r*Math.cos(a))>.4,'panel overlaps body at '+i)
    }
    assert.ok(hinge.rotation.y===0)
  }
  car.userData.dispose()
})

test('the trip from distant delivery markers respects the walk speed before mounting',()=>{
  for(const kind of ['skyfort','jet','b2','bizjet','stealth','tandem','vtol','bus']){
    const w=new World(),p=w.add('solo','試駕'),v=w.act(p.id,'callCraft',kind)
    const e=w.events.findLast(e=>e.type==='craftDelivery')
    Object.assign(p,{x:e.x,y:e.y,z:e.z,yaw:Math.atan2(v.x-e.x,v.z-e.z)})
    w.act(p.id,'enter')
    const plan=p.transfer
    assert.ok(plan.lead&&plan.duration<=8,kind)
    let prev=plan.foot
    const sample=kind==='stealth'?dt*.7:dt
    for(let i=0;i*sample<=plan.duration;i++){
      const pose=transferPose(plan,v,plan.start+i*sample)
      const step=Math.hypot(pose.x-prev.x,pose.z-prev.z)
      assert.ok(step<rate*(pose.approaching?.12:.16),kind+' moved '+step+' at tick '+i)
      prev=pose
    }
  }
})
