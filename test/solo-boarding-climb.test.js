import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Triangle,Vector3} from 'three'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {fleetSpecs,seatPose,seatSide} from '../public/rules.js'
import {doorRemaining,transferPlan,transferPose} from '../public/boarding.js'
import {accessAt,hasAccess,lowCockpit} from '../public/boarding-access.js'

const lowCars=['f1','gt1','dragster','hovercar','skycar','buggy','fang']
const aircraft=['jet','stealth','mirage','vtol','heli','tandem','gunship','bizjet']
const types={
  cab:['armored'],track:['railtank'],
  marine:['boat','catamaran','seawolf','sub'],
  deck:['yacht']
}

test('fixed boarding steps cover 7 models, all rows and both sides of each body',()=>{
  const direct=[...aircraft,'b2','amphibian','semi','ambulance','firetruck','bus','excavator']
  const fixed=Object.values(types).flat()
  const powered=['kraken','invert','mech','spider','skyfort','ufo','ufo2','hive','frigate','voidwalker']
  assert.equal(fixed.length,7)
  assert.equal(new Set([...direct,...fixed,...powered,...lowCars,'salvo','mammoth','apc','tank','military','falcon','tractor','storm']).size,47)
  for(const [kind,spec] of Object.entries(fleetSpecs)){
    assert.equal(!!lowCockpit(kind),lowCars.includes(kind),kind)
    assert.equal(hasAccess(kind),direct.includes(kind)||fixed.includes(kind)||['apc','tank','military','falcon','tractor','storm'].includes(kind)||kind==='salvo'||kind==='mammoth'||powered.includes(kind)||lowCars.includes(kind),kind)
    if(!fixed.includes(kind))continue
    for(let seat=0;seat<spec.seats;seat++)for(const side of [-1,1]){
      const note=kind+'#'+seat+' on '+side
      const start=accessAt(kind,seat,side,.215).climb
      const end=accessAt(kind,seat,side,.51).climb
      const {type,steps,rails}=start
      assert.ok(types[type].includes(kind),note)
      assert.equal(start.u,0,note)
      assert.equal(end.u,steps.length-1,note)
      assert.deepEqual(end.steps,steps,note)
      assert.deepEqual(end.rails,rails,note)
      assert.equal(rails.length,steps.length,note)
      assert.ok(steps.length>1,note)
      for(let i=1;i<steps.length;i++){
        const a=steps[i-1],b=steps[i]
        assert.ok(side*(a.x-b.x)>.15,note+' run')
        assert.ok(Math.abs(a.y-b.y)>.02&&Math.abs(a.y-b.y)<.50,note+' rise')
      }
    }
  }
})

test('pilots and passengers use a fixed sill and jamb on both sides of every aircraft',()=>{
  for(const kind of [...aircraft,'b2']){
    for(let seat=0;seat<fleetSpecs[kind].seats;seat++)for(const side of [-1,1]){
      const start=accessAt(kind,seat,side,.215),end=accessAt(kind,seat,side,.51)
      assert.equal(start.climb.type,'sill',kind)
      assert.equal(start.climb.u,0)
      assert.equal(end.climb.u,1)
      assert.deepEqual(start.climb.steps,end.climb.steps)
      const [foot,lip]=start.climb.steps
      assert.ok(side*foot.x>side*lip.x&&lip.y>foot.y,kind)
      assert.ok(start.climb.brace.every(Number.isFinite))
      assert.ok(end.height>start.height,kind)
      assert.ok(!start.climb.rails)
    }
  }
})

