import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {World} from '../sim.js'
import {aimSight,followCamera} from '../public/camera.js'
import {contactRange} from '../public/rules.js'

function setup(width=1280,height=800){
  const w=new World(),p=w.add('p1','甲')
  w.npcs=[];w.vehicles=[];w.craft=[];w.shops=[];w.actors=[p]
  Object.assign(p,{x:0,y:0,z:127,yaw:Math.PI,pitch:-.09,weapon:2,protect:0})
  const c=new PerspectiveCamera(60,width/height,.035,330),follow=followCamera(c)
  const s={players:w.players,npcs:new Map(),vehicles:new Map(),craft:new Map(),poles:w.poles}
  const v={yaw:p.yaw,pitch:p.pitch,aim:false,settings:{shoulder:1}}
  const frame=(dt,kick=0)=>{
    const rig=follow(p,p,v,s.vehicles,dt,s.craft)
    c.fov=rig.fov;c.updateProjectionMatrix()
    if(kick)c.rotateX(kick)
    c.updateMatrixWorld()
    const hit=aimSight(c,rig,p,s)
    const root=new Vector3(p.x,p.y+.97,p.z).project(c)
    const centerX=hit.cross.x*width/2,centerY=hit.cross.y*height/2
    assert.ok(Math.max(Math.abs(centerX),Math.abs(centerY))<1e-6)
    assert.ok(c.getWorldDirection(new Vector3()).distanceTo(rig.dir)<Math.abs(kick)+1e-7)
    return {...hit,rig,body:root.x*width/2,centerX,centerY}
  }
  return {w,p,v,c,s,frame}
}
test('default hip view leaves room for shoes below and a clear line above the head',()=>{
  const {c,v,p,frame}=setup()
  v.pitch=-.09
  frame(1/60)
  const foot=new Vector3(p.x,p.y-.04,p.z).project(c)
  const head=new Vector3(p.x,p.y+1.85,p.z).project(c)
  assert.ok(foot.y>-.94&&head.y<-.06)
})
for(const [width,height] of [[1825,1066],[1918,1198],[1280,800],[1920,1080],[844,390],[390,844]])for(const hz of [15,24,60,120]){
  test('centre composition, strafing and interrupted shoulder easing '+[width,height,hz],t=>{
    const {p,v,c,frame}=setup(width,height),dt=1/hz
    let maxBody=0,maxCross=0,aimMs,exitMs
    for(const fov of [50,60,85]){
      v.settings.fov=fov
      for(let i=0;i<2*hz;i++){
        v.yaw=Math.PI+Math.sin(i*dt*2)*.36
        p.x=Math.sin(i*dt*4)
        p.z=127+Math.cos(i*dt*3)
        p.y=Math.max(0,Math.sin(i*dt*5))
        p.crouch=i%8===0
        p.weapon=i%9
        v.settings.shoulder=i%2?1:-1
        const {body,centerX,centerY}=frame(dt,i%7===3?.035:0)
        maxCross=Math.max(maxCross,Math.abs(centerX),Math.abs(centerY))
        maxBody=Math.max(maxBody,Math.abs(body))
        assert.ok(Math.abs(body)<1e-5)
      }
    }
    Object.assign(p,{weapon:2,y:0,crouch:false})
    v.settings.fov=60;v.settings.shoulder=1
    for(let i=0;i<hz;i++)frame(dt)
    v.aim=true
    const yaw=v.yaw,pitch=v.pitch
    let last=0
    for(let i=1;i<=hz;i++){
      const r=frame(dt)
      assert.ok(r.rig.side>=last-1e-9)
      if(!aimMs&&Math.abs(c.fov-44)<1e-6)aimMs=i*dt*1000
      last=r.rig.side
    }
    const right=frame(dt)
    assert.ok(Math.abs(right.body/width)>.10&&Math.abs(right.body/width)<.15)
    v.settings.shoulder=-1
    for(let i=0;i<hz;i++)frame(dt)
    const left=frame(dt)
    assert.ok(Math.abs(right.body+left.body)<1e-5)
    p.weapon=6
    for(let i=0;i<hz;i++)frame(dt)
    assert.ok(Math.abs(frame(dt).body)<1e-6)
    p.weapon=3
    for(let i=0;i<hz;i++){
      v.aim=i%4!==2
      if(i%3===0)v.settings.shoulder*=-1
      const a=frame(dt)
      assert.ok(Math.abs(a.rig.side)<.51)
    }
    v.aim=false
    for(let i=1;i<=hz;i++){
      const a=frame(dt)
      if(!exitMs&&Math.abs(a.body)<1e-6&&Math.abs(c.fov-60)<1e-5)exitMs=i*dt*1000
    }
    assert.equal(v.yaw,yaw);assert.equal(v.pitch,pitch)
    assert.ok(aimMs<=.155*1000+dt*1000+1e-6&&exitMs<=220+dt*1000+1e-6)
    assert.ok(Math.abs(frame(dt).body)<1e-6)
    t.diagnostic(JSON.stringify({width,height,hz,maxBody,maxCross,aimMs,exitMs,adsOffset:left.body/width}))
  })
}
for(const weapon of [2,3,4,5,6])for(const side of [1,-1])test('centre ray and authoritative round across range and recoil '+[weapon,side],t=>{
  t.mock.method(Math,'random',()=>.5)
  for(const distance of [2,6,Math.min(44,contactRange(weapon)-2)])for(const kick of [0,.026]){
    const {p,w,v,c,frame}=setup()
    p.weapon=weapon;v.settings.shoulder=side;v.aim=true
    p.pitch=v.pitch=0
    const axis=frame(1/60,kick)
    const a=w.add('p2','乙')
    Object.assign(a,{x:axis.rig.side,y:c.position.y+(distance+axis.rig.back)*Math.tan(kick)-1.28,z:127-distance,protect:0})
    w.actors=[p,a]
    const r=frame(1/60,kick)
    assert.equal(r.target?.id,a.id)
    assert.ok(!r.blocked)
    assert.ok(Math.hypot(r.point.x,r.point.y)<1e-6)
    w.input(p.id,{aim:true,fire:true,yaw:v.yaw,pitch:v.pitch,zero:[r.dx,r.dy]})
    w.input(p.id,{fire:false,yaw:0,pitch:.1})
    w.attack(p,p._.press)
    const shot=w.events.find(e=>e.type==='shot')
    assert.equal(shot.targetId,a.id)
    assert.ok(Math.hypot(r.end.x-shot.tx,r.end.y-shot.ty,r.end.z-shot.tz)<1e-6)
    assert.ok(a.hp<100)
    assert.equal(w.events.filter(e=>e.type==='hit'&&e.id===a.id).length,1)
  }
})
