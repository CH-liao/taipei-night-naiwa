import {uploadInstances} from './render-buffers.js'
import {WEAPON,isLauncher} from './arsenal.js'
import * as T from 'three'
import {parts,finish,chrome,carbon,ice,cyan,amber,rubber} from './coach.js'
import {isThrowable,throwCount,throwPreview,weapons} from './rules.js'

const {PI,sin,cos,max,min,abs,sqrt}=Math
const tau=2*PI
const up=new T.Vector3(0,1,0)
const shared=new Map()
const pulse={base:0x45dbff,light:0xb2ffff,edge:0x5380ff}
const fragment={base:0xffbb38,light:0xffef9a,edge:0xff5926}
const palette=k=>k===WEAPON.STUN?pulse:fragment
const rows=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))

function build(k){
  const {skin,rail,stamp,add,finishMesh}=parts()
  const shell=(color,profile)=>skin(color,profile.map(([r,h])=>rows(20,t=>
    [cos(t*tau)*r,h,sin(t*tau)*r])))
  if(k===WEAPON.STUN){
    // Porcelain caps around a luminous equator and three inset blue ribs.
    shell(carbon,[[0,-.094],[.067,-.065],[.094,-.019],[.094,.019],[.067,.065],[0,.094]])
    shell(cyan,[[.094,-.014],[.097,-.009],[.097,.009],[.094,.014]])
    for(const s of [-1,1]){
      shell(0x2774a8,[[.095,s*.018],[.089,s*.04],[.07,s*.069],[.043,s*.086],[.022,s*.092]])
      shell(ice,[[.023,s*.092],[0,s*.094]])
      for(let j=0;j<6;j++){
        const a=j*PI/3
        skin(0xddebef,rows(5,i=>{
          const angle=.232+i*1.001
          return [-1,1].map(d=>{
            const u=a+d*.135+i*.191*s,r=cos(angle)*.1
            return [r*cos(u),sin(angle)*.096*s,r*sin(u)]
          })
        }))
      }
    }
  }else{
    // Distinct faceted olive silhouette, amber band, silver ring and lever.
    shell(0x232c21,[[0,-.093],[.057,-.08],[.078,-.041],[.078,.041],[.049,.073],[0,.073]])
    const profile=[[-.089,.046],[-.066,.074],[-.031,.086],[.008,.088],[.042,.081],[.064,.059]]
    for(let i=1;i<profile.length;i++)for(let j=0;j<10;j++){
      const [y0,r0]=profile[i-1],[y1,r1]=profile[i]
      const row=(r,h,w)=>[-1,0,1].map(t=>[r*cos((j+t*w)*tau/10),h,r*sin((j+t*w)*tau/10),t?.87:1.08])
      skin(i===4?0xc7a138:0x6c793d,[row(r0,y0,.47),row(r0+.005,y0+.005,.423),row(r1+.005,y1-.005,.423),row(r1,y1,.47)])
    }
    shell(amber,[[.087,.015],[.087,.022]])
    shell(rubber,[[.044,.063],[.036,.074],[.036,.103],[0,.106]])
    add(chrome,0,.109,-.016,.044,.017,.103)
    rail(chrome,[0,.109,-.063],[0,.049,-.099],.044,.016)
    rail(chrome,[0,.054,-.099],[0,-.051,-.104],.038,.011)
    stamp(new T.TorusGeometry(.027,.0045,5,14),chrome,.031,.081,.047,1,1,1,0,PI/2)
  }
  return finishMesh()
}

// Pickups, the hand and the airborne projectile share one static mesh.
export function throwableModel(k){
  if(!shared.has(k))shared.set(k,build(k))
  const group=new T.Group(),mesh=new T.Mesh(shared.get(k),finish(0xffffff))
  mesh.name=k===WEAPON.STUN?'pulseOrb':'grenade'
  group.add(mesh)
  group.userData.update=g=>{
    if(g.kind!=='throwable')return
    const age=weapons[k].fuse-g.fuse
    if(g.rest)mesh.rotation.set(-.94,.3,.46)
    else mesh.rotation.set(age*13,age*4,age*6)
  }
  return group
}

