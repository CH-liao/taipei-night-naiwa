import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster,Triangle} from 'three'
import {World} from '../sim.js'
import {garage} from '../public/map.js'
import {newRoad} from '../public/utility-data.js'
import {makeCar,warmCar} from '../public/cars.js'
import {traceGlass,traceCar,doorAngle} from '../public/rules.js'
import {unpack,wireNumber} from '../public/sync.js'

const dt=1/30,kinds=['falcon','tractor','storm','salvo','mammoth','military','armored','semi','firetruck','ambulance']
const state=kind=>({kind,hp:200,x:0,y:0,z:0,yaw:0,speed:0,seats:Array(newRoad[kind].seats).fill(null)})
function tick(g,v){
  g.userData.update(v,0,dt,3)
  g.updateMatrixWorld(true)
}

test('All swinging cab doors uncover their own opening, preserve the opposite panel and use shared vertex buffers',()=>{
  assert.deepEqual(Object.keys(newRoad).filter(k=>newRoad[k].cab),kinds)
  for(const kind of kinds){
    const g=makeCar(kind),model=warmCar(kind),s=newRoad[kind],c=s.cab
    const frame=g.getObjectByName('coachwork'),glass=g.getObjectByName('glass')
    for(let i=0;i<c.count;i++){
      const side=i&1?1:-1,hinge=g.getObjectByName('door'+i)
      const back=i<2?c.doorStart:c.quarter,front=i<2?c.doorEnd:c.doorStart
      const origin=new Vector3(side*(c.hingeX+.21),(c.base+s.belt)*.5,(front+back)*.5)
      const dir=new Vector3(-side,0,0)
      const ray=new Raycaster(origin,dir,0,.43)
      const v=state(kind)
      tick(g,v)
      assert.equal(frame.geometry,model.closedFrame)
      assert.ok(ray.intersectObject(frame).length)
      assert.ok(traceCar(origin,dir,v)<.26)
      v['door'+i]=.25
      v.kit=129
      tick(g,v)
      assert.ok(hinge.visible)
      assert.equal(hinge.rotation.y,doorAngle(.25,i,v))
      assert.equal(g.getObjectByName('door'+(i^1)).rotation.y,0)
      assert.ok(traceCar(origin,dir,v)>1,kind+' open aperture')
      const all=[]
      g.traverseVisible(m=>{if(m.isMesh)all.push(m)})
      assert.equal(ray.intersectObjects(all,false).length,0,kind+' '+i+' trim in opening')
      const [panel,window]=hinge.children
      assert.equal(panel.geometry.attributes.position,frame.geometry.attributes.position)
      assert.equal(panel.geometry.index,model.closedFrame.index)
      assert.equal(window.geometry.attributes.position,model.closedGlass.attributes.position)
      assert.equal(window.material,glass.material)
      assert.equal(window.material.opacity,.69)
      assert.equal(panel.material,frame.material)
      tick(g,{...v,damage:{right:.51,left:.81}})
      assert.notEqual(frame.geometry.attributes.position,model.closedFrame.attributes.position)
      assert.equal(panel.geometry.attributes.position,frame.geometry.attributes.position)
      tick(g,{...v,roll:1})
      assert.equal(hinge.visible,false)
      assert.equal(frame.geometry,model.closedFrame)
      assert.equal(glass.geometry,model.closedGlass)
    }
    g.userData.dispose()
  }
})

