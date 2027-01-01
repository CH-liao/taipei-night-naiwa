import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {stationStep} from '../mounted-guns.js'
import {aimFromSight,gunPose,stations,gunOf,guided,hasSecondary,direction} from '../public/gunnery.js'
import {flightKeys,flies} from '../public/flight-input.js'
import {fleetSpecs,traceScene} from '../public/rules.js'
import {navigate,parkedCraft} from '../public/flight.js'
import {fleetControls} from '../public/fleet-craft-physics.js'
import {projectileModel} from '../public/weapon-model.js'
import {makeBolt} from '../public/craft.js'
import {lookControl} from '../public/look.js'
const dt=1/30,close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,JSON.stringify({a,b}))
const craft=kind=>Object.assign(parkedCraft({x:485,y:100,z:-833,kind,yaw:Math.PI/2},502),{grounded:false,extension:1,rpm:1})
function setup(kind){
  const w=new World(),p=w.add('solo','驗證'),v=craft(kind)
  w.actors=[p];w.npcs=[];w.craft=[v];w.vehicles=[]
  w.board(p,v,0,true)
  p.protect=0
  const fire=cmd=>{
    w.input(p.id,{fire:true,...cmd})
    w.time+=dt
    stationStep(w,v,[...w.vehicles,v],dt)
  }
  return {w,v,p,fire}
}
test('space is never throttle, preserves land braking, on foot jump and X boost',()=>{
  assert.equal(Object.keys(fleetSpecs).length,68)
  for(const kind of Object.keys(fleetSpecs)){
    const current=flightKeys(kind,k=>k==='Space')
    assert.ok(!current.sprint&&!current.z)
    if(flies(kind)||kind==='sub'||kind==='kraken'){
      assert.equal(current.jump,false,kind)
      assert.equal(current.brake,kind==='sub'||kind==='kraken'||kind==='voidwalker',kind)
      for(const ctrl of ['ControlLeft','ControlRight']){
        const up=flightKeys(kind,k=>k===ctrl)
        assert.ok(up.jump&&!up.crouch&&!up.brake,kind)
      }
      const down=flightKeys(kind,k=>k==='ShiftLeft')
      assert.ok(down.crouch&&!down.jump&&!down.sprint,kind)
      if(flies(kind))assert.ok(flightKeys(kind,k=>k==='KeyX').nitro)
    }else assert.ok(current.brake&&current.jump)
  }
  assert.ok(flightKeys(null,k=>k==='Space').jump)
})
test('five times jetpack capacity, including full throttle and climbing',t=>{
  for(const i of [{},{z:1},{z:1,jump:true}]){
    const v=craft('jetpack')
    const prior=1/(.023+.018*(i.z||0)+.025*Number(!!i.jump))
    let ticks=0
    while(v.energy>0&&ticks<8000){fleetControls(v,{...i,flight:true},dt);ticks++}
    close(ticks*dt,5*prior,.034)
    t.diagnostic(JSON.stringify([i,prior,ticks*dt]))
    v.grounded=true
    for(let n=0;n<150;n++)fleetControls(v,{},dt)
    assert.equal(v.energy,1)
  }
})
for(const kind of ['ufo','ufo2']){
  test(kind+' actual cruise, reverse, strafe, vertical',()=>{
    for(const [cmd,field,prior] of [[{z:1},'speed',32],[{z:-1},'speed',-12],[{x:-1,jump:true,crouch:true},'lateral',11],[{jump:true},'vy',kind==='ufo'?11:12]]){
      const v=craft(kind)
      for(let n=0;n<102;n++)navigate(v,{flight:true,...cmd},dt,[],()=>{},()=>true)
      close(v[field],field==='speed'&&cmd.z>0?255/3.6:prior*(field==='vy'?2.7:1.35),.002)
    }
  })
  test(kind+' active descent, release into hover and altitude cap',()=>{
    const v=craft(kind),rate=kind==='ufo'?29.7:32.4
    Object.assign(v,{y:220,grounded:false})
    const fly=i=>navigate(v,{flight:true,...i},dt,[],()=>{},()=>true)
    for(let i=0;i<45;i++)fly({crouch:true})
    close(v.vy,-rate,.001)
    for(let i=0;i<40;i++)fly({})
    close(v.vy,0,.001)
    v.y=495
    for(let i=0;i<45;i++)fly({jump:true})
    assert.ok(v.y<=500&&v.vy===0)
  })
  test(kind+' centred optical line, instant reversal and banked live weapons hit near and distant targets',()=>{
    const {w,v,fire,p}=setup(kind)
    const victim=w.loanVehicle('sedan',{x:0,z:0,yaw:0})
    for(const distance of [10,95])for(const angle of [0,Math.PI,1.5,-1.5])for(const pitch of [-1.15,.8,0]){
      Object.assign(v,{bank:.32,pitch:-.19,yaw:.27,turret:2,elevation:-.1,recoil:0})
      v._.heavyReady=0;p._.input.fire=false
      const d=direction(angle,pitch)
      const camera={x:v.x-d.x*9,y:v.y+5-d.y*9,z:v.z-d.z*9}
      Object.assign(victim,{x:v.x+d.x*distance,y:v.y+4.35+d.y*distance,z:v.z+d.z*distance,hp:1000,destroyed:false})
      w.vehicles=[victim]
      const sight=aimFromSight({...v},camera,d,[victim],[])
      const delta=sight.yaw-angle
      const aimOffset=[Math.atan2(Math.sin(delta),Math.cos(delta)),sight.pitch-pitch]
      if(sight.inward)aimOffset.push(true)
      w.projectiles=[];w.events=[]
      fire({yaw:angle,pitch,aimOffset})
      const event=w.events.find(e=>e.type==='mounted')
      assert.ok(event)
      const pose=gunPose({...v,recoil:0})
      const ray=w.projectiles[0]?._.dir??pose.dir
      const hit=traceScene(p,event,ray,155,[victim],[])
      assert.equal(hit.target?.id,victim.id)
      for(const k of ['x','y','z']){
        close(event[k],sight.pose.muzzle[k])
        close(hit.end[k],sight.impact[k])
        close(sight.designation[k],sight.end[k],.002)
        const from=sight.pose.muzzle
        const along=Math.hypot(...['x','y','z'].map(axis=>sight.end[axis]-from[axis]))
        close(from[k]+along*ray[k],sight.end[k],.001)
      }
      if(kind==='ufo')assert.equal(event.targetId,victim.id)
      else{
        const g=w.projectiles[0]
        for(let j=0;j<60&&!g.field;j++)w.projectileStep(g,dt)
        assert.equal(g.field,'gravity')
        for(const k of ['x','y','z'])close(g[k],hit.end[k],.02)
      }
    }
  })
}
test('gunship rotary only, 1944 projectiles in 25 seconds, including held lock and stale secondary inputs',()=>{
  const {v,w,fire}=setup('gunship')
  assert.equal(guided(v.kind),false)
  assert.equal(hasSecondary(v.kind),false)
  assert.equal(gunOf({...v,coax:true}).voice,'chain')
  for(let i=0;i<750;i++)fire({yaw:v.yaw,pitch:0,aim:true,coax:true})
  assert.equal(w.projectiles.length,1944)
  assert.equal(new Set(w.projectiles.map(g=>g.id)).size,1944)
  for(const g of w.projectiles){
    assert.equal(g._.gun.voice,'chain')
    close(g._.gun.damage,28*1.1)
    close(g._.gun.blast,8*1.1)
    close(g._.gun.radius,1.25*1.7)
    close(g._.gun.structure,3.4*1.1*2)
    assert.equal(g.chain,true)
  }
})
test('short rotary taps never inherit unused credit across idle ticks',()=>{
  const {w,fire,v}=setup('gunship')
  for(let i=0;i<8;i++){
    for(let j=0;j<2;j++)fire({yaw:v.yaw,pitch:0})
    for(let j=0;j<6;j++)fire({yaw:v.yaw,pitch:0,fire:false})
    assert.equal(w.projectiles.length,(i+1)*5)
  }
  assert.ok(w.projectiles.every(g=>g.chain&&Math.abs(Math.hypot(g.vx,g.vy,g.vz)-259.5)<1e-6))
})
test('guided missile and unguided rocket bodies have the new size without changing the fuse or blast',()=>{
  const mesh=makeBolt().getObjectByName('bolt')
  close(mesh.scale.x,1.95*1.8);close(mesh.scale.z,1.8)
  assert.equal(projectileModel(20).children[0].scale.x,1.8)
  assert.equal(projectileModel(21).children[0].scale.x,1)
  assert.equal(stations.hovercar.gun.burstRadius,1.35)
})
test('thermal and ordinary scope scale identically on mouse and keyboard',()=>{
  for(const weapon of [6,17,18])for(const thermal of [false,true])for(const scopeZoom of [2,4,8,12.5,16,9,2]){
    const view={aim:true,scopeZoom,thermal,yaw:0,pitch:0},me={hp:100,weapon}
    const look=lookControl(view,{sensitivity:1,scope:1,hip:1,vertical:1,horizontal:1})
    look.mouse({movementX:10,movementY:10},true,me,10)
    const speed=.00031/((scopeZoom/2)**(4/3))
    close(view.yaw,-10*speed);close(view.pitch,-10*speed)
    look.frame(me,null,false,k=>k==='ArrowLeft',20,dt)
    close(view.yaw+10*speed,1.7*dt*2/scopeZoom)
  }
})

