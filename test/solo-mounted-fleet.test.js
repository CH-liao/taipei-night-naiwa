import test from 'node:test'
import assert from 'node:assert/strict'
import {auditKind} from '../tools/armed-audit.js'
import {fleetSpecs,craftSpecs} from '../public/rules.js'
import {saucer,guided,stations} from '../public/gunnery.js'

test('solo guest · 65 catalogue entries and 33 armed platforms',()=>{
  assert.equal(Object.keys(fleetSpecs).length,68)
  assert.deepEqual(Object.keys(stations).sort(),['falcon','seawolf','storm','sub','tractor','voidwalker','apc','b2','bizjet','fang','frigate','gunship','heli','hive','hoverbike','hovercar','jet','jetpack','mammoth','mech','military','mirage','railtank','salvo','skycar','skyfort','spider','stealth','tandem','tank','ufo','ufo2','vtol'].sort())
})

for(const kind of Object.keys(fleetSpecs).filter(k=>!fleetSpecs[k].facility))test('solo guest · summon, board, start and turn · '+kind,t=>{
  const {route,service,impacts,range,blocked,verticalStart}=auditKind(kind)
  assert.ok(route.delivery&&route.boarded&&route.active,JSON.stringify(route))
  assert.ok(route.onset>=1&&route.onset<=3)
  assert.ok(route.speed>1&&route.travel>.1)
  if(saucer(kind))assert.ok(route.sideways>.1&&route.yaw>.001)
  else assert.ok(route.steering>.1&&route.yaw>.001)
  // Turning into live traffic can produce a genuine impact. Keep those
  // events visible rather than treating an observed hit as a free path.
  if(route.contacts.length)t.diagnostic(JSON.stringify(route.contacts))
  if(!stations[kind])return
  const {gun}=stations[kind]
  assert.ok(route.precise&&route.traverse>.01)
  assert.deepEqual(route.shots.map(e=>e.trigger),kind==='gunship'?[25,25,34,34]:[25])
  assert.ok(route.shots.some(e=>e.speed>.5&&Math.abs(saucer(kind)?e.lateral:e.steer)>.01))
  for(const [i,e] of route.shots.entries()){
    assert.equal(e.voice,gun.voice)
    assert.ok(e.error<1e-6)
    assert.equal(e.rounds,gun.capacitor?0:gun.interval&&!gun.unlimited?gun.clip-1:kind==='fang'?2:kind==='b2'?16:guided(kind)?8:gun.clip)
    assert.ok(Math.abs(e.cooldown-(gun.unlimited?0:gun.interval))<1e-10)
  }
  for(const k of ['retained','exited','reboarded','recall','driven'])assert.equal(service[k],true,k+' '+JSON.stringify(service))
  for(const loss of Object.values(service.losses))assert.ok(loss>0&&loss<=40)
  const shots=kind==='gunship'?2:1
  assert.equal(range.shots,shots)
  if(kind==='tractor'){
    assert.equal(range.confirmations,0)
    assert.equal(range.loss,0)
    assert.ok(range.towed)
  }else{
  assert.equal(range.confirmations,gun.web?0:shots)
  // The chain gun's ground hull modifier applies after base structural damage.
  const expected=(gun.delay?gun.blast:gun.structure??gun.damage)*(kind==='gunship'?1.5:1)
  assert.ok(Math.abs(range.loss-Math.min(expected*shots,fleetSpecs.sedan.hp))<1e-5,JSON.stringify(range))
  assert.equal(range.burst,!!(gun.radius||gun.airCannon)&&!gun.web)
  assert.ok(range.metres>20&&range.offAxis!==null&&range.offAxis<1e-6)
  }
  if(guided(kind)&&craftSpecs[kind]&&kind!=='jet'&&!craftSpecs[kind].runway)assert.ok(verticalStart.height>5&&verticalStart.speed>2&&verticalStart.crashes===0)
  if(!craftSpecs[kind]){
    assert.ok(blocked.extension>=0&&blocked.extension<1)
    assert.equal(blocked.remaining,kind==='fang'?2:guided(kind)?8:gun.clip)
    assert.equal(blocked.shots,0)
  }
  if(['frigate','seawolf','sub'].includes(kind)){
    const {nearest,speed,driver}=impacts.quay
    assert.ok(nearest>=-1e-5&&nearest<.2&&speed<1&&driver,JSON.stringify(impacts))
    return
  }
  for(const [object,result] of Object.entries(impacts)){
    assert.ok(!result.embedded&&result.touched&&!result.turnedOver&&result.driver,object+' '+JSON.stringify(result))
    assert.equal(result.overlap,0)
    assert.ok(result.loss>0&&result.speed<result.approach)
  }
  assert.ok(impacts.wall.frontZ>=121.5)
  assert.ok(impacts.sedan.otherLoss>0)
  if(kind==='hoverbike'){
    assert.ok(!impacts.pole.fallen&&impacts.pole.gap>0&&impacts.pole.speed===0)
    assert.ok(impacts.fastPole.fallen)
  }else if(kind==='jetpack')assert.ok(!impacts.pole.fallen&&impacts.pole.gap>0&&impacts.pole.speed===0)
  else assert.ok(impacts.pole.fallen)
  if(kind==='tank'){
    assert.ok(Math.abs(service.losses.bullet-16)<1e-6&&Math.abs(service.losses.blast-14)<1e-6)
    assert.ok(impacts.sedan.speed>13&&impacts.sedan.otherSpeed>10)
    assert.ok(impacts.sedan.loss<impacts.sedan.otherLoss/4)
  }
})
