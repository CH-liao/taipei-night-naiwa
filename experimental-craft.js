import {ground,spawns,bounds} from './public/map.js'
import {traceWall,moveBody,seatPose,fleetSpecs,marine} from './public/rules.js'
import {fieldAim,fieldRadius,fieldCooldown,fieldSpeed,fieldHeight} from './public/inversion.js'
import {blockedByWall,carsTouch,chassis} from './public/driving.js'

const {sin,cos,hypot,abs,min,max}=Math
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const point=(v,d)=>({x:v.x+sin(v.yaw)*d,y:v.y,z:v.z+cos(v.yaw)*d})
const safe=(w,a,q)=>a.seats?!blockedByWall(q,fleetSpecs[a.kind],null,bounds,w.poles):moveBody(q,0,0,.48,1.75,w.poles)
function occupants(w,a){
  a.seats?.forEach((id,i)=>{
    const p=id&&w.find(id)
    if(p&&!p.transfer)Object.assign(p,seatPose(a,i))
  })
}
function release(w,v){
  const b=v._.grab
  if(b)b._.gripImmune=w.time+8
  v._.grab=null
  v.gripping=null
  v._.ready=w.time+10
}
export function activate(w,p,v,op){
  const m=v._,t=w.time
  if(op==='ink'&&v.kind==='kraken'){
    if(m.inkReady>t)return
    m.inkReady=t+6.6
    if(v.ink?.end>t)v.previousInk=v.ink
    const deep=v.y< -1.2
    v.ink={x:v.x,y:v.y+1,z:v.z,r:deep?120:80,h:deep?48:32,by:p.id,start:t,end:t+(deep?8:5)}
    return
  }
  if(op==='throw'&&m.grab){
    const a=m.grab
    if(gripClass(a.kind)==='lift'&&m.grabAt<=t){
      const heading=(p._.input.yaw??v.yaw)-a.yaw
      a.speed=cos(heading)*15;a.lateral=sin(heading)*15;a.vy=3
      if(!marine(a.kind)){a.lift=.06;a.liftSpeed=3}
    }
    return release(w,v)
  }
  if(op!=='mode'||m.ready>t)return
  if(v.kind==='lumen'){
    if(!v.drawing&&(m.energy??1)<.15)return w.notice(p.id,'光牆電量不足')
    v.drawing=!v.drawing
    m.lastWall=null
    m.ready=t+.32
  }
  if(v.kind==='invert'){
    const {end:g,valid}=fieldAim(v,p._.input.yaw??v.yaw,p.pitch,w.poles)
    if(!valid)return w.notice(p.id,'請瞄準 180 m 內地面')
    if(v.field?.end>t)v.priorField=v.field
    v.field={x:g.x,y:g.y,z:g.z,start:t+.85,end:t+3.85}
    m.ready=t+fieldCooldown
  }
  if(v.kind==='kraken'){
    if(m.grab)return release(w,v)
    let target,r=22
    for(const a of [...w.craft,...w.vehicles]){
      if(a===v||!a.hp||a._.gripImmune>t||!gripClass(a.kind))continue
      const bearing=p._.input.yaw??v.yaw
      if((a.x-v.x)*sin(bearing)+(a.z-v.z)*cos(bearing)<.62*dist(v,a))continue
      const d=dist(a,v)-(a.kind==='frigate'?4:0)
      if(d>=r||abs(v.y-a.y)>5||abs(a.speed)>21||traceWall(v,{x:a.x-v.x,y:a.y-v.y,z:a.z-v.z},.1,null,w.poles)<1)continue
      r=d;target=a
    }
    if(!target)return w.notice(p.id,'靠近慢速小艇或護衛艦再抓取')
    v.gripping=target.id;m.grab=target;m.grabAt=t+.5;m.release=m.grabAt+(gripClass(target.kind)==='pull'?.48:target.seats.some(Boolean)?1.8:6);m.escape=0
    const dx=v.x-target.x,dz=v.z-target.z
    m.bearing=Math.atan2(dx,dz)-target.yaw;m.radius=hypot(dx,dz)
  }
}