test('seven low cockpits open on both sides without any external staircase, support rail or lift',()=>{
  const hardware=new Set(['boardingEquipment','boardingSteps','boardingLift','boardingDrive',
    'treads','handrail','sill','hinges','tractionDeck','gangway','chassisMount','slidingBoom',
    'hydraulicSleeves','telescopingRam'])
  for(const kind of lowCars){
    const car=makeCar(kind,3),spec=fleetSpecs[kind]
    const v={kind,id:'v',x:0,y:0,z:144,yaw:0,hp:spec.hp,grounded:true,speed:0,
      seats:[],mode:false,deploy:0,spin:0,steer:0,lateral:0,vy:0,rpm:0,pitch:0,bank:0,turret:0,elevation:0}
    car.position.copy(v)
    // Include hidden descendants. Simply hiding the old ladder must fail.
    function checkBody(note){
      car.traverse(o=>{
        if(hardware.has(o.name))assert.fail(note+' unexpected '+o.name)
      })
    }
    try{
      for(let seat=0;seat<spec.seats;seat++)for(const side of [-1,1])for(const out of [false,true]){
        const label=kind+'#'+seat+' '+side+(out?' exit':' entry')
        const foot={x:side*(spec.w/2+1.25),y:0,z:seatPose(v,seat).z,yaw:-side*Math.PI/2}
        const plan=transferPlan(v,seat,foot,out,0)
        assert.equal(plan.side,side,label)
        let open=false
        for(let i=0;i<=125;i++){
          const time=plan.duration*i/125,frame=transferPose(plan,v,time)
          const note=label+' at '+frame.phase
          assert.ok(frame.access?.low&&typeof frame.access.low==='object',note)
          assert.equal(frame.access.climb,undefined,note)
          assert.equal(frame.access.reach,0,note+' stair deployment')
          assert.equal(frame.access.lift,0,note+' powered travel')
          assert.equal(frame.access.bridge,0,note+' boarding bridge')
          v.boarding={phase:frame.phase,side,seat,style:plan.style}
          car.userData.update(v,time,plan.duration/125,3)
          car.updateMatrixWorld(true)
          checkBody(note)
          if(frame.access.open>.99)car.traverseVisible(o=>{
            if(o.isMesh&&o.name.endsWith('Hatch'))open=true
          })
        }
        assert.ok(open,label+' missing open cockpit')
        v.boarding=null
        car.userData.update(v,plan.duration,1/60,3)
        checkBody(label+' after transfer')
      }
    }finally{car.userData.dispose?.()}
  }
})

// Measure each grip against the rendered triangles of the grab rail.
function railDistance(mesh,point){
  const {index,attributes:{position}}=mesh.geometry
  const p=mesh.worldToLocal(point.clone()),tri=new Triangle(),near=new Vector3()
  const vertex=(dest,i)=>dest.fromBufferAttribute(position,index?index.getX(i):i)
  let best=Infinity
  for(let i=0;i<(index?.count??position.count);i+=3){
    vertex(tri.a,i)
    vertex(tri.b,i+1)
    vertex(tri.c,i+2)
    tri.closestPointToPoint(p,near)
    best=Math.min(best,near.applyMatrix4(mesh.matrixWorld).distanceTo(point))
  }
  return best
}