test('Glass moves with the cab door, takes hits at the visible triangles, breaks once and leaves the fixed quarter glass',()=>{
  for(const kind of kinds){
    const g=makeCar(kind),c=newRoad[kind].cab,model=warmCar(kind)
    const fixed=g.getObjectByName('glass')
    for(let i=0;i<c.count;i++){
      const v={...state(kind),['door'+i]:.26,['limit'+i]:1.19}
      tick(g,v)
      const pane=i+1,window=g.getObjectByName('door'+i).children[1]
      const {drawRange,index,attributes}=window.geometry
      const tri=new Triangle(...[0,1,2].map(j=>new Vector3()
        .fromBufferAttribute(attributes.position,index.getX(drawRange.start+j)).applyMatrix4(window.matrixWorld)))
      const center=tri.getMidpoint(new Vector3()),normal=tri.getNormal(new Vector3())
      const start=center.clone().addScaledVector(normal,-.071),end=center.clone().addScaledVector(normal,.071)
      const hit=traceGlass(start,end,[v],[]).find(h=>h.pane===pane)
      assert.ok(hit&&center.distanceTo(hit)<1e-5)
      assert.equal(hit.angle,doorAngle(.26,i,v))
      assert.equal(traceGlass(start,end,[state(kind)],[]).length,0)
      g.userData.shatter(hit)
      g.userData.update(v,.03,dt,4)
      assert.ok(g.getObjectByName('glassDebris').count>0)
      const broken={...v,broken:1<<pane}
      tick(g,broken)
      assert.equal(window.visible,false)
      assert.ok(!traceGlass(start,end,[broken],[]).some(h=>h.pane===pane))
      const visible=model.panes.filter((_,i)=>!i||i>c.count).reduce((n,q)=>n+q.indices.length,0)
      assert.equal(fixed.geometry.drawRange.count,visible)
      tick(g,{...broken,['door'+i]:0})
      assert.equal(fixed.geometry.drawRange.count,model.closedGlass.index.count-model.panes[pane].indices.length)
    }
    g.userData.dispose()
  }
})

test('Boarding and leaving trigger only the matching cab side. Late join and the server agree on its angle',()=>{
  for(const kind of kinds){
    const w=new World(),p=w.add('p','甲')
    Object.assign(p,{x:garage.x,y:0,z:garage.z+2,money:1e6})
    w.act(p.id,'order',kind)
    const v=w.vehicles.find(v=>v.owner===p.id)
    Object.assign(v,{x:16,y:0,z:0,yaw:Math.PI/2})
    for(let seat=0;seat<v.seats.length;seat++){
      w.board(p,v,seat)
      const i=seat^1,key='door'+i
      assert.equal(p.vehicle,v.id)
      if(kind==='ambulance'&&seat===2){
        assert.ok(!v[key]&&!v.door0&&!v.door1)
        continue
      }
      assert.equal(v[key],.49)
      assert.ok(!v['door'+(i^1)])
      for(let t=0;t<5;t++)w.carStep(v,dt)
      const client={}
      unpack(JSON.parse(JSON.stringify({...w.snapshot(),full:true},wireNumber)),client)
      const peer=client.vehicles.get(v.id)
      assert.ok(Math.abs(doorAngle(v[key],i,v))>.25)
      assert.ok(Math.abs(doorAngle(v[key],i,v)-doorAngle(peer[key],i,peer))<.01)
      for(let t=0;t<15;t++)w.carStep(v,dt)
      assert.equal(v[key],0)
      assert.ok(w.leave(p))
      assert.equal(v[key],.49)
      for(let t=0;t<16;t++)w.carStep(v,dt)
      assert.equal(v[key],0)
    }
  }
})

test('A parked vehicle limits the adjacent cab door without restricting the opposite side',()=>{
  for(const kind of kinds){
    const w=new World(),v={...state(kind),x:16,yaw:Math.PI/2}
    const c=newRoad[kind].cab
    w.vehicles.push(v)
    assert.equal(w.doorLimit(v,1),1.31)
    w.vehicles.push({...v,kind:'sedan',x:16+c.doorStart,z:-c.hingeX-1.45})
    w.openDoor(v,1)
    w.openDoor(v,0)
    assert.ok(v.limit1>0&&v.limit1<.4)
    assert.equal(v.limit0,1.31)
    w.openDoor(v,1,true)
    assert.equal(v.door1,0)
    assert.equal(v.stuck1,.33)
    const g=makeCar(kind)
    tick(g,{...v,stuck1:.16})
    assert.ok(Math.abs(g.getObjectByName('door1').rotation.y)<=.095)
    g.userData.dispose()
  }
})
