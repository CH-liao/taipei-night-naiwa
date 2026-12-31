import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {allKinds,auditBoarding} from '../tools/boarding-audit.js'
import {fleetSpecs,seatPose} from '../public/rules.js'
import {hasAccess,lowCockpit} from '../public/boarding-access.js'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'

const frameCab=k=>['jet','mirage','stealth','heli','tandem','gunship','bizjet','vtol','skycar','b2','salvo','mammoth','apc','tank','military','tractor','storm','falcon','excavator','bus','semi','ambulance','amphibian','firetruck'].includes(k)
const headgear=['helmet','visor','leftHorn','rightHorn']
const poweredLifts=new Set(['kraken','invert','voidwalker','mech','spider','skyfort','ufo','ufo2','hive','frigate'])
const seats=allKinds.flatMap(kind=>Array.from({length:fleetSpecs[kind].seats},(_,seat)=>({kind,seat})))
const obstacles={jetpack:/\/stand$/,hovercar:/magneticRail/,tank:/tracks|bogies/,apc:/wheels|shiftLever/,firetruck:/wheels/,excavator:/boom/,vtol:/duct/}
const onSteps=hit=>hit.path.endsWith('/boardingSteps/treads')&&hit.phase>=.215&&hit.phase<=.51
function blocked(kind,seat,hit){
  if(obstacles[kind]?.test(hit.path))return true
  if(!/Knee|Foot|Sole|Toe|Heel/.test(hit.part))return false
  if(onSteps(hit)&&!hit.part.endsWith('Toe'))return true
  if(kind==='dragster'&&hit.name==='steering')return true
  if((kind==='f1'||kind==='gt1')&&hit.path.includes('steeringRim'))return true
  return seat<2&&['tank','apc','vtol'].includes(kind)&&hit.phase>.74
}

function checkToeArc(kind,options){
  // A long bumper detour leaves very few of the 125 standard intervals
  // for the lift of a boot. Subdivide the toe arc across the nosing.
  const result=auditBoarding(kind,{...options,intervals:500,parts:['leftToe','rightToe']})
  for(const leg of ['enter','exit']){
    const d=result[leg]
    assert.equal(d.samples,501)
    assert.equal(d.observed.steps>0,!frameCab(kind))
    assert.deepEqual(d.hits.filter(onSteps),[],kind+'#'+result.seat+' '+leg)
  }
}

// Keep head and headgear clearance separate from contacts. A palm on a handle
// or a sole on a step must still be reported for inspection.
function inspect(t,jobs){
  const failed=[],contacts={}
  for(const {kind,...options} of jobs){
    const r=auditBoarding(kind,options)
    let toeContact=false
    for(const leg of ['enter','exit']){
      const d=r[leg],label=kind+'#'+r.seat+(r.approach>0?'+':'-')+' '+leg
      assert.equal(d.samples,126,label)
      assert.equal(d.parts.length,options.parts===true?19:1+(options.parts?.length??0),label)
      assert.ok(d.segments>70*d.parts.length,label)
      if(options.side)assert.equal(r.approach,options.side,label)
      if(r.approach&&r.approach!==d.side)assert.ok(d.bumper,label+' wrong-side entry missing detour')
      if(options.parts===true)assert.ok(Number.isFinite(d.lowest),label)
      const lift=poweredLifts.has(kind)
      const steps=hasAccess(kind)&&!frameCab(kind)&&!lift&&!lowCockpit(kind)&&!options.ramp
      assert.equal(d.observed.lift>0,lift,label+' powered lift')
      assert.equal(d.observed.steps>0,steps,label+' fixed steps')
      if(options.ramp){
        assert.equal(d.style,'ramp')
        assert.equal(d.observed.ramp,d.samples)
      }else if(hasAccess(kind)){
        if(kind!=='boat')assert.ok(d.observed.hatch+d.observed.hinge>0,label+' missing hatch or hinge')
      }
      for(const hit of d.hits){
        if(onSteps(hit)&&hit.part.endsWith('Toe'))toeContact=true
        assert.ok(hit.i>=1&&hit.i<=125&&hit.at.every(Number.isFinite)&&Number.isFinite(hit.volume),label)
        if(options.ramp||hit.part==='head'||headgear.includes(hit.part)||blocked(kind,r.seat,hit))
          failed.push(label+' '+hit.part+' '+hit.path+' #'+hit.face+' @'+hit.i)
        contacts[hit.part]=(contacts[hit.part]||0)+1
      }
    }
    if(toeContact)checkToeArc(kind,options)
  }
  t.diagnostic(JSON.stringify({cases:jobs.length,contacts}))
  assert.deepEqual(failed,[])
}

