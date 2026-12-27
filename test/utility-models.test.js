import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {newRoad} from '../public/utility-data.js'
import {buildUtility,makeUtility} from '../public/utility-models.js'
import {makeCar,warmCar} from '../public/cars.js'
import {traceGlass,seatPose} from '../public/rules.js'

const state=kind=>({kind,hp:newRoad[kind].hp,x:1,y:0,z:1,yaw:0,seats:['guest'],speed:0})
const tick=(g,v,t=1)=>{g.position.copy(v);g.rotation.y=v.yaw;g.userData.update(v,t,1/30,7);g.updateMatrixWorld(true)}

test('The utility fleet shares immutable geometry but has independent drivers, wheels and mechanisms',()=>{
  const frames=new Set(),buffers=new Set()
  for(const [kind,s] of Object.entries(newRoad)){
    const model=warmCar(kind),g=makeCar(kind),other=makeCar(kind,19)
    assert.equal(model,warmCar(kind))
    assert.equal(g.getObjectByName('coachwork').geometry,model.closedFrame)
    frames.add(model.closedFrame)
    const v=state(kind)
    tick(g,v)
    const wheels=g.getObjectByName('wheels')
    if(!s.noTyres){
      assert.equal(wheels.count,s.axles.length)
      const matrix=new T.Matrix4()
      for(const [i,[x,r,z]] of s.axles.entries()){
        wheels.getMatrixAt(i,matrix)
        assert.ok(new T.Vector3().setFromMatrixPosition(matrix).distanceTo(new T.Vector3(x,r,z))<.0001,kind)
      }
    }
    g.traverse(o=>{
      if(!o.geometry)return
      const geo=o.geometry
      for(const attr of [geo.index,...Object.values(geo.attributes)]){
        if(!attr||buffers.has(attr.array.buffer))continue
        assert.ok(attr.array.every(Number.isFinite),kind+' '+o.name)
        buffers.add(attr.array.buffer)
      }
    })
    const signature=wheels?.instanceMatrix.array.slice()
    tick(g,{...v,speed:18,steer:.55,spin:.26,accel:1.6,mode:1,deploy:.9,hitch:.31,boom:.1,elbow:-.42,bucket:.3})
    if(wheels)assert.notDeepEqual(signature,wheels.instanceMatrix.array,kind)
    g.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),kind+' '+o.name))
    tick(g,{...v,damage:{front:.6,left:.3},lightsBroken:1})
    assert.equal(other.getObjectByName('coachwork').geometry,model.closedFrame)
    tick(g,v)
    assert.equal(g.getObjectByName('coachwork').geometry,model.closedFrame)
    g.userData.dispose()
    other.userData.dispose()
  }
  assert.equal(frames.size,18)
})

test('Driver eye rays clear the static coachwork and individual windows match ballistic surfaces',()=>{
  for(const [kind,s] of Object.entries(newRoad)){
    const v=state(kind),g=makeCar(kind),model=warmCar(kind)
    tick(g,v)
    const eye=new T.Vector3().copy(seatPose(v,0))
    eye.y+=1.06
    const ray=new T.Raycaster(eye,new T.Vector3(0,0,1),0,s.d/2-s.seatZ+.06)
    const obstacle=ray.intersectObject(g.getObjectByName('coachwork'))[0]
    assert.ok(!obstacle,kind+' driver facing '+obstacle?.point.toArray())
    const glass=g.getObjectByName('glass')
    let offset=0
    for(const [i,pane] of model.panes.entries()){
      const geo=model.closedGlass,index=offset+3*Math.floor(.51*pane.indices.length/3)
      const tri=new T.Triangle(...[0,1,2].map(j=>new T.Vector3()
        .fromBufferAttribute(geo.attributes.position,geo.index.getX(index+j)).applyMatrix4(glass.matrixWorld)))
      const p=tri.getMidpoint(new T.Vector3()),n=tri.getNormal(new T.Vector3())
      const a=p.clone().addScaledVector(n,-.071),b=p.clone().addScaledVector(n,.071)
      const hit=traceGlass(a,b,[v],[]).find(h=>h.pane===i)
      assert.ok(hit&&p.distanceTo(hit)<.0001,kind+' pane '+i)
      const damaged={...v,broken:1<<i}
      assert.ok(!traceGlass(a,b,[damaged],[]).some(h=>h.pane===i))
      tick(g,damaged)
      assert.equal(glass.geometry.drawRange.count,geo.index.count-pane.indices.length)
      tick(g,v)
      assert.equal(glass.geometry,geo)
      offset+=pane.indices.length
    }
    g.userData.dispose()
  }
})

test('Road equipment responds to the synchronized state at its own pivots',()=>{
  for(const [kind,changes,name] of [
    ['tank',{turret:.8},'turret'],['apc',{deploy:.9},'ramp'],['semi',{hitch:.22},'trailer'],
    ['bus',{deploy:.75},'doorFront'],['firetruck',{deploy:.8},'ladder'],
    ['ambulance',{deploy:1},'medicalDoor'],['excavator',{boom:.32,elbow:.7,bucket:-.9},'bucket'],
    ['dragster',{deploy:.95,speed:42},'parachute']
  ]){
    const v=state(kind),g=makeUtility(kind,0,buildUtility(kind))
    tick(g,v)
    const moving=g.getObjectByName(name),first=moving.matrixWorld.clone()
    tick(g,{...v,...changes},1.1)
    assert.ok(!first.equals(moving.matrixWorld),kind)
    g.userData.dispose()
  }
})

test('Cash cases are visible only with a loaded van and the rear vault open',()=>{
  const kind='armored',v=state(kind),g=makeUtility(kind,0,buildUtility(kind))
  const cash=g.getObjectByName('cash')
  for(const load of [0,1])for(const deploy of [0,1]){
    tick(g,{...v,load,deploy})
    assert.equal(cash.visible,!!(load&&deploy))
    if(!cash.visible)continue
    const ray=new T.Raycaster(new T.Vector3(.47,1.33,-6),new T.Vector3(0,0,1))
    for(const name of ['vaultA','vaultB','coachwork']){
      const first=ray.intersectObjects([g.getObjectByName(name),cash])[0]
      assert.equal(first?.object?.name,'cash')
    }
  }
  g.userData.dispose()
})
