import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {makeCar,warmCar} from '../public/cars.js'
import {roadSpecs,seatPose,wheelContact} from '../public/rules.js'
import {healthParts,suspension} from '../public/roadside.js'
import {World} from '../sim.js'

const kinds=['apex','viper','nova','gt','sport','rally']
const car=kind=>({kind,x:0,y:0,z:0,yaw:0,hp:roadSpecs[kind].hp,speed:0,seats:['p1',null],...healthParts,_:{}})
const dt=1/30
function changed(a,b){
  let n=0
  for(let i=0;i<a.length;i+=3)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++
  return n
}

test('paint, glass, calipers and upholstery respect the selected model, doors and current repaint',()=>{
  for(const kind of kinds){
    const a=makeCar(kind),b=makeCar(kind),v=car(kind)
    const find=id=>a.getObjectByName(id),body=find('coachwork'),glass=find('glass')
    const stock=warmCar(kind).closedFrame,base=body.material,clear=glass.material
    const rgb=stock.attributes.color.array.slice(),door=find('door1')
    const draw=kit=>a.userData.update({...v,kit},1,dt,2)
    draw(1)
    assert.ok(body.material.reflectivity>base.reflectivity)
    const pearl=body.material
    draw(2)
    assert.ok(body.material.reflectivity<base.reflectivity)
    draw(1)
    assert.equal(body.material,pearl)
    draw(4)
    assert.ok(changed(body.geometry.attributes.color.array,rgb)>180)
    draw(8)
    const calipers=body.geometry.attributes.color.array
    assert.equal(changed(calipers,rgb),144)
    for(let j=0;j<rgb.length;j+=3)if(calipers[j]!==rgb[j])assert.ok(calipers[j]>calipers[j+1]*2)
    draw(256)
    assert.ok(changed(body.geometry.attributes.color.array,rgb)>400)
    draw(128)
    assert.ok(glass.material.opacity>clear.opacity)
    assert.equal(door.children[1].material,glass.material)
    assert.equal(body.geometry,stock)
    v.style=32
    draw(0)
    const paint=body.material,rim=find('wheels').geometry
    draw(509)
    assert.ok(find('touringWing').visible)
    assert.equal(find('wheels').geometry,rim)
    assert.equal(find('touringWing').material,body.material)
    assert.equal(door.children[0].material,body.material)
    assert.equal(body.material.map,paint.map)
    assert.deepEqual(stock.attributes.color.array,rgb)
    assert.equal(b.getObjectByName('coachwork').geometry,stock)
    assert.equal(b.getObjectByName('coachwork').material,base)
    assert.equal(b.getObjectByName('glass').material,clear)
    draw(0)
    assert.equal(glass.material,clear)
    assert.equal(body.material,paint)
    assert.equal(body.geometry,stock)
    assert.equal(find('touringTrim'),undefined)
    assert.ok(find('touringWing').visible)
    v.style=0
    draw(0)
    assert.equal(body.material,base)
    assert.ok(!find('touringWing').visible)
    a.userData.dispose()
    b.userData.dispose()
  }
})

test('splitter and side skirts deform and repair with their host, private buffers are released',()=>{
  for(const kind of kinds){
    const a=makeCar(kind),v=car(kind)
    const part=name=>a.getObjectByName(name),body=part('coachwork')
    const draw=(kit,state)=>a.userData.update({...v,kit,...state},2,dt,3)
    draw(32)
    const lip=part('touringTrim').geometry
    let disposals=0
    const released=()=>disposals++
    lip.addEventListener('dispose',released)
    lip.computeBoundingBox()
    assert.ok(lip.boundingBox.max.z>roadSpecs[kind].d/2)
    draw(64)
    assert.equal(disposals,1)
    const skirts=part('touringTrim').geometry
    skirts.computeBoundingBox()
    assert.ok(skirts.boundingBox.max.x>roadSpecs[kind].w/2)
    assert.ok(skirts.boundingBox.min.x< -roadSpecs[kind].w/2)
    draw(510)
    const trim=part('touringTrim').geometry,panels=body.geometry
    const vertices=trim.attributes.position.array.slice()
    const original=panels.attributes.color.array.slice()
    panels.addEventListener('dispose',released)
    trim.addEventListener('dispose',released)
    draw(510,{damage:{front:.8,left:.5},door1:.36,broken:128,braking:.82})
    const door=part('door1')
    assert.ok(door.visible&&!door.children[1].visible)
    assert.equal(door.children[0].geometry.attributes.position,panels.attributes.position)
    assert.notDeepEqual(vertices,trim.attributes.position.array)
    assert.notDeepEqual(original,panels.attributes.color.array)
    draw(510,{door1:0,ignition:false})
    assert.deepEqual(vertices,trim.attributes.position.array)
    assert.deepEqual(original,panels.attributes.color.array)
    assert.equal(body.geometry,panels)
    assert.equal(part('touringTrim').material,body.material)
    assert.equal(part('glass').geometry,warmCar(kind).closedGlass)
    a.userData.dispose()
    assert.equal(disposals,3)
  }
})

