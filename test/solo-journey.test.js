import {World} from '../sim.js'
import {command} from '../missions.js'
import {stepSeconds as dt} from '../public/sync.js'
import {ground} from '../public/map.js'
import {craftSpecs,marine,nearestCar} from '../public/rules.js'
import {callModels} from '../public/summon-ui.js'
import {route} from '../public/navigation.js'
import assert from 'node:assert/strict'
import test from 'node:test'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const journeys=callModels.filter(k=>!craftSpecs[k]?.facility).map(k=>[k,...(k==='frigate'?[-1100,536]:marine(k)?[-103,100]:k==='jet'||craftSpecs[k]?.runway?[299,-775]:[])])
journeys.push(['boat'],['jetski',-208,746],['apex',720,-245,-4.2],['heli',720,-245,-4.2],['heli',594,578],
  ['apex',594,578],['apex',-155,-480,13.2],['heli',-155,-480,13.2],['boat',-155,-480,13.2],['bike',8,13])
for(const [k,x,z,y] of journeys)test('walk from '+(x==null?'spawn':x+'/'+z)+' to '+k+' and depart',t=>{
  const w=new World(),p=w.add('journey','試行')
  if(x!=null)Object.assign(p,{x,z,y:y??ground(x,z,100)})
  const from={x:p.x,y:p.y,z:p.z}
  assert.ok(w.free(p,from),'blocked start')
  command({world:w},p.id,'callCraft',k)
  const at=w.events.findLast(e=>e.type==='craftDelivery')
  assert.ok(at,'no stand')
  const car=[...w.craft,...w.vehicles].find(a=>a.id===at.vehicle)
  const path=route(from,at)
  const far=marine(k)&&from.x>0||p.y<0&&k==='heli'||marine(k)&&y===13.2
  if(k==='hive'){
    assert.ok(at.distance<150&&at.reason)
  }else if(k==='skyfort'||k==='voidwalker'){
    assert.ok(at.distance<65)
    if(at.distance>=18)assert.equal(at.reason,'近處空間不足')
  }else if(k==='b2'){
    // The flying wing needs the next clear runway, within one lane spacing.
    assert.equal(at.reason,'需跑道起飛')
    assert.ok(at.distance<25)
  }else if(!far)assert.ok(at.distance<19,'unexpected far delivery '+at.distance)
  else assert.ok(at.reason)
  assert.ok(path.length>1,'missing guidance')
  assert.ok(distance(path.at(-1),at)<.5)
  let walked=0,steps=0
  const canBoard=()=>nearestCar(p,w.vehicles,w.craft,w.players)===car
  // Only real, normalized foot controls from the start. No warps to the marker.
  for(const goal of path.slice(1)){
    let timeout=Math.ceil(90+distance(p,goal)*12)
    while(distance(p,goal)>.23&&timeout-->0){
      const before={x:p.x,z:p.z},d=distance(p,goal)
      const x=(goal.x-p.x)/d,z=(goal.z-p.z)/d
      w.input(p.id,{x,z,yaw:Math.atan2(x,z),sprint:d>2})
      w.step(dt);steps++
      const ds=distance(p,before)
      assert.ok(ds<.35&&p.hp&&!p.swimming,'lost footing '+JSON.stringify(before))
      walked+=ds
      if(distance(p,at)<1.15&&canBoard())break
    }
    assert.ok(timeout>=0,'blocked '+[p.x,p.y,p.z,goal.x,goal.z].map(x=>x.toFixed(2)))
    if(distance(p,at)<1.15&&canBoard())break
  }
  w.input(p.id,{yaw:Math.atan2(car.x-p.x,car.z-p.z)})
  w.step(dt)
  assert.ok(canBoard(),'cannot enter at '+[p.x,p.y,p.z,at.x,at.z])
  w.act(p.id,'enter')
  assert.ok(p.transfer&&p.transfer.duration<=10)
  const ticks=Math.ceil(p.transfer.duration/dt)+1
  for(let frame=0;p.transfer&&frame<ticks;frame++)w.step(dt)
  assert.equal(p.vehicle,car.id)
  if(['heli','gunship','tandem'].includes(k))for(let j=0;j<90;j++){w.input(p.id,{z:1});w.step(dt)}
  const initial={x:car.x,y:car.y,z:car.z,hp:car.hp}
  const lift=!!craftSpecs[k]&&!marine(k)&&!['lumen','maglev','skycar'].includes(k)
  for(let i=0;i<30;i++){
    const rise=lift&&k!=='jet'&&!craftSpecs[k].runway
    w.input(p.id,{z:rise&&i<16?0:1,jump:lift,brake:lift,sprint:true});w.step(dt)
  }
  const travel=Math.hypot(distance(car,initial),car.y-initial.y)
  t.diagnostic(JSON.stringify({k,from,steps,walked:+walked.toFixed(2),waypoints:path.length,travel:+travel.toFixed(2),loss:initial.hp-car.hp}))
  assert.ok(travel>.15&&car.hp===initial.hp,'departure '+travel+' hp '+car.hp)
  if(k==='boat'&&x===-103){
    for(let n=0;n<150&&Math.abs(car.speed)>.2;n++){w.input(p.id,{brake:true});w.step(dt)}
    w.act(p.id,'enter')
    for(let frame=0,limit=Math.ceil(Math.min(10,p.transfer?.duration||0)/dt)+1;p.transfer&&frame<limit;frame++)w.step(dt)
    assert.ok(!p.vehicle&&!p.swimming)
  }
})
