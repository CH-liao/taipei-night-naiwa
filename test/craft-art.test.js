import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {warmCar,makeCar,makeBolt} from '../public/cars.js'
import {craftStats,vehicleStats,seatPose,traceGlass,craftPanes} from '../public/rules.js'
import {person} from '../public/people.js'

const kinds=['heli','jet','boat','hoverbike']
const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`)
const state=kind=>({kind,id:'craft',x:13,y:7,z:19,pitch:.21,bank:-.31,yaw:.73,
  speed:17,rpm:.8,seats:['a','b'],hp:craftStats[kind].hp})
function render(group,v,time=1,dt=1/60){
  group.position.copy(v)
  group.rotation.y=v.yaw
  group.userData.update(v,time,dt,12)
  group.updateMatrixWorld(true)
}

test('Performance coachwork, moving craft and bolts reuse packed geometry under 4 MiB',()=>{
  const buffers=new Set()
  for(const kind of [...Object.keys(vehicleStats),...kinds,'bolt']){
    const create=i=>kind==='bolt'?makeBolt():makeCar(kind,i)
    const model=create(0),other=create(1)
    if(kind!=='bolt')assert.equal(warmCar(kind),warmCar(kind))
    model.children.forEach((m,i)=>{
      const g=m.geometry
      if(!g)return
      assert.equal(other.children[i].geometry,g)
      if(m.name==='coachwork'){
        assert.ok(g.attributes.normal.array instanceof Int16Array)
        assert.ok(g.attributes.uv.array instanceof Uint8Array)
        assert.ok(g.attributes.position.array instanceof Float32Array)
        assert.ok(g.attributes.normal.normalized&&g.attributes.uv.normalized)
      }
      for(const a of [g.index,...Object.values(g.attributes)]){
        if(!a||buffers.has(a.array.buffer))continue
        buffers.add(a.array.buffer)
        assert.ok(a.array.every(Number.isFinite),kind)
      }
    })
    if(vehicleStats[kind]?.performance)assert.equal(model.children.filter(m=>m.visible).length,3)
    model.userData.dispose()
    other.userData.dispose()
  }
  assert.ok([...buffers].reduce((n,b)=>n+b.byteLength,0)<4*1024*1024)
})

test('Craft dimensions match the simulated hulls, including the submerged keel and rotor sweep',()=>{
  for(const kind of kinds){
    const model=makeCar(kind),{w,d,height}=craftStats[kind]
    const box=new T.Box3()
    model.updateMatrixWorld(true)
    for(const part of model.children){
      if(!part.visible||part.name==='mainRotor')continue
      if(['turret','standbyPod'].includes(part.name)){
        const muzzle=new T.Box3().setFromObject(part,true)
        assert.ok(part.name==='turret'?muzzle.max.z>d/2:muzzle.min.z< -d/2,kind)
        continue
      }
      if(part.name!=='coachwork'){box.expandByObject(part,true);continue}
      const g=part.geometry,pt=new T.Vector3()
      assert.ok(g.userData.hullIndices>0)
      for(let i=0;i<g.userData.hullIndices;i++)
        box.expandByPoint(pt.fromBufferAttribute(g.attributes.position,g.index.getX(i)).applyMatrix4(part.matrixWorld))
    }
    for(const [axis,length] of [['x',w],['z',d]]){
      near(box.min[axis],-length/2,.05)
      near(box.max[axis],length/2,.05)
    }
    near(box.min.y,kind==='boat'?-.52:0,.015)
    near(box.max.y,height,.025)
    if(kind==='heli'){
      const sweep=new T.Box3().setFromObject(model.getObjectByName('mainRotor'),true)
      near(sweep.max.x,3.4,.025)
      assert.ok(sweep.min.y>2.5)
    }
    model.userData.dispose()
  }
})

test('Seated players clear both enclosed canopies and follow all six airborne and marine seats',()=>{
  let count=0
  const pilot=person({id:'p1'})
  for(const kind of kinds){
    const model=makeCar(kind),v=state(kind),stats=craftStats[kind]
    const {seatX,seatY,seatZ}=stats
    for(let seat=0;seat<stats.seats;seat++){
      const x=seat?seatX:-seatX
      pilot.userData.update({id:'p1',hp:100,speed:12,vehicle:v.id,action:'drive',kind,seat,
        age:1,weapon:0,yaw:0,pitch:0},1,1/30)
      const bounds=new T.Box3().setFromObject(pilot,true)
      assert.ok(bounds.min.y+seatY>0)
      if(kind==='heli'||kind==='jet'){
        for(const offset of [-.18,0,.18]){
          const point=new T.Vector3(x+offset,seatY+.924,seatZ)
          const ray=new T.Raycaster(point,new T.Vector3(0,1,0),0,1.7)
          const hit=ray.intersectObjects(model.children.filter(m=>m.visible))[0]
          assert.ok(hit&&hit.point.y>seatY+bounds.max.y,`${kind} head clearance`)
        }
      }
      const pose=new T.Matrix4().compose(new T.Vector3().copy(v),
        new T.Quaternion().setFromEuler(new T.Euler(-v.pitch,v.yaw,v.bank,'YXZ')),new T.Vector3(1,1,1))
      const anchor=new T.Vector3(x,seatY,seatZ).applyMatrix4(pose)
      near(anchor.distanceTo(seatPose(v,seat)),0)
      count++
    }
    render(model,v)
    near(model.rotation.x,-v.pitch)
    near(model.rotation.y,v.yaw)
    near(model.rotation.z,v.bank)
    model.userData.dispose()
  }
  assert.equal(count,6)
  pilot.userData.dispose?.()
})

test('All five canopy panels use the rendered triangles, each shatters and restores independently',()=>{
  let count=0
  for(const kind of kinds){
    const model=makeCar(kind),v=state(kind)
    render(model,v)
    const glass=model.getObjectByName('glass'),g=glass?.geometry
    let offset=0
    for(const [i,pane] of craftPanes(kind).entries()){
      const time=1+i
      const index=offset+3*Math.floor(.47*pane.indices.length/3)
      const triangle=new T.Triangle(...[0,1,2].map(j=>new T.Vector3()
        .fromBufferAttribute(g.attributes.position,g.index.getX(index+j)).applyMatrix4(glass.matrixWorld)))
      const point=triangle.getMidpoint(new T.Vector3()),n=triangle.getNormal(new T.Vector3())
      const o=point.clone().addScaledVector(n,-.127),end=point.clone().addScaledVector(n,.127)
      const hit=traceGlass(o,end,[],[v]).find(h=>h.pane===i)
      assert.ok(hit,kind)
      near(point.distanceTo(hit),0)
      const damaged={...v,broken:1<<i}
      assert.ok(!traceGlass(o,end,[],[damaged]).some(h=>h.pane===i))
      model.userData.shatter(hit)
      render(model,damaged,time+.01)
      assert.ok(model.getObjectByName('glassDebris').count>0)
      assert.equal(glass.geometry.drawRange.count,g.index.count-pane.indices.length)
      const ray=new T.Raycaster(o,n,0,.254)
      assert.ok(!ray.intersectObject(glass).some(h=>h.point.distanceTo(point)<1e-5))
      render(model,v,time+1)
      assert.equal(glass.geometry,g)
      assert.equal(model.getObjectByName('glassDebris').count,0)
      offset+=pane.indices.length
      count++
    }
    if(g)assert.equal(offset,g.index.count)
    else assert.equal(kind,'hoverbike')
    model.userData.dispose()
  }
  assert.equal(count,5)
})

test('Propulsion, wheel retraction, wake and bolt exhaust animate and stop with their source',()=>{
  for(const kind of kinds){
    const m=makeCar(kind),v=state(kind)
    const main=m.getObjectByName('mainRotor'),tail=m.getObjectByName('tailRotor')
    const gear=m.getObjectByName('landingGear'),wake=m.getObjectByName('wake')
    const fans=m.getObjectByName('fans'),a=fans?.instanceMatrix.array.slice()
    render(m,v)
    if(main)assert.ok(main.rotation.y>0&&tail.rotation.x<0)
    if(fans)assert.notDeepEqual(fans.instanceMatrix.array,a)
    if(wake)assert.ok(wake.visible)
    for(let i=0;i<80;i++)render(m,v,1+(i+1)/60)
    if(gear)assert.equal(gear.visible,false)
    const rotation=main?.rotation.y
    render(m,{...v,rpm:0,hp:0,y:0},4,1)
    if(main)assert.equal(main.rotation.y,rotation)
    if(gear)assert.equal(gear.visible,true)
    for(const node of m.children)if(node.name.endsWith('Plume')||node.name==='wake')assert.equal(node.visible,false)
    m.userData.dispose()
  }
  const bolt=makeBolt(),plume=bolt.getObjectByName('plume')
  const box=new T.Box3().setFromObject(bolt.getObjectByName('bolt'),true)
  near(box.max.z,.9)
  near(box.min.z,-.9)
  assert.ok(plume.position.z<0)
  bolt.userData.update({},.5,1/60,10)
  assert.notEqual(plume.scale.z,1)
  bolt.userData.dispose()
})
