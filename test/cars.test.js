import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {makeCar,warmCar} from '../public/cars.js'
import {vehicleStats,frontHeight,traceCar} from '../public/rules.js'
import {humanVolumes} from '../public/stance.js'
import {lowSeat} from '../public/seat-posture.js'
import {parked} from '../public/map.js'

test('warm-up, paint changes and opening doors reuse the same indexed streams at every distance',()=>{
  const buffers=new Set()
  for(const [kind,stats] of Object.entries(vehicleStats)){
    const cache=warmCar(kind)
    assert.equal(cache,warmCar(kind))
    const first=makeCar(kind,0),other=makeCar(kind,42)
    const parts=first.children.filter(o=>o.visible)
    assert.equal(parts.length,kind==='bike'?2:3)
    for(const mesh of parts){
      assert.equal(mesh.geometry,other.getObjectByName(mesh.name).geometry)
      const g=mesh.geometry
      for(const attr of [g.index,...Object.values(g.attributes)])buffers.add(attr.array.buffer)
      for(const n of g.attributes.position.array)assert.ok(Number.isFinite(n),kind)
    }
    const body=first.getObjectByName('coachwork')
    assert.equal(body.geometry,cache.closedFrame)
    assert.ok(body.material.envMap.isCubeTexture)
    first.userData.update({speed:3,hp:stats.hp,seats:['p1',null]},1,.016,210)
    assert.equal(body.geometry,cache.closedFrame)
    if(kind!=='bike'){
      first.userData.update({speed:0,hp:stats.hp,seats:['p1',null]},2,.016,3,0)
      for(const [closed,base,key] of [[cache.closedFrame,cache.frame,'panel'],[cache.closedGlass,cache.windows,'pane']]){
        let start=0
        for(const piece of [base,...cache.doors.map(d=>d[key])]){
          assert.equal(piece.index,closed.index)
          assert.equal(piece.attributes.position,closed.attributes.position)
          assert.equal(piece.drawRange.start,start)
          start+=piece.drawRange.count
        }
        assert.equal(start,closed.index.count)
      }
    }
    first.userData.dispose()
    other.userData.dispose()
  }
  assert.ok([...buffers].reduce((n,b)=>n+b.byteLength,0)<4*1024*1024)
})

test('sports cars have different silhouettes, alloy designs, lamp patterns and showroom paint',()=>{
  const rims=new Set(),paints=new Set(),lamps=new Set(),profiles=new Set()
  for(const [kind,s] of Object.entries(vehicleStats)){
    if(!s.performance)continue
    const parkedId=parked.findIndex(p=>p.kind===kind)
    assert.ok(parkedId>=0)
    assert.ok(parked.filter(p=>p.kind===kind).length>=2)
    const car=makeCar(kind,parkedId),body=car.getObjectByName('coachwork')
    rims.add(car.getObjectByName('wheels').geometry)
    paints.add(body.material.map)
    const {uv,position:p}=body.geometry.attributes
    const leds=[]
    for(let i=0;i<uv.count;i++)if(uv.getX(i)>.5&&p.getZ(i)<-s.d/2+.11)leds.push(p.getY(i).toFixed(2))
    assert.ok(leds.length>=4)
    lamps.add(leds.join(','))
    profiles.add([s.seatZ,s.roof,...s.pillars].join(','))
    car.userData.dispose()
  }
  for(const features of [rims,paints,lamps,profiles])assert.equal(features.size,6)
})

test('the bonnet falls to the simulated nose height and the actual roof clears both heads',()=>{
  for(const [kind,tip] of Object.entries(frontHeight)){
    const v=vehicleStats[kind],car=makeCar(kind)
    const body=car.getObjectByName('coachwork')
    car.updateMatrixWorld(true)
    const start=v.seatZ+v.pillars[1]
    let previous=v.belt
    for(const t of [.15,.55,.94,.999]){
      const origin=new Vector3(0,4,start+t*(v.d/2-.17-start)),dir=new Vector3(0,-1,0)
      const y=new Raycaster(origin,dir).intersectObject(body)[0].point.y
      assert.ok(y<previous,kind)
      const simulated=4-traceCar(origin,dir,{kind,x:0,y:0,z:0,yaw:0})
      if(kind!=='rally'||t!==.55)assert.ok(Math.abs(y-simulated)<.023,kind)
      previous=y
    }
    assert.ok(Math.abs(previous-tip)<.001,kind)
    for(const side of [-1,1])for(const dz of [-.18,0,.18]){
      const fit=lowSeat(kind),head=humanVolumes({kind,seat:side>0?0:1,hp:100,vehicle:'car',yaw:0,pitch:0,action:'drive'})[0]
      const origin=new Vector3(side*(v.seatX??.49),v.seatY+(fit?head.y+head.ry:1.1),v.seatZ+(fit?head.z:0)+dz)
      const roof=new Raycaster(origin,new Vector3(0,1,0)).intersectObject(body)[0]
      assert.ok(roof.point.y>v.seatY+(fit?head.y+head.ry+.07:1.32),kind)
      if(fit){
        const carPose={kind,x:0,y:0,z:0,yaw:0}
        assert.ok(Math.abs(traceCar(origin,new Vector3(0,1,0),carPose)-roof.distance)<.001,kind)
        assert.equal(traceCar(new Vector3(-3,v.seatY+1.32,origin.z),new Vector3(1,0,0),carPose),Infinity,kind)
      }
    }
    car.userData.dispose()
  }
})

test('parked wheels skip GPU updates, and damage shuts the doors and removes the live paint and lamps',()=>{
  const car=makeCar('viper'),body=car.getObjectByName('coachwork')
  const wheels=car.getObjectByName('wheels'),paint=body.material
  const state={hp:200,yaw:0,speed:0,seats:['p1',null]}
  const initial=wheels.instanceMatrix.version
  for(let i=0;i<30;i++)car.userData.update(state,i/60,1/60,4)
  assert.equal(wheels.instanceMatrix.version,initial)
  car.userData.update({...state,speed:10,yaw:.1},1,.016,4)
  assert.ok(wheels.instanceMatrix.version>initial)
  car.userData.update(state,2,.016,4,0)
  assert.ok(car.getObjectByName('door0').visible)
  car.userData.update({...state,hp:0},2.1,.016,4)
  assert.equal(car.getObjectByName('door0').visible,false)
  assert.notEqual(body.material,paint)
  assert.ok(!body.material.emissiveMap)
  car.userData.update(state,3,.016,4)
  assert.equal(body.material,paint)
  car.userData.dispose()
})