function settle(v,kick=0){
  v._.kick=kick
  const heights=[]
  for(let i=0;i<45;i++){
    v.y=0
    suspension(v,roadSpecs[v.kind],v,1,dt)
    heights.push(v.y)
  }
  return heights
}
test('lowered seats and glass follow the sprung chassis while road and tyre contact stay fixed',()=>{
  for(const kind of kinds){
    const v=car(kind),model=makeCar(kind),driver=seatPose(v,0)
    const updates=kit=>{
      v.kit=kit
      settle(v)
      model.position.copy(v)
      model.userData.update(v,1,dt,2)
      model.updateMatrixWorld(true)
      const glass=model.getObjectByName('glass')
      return new Vector3().fromBufferAttribute(glass.geometry.attributes.position,0).applyMatrix4(glass.matrixWorld)
    }
    const high=updates(0),low=updates(16)
    assert.equal(v.y,-.025)
    assert.ok(Math.abs(high.y-low.y-.025)<1e-6)
    assert.ok(Math.abs(driver.y-seatPose(v,0).y-.025)<1e-6)
    const wheel=model.getObjectByName('wheels')
    for(const [i,axle] of roadSpecs[kind].axles.entries()){
      const m=new Matrix4()
      wheel.getMatrixAt(i,m)
      const center=new Vector3().setFromMatrixPosition(m).applyMatrix4(wheel.matrixWorld)
      assert.ok(Math.abs(center.y-axle[1])<1e-6)
      assert.equal(wheelContact(v,center),i)
    }
    assert.ok(high.distanceTo(updates(0))<1e-6)
    const standard=settle(v,.41)
    v.kit=16384
    const firm=settle(v,.41)
    assert.ok(Math.max(...firm)<Math.max(...standard))
    assert.ok(firm.lastIndexOf(0)===44&&firm.findLastIndex(h=>h!==0)<standard.findLastIndex(h=>h!==0))
    model.userData.dispose()
  }
})

test('performance flags alone and unsupported models keep stock materials and geometry',()=>{
  for(const kind of [...kinds,'gt1','f1','taxi','patrol','suv','sedan','bike']){
    const a=makeCar(kind),body=a.getObjectByName('coachwork'),stock=body.material
    const v=car(kind)
    v.kit=kinds.includes(kind)?0xfe00:511
    settle(v)
    assert.equal(v.y,0)
    a.userData.update(v,1,dt,1)
    assert.equal(body.material,stock)
    assert.equal(body.geometry,warmCar(kind).closedFrame)
    assert.equal(a.getObjectByName('touringTrim'),undefined)
    a.userData.dispose()
  }
})

test('an unoccupied private car settles after delivery, remains at ride height when occupied and returns to stock',()=>{
  const w=new World(),p=w.add('p1','甲')
  const v=w.placeCar(p,'apex',[{x:490,z:-805,yaw:.54}])
  const wait=()=>{for(let i=0;i<45;i++)w.step(dt)}
  v.kit=509
  wait()
  assert.ok(!v.seats.some(Boolean))
  assert.equal(v.y,-.025)
  w.board(p,v,0)
  wait()
  assert.equal(v.y,-.025)
  assert.equal(p.y,seatPose(v,0).y)
  assert.ok(w.leave(p))
  v.kit=0
  wait()
  assert.equal(v.y,0)
  assert.equal(v.spring,0)
})
