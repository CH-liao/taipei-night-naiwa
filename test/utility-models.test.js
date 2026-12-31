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
  assert.equal(frames.size,24)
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

test('Distant wheels and tracks cost less without mutating near instances, contact or joint state',()=>{
  for(const [kind,s] of Object.entries(newRoad)){
    if(s.noTyres&&!s.tracks)continue
    const v=state(kind),near=makeCar(kind),far=makeCar(kind)
    const names=s.tracks?['tracks','bogies']:s.trailer?['wheels','trailerWheels']:['wheels']
    const update=distance=>far.userData.update(v,.25,1/30,distance)
    near.userData.update(v,.25,1/30,1)
    for(const name of names){
      const a=near.getObjectByName(name),b=far.getObjectByName(name)
      const full=a.geometry,contact=a.instanceMatrix.array.slice()
      update(45)
      const simple=b.geometry
      assert.ok(simple.index.count<full.index.count*.4,kind+' '+name)
      assert.equal(a.geometry,full)
      assert.equal(b.count,a.count)
      assert.deepEqual(b.instanceMatrix.array,contact)
      update(s.tracks?32:28)
      assert.equal(b.geometry,simple)
      update(6)
      assert.equal(b.geometry,full)
      assert.deepEqual(b.instanceMatrix.array,contact)
    }
    near.userData.dispose()
    far.userData.dispose()
  }
})

test('Amphibious, tactical and trail tyres have staggered tread and share a low-gloss material slot',()=>{
  for(const kind of ['amphibian','military','apc','buggy','dirtbike']){
    const {position,uv}=warmCar(kind).tyres.attributes
    const rows=[0,0,0]
    for(let i=0;i<position.count;i++){
      const radius=Math.hypot(position.getY(i),position.getZ(i))
      if(radius<.994)continue
      assert.ok(radius<1.001)
      assert.ok(Math.abs(uv.getX(i)-.35)<.003,kind)
      assert.ok(Math.abs(uv.getY(i)-.1)<.003,kind)
      rows[1+Math.round(position.getX(i)*3)]++
    }
    assert.ok(rows.every(count=>count>30),kind+' tread rows '+rows)
  }
})

test('All 24 field, heavy and racing vehicles support pearl and matte. Only the 20 glass models accept tint',()=>{
  const clear=[]
  for(const kind of Object.keys(newRoad)){
    const g=makeCar(kind),other=makeCar(kind),v=state(kind)
    const frame=g.getObjectByName('coachwork'),glass=g.getObjectByName('glass')
    const stock=frame.material,original=glass?.material
    if(glass)clear.push(kind)
    tick(g,{...v,kit:129})
    const pearl=frame.material
    assert.equal(pearl.shininess,159,kind)
    assert.equal(pearl.reflectivity,.55)
    if(glass){
      assert.equal(glass.material.opacity,.69,kind)
      assert.equal(other.getObjectByName('glass').material,original)
      const tint=glass.material
      tick(g,{...v,kit:130,broken:1})
      assert.equal(glass.material,tint)
    }
    tick(g,{...v,kit:2,braking:.92,damage:{front:.61}})
    assert.equal(frame.material.shininess,9,kind)
    assert.equal(frame.material.reflectivity,.032)
    assert.equal(glass?.material,original)
    tick(g,{...v,kit:1})
    assert.equal(frame.material,pearl)
    assert.equal(other.getObjectByName('coachwork').material,stock)
    tick(g,v)
    assert.equal(frame.material,stock)
    g.userData.dispose()
    other.userData.dispose()
  }
  assert.deepEqual(clear.sort(),['falcon','tractor','storm','salvo','mammoth','fang','amphibian','hovercar','military','armored','apc','tank','semi','bus','firetruck',
    'ambulance','excavator','superbike','motogp','dragster'].sort())
})

test('Front and rear signals respect damage, mode and phase. The rain stroke follows server time',()=>{
  for(const kind of Object.keys(newRoad)){
    const g=makeCar(kind),v=state(kind),frame=g.getObjectByName('coachwork'),stock=frame.material
    tick(g,{...v,blink:3,beam:2},.14)
    const lights=g.getObjectByName('roadSignals')
    assert.equal(lights.count,kind==='semi'?6:4,kind)
    assert.ok(frame.material.emissive.r>stock.emissive.r)
    tick(g,{...v,blink:3,beam:0,lightsBroken:5},.18)
    assert.equal(lights.count,kind==='semi'?3:2)
    assert.equal(frame.material.emissiveMap.image.data[20],0)
    assert.notEqual(stock.emissiveMap.image.data[20],0)
    tick(g,{...v,blink:3},.51)
    assert.equal(lights.visible,false)
    tick(g,{...v,braking:1,speed:-4},.55)
    assert.equal(lights.count,kind==='semi'?8:newRoad[kind].bike?2:4)
    const wiper=['falcon','tractor','storm','salvo','mammoth','amphibian','military','apc','armored','semi','bus','firetruck','ambulance','excavator'].includes(kind)
    g.userData.update(v,1,.016,5,-1,54)
    assert.equal(lights.count,wiper?4:0,kind)
    if(wiper){
      const pos=lights.instanceMatrix.array.slice()
      g.userData.update(v,1,.016,5,-1,54.05)
      assert.notDeepEqual(pos,lights.instanceMatrix.array)
      g.userData.update({...v,broken:1},1,.016,5,-1,54.05)
      assert.equal(lights.visible,false)
    }
    tick(g,{...v,blink:3,hp:0},.14)
    assert.equal(lights.visible,false)
    g.userData.dispose()
  }
})