// Buffers stay resident. Instances are written only while an effect is active.
const bead=new T.SphereGeometry(1,7,5),band=new T.RingGeometry(.91,1,40)
export function batch(group,name,geo,count,opacity,glow=false){
  const mat=new T.MeshBasicMaterial({depthWrite:false,transparent:true,opacity,
    blending:glow?T.AdditiveBlending:T.NormalBlending,side:geo===band?T.DoubleSide:T.FrontSide})
  mat.forceSinglePass=true
  const m=new T.InstancedMesh(geo,mat,count)
  m.name=name
  m.count=0
  m.frustumCulled=false
  m.visible=false
  m.setColorAt(0,new T.Color())
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  m.instanceColor.setUsage(T.DynamicDrawUsage)
  group.add(m)
  // Independent quaternions avoid Object3D's rotation/Euler callbacks
  // for every spark. Each batch has one fixed default orientation.
  const matrix=new T.Matrix4(),position=new T.Vector3(),scale=new T.Vector3()
  const rotation=new T.Quaternion(),rest=new T.Quaternion(),axis=new T.Vector3()
  if(geo===band)rest.setFromAxisAngle(new T.Vector3(1,0,0),-PI/2)
  const color=new T.Color()
  function add(tint,x,y,z,r,h=r,d=r,dir=null,gain=1){
    if(m.count>=count||r<=0)return
    const q=dir?rotation.setFromUnitVectors(up,axis.copy(dir).normalize()):rest
    matrix.compose(position.set(x,y,z),q,scale.set(r,h,d))
    m.setMatrixAt(m.count,matrix)
    m.setColorAt(m.count++,color.set(tint).multiplyScalar(gain))
  }
  function finish(){
    m.visible=!!m.count
    uploadInstances(m)
  }
  return {add,finish,reset:()=>{m.count=0}}
}

export function previewGuide(){
  const group=new T.Group(),axis=new T.Vector3()
  const dashes=batch(group,'throwPath',bead,192,.92)
  const marks=batch(group,'throwMarks',band,16,.87)
  group.visible=false
  let path,prior,refreshed=-Infinity
  function update(p,state,view,pos,t){
    const k=p?.weapon
    const arc=k===WEAPON.GRENADE_LAUNCHER&&p.inventory?.[k]?.ammo&&!p.reload
    if(!p?.hp||p.vehicle||!view.aim||(!arc&&(!isThrowable(k)||!p.primed||!throwCount(p)))||
      p.action==='throw'||p.action==='cancel'||view.swing?.weapon===k){
      group.visible=false
      path=prior=null
      return
    }
    group.visible=true
    const yaw=view.yaw+(arc?view.zero?.dx||0:0),pitch=view.pitch+(arc?view.zero?.dy||0:0),charge=p.charge??0,crouch=pos.crouch??p.crouch
    // Use the displayed launch position with the replicated charge and the
    // same 30 Hz integration as the server. Never extrapolate past a bounce.
    if(!prior||prior.k!==k||yaw!==prior.yaw||pitch!==prior.pitch||charge!==prior.charge||
      crouch!==prior.crouch||prior.tick!==view.tick||t-refreshed>=1/30||
      pos.x!==prior.x||pos.y!==prior.y||pos.z!==prior.z){
      prior={k,yaw,pitch,charge,crouch,tick:view.tick,x:pos.x,y:pos.y,z:pos.z}
      path=throwPreview({...p,x:pos.x,y:pos.y,z:pos.z,crouch},state,{weapon:k,yaw,pitch,charge,time:(view.tick??0)/30})
      refreshed=t
    }
    const {points,bounces,end}=path,style=palette(k)
    dashes.reset()
    marks.reset()
    let bounced=false
    for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j]
      if(b.warpSeq!==a.warpSeq){
        marks.add(style.light,b.x,b.y,b.z,.28)
        continue
      }
      axis.set(b.x-a.x,b.y-a.y,b.z-a.z)
      const length=axis.length()
      // The authoritative origin is at eye height. Keep the first dash out
      // of the player's face, without dropping near-wall bounce markers.
      if(length>.008&&(j>1||b.bounce)){
        const width=min(.06,.02+.0019*Math.hypot(b.x-pos.x,b.z-pos.z))
        const lit=(j+1000-Math.floor(t*14))%6===0
        dashes.add(lit?style.light:bounced?style.edge:style.base,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,
          width,length*.406,width,axis)
      }
      if(b.bounce)bounced=true
    }
    for(const b of bounces){
      marks.add(style.light,b.x,b.y+.012,b.z,.213)
      dashes.add(style.light,b.x,b.y,b.z,.085)
    }
    const {x,y,z}=end
    dashes.add(style.light,x,y,z,.114)
    marks.add(style.base,x,y+.022,z,.53)
    marks.add(style.light,x,y+.026,z,.31+.052*sin(t*6))
    // Short radial ticks communicate the effect radius without an opaque disc.
    for(let j=0;j<40;j++){
      const a=tau*j/40
      axis.set(cos(a),0,sin(a))
      dashes.add(style.base,x+path.radius*sin(a),y+.018,z-path.radius*cos(a),.023,.116,.023,axis)
    }
    marks.finish()
    dashes.finish()
    return path
  }
  return {group,update}
}