test('65 driver seats · head and headgear clear visible bodywork on entry and exit · record all 19 probes',t=>{
  assert.equal(allKinds.length,68)
  assert.deepEqual([...allKinds].sort(),Object.keys(fleetSpecs).sort())
  inspect(t,allKinds.map(kind=>({kind,parts:true})))
})

test('145 seats · head and headgear clear both sides in both directions, including the passenger rows',t=>{
  assert.equal(seats.length,149)
  const jobs=[]
  for(const {kind,seat} of seats){
    const x=seatPose({kind,x:0,y:0,z:144,yaw:0},seat).x
    // The first test already covers the driver's original side.
    if(seat)jobs.push({kind,seat,parts:true})
    jobs.push({kind,seat,side:-Math.sign(x||1),parts:true})
  }
  inspect(t,jobs)
})

test('65 available delivery markers · driver head and headgear clearance with all 19 probes',t=>{
  inspect(t,allKinds.filter(k=>!fleetSpecs[k].facility).map(kind=>({kind,reachable:true,parts:true})))
})

test('deployed APC · all 19 probes clear all six rear-seat paths using the rendered ramp on both legs',t=>{
  inspect(t,seats.filter(j=>j.kind==='apc'&&j.seat>=2).map(j=>({...j,ramp:true,parts:true})))
})

test('front boot tips clear the cab doors on long approaches without added steps',()=>{
  for(const [kind,options] of [['semi',{side:-1}],['semi',{seat:1,side:1}],['firetruck',{reachable:true}]]){
    checkToeArc(kind,options)
  }
})

test('accelerated body, movable canopy, fixed steps and lift contacts match direct Three.js mesh raycasts',()=>{
  const options={parts:true}
  for(const kind of ['gt1','jet','ufo','railtank']){
    const r=auditBoarding(kind,options)
    for(const d of [r.enter,r.exit]){
      assert.ok(d.observed.hatch)
      assert.equal(d.observed.lift>0,kind==='ufo')
      assert.equal(d.observed.steps>0,kind==='railtank')
    }
    assert.deepEqual(r,auditBoarding(kind,{...options,direct:true}))
  }
})

test('front boot soles stay above the closed hull with a footwell directly beneath both feet',()=>{
  for(const kind of ['tank','apc','vtol'])for(let seat=0;seat<Math.min(2,fleetSpecs[kind].seats);seat++){
    const v={kind,x:0,y:0,z:0,id:'v1',yaw:0,hp:fleetSpecs[kind].hp,seats:[],speed:0,deploy:0,mode:false,grounded:true}
    v.seats[seat]='solo'
    const driver={id:'solo',...seatPose(v,seat),hp:100,weapon:6,helmet:50,age:1,pitch:0,
      action:'drive',kind,vehicle:v.id,seat,speed:0,steer:0}
    const car=makeCar(kind,3),actor=person(driver)
    try{
      car.userData.update(v,1,1/60,3)
      car.updateMatrixWorld(true)
      const meshes=[]
      car.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
      actor.position.copy(driver)
      for(let i=0;i<12;i++)actor.userData.update(driver,1+i/60,1/60)
      actor.updateMatrixWorld(true)
      const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.20)
      for(const side of ['left','right']){
        const sole=actor.getObjectByName(side+'Sole')
        for(const z of [-.5,0,.498])for(const x of [-.45,0,.45]){
          ray.ray.origin.set(x,-.5,z).applyMatrix4(sole.matrixWorld)
          ray.ray.origin.y+=.155
          const hit=ray.intersectObjects(meshes,false)[0]
          assert.ok(hit&&hit.distance>=.155,kind+'#'+seat+' '+side+' boot support at '+x+','+z)
        }
      }
    }finally{
      actor.userData.dispose()
      car.userData.dispose?.()
    }
  }
})
