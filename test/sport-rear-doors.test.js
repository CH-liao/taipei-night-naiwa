import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Triangle} from 'three'
import {World} from '../sim.js'
import {makeCar,warmCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {makeFrog} from '../public/frog.js'
import {seatPose,seatSide,traceGlass,doorAngle,carShell,roadSpecs} from '../public/rules.js'
import {unpack,delta,indexFrame,wireNumber} from '../public/sync.js'

const dt=1/30,copy=frame=>JSON.parse(JSON.stringify(frame,wireNumber))
const advance=(w,count)=>{for(let i=0;i<count;i++)w.step(dt)}
const bay={x:490,z:-805,yaw:.54}

test('rear passengers cannot cross a full bench when a parked car blocks their own door',()=>{
  for(const kind of ['sedan','patrol','taxi','suv']){
    const w=new World(),players=Array.from({length:4},(_,i)=>w.add('p'+i,'P'+i))
    const v=w.placeCar(players[0],kind,[bay]),{cos,sin}=Math
    for(const [seat,p] of players.entries())w.board(p,v,seat,true)
    const parked=w.vehicles.find(a=>a.kind==='sedan'&&a!==v&&!a.seats.some(Boolean))
    const d=(roadSpecs[kind].w+roadSpecs.sedan.w)/2+.16
    Object.assign(parked,{x:v.x+d*cos(v.yaw),z:v.z-d*sin(v.yaw),y:v.y,yaw:v.yaw})
    const [,,blocked,neighbour]=players
    assert.equal(w.leave(blocked),false)
    assert.equal(v.seats[2],blocked.id)
    assert.ok(v.stuck3>0&&!v.stuck2&&!v.stuck0&&!v.stuck1)
    assert.ok(w.leave(neighbour))
    Object.assign(neighbour,{x:503,z:-805})
    assert.ok(w.leave(blocked))
    assert.ok((blocked.x-v.x)*cos(v.yaw)-(blocked.z-v.z)*sin(v.yaw)<0)
    assert.ok(v.door2>0&&!v.door3&&!v.door1&&!v.door0)
  }
})

test('the rear bench clears the sloped glass and roof with a player, commuter and uniformed frogs',()=>{
  const occupants=[person({id:'p1'}),makeFrog('ped',24),makeFrog('ped',0,'pilot'),
    makeFrog('driver',0,'cabDriver'),makeFrog('cop'),makeFrog('passenger')]
  const point=new Vector3()
  for(const kind of ['sedan','taxi','patrol','suv']){
    const v={kind,x:0,y:0,z:0,yaw:0},shell=carShell(kind)
    for(const root of occupants)for(const seat of [2,3]){
      const pose=seatPose(v,seat)
      root.userData.update({...pose,kind,vehicle:'v1',age:2,seat,hp:100,speed:8,id:'p1',
        weapon:0,pitch:0,variant:0,action:'drive'},1,0,1)
      root.position.copy(pose)
      root.updateMatrixWorld(true)
      root.traverseVisible(m=>{
        if(!m.isMesh)return
        for(let i=0;i<m.geometry.attributes.position.count;i++){
          m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld)
          const {x,y,z}=point
          if(y<pose.y+.928)continue
          if(z<shell.cTop){
            const rear=traceGlass({x,y:3,z},{x,y:.5,z},[v]).find(hit=>hit.pane===1)
            if(rear)assert.ok(y<rear.y,kind+' glass')
          }else assert.ok(y<shell.topY(z,x/(shell.x*shell.cap))-.038,kind+' roof')
        }
      })
    }
  }
  for(const m of occupants)m.userData.dispose?.()
})

for(const kind of ['sedan','taxi','patrol','suv'])test(kind+' private rear doors use the correct side, seat, glass and clearance',()=>{
  const w=new World(),players=Array.from({length:4},(_,i)=>w.add('p'+i,'P'+i))
  const v=w.placeCar(players[0],kind,[bay]),client={},model=makeCar(kind),cached=warmCar(kind)
  assert.equal(v.seats.length,4)
  const frame=structuredClone(w.snapshot())
  unpack(copy({...frame,full:true}),client)
  for(const [i,p] of players.entries()){
    Object.assign(p,{x:492,y:0,z:-805})
    w.act(p.id,'enter')
    let opened=false
    settleDoor(w,p,()=>{
      const door='door'+(i^1)
      if(!opened&&v[door]>0){
        const midway={}
        unpack(copy({...w.snapshot(),full:true}),midway)
        assert.ok(midway.vehicles.get(v.id)[door]>0)
        opened=true
      }
    })
    assert.ok(opened)
    assert.equal(p.vehicle,v.id)
    assert.equal(p.seat,i)
    assert.equal(v.seats[i],p.id)
    const seat=seatPose(v,i)
    assert.ok(Math.hypot(p.x-seat.x,p.z-seat.z)<1e-5)
    advance(w,2)
  }
  unpack(copy(delta(w.snapshot(),indexFrame(frame),8,true)),client)
  const peer=client.vehicles.get(v.id)
  assert.deepEqual(peer.seats,v.seats)
  for(let i=0;i<4;i++)assert.equal(peer['door'+i]??0,v['door'+i]??0)
  advance(w,22)
  for(const seat of [2,3]){
    const p=players[seat],side=seatSide(kind,seat),door=seat^1,pane=side<0?2:4
    assert.equal(side,seat===2?1:-1)
    const pos=seatPose(v,seat),to=w.exitSpot(p,v)
    const dx=to.x-pos.x,dz=to.z-pos.z
    assert.ok(Math.abs(dx*Math.sin(v.yaw)+dz*Math.cos(v.yaw))<1e-6)
    assert.ok((dx*Math.cos(v.yaw)-dz*Math.sin(v.yaw))*side>1)
    w.act(p.id,'enter')
    for(let n=0;n<120&&p.transfer&&!v['door'+door];n++)advance(w,1)
    advance(w,4)
    assert.ok(v['door'+door]>0)
    assert.ok(!v.door0&&!v.door1)
    const draw=(state=v)=>{
      model.userData.update(state,w.time,dt,1)
      model.position.copy(v)
      model.rotation.y=v.yaw
      model.updateMatrixWorld(true)
    }
    draw()
    const hinge=model.getObjectByName('door'+door),glass=hinge.children[1]
    assert.equal(hinge.rotation.y,doorAngle(v['door'+door],door,v))
    assert.ok(hinge.visible&&glass.visible)
    const g=glass.geometry
    const tri=new Triangle(...[0,1,2].map(i=>new Vector3()
      .fromBufferAttribute(g.attributes.position,g.index.getX(g.drawRange.start+i))
      .applyMatrix4(glass.matrixWorld)))
    const pt=tri.getMidpoint(new Vector3()),n=tri.getNormal(new Vector3())
    const origin=pt.clone().addScaledVector(n,-.06),end=pt.clone().addScaledVector(n,.06)
    const [hit]=traceGlass(origin,end,[v])
    assert.equal(hit.pane,pane)
    assert.ok(pt.distanceTo(hit)<.00001)
    const broken={...v,broken:1<<pane}
    draw(broken)
    assert.equal(glass.visible,false)
    assert.equal(traceGlass(origin,end,[broken]).length,0)
    settleDoor(w,p)
    assert.equal(p.vehicle,null)
    advance(w,18)
    draw()
    assert.equal(hinge.visible,false)
    assert.equal(model.getObjectByName('coachwork').geometry,cached.closedFrame)
    assert.equal(model.getObjectByName('glass').geometry,cached.closedGlass)
  }
  model.userData.dispose()
})