test('thermal bolt direct, armour, distant splash and seated crew absorption',t=>{
  for(const fighter of [true,false])for(const [side,seated,expected] of [[0,false,fighter?143:110],[1.2,false,fighter?114:55],[2.5,false,fighter?83:0],[0,true,0]]){
    const {w,v,p}=setup(fighter?'jet':'hovercar')
    const victim={...p,id:'dummy',vehicle:null,kind:null,seat:0,x:490,y:80,z:-833+side,yaw:0,hp:200,armor:100,helmet:50,_:{}}
    w.actors=[p,victim]
    if(seated){
      const tank=w.loanVehicle('tank',{x:490,z:-833,yaw:0})
      tank.id='test-tank'
      victim.vehicle=tank.id
      w.vehicles=[tank]
      w.hurt(victim,fighter?49.4:38,p,0,{cause:'bolt'})
    }else{
      const g={x:488,y:80.93,z:-833,id:'b0',by:p.id,source:v.id,kind:'bolt',_:{dir:{x:1,y:0,z:0},life:3,thermal:true,fighter,owner:p}}
      if(side){
        // A wall-sized target standing at the test height, hit exactly on its front face.
        const hull=w.loanVehicle('sedan',{x:490,z:-833,yaw:Math.PI/2})
        hull.y=80
        const ray=traceScene(null,{...g,x:480},g._.dir,20,[hull],[])
        victim.x=ray.end.x
        g.x=victim.x-3
        w.vehicles=[hull]
      }
      let active=true
      for(let n=0;n<6&&active;n++)active=w.boltStep(g,dt)
      assert.equal(active,false)
    }
    t.diagnostic(JSON.stringify({fighter,side,seated,loss:200-victim.hp}))
    assert.equal(victim.armor,100)
    assert.equal(200-victim.hp,expected)
  }
})