export function throwEffects(){
  const group=new T.Group(),events=[],axis=new T.Vector3()
  const light=batch(group,'throwFlash',bead,1024,.72,true)
  const shock=batch(group,'pressure',band,16,.63,true)
  const smoke=batch(group,'smoke',bead,240,.42)
  const cloud=batch(group,'screen',bead,384,.85)
  group.children.at(-1).material.side=T.DoubleSide
  group.children.at(-1).material.forceSinglePass=true
  const trace=batch(group,'liveThrow',bead,96,.88)
  function emit(e){
    if(events.length>=16)events.shift()
    events.push({e,age:0,duration:e.type==='bounce'?.177:e.weapon===WEAPON.STUN?.47:.86})
  }
  function update(dt,projectiles,steady){
    if(!projectiles)events.length=0
    light.reset();shock.reset();smoke.reset();cloud.reset();trace.reset()
    for(const p of projectiles?.values()??[]){
      if(p.kind==='smoke'){
        const t=9-p.fuse,scale=min(1,p.fuse,max(.15,t*1.5)),size=5.8*scale
        // Dense centre and rolling edges, fixed pool shared across the room.
        for(let j=0;j<21;j++){
          const a=j*2.4+t*.12,d=size*(j%6)/8,py=p.y+scale*(.38+1.55*(.5+.5*sin(j*97+t*.6)))
          const r=size*(.34+.09*sin(j+t))
          cloud.add(j%3===0?0xb3c1c8:0x879399,p.x+sin(a)*d,py,p.z+cos(a)*d,r,r*.78,r)
        }
        continue
      }
      if(p.kind==='flame'){
        for(let j=0;j<34;j++){
          const a=j*2.4,d=(p.fieldRadius??3.84)*sqrt(j/34)
          const h=(.6+.29*sin(j*3+p.fuse*17)+.19*cos(p.fuse*9+j)) * min(1,p.fuse)
          const x=p.x+sin(a)*d,z=p.z+cos(a)*d
          light.add(j%2?0xff8525:0xff5115,x,p.y+h*.41,z,.27,h,.28,null,.93)
          light.add(0xffed70,x,p.y+h*.2,z,.185,h*.36,.18,null,.92)
          if(j%4===0)smoke.add(0x523e3a,x,p.y+1+h,z,.33,.62,.33)
        }
        continue
      }
      if(p.web||p.venom||p.bomb||!isThrowable(p.weapon)&&!isLauncher(p.weapon))continue
      if(p.weapon===WEAPON.ROCKET&&!p.rest){
        axis.set(p.vx,p.vy,p.vz).normalize()
        for(let i=1;i<=3;i++){
          const d=.25+i*.22
          const x=p.x-axis.x*d,y=p.y-axis.y*d,z=p.z-axis.z*d
          light.add(i===1?0xffed80:0xff6c15,x,y,z,.065,.21,.065,axis)
        }
      }
      const style=palette(p.weapon)
      const pulse=steady?0:.012*sin(23*p.fuse)
      trace.add(style.light,p.x,p.y+.141,p.z,.041+pulse)
      if(!p.rest){
        axis.set(p.vx,p.vy,p.vz)
        const length=min(.46,axis.length()*.023)
        axis.normalize()
        trace.add(style.base,p.x-axis.x*length,p.y-axis.y*length,p.z-axis.z*length,.034,length,.034,axis)
      }
    }
    for(let i=events.length-1;i>=0;i--){
      const event=events[i],{e,age,duration}=event,{x,y,z}=e
      if(age>=duration){events.splice(i,1);continue}
      event.age+=dt
      const bounce=e.type==='bounce',blue=e.weapon===WEAPON.STUN,style=palette(e.weapon)
      const t=age/duration,fade=1-t,gain=steady?.49:1,n=bounce?4:blue?12:18
      if(!bounce){
        const radius=e.radius??weapons[e.weapon].radius
        const r=radius*(1-(1-t)**3)
        shock.add(style.base,x,y+.029,z,max(.1,r),max(.1,r),1,null,fade*gain)
        const core=(blue?.84:1.36)*min(1,.48+6*t)*max(0,1-t*2.6)
        light.add(style.light,x,y+.184,z,core,core*.96,core,null,gain)
        if(!blue)for(let j=0;j<6;j++){
          const a=j*2.4,h=sin(j*31)*.28+1.2
          const distance=.14+1.21*sqrt(t),size=(.31+.62*sqrt(t))*min(1,fade*3)
          const px=x+sin(a)*distance,py=y+.153+t*h,pz=z+cos(a)*distance
          smoke.add(t<.14?0x884127:0x4e4952,px,py,pz,size)
          light.add(j%2?0xff7420:0xffc04c,px,py,pz,size*max(0,1-t*2.1),size*.79,size,null,gain)
        }
      }
      for(let j=0;j<n;j++){
        const a=tau*j/n,dy=.12+.82*(.5+.5*sin(j*11))
        axis.set(cos(a),dy,sin(a))
        const dist=(bounce?.32:blue?3.2:4.29)*(1-fade*fade)*(.65+.29*cos(j*13))
        const r=(bounce?.017:.041)*fade
        light.add(j%3?style.base:style.light,x+axis.x*dist,y+max(.019,dy*dist-3*age*age),z+axis.z*dist,
          r,r*(bounce?3:6),r,axis,gain*fade)
      }
    }
    light.finish();shock.finish();smoke.finish();cloud.finish();trace.finish()
  }
  return {group,emit,update}
}
