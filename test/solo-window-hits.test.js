import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Triangle} from 'three'
import {World} from '../sim.js'
import {ShotHistory} from '../lag.js'
import {absorption,paneHits} from '../mounted-guns.js'
import {direction} from '../public/gunnery.js'
import {makeCar} from '../public/cars.js'
import {craftPanes,carShell,fleetSpecs,craftSpecs,vehicleStats,traceGlass,traceCar,seatPose,eyeHeight} from '../public/rules.js'

const windows=k=>vehicleStats[k]&&k!=='bike'?carShell(k).panes:craftPanes(k)
const kinds=Object.keys(fleetSpecs).filter(k=>windows(k).length)
const body=kind=>({id:'v',kind,x:0,y:60,z:0,yaw:0,hp:fleetSpecs[kind].hp,seats:['n'],
  damage:{front:0,left:0,right:0,rear:0},broken:0,speed:0,spin:0,lateral:0,_:{}})
const triangle=(pane,j)=>new Triangle(...[0,1,2].map(k=>new Vector3(...pane.points[pane.indices[j+k]])))

// Find a real clear shot through one of the rendered triangles. Keep the
// test range above street furniture and fire with the ordinary attack code.
function clearShot(w,p,v,n){
  const centre=new Vector3(n.x,n.y+.84,n.z)
  for(const pane of windows(v.kind)){
    for(let j=0;j<pane.indices.length;j+=3){
      const point=triangle(pane,j).getMidpoint(new Vector3()).add(v)
      const d=centre.clone().sub(point).normalize()
      const o=point.clone().addScaledVector(d,-2)
      const yaw=Math.atan2(d.x,d.z),pitch=Math.asin(d.y)
      const {target,end,part}=w.trace(p,o,direction(yaw,pitch),50)
      if(target!==n)continue
      const hits=traceGlass(o,end,[v])
      if(!hits.length)continue
      Object.assign(p,{x:o.x,y:o.y-eyeHeight(p),z:o.z,yaw,pitch,weapon:2,aim:true,protect:0,reload:0})
      return {hits,part}
    }
  }
  assert.fail('No exposed glass for '+v.kind)
}
test('Standard panes halve the first shot while the Kraken pressure canopy shields occupants',t=>{
  const w=new World(),p=w.add('p','測試員')
  t.mock.method(Math,'random',()=>.5)
  assert.equal(kinds.length,55)
  for(const kind of kinds){
    const v=body(kind)
    const seat={...seatPose(v,0),seat:0,hp:100,role:'driver',id:'n',kind,vehicle:v.id,protect:0}
    const rider=()=>{
      const n={...seat,_:{}}
      w.npcs=[n];w.actors=[p,n]
      return n
    }
    w.vehicles=craftSpecs[kind]?[]:[v]
    w.craft=craftSpecs[kind]?[v]:[]
    const n=rider(),{hits,part}=clearShot(w,p,v,n)
    const base=w.directDamage(n,part,2,0)*absorption(v,'crew')
    const canopy=kind==='kraken'&&hits.some(h=>h.pane===0)
    for(const scale of canopy?[0,0]:[.5,1]){
      // Reset only the NPC, to compare equal HP and posture on the same ray.
      const target=rider()
      w.events=[];p.inventory[2].ammo=12;p._.cooldown=0
      w.attack(p,{fire:true})
      assert.equal(100-target.hp,Math.ceil(base*scale),kind)
      assert.equal(w.events.find(e=>e.type==='shot')?.targetId,target.id,kind)
      assert.deepEqual(w.events.filter(e=>e.type==='glass').map(e=>e.pane),
        scale===1?[]:hits.filter(h=>!canopy||h.pane!==0).map(h=>h.pane),kind)
      assert.equal(v.hp,fleetSpecs[kind].hp,kind)
    }
  }
})

test('Every pane has a reachable exterior, its own bit and one break event',()=>{
  let count=0
  for(const kind of kinds){
    const v=body(kind),seat=seatPose(v,0),centre=new Vector3(seat.x,seat.y+.84,seat.z)
    for(const [index,pane] of windows(kind).entries()){
      let found=false
      for(let j=0;j<pane.indices.length&&!found;j+=3){
        const tri=triangle(pane,j),point=tri.getMidpoint(new Vector3()).add(v)
        const normal=tri.getNormal(new Vector3())
        if(normal.length()<.1)continue
        if(normal.dot(point.clone().sub(centre))<0)normal.negate()
        for(const d of [normal.negate(),centre.clone().sub(point).normalize()]){
          const o=point.clone().addScaledVector(d,-2)
          if(traceCar(o,d,v)<=2.001)continue
          const start=point.clone().addScaledVector(d,-.001),end=point.clone().addScaledVector(d,.001)
          if(!traceGlass(start,end,[v]).some(h=>h.pane===index))continue
          const w={events:[]}
          const fire=()=>paneHits(w,start,end,[v],{target:{vehicle:v.id}})
          if(kind==='kraken'&&index===0){
            for(let n=0;n<20;n++){
              assert.equal(fire(),0)
              assert.equal(w.events.length,0)
              assert.equal(v.canopyHits,n+1)
            }
            assert.equal(fire(),0)
          }else assert.equal(fire(),.5,kind)
          assert.equal(fire(),1,kind)
          assert.deepEqual(w.events.map(e=>e.pane),[index],kind)
          assert.ok(v.broken&(1<<index))
          found=true
          count++
          break
        }
      }
      assert.ok(found,kind+' pane '+index)
    }
    assert.equal(v.broken,2**windows(kind).length-1,kind)
  }
  assert.equal(count,270)
})

