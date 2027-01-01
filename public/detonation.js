import * as T from 'three'
import {batch} from './throwables.js'
import {ground,water} from './map.js'
import {fleetSpecs} from './rules.js'
const {sin,cos,min,max,abs,sqrt}=Math
const sphere=new T.IcosahedronGeometry(1,1),plate=new T.BoxGeometry(1,1,1)
const smokeColors=[0x302a2d,0x514441,0x242127,0x62534b]
const hot=[0xff5212,0xffa023,0xffd762,0xf74309]
// Deterministic coefficients shared by every explosion.
const noise=Array.from({length:32},(_,i)=>.5+.5*sin(71.17*i+13.3))
const fragments=Array.from({length:28},(_,j)=>({
  angle:j*2.4,dx:sin(j*2.4),dz:cos(j*2.4),velocity:2.9+noise[j]*6.3,spread:2+noise[j+2]*5
}))
import {airflow} from './airflow.js'
import {cityTime} from './urban.js'
export function detonation(world,scene=world){
  const group=new T.Group(),axis=new T.Vector3()
  const fire=batch(group,'combustion',sphere,480,.76,true)
  const smoke=batch(group,'rollingSmoke',sphere,640,.69)
  const debris=batch(group,'shrapnel',plate,640,.94)
  const trail=batch(group,'incandescent',sphere,768,.87,true)
  const ash=batch(group,'char',sphere,24,.81)
  const dust=batch(group,'dust',sphere,240,.31)
  const flare=batch(group,'salvoFlash',sphere,24*21,.92,true)
  group.getObjectByName('salvoFlash').material.fog=false
  const all=[flare,fire,smoke,debris,trail,ash,dust]
  // Keep the light count constant to avoid shader recompilation mid-shot.
  const light=new T.PointLight(0xff9841,0,15,2)
  // The lobby hides world while prewarming shaders. Keep the same light
  // count there and in play, even when the flash has zero intensity.
  world.add(group)
  scene.add(light)
  const pool=Array.from({length:24},()=>({age:Infinity})),life=7
  let cursor=0,partIndex=0
  const pieces=Array.from({length:24},()=>({age:Infinity}))
  function trim(e){
    Object.assign(pieces[partIndex++%pieces.length],e,{age:0,floor:ground(e.x,e.z,e.y),vy:e.mirror?1.25:.7})
  }
  function emit(e){
    const q=pool[cursor++%pool.length],{x,y,z}=e
    const wet=e.material==='water'||water.some(w=>abs(x-w.x)<w.w/2&&abs(z-w.z)<w.d/2&&y<w.y+.4)
    const speed=Math.hypot(e.vx||0,e.vz||0)||1
    Object.assign(q,{x,y,z,age:0,wet,bomb:!!e.bomb,salvo:!!(e.salvoRocket||e.skyStrike),floor:wet?water[0].y:ground(x,z,y),scale:e.bomb?3.2:e.skyStrike?2.4:e.airCannon?.603:e.micro?.148:min(e.shotDown?2.4:1.55,max(.28,(e.radius||4)/5)),
      dx:(e.vx||0)/speed,dz:(e.vz||0)/speed,metal:e.metal||e.wreck,glass:e.material==='glass',wreck:e.wreck})
    return wet
  }
  function update(dt,t,cars,craft,projectiles,steady,economy=false,seconds=t){
    light.intensity=0
    for(const a of all)a.reset()
    for(const q of pieces){
      if(!cars)q.age=Infinity
      if(q.age>=5)continue
      const h=min(dt,.06)
      q.age+=dt
      q.x+=q.vx*h;q.z+=q.vz*h
      q.vy-=9.81*h;q.y+=q.vy*h
      if(q.y<q.floor+.061){
        q.y=q.floor+.061;q.vy=abs(q.vy)*.22
        const drag=Math.exp(-6*h)
        q.vx*=drag;q.vz*=drag
      }
      const size=min(1,5-q.age)
      axis.set(cos(q.yaw),max(0,q.y-q.floor-.061)*sin(12*q.age),-sin(q.yaw))
      debris.add(0x333946,q.x,q.y,q.z,.11*size,(q.mirror?.23:q.width*.85)*size,(q.mirror?.13:.19)*size,axis)
    }
    for(const q of pool){
      if(!cars)q.age=Infinity
      if(q.age>=life)continue
      const {x,y,z,scale:s,age:a,floor,wet}=q
      q.age+=dt
      const wind=airflow(x,y,z,seconds,cityTime(seconds).rain)
      if(!wet&&y-floor<s*2.4)ash.add(0x160f10,x,floor+.014,z,1.9*s*min(1,life-a),.012,1.5*s*min(1,life-a))
      if(a>3.6)continue
      if(wet&&a<1.65){
        // Aerated water rises from the surface even for a submerged charge.
        // Reuse the spray batch. Delay the outer jets and let gravity fold
        // their tips out into the foam as the central plume collapses.
        const energy=min(1.8,s)/(1+max(0,floor-y)*.083)
        const radius=s*(.24+2.75*sqrt(a))
        const foam=max(.01,1-a/1.65)
        dust.add(0xbce9f6,x,floor+.068,z,radius,.12*foam,radius)
        for(let j=0;j<7;j++){
          const age=a-.016*j,angle=j*2.4
          if(age<0)continue
          const speed=(j?8+noise[j]*3.5:12.4)*sqrt(energy)
          const height=age*(speed-7.8*age)
          if(height<=0)continue
          const r=j?age*(1.4+noise[j])*s:0
          const dx=sin(angle)*r,dz=cos(angle)*r
          const width=(j?.29:.62)*(.64+foam)*energy
          axis.set(dx,height,dz)
          dust.add(j%2?0xedffff:0x98d5f2,x+dx*.5,floor+height*.5,z+dz*.5,
            width,Math.hypot(r,height)*.57,width,axis)
          dust.add(0xe7fbff,x+dx,floor+height,z+dz,width*.92,width*.68,width*.92)
        }
      }
      if(q.bomb&&!wet&&a<2.3){
        // A rising core and a low, curling skirt stay legible from overhead.
        const f=Math.min(1,a*3.7),lift=1-Math.exp(-a*1.6)
        for(let j=0;j<(economy?7:14);j++){
          const u=2.4*j+lift*.54,r=f*(2+noise[j]*9.8)
          const px=x+r*sin(u),pz=z+r*cos(u),py=y+1+lift*(3+noise[j+3]*6)
          const size=(2.7+noise[j+1]*2.2)*(.58+.42*f)*(1-a/1.42)
          if(size>0)fire.add(hot[j%4],px,py,pz,size,size*(1.36+noise[j]*lift),size,null,.8)
          if(a>.34){
            const puff=(2.5+noise[j]*3)*Math.min(1,(a-.34)*2,2.3-a)
            smoke.add(smokeColors[j%4],px+wind.x*a,py+3*a,pz+wind.z*a,puff,puff*1.18,puff)
          }
        }
        if(a<1.21)fire.add(0xffb332,x,y+2+lift*4,z,6*(1-a/1.21),4+3*f,6*(1-a/1.21),null,.71)
      }
      if(q.salvo&&a<.68){
        const fade=1-a/.68,glow=steady?.5:1
        if(a<.33)flare.add(wet?0xcdfaff:0xffefad,x,y+1,z,s*(2.65-6*a),s*(2.8-6*a),s*(2.65-6*a),null,glow*(1-a/.33))
        for(let j=0;j<(economy?10:20);j++){
          const u=j*2.4,r=s*(.53+3*noise[j])*(1-fade**3)
          axis.set(sin(u),.42+noise[j+1]*1.6,cos(u))
          flare.add(wet?0x98eeff:hot[j%4],x+r*axis.x,y+.6+axis.y*r-4.9*a*a,z+r*axis.z,
            .17*fade,.88*fade,.17*fade,axis,glow*fade)
        }
      }
      const flash=(steady?20:q.salvo?156:76)*s*max(0,1-a*4)
      if(!wet&&flash>light.intensity){light.intensity=flash;light.position.set(x,y+.85,z)}
      const phase=min(1,a/.82),spread=sqrt(phase)*s
      if(a<.24&&!wet)fire.add(0xffec94,x,y+.3,z,s*(1.35-5*a))
      for(let j=0;j<14;j++){
        const u=j*2.4+a*(noise[j]-.5),r=spread*(.45+noise[j]*1.51)
        const px=x+sin(u)*r+q.dx*spread*.48,pz=z+cos(u)*r+q.dz*spread*.48
        const rise=.2+a*(.74+noise[j+1]*1.62)*s
        const size=s*(.36+noise[j+3]*.75)*min(1,.28+phase*4)*max(0,1-phase**2)
        if(wet){
          if(a<1.2)dust.add(0xc9eeff,px,floor+max(0,5*a-5*a*a),pz,size*.43,size*(1+noise[j]*4),size*.43)
          continue
        }
        if(size>.01)fire.add(hot[j%4],px,y+rise,pz,size,size*(1+.38*sin(a*12+j)),size,null,.94-.51*phase)
        if(a>.09){
          const radius=s*(.44+noise[j+4])*(.6+min(a,1.8)*.54)*min(1,(3.6-a)*.81)
          smoke.add(smokeColors[j%4],px+wind.x*a,y+rise+.28*sin(u+a*3),pz+wind.z*a,radius,radius*1.2,radius)
        }
        if(a<1.15&&y-floor<2*s)dust.add(0xa78a68,x+sin(u)*r*2,floor+.19,z+cos(u)*r*2,s*(1.15-a),.28,s*(1.15-a))
      }
      if(a>=2.3)continue
      // Cosmetic fragments have an independent budget. Preserve smoke, fire and projectile cues.
      for(let j=0;j<(economy?9:28);j++){
        const {angle:u,dx,dz,velocity:v,spread:drift}=fragments[j],flight=(v+sqrt(v*v+19.6*max(0,y-floor)))/9.8
        const b=max(0,a-flight),py=b?floor+max(.025,b*(v*.31-4.9*b)):y+a*(v-4.9*a)
        const d=(min(a,flight)+min(b,.45)*.35)*s*drift
        const px=x+d*(dx+.3*q.dx),pz=z+d*(dz+.3*q.dz)
        axis.set(sin(u+11*a),cos(u+a*7),sin(a*17))
        if(wet){if(!b)trail.add(0xafeaff,px,py,pz,.034,.14,.034,axis);continue}
        const size=s*min(1,2.3-a)
        if(j%3===0){
          const panel=q.wreck&&j<6
          debris.add(q.glass?0xaeefff:q.metal?0x443c3a:0x897871,px,py,pz,size*(panel?.82:.134),size*(panel?1.07:.19),size*.07,axis)
        }else trail.add(j%2?0xffdb68:0xff6812,px,py,pz,.028*size,.16*size,.028*size,axis)
      }
    }
    if(cars)for(const list of [cars,craft])for(const v of list.values()){
      const spec=fleetSpecs[v.kind]
      if((v.kind==='heli'||v.kind==='gunship'||v.kind==='tandem')&&v.rpm>.47&&v.hp){
        const floor=ground(v.x,v.z,v.y),sea=water.find(q=>abs(v.x-q.x)<=q.w/2&&abs(v.z-q.z)<=q.d/2)
        const height=v.y-(sea?.y??floor)
        if(height>=0&&height<9)for(let j=0;j<12;j++){
          const phase=(j*.618+t*1.33)%1,u=j*2.4+t*.94
          const r=(2.2+phase*3.65)*v.rpm,scale=(1-phase)*v.rpm*(1-height/9)
          dust.add(sea?0xa4daea:0x9f9279,v.x+sin(u)*r,(sea?.y??floor)+.09+phase*.37,v.z+cos(u)*r,
            scale,scale*(sea?.22:.39),scale)
        }
      }
      if(v.kind==='tank'&&v.recoil>.13&&!v.lift&&v.surface!=='water'){
        const a=1-v.recoil,s=sin(v.yaw),c=cos(v.yaw)
        for(let j=0;j<8;j++){
          const x=(j%2?1:-1)*(spec.w*.46+a),z=(Math.floor(j/2)-1.5)*spec.d*.23
          const size=.24+.42*a
          dust.add(v.surface==='wet'?0xafcbcf:0xb69e83,v.x+x*c+z*s,v.y+.14+a*.18,v.z-x*s+z*c,size,.28*v.recoil,size)
        }
      }
      if(v.boost>0){
        axis.set(sin(v.yaw),0,cos(v.yaw))
        for(let i=0;i<10;i+=economy?2:1){
          const d=spec.d*.44+i*.28,r=(.29-i*.024)*(1+.18*sin(t*67+i))
          trail.add(i<4?0x97ffff:0x457dff,v.x-axis.x*d,v.y+.47,v.z-axis.z*d,r,.52,r,axis)
        }
      }
      if((spec.bike||v.kind==='bike')&&v.roll&&Math.hypot(v.speed,v.lateral||0)>3&&v.y<ground(v.x,v.z,v.y)+1.2){
        for(let j=0;j<5;j++){
          const a=(t*4+j*.2)%1
          trail.add(hot[j%4],v.x-(sin(v.yaw)*v.speed+cos(v.yaw)*(v.lateral||0))*a*.13,v.y+.07+.13*sin(a*3),v.z-(cos(v.yaw)*v.speed-sin(v.yaw)*(v.lateral||0))*a*.13,.023,.024,.057)
        }
      }
      if(!v.warningSmoke&&(v.hp==null||v.hp>spec.hp*.59))continue
      const k=v.destroyed?min(1,v.respawn/5):max(v.warningSmoke?.69:0,1-(v.hp??spec.hp)/spec.hp)
      const x=v.x+sin(v.yaw)*spec.d*.28,z=v.z+cos(v.yaw)*spec.d*.28
      const wind=airflow(x,v.y,z,seconds)
      if(k>.72||v.destroyed){
        const glow=(steady?3:7)*k*(.9+.1*sin(t*16))
        if(glow>light.intensity){light.intensity=glow;light.position.set(x,v.y+1,z)}
      }
      if(v.coolant!==0&&!v.destroyed&&v.damage?.front>.53&&spec.axles&&!v.sinking&&!v.lift){
        for(let j=0;j<4;j++){
          const a=(t*2+j*.25)%1
          debris.add(0x74bdb0,x+.14+.046*sin(j*4),v.y+.38*(1-a*a),z,.015,.047,.015)
        }
      }
      for(let j=0;j<(v.destroyed?12:6);j++){
        const a=(j*.381+t*.72)%1,r=k*(.26+a*.75)*(1-a*a)
        smoke.add(smokeColors[j%4],x+(sin(j*5+t)+wind.x)*a,v.y+spec.height*.56+3*a,z+(cos(j)+wind.z)*a,r,r*1.42,r)
        if(k>.72||v.destroyed)fire.add(hot[j%4],x+sin(j)*.4,v.y+spec.height*.45+a*k,z+cos(j)*.52,r*.73,r*(1.7+.73*sin(t*21+j)),r*.73)
      }
    }
    for(const p of projectiles?.values()??[])if(p.kind==='bolt'){
      axis.set(p.vx??sin(p.yaw)*cos(p.pitch),p.vy??sin(p.pitch),p.vz??cos(p.yaw)*cos(p.pitch)).normalize()
      for(let i=1;i<=3;i++){
        const d=i*.49
        trail.add(0xffad27,p.x-d*axis.x,p.y-d*axis.y,p.z-d*axis.z,.245+i*.021)
      }
    }
    for(const a of all)a.finish()
  }
  return {group,emit,update,trim}
}
