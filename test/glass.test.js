import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {World} from '../sim.js'
import {makeCar} from '../public/cars.js'
import {carShell,traceGlass,traceCar,traceScene,seatPose,vehiclePose,vehicleStats} from '../public/rules.js'
import {flyoverX,bridgeHeight} from '../public/map.js'
import {delta,unpack} from '../public/sync.js'

const kinds=Object.keys(vehicleStats).filter(k=>k!=='bike')
const sedan={kind:'sedan',id:'v0',x:20,y:0,z:-5.28,yaw:Math.PI/2,hp:280,seats:[null,null]}
const from={x:19.92,y:1.48,z:-8.5},forward={x:0,y:0,z:1}
const near=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} vs ${b}`)

function render(model,v,time=1,dt=1/60,seat=-1){
  model.position.copy(v)
  model.rotation.y=v.yaw
  model.userData.update(v,time,dt,10,seat)
  model.updateMatrixWorld(true)
}

test('All 80 panes match rendered triangles on a turning, braking car and break independently',()=>{
  let total=0
  for(const kind of kinds){
    const v={...sedan,kind,yaw:.71,speed:12,spin:.8,accel:-8,steer:.4}
    const model=makeCar(kind),peer=makeCar(kind)
    render(model,v)
    const glass=model.getObjectByName('glass'), pristine=glass.geometry
    const panes=carShell(kind).panes
    let offset=0
    for(const [i,pane] of panes.entries()){
      const index=offset+3*Math.floor(pane.indices.length/6)
      const [a,b,c]=[0,1,2].map(n=>new T.Vector3()
        .fromBufferAttribute(pristine.attributes.position,pristine.index.getX(index+n))
        .applyMatrix4(glass.matrixWorld))
      const point=new T.Triangle(a,b,c).getMidpoint(new T.Vector3())
      const normal=new T.Triangle(a,b,c).getNormal(new T.Vector3())
      const origin=point.clone().addScaledVector(normal,.08)
      const end=point.clone().addScaledVector(normal,-.08)
      const ray=new T.Raycaster(origin,normal.negate(),0,.16)
      const rendered=ray.intersectObject(glass).find(h=>h.point.distanceTo(point)<1e-5)
      const hit=traceGlass(origin,end,[v]).find(h=>h.pane===i)
      assert.ok(rendered&&hit,`${kind} pane ${i}`)
      near(hit.t,rendered.distance)
      near(point.distanceTo(hit),0)
      const damaged={...v,broken:1<<i}
      render(model,damaged)
      assert.equal(glass.geometry.drawRange.count,pristine.index.count-pane.indices.length)
      assert.ok(!ray.intersectObject(glass).some(h=>h.point.distanceTo(point)<1e-5))
      assert.ok(!traceGlass(origin,end,[damaged]).some(h=>h.pane===i))
      assert.equal(peer.getObjectByName('glass').geometry,pristine)
      render(model,v)
      assert.equal(glass.geometry,pristine)
      offset+=pane.indices.length
      total++
    }
    assert.equal(offset,pristine.index.count)
    model.userData.dispose()
    peer.userData.dispose()
  }
  assert.equal(total,80)
  assert.deepEqual(traceGlass(from,{...from,z:1},[{...sedan,kind:'bike'}]),[])
})

test('Each pane is reachable by an outside shot before hitting a solid panel',()=>{
  for(const kind of kinds){
    const v={kind,x:0,y:0,z:0,yaw:0}
    for(const [i,{indices,points}] of carShell(kind).panes.entries()){
      const d=new T.Vector3(i<2?0:[2,3,6].includes(i)?1:-1,0,i<2?i?1:-1:0)
      let reached=false
      for(let j=0;j<indices.length&&!reached;j+=3){
        const target=new T.Vector3()
        for(let k=0;k<3;k++)target.add(new T.Vector3(...points[indices[j+k]]))
        target.divideScalar(3)
        const origin=target.clone().addScaledVector(d,-1.4)
        const limit=Math.min(1.5,traceCar(origin,d,v))
        reached=traceGlass(origin,origin.clone().addScaledVector(d,limit),[v]).some(h=>h.pane===i)
      }
      assert.ok(reached,`${kind} pane ${i}`)
    }
  }
})

test('Door glass follows its moving hinge on both sides and clears its closed position',()=>{
  for(const kind of kinds){
    const model=makeCar(kind)
    for(const seat of [0,1])for(const remaining of [.46,.26,.07]){
      const v={...sedan,kind,accel:-10,speed:8,spin:.9,[seat?'door1':'door0']:remaining}
      render(model,v)
      const hinge=model.getObjectByName('door'+seat)
      const mesh=hinge.children[1],g=mesh.geometry
      const triangle=new T.Triangle(...[0,1,2].map(i=>new T.Vector3()
        .fromBufferAttribute(g.attributes.position,g.index.getX(g.drawRange.start+18+i))
        .applyMatrix4(mesh.matrixWorld)))
      const point=triangle.getMidpoint(new T.Vector3()),n=triangle.getNormal(new T.Vector3())
      const origin=point.clone().addScaledVector(n,-.055),end=point.clone().addScaledVector(n,.055)
      const [hit]=traceGlass(origin,end,[v])
      assert.equal(hit.pane,seat+6)
      near(point.distanceTo(hit),0)
      near(hit.angle,hinge.rotation.y)
      assert.ok(traceCar(origin,n,v)>hit.t)
      assert.deepEqual(traceGlass(origin,end,[{...v,door0:0,door1:0}]),[])
    }
    model.userData.dispose()
  }
})

test('A, B, quarter and C posts stop shots at the rendered trim on both sides of every model',()=>{
  for(const kind of kinds){
    const v={kind,x:0,y:0,z:0,yaw:0}
    const model=makeCar(kind)
    render(model,v)
    const body=model.getObjectByName('coachwork')
    for(const post of carShell(kind).posts)for(const fraction of [.27,.5,.71]){
      const direction=new T.Vector3(-Math.sign(post.x),0,0)
      const origin=new T.Vector3(...post.a).lerp(new T.Vector3(...post.b),fraction).addScaledVector(direction,-2)
      const rendered=new T.Raycaster(origin,direction,0,4).intersectObject(body)[0]
      const limit=traceCar(origin,direction,v)
      near(limit,rendered.distance)
      assert.deepEqual(traceGlass(origin,origin.clone().addScaledVector(direction,limit),[v]),[])
    }
    model.userData.dispose()
  }
})

test('Only glass before the nearest wall, B pillar, pedestrian or passenger can shatter',()=>{
  function cast(o,d,car,actor,expected){
    const {target,end}=traceScene(null,o,d,9,[car],actor?[actor]:[])
    const full=new T.Vector3().copy(o).addScaledVector(d,9)
    const panes=to=>traceGlass(o,to,[car]).map(h=>h.pane)
    assert.ok(panes(full).length>expected.length)
    assert.deepEqual(panes(end),expected)
    return target
  }
  const behindWall={...sedan,x:13,z:-14.5}
  assert.equal(cast({...from,x:12.92},{...forward,z:-1},behindWall,null,[]),undefined)
  const diagonal={x:.235,y:0,z:Math.sqrt(1-.235**2)}
  assert.equal(cast({...from,x:18.78},diagonal,sedan,null,[]),sedan)
  const walker={x:19.92,z:-7.2,y:0,yaw:0,hp:100,id:'a'}
  assert.equal(cast(from,forward,sedan,walker,[]),walker)
  const passenger={...walker,...seatPose(sedan,1),vehicle:sedan.id}
  assert.equal(cast(from,forward,sedan,passenger,[7]),passenger)
  const turning={...sedan,spin:.92,speed:16,accel:8}
  Object.assign(passenger,seatPose(turning,1))
  const actors=[passenger],cars=[turning]
  assert.deepEqual(traceScene(null,from,forward,9,cars.values(),actors.values()),
    traceScene(null,from,forward,9,cars,actors))
})

test('Pistol rounds break the near window, injure a seated frog and leave the far window intact',()=>{
  for(const role of ['driver','passenger','cop']){
    const world=new World(),p=world.add('p1','A')
    const n=world.npcs.find(actor=>actor.role===role&&actor.vehicle)
    const car=world.vehicles.find(v=>v.id===n.vehicle)
    const hp=n.hp,seat=n.seat,side=car.yaw+(seat?-1:1)*Math.PI/2
    const item=world.items.find(row=>row.weapon===2)
    Object.assign(p,{x:item.x,z:item.z})
    world.act(p.id,'equip',2)
    assert.equal(p.weapon,2)
    Object.assign(p,{x:n.x+Math.sin(side)*3.2,z:n.z+Math.cos(side)*3.2})
    world.input(p.id,{yaw:side+Math.PI,pitch:Math.atan2(n.y+.69-1.48,3.2),fire:true,aim:true})
    world.step(1/30)
    assert.ok(n.hp>0&&n.hp<hp&&n.hit>0)
    assert.equal(world.events.find(e=>e.type==='shot'&&e.id===p.id).targetId,n.id)
    assert.deepEqual(world.events.filter(e=>e.type==='glass'&&e.id===car.id).map(e=>e.pane),[7-seat])
    assert.equal(car.broken,1<<(7-seat))
  }
})

test('Seven pellets shatter two panes once, delta and late full snapshots agree until respawn',()=>{
  const world=new World(),p=world.add('p1','A')
  world.step(1/30)
  const v=world.vehicles[0]
  Object.assign(p,{x:from.x,z:from.z,yaw:0,pitch:0,weapon:4,aim:true,protect:0})
  p.inventory[4]={ammo:4,reserve:0}
  const first={...world.snapshot(),full:true}
  const peers=[1,2].map(()=>unpack(structuredClone(first),{}))
  world.attack(p,{fire:true})
  const patch=delta(world.snapshot(),peers[0])
  assert.equal(patch.events.filter(e=>e.type==='shot').length,7)
  const breaks=patch.events.filter(e=>e.type==='glass'&&e.id===v.id)
  assert.deepEqual(breaks.map(e=>e.pane),[7,6])
  assert.ok(breaks[0].z<breaks[1].z)
  for(const event of breaks)near(Math.hypot(event.dx,event.dy,event.dz),1)
  for(const peer of peers)unpack(structuredClone(patch),peer)
  const late={...world.snapshot(),full:true}
  assert.deepEqual(late.events,[])
  peers.push(unpack(late,{}))
  for(const peer of peers)assert.equal(peer.vehicles.get(v.id).broken,192)
  p._.cooldown=0
  world.attack(p,{fire:true})
  assert.ok(!world.events.some(e=>e.type==='glass'&&e.id===v.id))
  assert.equal(v.hp,vehicleStats[v.kind].hp)
  world.dent(v,1000,null)
  assert.equal(v.broken,192)
  assert.equal(v.depleted,true)
  world.carStep(v,1/30)
  assert.equal(v.broken,192)
  // Only public fleet cleanup can recycle an unrepaired, abandoned car.
  v._.abandoned=71
  world.carStep(v,1/30)
  assert.equal(v.hp,vehicleStats[v.kind].hp)
  assert.equal(v.depleted,false)
  const restored=delta(world.snapshot(),peers[0])
  for(const peer of peers)assert.equal(unpack(structuredClone(restored),peer).vehicles.get(v.id).broken,0)
})

test('Masks persist through door animation, fragments move, expire and never replay on join',()=>{
  const model=makeCar('sedan'),glass=model.getObjectByName('glass')
  const original=glass.geometry
  render(model,sedan)
  const damaged={...sedan,broken:1<<7}
  render(model,damaged,1.1,1/60,1)
  assert.equal(model.getObjectByName('door1').visible,true)
  assert.equal(model.getObjectByName('door1').children[1].visible,false)
  assert.equal(model.getObjectByName('door0').children[1].visible,true)
  assert.ok(!model.getObjectByName('glassDebris'))
  model.userData.shatter({pane:7,dx:0,dy:0,dz:1})
  render(model,damaged,1.12)
  const debris=model.getObjectByName('glassDebris')
  assert.ok(debris.visible&&debris.count>1)
  const first=new T.Matrix4(),next=new T.Matrix4()
  debris.getMatrixAt(0,first)
  render(model,damaged,1.18)
  debris.getMatrixAt(0,next)
  assert.ok(!first.equals(next))
  render(model,{...sedan,broken:255},2)
  assert.equal(debris.count,0)
  assert.equal(debris.visible,false)
  assert.equal(glass.visible,false)
  render(model,sedan,2.1)
  assert.equal(glass.visible,true)
  assert.equal(glass.geometry,original)
  model.userData.dispose()
})

test('Body rolls outwards and pitches under acceleration, bike banks inwards, seats follow',()=>{
  const corner={...sedan,yaw:.71,spin:.6,speed:15,accel:-12}
  assert.ok(vehiclePose(corner).pitch>0)
  assert.ok(vehiclePose({...corner,accel:9}).pitch<0)
  assert.ok(vehiclePose(corner).lean>0)
  assert.ok(vehiclePose({...corner,kind:'bike'}).lean<0)
  assert.equal(vehiclePose({...sedan,x:flyoverX,z:72}).pitch,0)
  for(const kind of [...kinds,'bike']){
    const model=makeCar(kind),v={...corner,kind}
    const body=model.getObjectByName('coachwork'),paint=body.material
    const braking={...v,braking:.9}
    render(model,braking)
    assert.ok(vehiclePose(braking).pitch>=vehiclePose(v).pitch)
    assert.notEqual(body.material,paint)
    const {seatY,seatZ,seatX=.49}=vehicleStats[kind]
    for(const seat of [0,1]){
      const point=kind==='bike'?new T.Vector3(0,seatY,seat?-.54:.28):new T.Vector3(seat?-seatX:seatX,seatY,seatZ)
      near(point.applyMatrix4(model.matrixWorld).distanceTo(seatPose(braking,seat)),0)
    }
    render(model,v,2)
    assert.equal(body.material,paint)
    model.userData.dispose()
  }
})

test('Wheel triangles maintain contact on flat roads, uphill, downhill and across the ramp',()=>{
  const p=new T.Vector3(),matrix=new T.Matrix4()
  for(const kind of ['sedan','apex','bike']){
    const model=makeCar(kind),wheels=model.getObjectByName('wheels')
    const pos=wheels.geometry.attributes.position
    for(const z of [-74,74,55])for(const yaw of [0,.8,Math.PI,Math.PI/2]){
      const v={...sedan,kind,x:flyoverX,y:bridgeHeight(z),z,yaw,steer:.8,accel:-13,spin:.67,speed:15}
      render(model,v,1,.05)
      for(let i=0;i<wheels.count;i++){
        wheels.getMatrixAt(i,matrix)
        matrix.premultiply(wheels.matrixWorld)
        let low=Infinity
        for(let j=0;j<pos.count;j++){
          p.fromBufferAttribute(pos,j).applyMatrix4(matrix)
          low=Math.min(low,p.y-bridgeHeight(p.z))
        }
        near(low,0,.005)
      }
    }
    model.userData.dispose()
  }
})

test('Combined roll and dive respect splitter clearance and leave the light pool on the street',()=>{
  const p=new T.Vector3()
  for(const kind of [...kinds,'bike']){
    const model=makeCar(kind)
    const body=model.getObjectByName('coachwork'),light=model.getObjectByName('headlightPool')
    for(const spin of [-1.46,1.46])for(const accel of [-23,18]){
      render(model,{...sedan,kind,spin,accel,speed:19,seats:['driver',null]})
      assert.ok(light.visible)
      const pos=body.geometry.attributes.position
      let low=Infinity
      for(let j=0;j<pos.count;j++){
        p.fromBufferAttribute(pos,j).applyMatrix4(body.matrixWorld)
        low=Math.min(low,p.y)
      }
      assert.ok(low>0,`${kind} ${low}m`)
      for(const [x,y] of [[0,.5],[-.5,-.5],[.5,-.5]])near(p.set(x,y,0).applyMatrix4(light.matrixWorld).y,.018)
    }
    model.userData.dispose()
  }
})

test('Steering turns the front pair, the rear locks under a full skid and rolls again on release',()=>{
  const model=makeCar('sedan'),wheels=model.getObjectByName('wheels')
  const states=()=>Array.from({length:wheels.count},(_,i)=>{
    const m=new T.Matrix4()
    wheels.getMatrixAt(i,m)
    return m
  })
  const parked=states()
  const slide={...sedan,steer:.8,speed:9,braking:1,slip:1}
  render(model,slide,1,1/30)
  const locked=states()
  render(model,{...slide,braking:0,slip:0},1.1,1/30)
  const free=states()
  let fronts=0,rears=0
  for(let i=0;i<wheels.count;i++){
    if(parked[i].elements[14]>0){
      const axle=new T.Vector3(1,0,0).transformDirection(locked[i])
      assert.ok(axle.z/axle.x<-.01)
      fronts++
    }else{
      assert.ok(parked[i].equals(locked[i]))
      assert.ok(!free[i].equals(locked[i]))
      rears++
    }
  }
  assert.equal(fronts,2)
  assert.equal(rears,2)
  model.userData.dispose()
})