const clamp=x=>min(1,max(0,x))
export function crossed(a,b,o,p,r){
  const u=b.x-a.x,v=b.z-a.z,len=u*u+v*v
  if(len<.001)return false
  const d0=(o.x-a.x)*v-(o.z-a.z)*u,d1=(p.x-a.x)*v-(p.z-a.z)*u
  const h=d0*d1<0?d0/(d0-d1):abs(d0)<abs(d1)?0:1
  const x=o.x+(p.x-o.x)*h-a.x,z=o.z+(p.z-o.z)*h-a.z
  const s=clamp((x*u+z*v)/len),y=a.y+(b.y-a.y)*s,base=o.y+(p.y-o.y)*h
  return base<y+4&&base+(fleetSpecs[p.kind]?.height??1.75)>y&&hypot(x-u*s,z-v*s)<=r
}
function trail(w,v,p,dt){
  const m=v._,t=w.time
  if(!p||!v.hp)v.drawing=false
  const active=v.drawing&&abs(v.speed)>1.4
  m.energy=clamp((m.energy??1)+(active?-.2:v.drawing?0:.1)*dt)
  v.wallCharge=Math.round(m.energy*100)
  if(m.energy<=0){v.drawing=false;m.ready=t+1.5}
  if(v.ribbon?.[0]?.end<=t)v.ribbon=v.ribbon.filter(s=>s.end>t)
  if(!active){m.lastWall=null;return}
  const b=point(v,v.speed>0?-1.48:1.48),a=m.lastWall
  b.y=ground(b.x,b.z,v.y)
  if(a&&dist(a,b)<1.2&&t<m.nextWall)return
  if(t<m.nextWall&&a&&dist(a,b)<4)return
  m.lastWall=b;m.nextWall=t+.097
  if(!a||dist(a,b)>8||abs(a.y-b.y)>1.75||dist(a,b)<.12||spawns.some(s=>dist(s,b)<13))return
  v.ribbon=[...(v.ribbon??[]).slice(-60),{a,b,end:t+6}]
}
function intercept(w,v,a){
  const old=a._.beforeField
  if(!old||!a.hp||a.vehicle||a.protect||a._.wallImmune>w.time||dist(old,a)>12)return
  const r=a.seats?min(2,fleetSpecs[a.kind].w/2):.45
  for(const seg of v.ribbon){
    if(abs(a.x-seg.a.x)>19||abs(a.z-seg.a.z)>19||a===v&&seg.end>w.time-0.55+6)continue
    if(!crossed(seg.a,seg.b,old,a,r))continue
    a._.wallImmune=w.time+1
    const p=w.players.get(v.seats[0])
    if(a.seats){
      w.dent(a,96,p,old,'collision')
      a.speed=0;a.lateral=0
    }else w.hurt(a,22,p,v.yaw,{cause:'vehicle',mount:v.kind,armament:'光能牆'})
    if(safe(w,a,{...a,...old})){
      a.x=old.x;a.z=old.z
      occupants(w,a)
    }
    break
  }
}