test('One salvo breaks each face once. Other riders and passers-by receive no cabin modifier',()=>{
  const v=body('sedan'),w={events:[]},target={vehicle:v.id}
  const start={x:3,y:v.y+1.45,z:.08},end={...start,x:0}
  const shot=(target,salvo)=>paneHits(w,start,end,[v],{target,salvo})
  const salvo=new Map()
  for(let i=0;i<7;i++)assert.equal(shot(target,salvo),.5)
  assert.equal(shot(target),1)
  assert.equal(w.events.length,1)
  start.x=-3
  assert.equal(shot(target),.5)
  assert.equal(shot(target),1)
  assert.equal(w.events.length,2)
  assert.notEqual(w.events[0].pane,w.events[1].pane)
  for(const a of [{vehicle:'other'},{}]){
    v.broken=0
    assert.equal(shot(a),1)
    assert.ok(v.broken)
  }
})

test('Glazing on large hulls, including high bits, shatters independently and restores after repair',()=>{
  const w=new World(),p=w.add('p','測試員')
  for(const kind of ['skyfort','mech','ufo2','ufo','bizjet']){
    const model=makeCar(kind),v=body(kind),glass=model.getObjectByName('glass')
    Object.assign(p,{vehicle:v.id,seat:0,kind})
    v.seats=[p.id];v.grounded=true
    w.vehicles=craftSpecs[kind]?[]:[v];w.craft=craftSpecs[kind]?[v]:[]
    const original=glass.geometry
    const draw=time=>{
      model.position.copy(v)
      model.rotation.y=v.yaw
      model.userData.update(v,time,1/60,10,-1)
      model.updateMatrixWorld(true)
    }
    draw(1)
    const index=windows(kind).length-1
    v.broken=1<<index
    model.userData.shatter({pane:index,dx:.5,dy:0,dz:1})
    draw(1.02)
    const debris=model.getObjectByName('glassDebris')
    assert.ok(debris.visible&&debris.count>5,kind)
    assert.equal(glass.geometry.drawRange.count,original.index.count-windows(kind)[index].indices.length)
    const chip=()=>{
      const matrix=new Matrix4()
      debris.getMatrixAt(0,matrix)
      return new Vector3().setFromMatrixPosition(matrix.premultiply(debris.matrixWorld))
    }
    const before=chip()
    v.x+=3;v.yaw=1
    draw(1.07)
    assert.ok(before.distanceTo(chip())<.5,'shards travel independently of the hull')
    v.y=0
    w.repair(p)
    assert.equal(v.broken,0,kind)
    draw(2)
    assert.equal(debris.count,0)
    assert.equal(glass.geometry,original)
    model.userData.dispose()
  }
})

test('A historical ray uses the moving pane at shot time and only changes its live bit',()=>{
  const v=body('sedan'),w=new World(),p=w.add('p','測試員')
  const n={...seatPose(v,0),seat:0,hp:100,role:'driver',id:'n',kind:v.kind,vehicle:v.id}
  w.vehicles=[v];w.craft=[];w.npcs=[n];w.actors=[p,n]
  const lag=new ShotHistory()
  lag.join(p,{rtt:.09},0,30)
  for(const time of [.1,.15,.2,.25]){
    lag.record(time,{players:[],vehicles:[{...v}],craft:[],npcs:[{...n}],poles:[]})
  }
  w.time=.3
  v.z+=4;n.z+=4
  const rewind=lag.prepare(w,p),start={x:3,y:v.y+1.45,z:.08},dir={x:-1,y:0,z:0}
  const {target,end}=rewind.trace(p,start,dir,10)
  assert.equal(target,n)
  assert.equal(traceGlass(start,end,[v]).length,0)
  const shot=()=>paneHits(w,start,end,[v],{target,rewind})
  assert.equal(shot(),.5)
  assert.equal(shot(),1)
  assert.equal(v.broken,1<<7)
  for(const row of lag.frames)assert.equal(row.bodies.get(v.id).broken,0)
})

test('Steel still blocks rays below the bridge windows, armored windshield and cockpit visor',()=>{
  for(const [kind,x,y] of [['mech',0,4.15],['skyfort',-2.6,3.79],['armored',.57,1.6],['tank',.54,1.25]]){
    const v=body(kind)
    const start={x,y:v.y+y,z:10},d={x:0,y:0,z:-1}
    const distance=traceCar(start,d,v)
    assert.ok(distance<start.z-seatPose(v,0).z,kind)
    v.broken=2**windows(kind).length-1
    assert.equal(traceCar(start,d,v),distance,kind)
  }
})
