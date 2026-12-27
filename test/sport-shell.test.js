import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Matrix4, Raycaster, Vector3} from 'three'
import {makeCar,warmCar} from '../public/cars.js'
import {roadSpecs,traceGlass,traceCar,seatPose} from '../public/rules.js'

const state=kind=>({kind,x:0,y:0,z:0,yaw:0,seats:['p1'],hp:roadSpecs[kind].hp,speed:0})
const expected=['apex','viper','nova','gt','sport','rally','gt1','f1']
const poses=v=>{v.updateMatrixWorld(true);return v}
const at=(x,y,z)=>new Vector3(x,y,z)
const down=at(0,-1,0)

test('eight sports models retain distinct wheel, body and paint sets on the road',()=>{
  const rims=new Set(),panels=new Set(),liveries=new Set()
  for(const kind of expected){
    const v=state(kind),car=makeCar(kind),spec=roadSpecs[kind],model=warmCar(kind)
    // Use an empty, parked car for dimensions so the projected headlight
    // pool on the asphalt is not included in the vehicle silhouette.
    car.userData.update({...v,seats:[]},1,1/60,3)
    const body=car.getObjectByName('coachwork'),wheels=car.getObjectByName('wheels')
    rims.add(wheels.geometry)
    panels.add(body.geometry)
    liveries.add(body.material.map)
    assert.equal(body.geometry,model.closedFrame)
    assert.equal(wheels.count,4)
    poses(car)
    const box=new Box3()
    car.traverseVisible(child=>{
      if(!child.isMesh)return
      box.expandByObject(child,true)
      for(const a of Object.values(child.geometry.attributes))assert.ok(a.array.every(Number.isFinite),kind)
    })
    for(const [axis,diameter] of [['x',spec.w],['z',spec.d]]){
      assert.ok(Math.abs(box.min[axis]+diameter/2)<.055,kind+' min '+axis+' '+box.min[axis])
      assert.ok(Math.abs(box.max[axis]-diameter/2)<.055,kind+' max '+axis+' '+box.max[axis])
    }
    assert.ok(Math.abs(box.min.y)<.003,kind+' ground')
    if(kind!=='rally')assert.ok(box.max.y<1.66,kind+' height '+box.max.y)
    for(const [i,[x,r,z,w]] of spec.axles.entries()){
      const matrix=new Matrix4()
      wheels.getMatrixAt(i,matrix)
      assert.ok(at(x,r,z).distanceTo(new Vector3().setFromMatrixPosition(matrix))<.001)
      assert.ok(Math.abs(new Vector3().setFromMatrixScale(matrix).x-w)<1e-5)
    }
    car.userData.dispose()
  }
  for(const unique of [rims,panels,liveries])assert.equal(unique.size,8)
})

test('digital instruments follow motor data, glass-aware wipers sweep in rain and stop at distance',()=>{
  for(const kind of [...expected,'patrol','taxi','sedan','suv','bike']){
    const v={...state(kind),speed:16,gearIndex:1,motorRpm:0}
    const car=makeCar(kind)
    const update=(time,dist=2)=>car.userData.update(v,time,1/60,dist)
    update(54)
    const panel=car.getObjectByName('cockpitDisplay'),wiper=car.getObjectByName('windscreenWipers')
    assert.ok(panel.visible)
    const oldCount=panel.count,oldSweep=wiper?.instanceMatrix.array.slice()
    v.motorRpm=16000
    update(54.2)
    assert.equal(panel.count,oldCount+14)
    if(!['bike','nova'].includes(kind)){
      v.gearIndex=2
      update(54.25)
      assert.equal(panel.count,oldCount+17)
    }
    if(['f1','bike'].includes(kind))assert.equal(wiper,undefined)
    else {
      assert.ok(wiper.visible)
      assert.notDeepEqual(wiper.instanceMatrix.array,oldSweep)
      v.broken=1
      update(54.3)
      assert.equal(wiper.visible,false)
    }
    v.broken=0
    v.ignition=false
    update(54.4)
    assert.equal(panel.visible,false)
    v.ignition=true
    update(54.5,45)
    assert.equal(panel.visible,false)
    if(wiper)assert.equal(wiper.visible,false)
    car.userData.dispose()
  }
})