function raise(w,v,g,a){
  const dx=a.x-g.x,dz=a.z-g.z
  if(dx*dx+dz*dz>fieldRadius*fieldRadius||abs(a.y-g.y)>3.4)return
  const t=w.time
  if(a.vehicle||a.transfer||a.transit||a.attraction||!a.hp||a.protect||a.swimming||a===v||a._.gravityUntil>t||
    a.seats&&marine(a.kind)||a._.float)return
  if(traceWall({...g,y:g.y+.5},{x:a.x-g.x,y:a.y-g.y+.25,z:a.z-g.z},.06,null,w.poles)<1)return
  a._.float={y:a.y,base:a.y,start:t,end:g.end}
  a._.gravityUntil=g.end+8
  a._.asleep=false
  w.floating.add(a)
}
function floatStep(w,a,dt){
  const f=a._.float
  if(!a.hp||a.vehicle||a.transfer||a.sinking){w.floating.delete(a);a._.float=null;return}
  const plane=ground(a.x,a.z,f.y)
  const up=w.time<f.end
  const speed=up?fieldSpeed:-min(38,6+2*max(0,f.y-plane))
  const target=max(plane,min(f.base+fieldHeight,f.y+speed*dt))
  // Sweep the full height change, including thin decks and beams.
  const start=f.y,steps=Math.ceil(abs(target-start)/.32)
  const q=a.seats?{...a}:{x:a.x,z:a.z,y:a.y,swimming:a.swimming,parachute:a.parachute}
  for(let j=1;j<=steps;j++){
    q.y=start+(target-start)*j/steps
    if(!safe(w,a,q)){
      f.end=w.time
      if(!up){
        a._.float=null
        w.floating.delete(a)
        if(a.seats)a.liftSpeed=0
        return
      }
      break
    }
    f.y=q.y
  }
  a.y=f.y
  a.vy=0
  if(a.seats){
    a.lift=max(0,f.y-plane);a.liftSpeed=0
    occupants(w,a)
  }else a.airborne=true
  if(w.time>=f.end&&f.y<=plane+.02){
    a.airborne=false;a._.float=null
    w.floating.delete(a)
  }
}
function gripClass(kind){
  if(kind==='frigate')return 'cling'
  if(kind==='fang'||kind==='apc')return 'pull'
  if(kind==='tank'||(!chassis[kind]&&!['boat','jetski','catamaran'].includes(kind)))return null
  return (chassis[kind]?.mass??fleetSpecs[kind]?.mass??Infinity)<=4500?'lift':null
}
function gripStep(w,v,dt,bodies){
  const m=v._,b=m.grab
  if(!b)return
  if(w.time<m.grabAt)return
  const input=w.players.get(b.seats[0])?._.input
  if(input?.brake||abs(input?.x)>.8)m.escape+=dt
  if(!v.hp||!b.hp||!v.seats[0]||!bodies.includes(b)||m.release<=w.time||m.escape>.7||dist(v,b)>24)return release(w,v)
  const cling=b.kind==='frigate',a=cling?v:b
  const target=cling?point({...b,yaw:b.yaw+m.bearing},m.radius):point(v,7.8)
  target.y=cling?b.y-.6:gripClass(b.kind)==='pull'?b.y:v.y+2.1
  const q={...a}
  for(const key of ['x','y','z'])q[key]+=max(-7*dt,min(7*dt,target[key]-q[key]))
  if(!safe(w,a,q)||bodies.some(u=>a!==u&&abs(u.x-q.x)<24&&abs(u.z-q.z)<24&&carsTouch(q,u)))return release(w,v)
  a.speed=a.lateral=0;a.x=q.x;a.z=q.z;a.y=q.y
  if(!marine(a.kind)){a.lift=max(0,a.y-ground(a.x,a.z,a.y));a.liftSpeed=0}
  a._.gripGuard=w.time+.15
  occupants(w,a)
}
export function sampleFields(w){
  w.hasFields=w.craft.some(v=>v.drawing||v.ribbon?.length)
  if(!w.hasFields)return
  for(const list of [w.players.values(),w.vehicles,w.craft])for(const a of list)
    if(!a.vehicle&&a.hp)a._.beforeField={x:a.x,y:a.y,z:a.z}
}
export function fieldStep(w,bodies,dt){
  w.floating??=new Set()
  for(const v of w.craft){
    if(v.kind==='lumen'&&(v.drawing||v.ribbon?.length||v.wallCharge<100)){
      trail(w,v,w.players.get(v.seats[0]),dt)
      if(w.hasFields&&v.ribbon?.length){
        for(const a of bodies)intercept(w,v,a)
        for(const a of w.players.values())intercept(w,v,a)
      }
    }else if(v.kind==='invert'&&v._.ready){
      v.fieldWait=max(0,Math.ceil((v._.ready-w.time)*10)/10)
      for(const key of ['priorField','field']){
        const g=v[key]
        if(!g)continue
        if(g.end<=w.time){v[key]=null;continue}
        if(g.start>w.time)continue
        for(const a of bodies)raise(w,v,g,a)
        for(const a of w.actors)raise(w,v,g,a)
      }
    }else if(v.kind==='kraken'){
      v.inkWait=max(0,Math.ceil(((v._.inkReady||0)-w.time)*10-1e-7)/10)
      v.shockWait=max(0,Math.ceil(((v._.shockReady||0)-w.time)*10-1e-7)/10)
      if(v.previousInk?.end<=w.time)v.previousInk=null
      if(v.ink?.end<=w.time)v.ink=null
      gripStep(w,v,dt,bodies)
    }
  }
  for(const a of w.floating)floatStep(w,a,dt)
}