test('Braking hard heats moving discs. Coasting cools them. Track links never spawn discs',()=>{
  for(const kind of ['dirtbike','firetruck','dragster','tank','hovercar']){
    const g=makeCar(kind),v=state(kind)
    for(let i=0;i<30;i++)tick(g,{...v,speed:29,braking:.96},i/30)
    const ring=g.getObjectByName('brakeHeat')
    if(newRoad[kind].noTyres)assert.ok(!ring)
    else{
      assert.ok(ring.visible)
      assert.ok(ring.instanceMatrix.array.every(Number.isFinite))
      for(let i=0;i<180;i++)tick(g,v,1+i/30)
      assert.equal(ring.visible,false)
    }
    g.userData.dispose()
  }
})

test('Each buggy spring spans the current wheel and its own fixed upper mount, even after a puncture',()=>{
  const kind='buggy',v=state(kind),g=makeCar(kind)
  const wheels=g.getObjectByName('wheels'),springs=g.getObjectByName('shockSprings')
  const wheel=new T.Matrix4(),coil=new T.Matrix4()
  const heights=changes=>{
    tick(g,{...v,...changes})
    return newRoad[kind].axles.map(([x,,z],i)=>{
      wheels.getMatrixAt(i,wheel)
      springs.getMatrixAt(i,coil)
      const base=new T.Vector3().setFromMatrixPosition(wheel)
      const tip=new T.Vector3(Math.sign(x)*.519,1.14,z*.805)
      assert.ok(new T.Vector3().applyMatrix4(coil).distanceTo(base)<1e-6)
      assert.ok(new T.Vector3(0,0,1).applyMatrix4(coil).distanceTo(tip)<1e-6)
      return base.y
    })
  }
  const initial=heights({}),left=heights({punctures:1,pressure:[0,1,1,1]}),right=heights({punctures:2,pressure:[1,0,1,1]})
  assert.ok(left[0]<initial[0]&&right[1]<initial[1])
  assert.deepEqual(left.slice(1),initial.slice(1))
  assert.equal(right[0],initial[0])
  assert.deepEqual(right.slice(2),initial.slice(2))
  heights({speed:12,steer:.87,spin:.4,spring:.062,braking:1})
  assert.deepEqual(heights({}),initial)
  g.userData.dispose()
})

test('All three hydraulic rod ends stay pinned as the excavator slews and folds',()=>{
  const kind='excavator',v=state(kind),g=makeCar(kind)
  const point=(node,...p)=>g.getObjectByName(node).localToWorld(new T.Vector3(...p))
  for(const q of [-1,-.4,0,.45,1]){
    tick(g,{...v,yaw:.7,boom:.41*q,elbow:-.72*q,bucket:1.15*q,turret:2.3*q})
    assert.ok(point('piston',0,0,1).distanceTo(point('boom',-.29,-.223,1.377))<1e-6)
    assert.ok(point('foldRod',0,0,1).distanceTo(point('elbow',0,0,-.478))<1e-6)
    assert.ok(point('bucketRod',0,0,1).distanceTo(point('bucket',.232,-.271,-.371))<1e-6)
  }
  g.userData.dispose()
})

test('Scuffed paint and folded mirrors use a damaged copy. Repairs restore the original buffers',()=>{
  for(const kind of ['military','bus','ambulance']){
    const v=state(kind),g=makeCar(kind),frame=g.getObjectByName('coachwork')
    const original=frame.geometry,raw=original.attributes.position,uv=original.attributes.uv
    tick(g,{...v,damage:{front:.9,right:.98}})
    const changed=frame.geometry.attributes
    let scuffs=0,folds=0
    for(let i=0;i<raw.count;i++){
      if(changed.uv.array[2*i]===11&&uv.array[2*i]===32)scuffs++
      if(raw.getX(i)>newRoad[kind].w*.5&&raw.getY(i)>newRoad[kind].belt+.052&&changed.position.getX(i)<raw.getX(i)-.08)folds++
    }
    assert.ok(scuffs>0,kind+' paint')
    assert.ok(folds>0,kind+' mirror')
    tick(g,v)
    assert.equal(frame.geometry,original)
    g.userData.dispose()
  }
})
