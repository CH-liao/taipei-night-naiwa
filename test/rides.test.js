import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {boardSeat,orbitPeriod,coasterPeriod,dropPeriod,rides,ridePose,rideSurface,trackTop,waitSeconds,wheel} from '../public/rides.js'
import {drawRides} from '../public/rides-art.js'
import {moveBody,rayBox} from '../public/rules.js'
import {supportHeight} from '../public/locomotion.js'
import {solids,crossesRoad,surface,decor} from '../public/world-regions.js'
import {nearbyWalls} from '../public/map.js'

const close=(a,b,tolerance=.00001)=>assert.ok(Math.abs(a-b)<tolerance,[a,b].join(' ≈ '))
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const periods={wheel:wheel.period,drop:dropPeriod,orbit:orbitPeriod,coaster:coasterPeriod}
test('all park stations board a real cabin at ground level and report the next arrival on the shared clock',()=>{
  for(const {x,z,id} of rides){
    assert.ok(moveBody({x,z,y:0},0,0,.42,1.83))
    const period=periods[id],seats=new Set()
    let dwell=0
    for(let i=0;i<period*10;i++){
      const t=i/10,seat=boardSeat(id,t),wait=waitSeconds(id,t)
      if(seat==null){
        assert.ok(wait>0&&wait<period)
        assert.notEqual(boardSeat(id,t+wait+.001),null)
      }else{
        assert.equal(wait,0)
        seats.add(seat)
        const pos=ridePose(id,t,seat)
        assert.ok(pos.y<1.3&&Math.hypot(pos.x-x,pos.z-z)<3.9)
        dwell+=.1
      }
    }
    assert.equal(seats.size,id==='wheel'?wheel.seats:1)
    assert.ok(dwell/seats.size>=6)
    for(const seat of seats){
      const first=ridePose(id,0,seat),last=ridePose(id,period,seat)
      close(distance(first,last),0)
      for(let i=0;i<period*10;i++)
        assert.ok(moveBody(ridePose(id,i/10,seat),0,0,.4,1.83),id+' seat '+seat+' at '+i/10)
    }
  }
})

test('coaster crosses the bridge above traffic and carries four coupled cars with tangent pitch and bank',()=>{
  let bank=0,crest=0,low=Infinity,vmax=0
  for(let i=0;i<=coasterPeriod*30;i++){
    const t=i/30,p=ridePose('coaster',t),q=ridePose('coaster',t+.001),v=distance(p,q)*1000
    for(let k=1;k<4;k++)close(distance(ridePose('coaster',t,k-1),ridePose('coaster',t,k)),3.22,.027)
    if(v>1){
      close(Math.atan2(q.y-p.y,Math.hypot(q.x-p.x,q.z-p.z)),p.pitch,.002)
      close(Math.sin(Math.atan2(q.x-p.x,q.z-p.z)-p.yaw),0,.002)
    }
    bank=Math.max(bank,Math.abs(p.roll))
    vmax=Math.max(v,vmax);crest=Math.max(crest,p.y);low=Math.min(low,p.y)
    const y=rideSurface(p.x,p.z,p.y)
    close(y,p.y-.94)
    close(supportHeight({...p,y}),y)
    if(p.y>8)assert.equal(rideSurface(p.x,p.z,0),undefined)
  }
  assert.ok(bank>.4&&crest-low>28&&vmax>21&&vmax<25)
  // Magnetic propulsion builds speed, ascent consumes it, the first plunge returns it.
  const speed=t=>distance(ridePose('coaster',t),ridePose('coaster',t+.01))*100
  assert.ok(speed(12)>speed(17)&&speed(21)>speed(17)*2)
  close(surface(-65,-864,11.66),11.66)
  assert.ok(surface(-65,-864,24)>21)
})

test('every sloped track panel shares its footprint, upper and lower planes with the wall index',()=>{
  const tracks=solids.filter(b=>b.track),up={x:0,y:1,z:0},down={x:0,y:-1,z:0}
  assert.equal(tracks.length,384)
  for(const b of tracks){
    assert.ok(nearbyWalls(b.x,b.z).includes(b))
    assert.ok(decor.some(a=>a.kind==='rides'&&a.rail===b))
    for(const [x0,z0] of b.rim){
      const x=b.x+(x0-b.x)*.93,z=b.z+(z0-b.z)*.93,y=trackTop(b,x,z)
      close(rayBox({x,y:y+1,z},down,b),1)
      close(rayBox({x,y:y-b.track.h-1,z},up,b),1)
      assert.equal(rayBox({x:b.x+(x0-b.x)*1.1,y:y+1,z:b.z+(z0-b.z)*1.1},down,b),Infinity)
    }
  }
  const columns=solids.filter(b=>['railPillar','wheelFoot','dropShaft','rideGate'].includes(b.style))
  assert.ok(columns.length>32)
  for(const b of columns){
    assert.equal(b.base,0)
    assert.ok(!crossesRoad(b.x,b.z,Math.max(b.w,b.d)/2))
    assert.ok(!moveBody({x:b.x,y:0,z:b.z},0,0,.34,1.83))
  }
})

test('drop tower holds for 1.5 seconds, accelerates at 9.81 m/s² and magnetically brakes to rest',()=>{
  const y=t=>ridePose('drop',t).y
  close(y(15.5),29.38)
  close(y(17),y(15.5))
  for(const t of [17.25,18,18.8])close((y(t+.01)-2*y(t)+y(t-.01))/.0001,-9.81)
  assert.ok(y(19.2)-y(19.3)>y(19.7)-y(19.8))
  close(y(dropPeriod-.0001),.38)
})

test('the animated car floor stays attached to its passenger with one shared batch per material',()=>{
  const shared={cube:new T.BoxGeometry(),wall:new T.MeshLambertMaterial(),glow:new T.MeshBasicMaterial()}
  for(const def of rides){
    const group=new T.Group(),noop=()=>{}
    let tick
    drawRides({...def,y:0},{group,shared,animate:fn=>{tick=fn},light:noop,box:noop,quad:noop,panel:noop,moving:noop,beam:noop,trackBox:noop})
    assert.ok(group.children.length<=3)
    assert.equal(new Set(group.children.map(m=>m.material)).size,group.children.length)
    const mat=new T.Matrix4(),corner=new T.Vector3()
    for(const t of [0,7,10,18.43,21,36.05,52.4,132.5]){
      tick(t)
      for(const m of group.children){
        assert.ok(m.isInstancedMesh&&m.geometry===shared.cube)
        assert.ok(m.instanceMatrix.array.every(Number.isFinite))
        for(let i=0;i<m.count;i++){
          m.getMatrixAt(i,mat)
          for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
            assert.ok(m.boundingSphere.containsPoint(corner.set(x,y,z).applyMatrix4(mat)),def.id)
          }
        }
      }
      const m=group.children.find(m=>m.material===shared.wall)
      const p=ridePose(def.id,t)
      let nearest=Infinity
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,mat)
        nearest=Math.min(nearest,distance(p,new T.Vector3(0,.5,0).applyMatrix4(mat)))
      }
      assert.ok(nearest<.00012)
    }
  }
})