function scene(kind,seat,side){
  const v={kind,id:'v',x:23,y:0,z:144,yaw:1.43,hp:fleetSpecs[kind].hp,grounded:true,speed:0,
    seats:[],mode:false,deploy:0,spin:0,steer:0,lateral:0,vy:0,rpm:0,pitch:0,bank:0,turret:0,elevation:0}
  const {steps,rails}=accessAt(kind,seat,side,.215).climb
  const car=makeCar(kind,3)
  v.y=-steps[0].y
  car.position.copy(v)
  car.rotation.y=v.yaw
  car.updateMatrixWorld(true)
  const foot=car.localToWorld(new Vector3().copy(steps[0]))
  foot.yaw=v.yaw-side*Math.PI/2
  const driver={id:'solo',hp:100,age:0,pitch:0,weapon:6,helmet:50}
  const actor=person(driver)
  const limbs=[-1,1].map(d=>{
    const name=d<0?'left':'right'
    return {d,shoe:actor.getObjectByName(name+'Sole'),hand:actor.getObjectByName(name+'Fist')}
  })
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.15)
  const n=steps.length-1
  const head=actor.getObjectByName('head')
  const boardingHeads=[]
  let difference=0
  try{
    for(const out of [false,true]){
      const plan=transferPlan(v,seat,foot,out,0)
      assert.equal(plan.side,side,kind)
      assert.ok(!plan.route&&!plan.lead,kind)
      if(kind==='yacht')assert.ok(Math.abs(plan.duration-2.87672)<1e-5)
      const samples=n*12
      let fixed
      for(let j=0;j<=samples;j++){
        const i=out?samples-j:j,u=i/12
        const phase=.215+.295*i/samples
        // Harness time is entirely above the ladder. Keep sampling
        // the exact same tread and grip even on the longer exits.
        const seconds=out&&['b2','stealth','mirage','gunship'].includes(kind)?(kind==='stealth'?1.15899:1.65564):plan.duration
        const clock=kind==='yacht'?1.60391*phase+1.27281*i/samples:seconds*phase
        const time=out?plan.duration-clock:clock
        const frame=transferPose(plan,v,time)
        const note=kind+'#'+seat+' '+side+(out?' exit':' entry')+' u='+u.toFixed(3)
        assert.ok(Math.abs(frame.access.climb.u-u)<1e-5,note+' clock')
        const door=(side>0?1:0)+(seat>=2?2:0)
        v['door'+door]=doorRemaining(frame.phase,kind)
        v['limit'+door]=1.31
        v.boarding={phase:frame.phase,side,seat,style:plan.style}
        car.userData.update(v,time,1/60,3)
        car.updateMatrixWorld(true)
        if(frame.access.hinged){
          const hinge=car.getObjectByName('door'+door)
          assert.ok(hinge?.visible&&-side*hinge.rotation.y>1.30,note+' cab door blocks stair')
        }
        const group=car.getObjectByName('boardingSteps')
        assert.equal(car.getObjectByName('boardingLift'),undefined,note)
        assert.ok(group?.visible&&group.parent.visible,note+' missing steps')
        const tread=group.getObjectByName('treads'),rail=group.getObjectByName('handrail')
        assert.ok(tread?.visible&&rail?.visible,note+' equipment')
        fixed??=[tread.matrixWorld.clone(),rail.matrixWorld.clone()]
        assert.ok(tread.matrixWorld.equals(fixed[0])&&rail.matrixWorld.equals(fixed[1]),note+' moving steps')
        actor.position.copy(frame)
        actor.rotation.y=frame.yaw
        actor.userData.update({...driver,...frame,transfer:plan,transferPose:frame},time,1/60)
        actor.updateMatrixWorld(true)
        const look=head.getWorldPosition(new Vector3())
        if(out)difference=Math.max(difference,look.distanceTo(boardingHeads[i]))
        else boardingHeads.push(look)
        let support=0,holds=0
        for(const {d,shoe,hand} of limbs){
          const sole=shoe.getWorldPosition(new Vector3())
          const p=car.worldToLocal(sole.clone())
          ray.ray.origin.copy(sole).y+=.04
          const hit=ray.intersectObject(tread,false)[0]
          const gap=hit?sole.y-hit.point.y:Math.abs(p.x-steps[0].x)<.15?sole.y:Infinity
          // The sole mesh is 46 mm thick. Measure the rendered tread from
          // its centre and require a fixed point for at least one shoe.
          const down=gap>=.022&&gap<.037
          const at=steps.findIndex(a=>Math.abs(p.x-a.x)<.015&&Math.abs(p.y-a.y-.026)<.011&&Math.abs(p.z-a.z)<.2)
          if(down&&at>=0)support++
          const grip=hand.getWorldPosition(new Vector3())
          const q=car.worldToLocal(grip.clone())
          const held=rails.findIndex(a=>Math.hypot(q.x-a.x,q.y-a.y,q.z-a.z-side*d*a.d)<.005)
          if(held>=0)holds++
          if(!Number.isInteger(u))continue
          const lead=u%2?side:-side
          if(d===lead||u===0||u===n){
            assert.ok(down&&at===u,note+' shoe '+d+' gap '+gap)
          }
          if(d!==lead||u===0||u===n){
            assert.equal(held,u,note+' hand '+d+' grip')
            assert.ok(railDistance(rail,grip)<.046,note+' hand '+d+' missing rail')
          }
        }
        assert.ok(support>=1,note+' neither shoe supported')
        assert.ok(holds>=1,note+' both hands released the rail')
      }
    }
    assert.ok(difference>.012,kind+' exit should absorb the descent')
  }finally{
    car.userData.dispose?.()
    actor.userData.dispose()
  }
}

for(const [type,kinds] of Object.entries(types)){
  test(type+' · alternating shoes and opposite hands follow fixed treads and rails on both legs',()=>{
    for(const kind of kinds)for(let seat=0;seat<fleetSpecs[kind].seats;seat++){
      const side=seatSide(kind,seat)
      scene(kind,seat,side)
      // Hinged cabs walk around the bumper to the same door.
      if(seat>=(fleetSpecs[kind].cab?.count??0))scene(kind,seat,-side)
    }
  })
}