test('F1 front wing can be bent, lost and repaired without changing other models',()=>{
  const a=makeCar('f1'),b=makeCar('f1'),v=state('f1')
  const left=a.getObjectByName('frontWing'),right=b.getObjectByName('frontWing')
  for(const damage of [.48,1,0]){
    v.frontWing=damage
    a.userData.update(v,4,1/60,3)
    assert.equal(left.visible,damage!==1)
    assert.equal(left.scale.x<1,damage>0)
    assert.equal(left.geometry,right.geometry)
    assert.ok(right.visible)
    assert.equal(right.scale.x,1)
  }
  a.userData.dispose()
  b.userData.dispose()
})

test('the two central seats differ in canopy, exposed suspension and unoccupied air',()=>{
  for(const kind of ['gt1','f1']){
    const car=poses(makeCar(kind)),v=state(kind),spec=roadSpecs[kind]
    const pilot=seatPose(v,0)
    assert.equal(pilot.x,0)
    assert.equal(spec.seats,1)
    const start=at(0,3,pilot.z),ray=new Raycaster(start,down)
    const body=car.getObjectByName('coachwork')
    const roof=ray.intersectObject(body)[0]
    assert.ok(roof)
    if(kind==='f1'){
      assert.ok(roof.point.y<1)
      assert.equal(traceGlass(start,pilot,[v]).length,0)
      // Suspension inboard of the front wheel is exposed. A ray over
      // the wishbone must miss, but the same shot through rubber must hit.
      assert.equal(traceCar(at(.57,.58,2.85),at(0,0,-1),v)>1.4,true)
      assert.ok(traceCar(at(.86,.45,2.85),at(0,0,-1),v)<1.25)
    }else{
      assert.ok(roof.point.y>pilot.y+.99)
      assert.ok(Math.abs(roof.point.y-(3-traceCar(start,down,v)))<.002)
      assert.equal(traceCar(at(-3,pilot.y+1.32,pilot.z),at(1,0,0),v),Infinity)
      const glass=car.getObjectByName('glass')
      const eye=at(0,pilot.y+.733,pilot.z-.34),o=at(0,eye.y,3)
      const rendered=new Raycaster(o,at(0,0,-1)).intersectObject(glass)[0]
      const [hit]=traceGlass(o,eye,[v])
      assert.ok(rendered&&hit)
      assert.ok(Math.abs(rendered.distance-hit.t)<.0001)
      v.broken=1<<hit.pane
      car.userData.update(v,1,.016,4)
      assert.equal(traceGlass(o,eye,[v]).length,0)
      assert.equal(new Raycaster(o,at(0,0,-1)).intersectObject(glass).length,0)
    }
    car.userData.dispose()
  }
})

test('active aero and steering are per vehicle, while undamaged vertex buffers remain shared',()=>{
  for(const kind of ['apex','f1']){
    const a=makeCar(kind),b=makeCar(kind)
    const part=kind==='apex'?'airBrake':'drsFlap'
    const wing=a.getObjectByName(part),wheel=a.getObjectByName('steeringRim')
    const v=state(kind)
    a.userData.update(v,0,.016,3)
    poses(a)
    const initial=[wing.matrix.clone(),wheel.matrix.clone()]
    Object.assign(v,{steer:.8,speed:55,deploy:1,mode:1})
    for(let i=1;i<60;i++)a.userData.update(v,i/60,1/60,2)
    poses(a)
    assert.ok(wing.visible)
    assert.ok(!wing.matrix.equals(initial[0]))
    assert.ok(!wheel.matrix.equals(initial[1]))
    assert.equal(a.getObjectByName('coachwork').geometry,b.getObjectByName('coachwork').geometry)
    a.userData.dispose();b.userData.dispose()
  }
})
