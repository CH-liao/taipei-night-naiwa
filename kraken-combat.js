import {krakenArms as guns,damagedArms} from './public/kraken.js'
import {direction} from './public/gunnery.js'
import {flies} from './public/flight-input.js'
import {wetAt} from './public/world-coast.js'
import {traceWall,marine,fleetSpecs} from './public/rules.js'
import {sonar} from './field-equipment.js'
import {activate} from './experimental-craft.js'
const {abs,min,max,hypot,sin,cos,atan2,asin}=Math
const free=[0,1,2,3,4],pilot=[0,2,3],gunner=[1,4]
function choices(v,p){return p.seat?gunner:v.seats[1]?pilot:free}
function selected(v,p){
  const options=choices(v,p)
  if(!options.includes(p.krakenGun))p.krakenGun=options[0]
  return p.krakenGun
}
function magazine(v,k){
  v._.magazines??=guns.map(g=>({rounds:g.clip||0,next:0,reload:0}))
  return v._.magazines[k]
}
function reload(w,v,k){
  const g=guns[k],m=magazine(v,k)
  if(g.clip&&m.rounds<g.clip&&!m.reload)m.reload=w.time+g.reload
}
export function operateKraken(w,p,v,op){
  if(!v?.hp||v.seats[p.seat]!==p.id||v.drain)return
  const k=selected(v,p)
  if(op==='sonar')return sonar(w,v,p)
  if(op==='reload')return reload(w,v,k)
  if(op==='next'||op==='prev'){
    const list=choices(v,p)
    p.krakenGun=list[(list.indexOf(k)+(op==='next'?1:-1)+list.length)%list.length]
    p.krakenLock=null
    return
  }
  if(p.seat)return
  if(op==='mode')return activate(w,p,v,'ink')
  if(op==='grip'&&damagedArms(v)<6)return activate(w,p,v,'mode')
  if(op==='shock'&&!(v._.shockReady>w.time)){
    v._.shockReady=w.time+55
    v.shock=w.time+2.2
    v._.shockBy=p.id
    v._.struck=new Set();v._.sounded=false
  }
}
function vector(a,b){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,r=hypot(x,y,z)||.001
  return {x:x/r,y:y/r,z:z/r,r}
}
const at=(a,d,r)=>({x:a.x+r*d.x,y:a.y+r*d.y,z:a.z+r*d.z})
function targetable(w,a,g){
  if(!a.hp||!w.players.get(a.seats[0])?.hp)return false
  return !g.torpedo||wetAt(a.x,a.z)&&a.y<1.5&&(marine(a.kind)||['storm','amphibian'].includes(a.kind))
}
export function inInk(w,a,b){
  for(const c of w.craft){
    const q=c.ink
    if(!q||q.end<=w.time)continue
    const d=vector(a,b),r=max(0,min(d.r,(q.x-a.x)*d.x+(q.y-a.y)*d.y+(q.z-a.z)*d.z))
    if(vector(at(a,d,r),q).r<q.r)return true
  }
  return false
}
function lock(w,v,g,o,d,bodies){
  let best,score=.71
  for(const b of bodies){
    if(b===v||!targetable(w,b,g))continue
    const q=vector(o,b),f=q.x*d.x+q.y*d.y+q.z*d.z
    if(q.r>g.seek||f<score||traceWall(o,q,.04,null,w.poles)<q.r||inInk(w,o,b))continue
    score=f;best=b
  }
  return best
}
export function steerKraken(w,g,dt){
  const gun=g._.gun,d=g._.dir
  const b=g._.track
  if(gun.torpedo&&!wetAt(g.x,g.z))return false
  if(b&&targetable(w,b,gun)&&!inInk(w,g,b)){
    const dest=vector(g,{...b,y:gun.torpedo?min(-.76,b.y+.52):b.y+1})
    const f=d.x*dest.x+d.y*dest.y+d.z*dest.z
    if(f<-.15||traceWall(g,dest,.04,null,w.poles)<dest.r){g._.track=null;return true}
    const theta=Math.acos(min(1,f)),step=min(theta,gun.turn*dt)
    if(theta>.0001)for(const k of ['x','y','z'])d[k]=(sin(theta-step)*d[k]+sin(step)*dest[k])/sin(theta)
  }
  if(gun.torpedo&&g.y+d.y*dt*gun.speed>-.62){
    d.y=0;const r=hypot(d.x,d.z)||1;d.x/=r;d.z/=r
  }
  Object.assign(g,{vx:d.x*gun.speed,vy:d.y*gun.speed,vz:d.z*gun.speed,yaw:atan2(d.x,d.z),pitch:asin(d.y)})
  return true
}
function wave(w,v,bodies){
  const smash=v.smash&&w.time>=v.smash.at
  if(!smash&&(!v.shock||v.shock>w.time))return
  const radius=smash?6:min(35,(w.time-v.shock)*55)
  const o=smash?v.smash:{x:v.x,y:v.y+1,z:v.z}
  const p=w.players.get(smash?v.seats[0]:v._.shockBy)
  if(smash||!v._.sounded){if(!smash)v._.sounded=true;w.events.push({type:'boom',id:p?.id,x:o.x,y:o.y,z:o.z,radius:smash?6:12,source:v.id})}
  for(const b of [...bodies,...w.players.values(),...w.npcs]){
    if(!b.hp||b===v||b.vehicle||b.protect||!smash&&v._.struck.has(b))continue
    const d=vector(o,b)
    if(d.r>radius||abs(o.y-b.y)>7||traceWall(o,d,.04,null,w.poles)<d.r-.2)continue
    if(!smash)v._.struck.add(b)
    const info={mount:v.kind,armament:smash?'觸手粉碎':'深淵震盪波'}
    if(b.seats){
      const heavy=fleetSpecs[b.kind].mass>4500
      w.dent(b,smash?heavy?180:260:380-290*d.r/35,p,o,'blast',undefined,false,info)
      if(b.hp){
        const angle=atan2(d.x,d.z)-b.yaw
        b.speed+=cos(angle)*(heavy?1:6);b.lateral+=sin(angle)*(heavy?1:6)
        if(!heavy&&!marine(b.kind)){b.lift=.06;b.liftSpeed=3.8}
      }
    }else w.hurt(b,smash?70:85-60*d.r/35,p,atan2(d.x,d.z),{...info,cause:'mounted'})
  }
  if(smash)v.smash=null
  else if(radius>=35)v.shock=null
}
export function krakenStep(w,v,bodies,dt){
  if(!v.hp)return
  if(v.seats[0]&&!(v._.probeAt>w.time)){
    v._.probeAt=w.time+.16
    const room=[]
    for(let j=0;j<8;j++){
      const angle=v.yaw+Math.PI*(j+.5)/4
      const d={x:sin(angle),z:cos(angle),y:0}
      const shift=.184*sin(angle-v.yaw)
      const o={x:v.x+shift*cos(v.yaw),y:v.y+1,z:v.z-shift*sin(v.yaw)}
      let limit=traceWall(o,d,.86,null,w.poles)
      for(const a of bodies){
        if(a===v||!a.hp||Math.abs(a.y-v.y)>6)continue
        const x=a.x-o.x,z=a.z-o.z
        if(Math.abs(x)>28||Math.abs(z)>28)continue
        const spec=fleetSpecs[a.kind]
        if(!spec)continue
        const r=.55*Math.hypot(spec.w,spec.d)
        const axis=x*d.x+z*d.z
        if(axis>0&&abs(x*d.z-z*d.x)<r)limit=min(limit,axis-r)
      }
      room.push(max(.42,min(4.77,Math.floor((limit-2.06)*3.33)/10)))
    }
    if(!v.armSpace||room.some((n,j)=>v.armSpace[j]!==n))v.armSpace=room
  }
  wave(w,v,bodies)
  for(const m of v._.magazines??[])if(m.reload&&w.time>=m.reload){
    m.rounds=guns[v._.magazines.indexOf(m)].clip;m.reload=0
  }
  for(const id of v.seats){
    const p=w.players.get(id)
    if(!p?.hp)continue
    const k=selected(v,p),g=guns[k],m=magazine(v,k),i=p._.input
    const yaw=i.yaw??v.yaw,pitch=min(g.high??1.45,max(g.low??-1.45,p.pitch||0))
    const d=direction(yaw,g.torpedo?0:pitch)
    const pivot={x:v.x,y:g.torpedo?min(-.9,v.y+.45):v.y+(k===1?7.53:5.64),z:v.z}
    const target=g.seek&&lock(w,v,g,pivot,d,bodies)
    p.krakenLock=k===4&&target?target.id:null
    p.krakenAmmo=m.rounds;p.krakenWait=Math.ceil(max(0,m.reload-w.time)*10)/10
    if(!i.fire||m.next>w.time+1e-6||m.reload||v.drain||w.time<v._.shockReady-52)continue
    else if(v.gripping&&!p.seat){activate(w,p,v,'throw')}
    else if(k===3){
      const hit=at(pivot,direction(yaw,0),18)
      if(traceWall(pivot,direction(yaw,0),.28,null,w.poles)<18)continue
      v.smash={...hit,y:v.y+.46,at:w.time+.65}
      m.next=w.time+g.interval
    }else if((!g.torpedo||target)&&!(k===4&&v.y< -1.2)){
      if(!m.rounds){reload(w,v,k);continue}
      const muzzle=at(pivot,d,k===1?1.8:5.25)
      const side=m.rounds%2?1:-1
      muzzle.x+=cos(yaw)*side*(k===1?.19:1.353)
      muzzle.z-=sin(yaw)*side*(k===1?.19:1.353)
      const ray=vector(pivot,muzzle)
      if(traceWall(pivot,ray,.08,null,w.poles)<ray.r)continue
      const shot={kind:'rocket',weapon:20,by:id,id:'g'+w.nextId++,source:v.id,...muzzle,
        yaw,pitch,vx:d.x*g.speed,vy:d.y*g.speed,vz:d.z*g.speed,fuse:g.range/g.speed,
        plasma:g.plasma,torpedo:g.torpedo,chain:g.aa,_:{owner:p,mount:v.kind,dir:d,gun:g,track:target}}
      w.projectiles.push(shot)
      w.events.push({type:'mounted',id,source:v.id,seq:++w.eventSeq,voice:g.voice,...muzzle,plasma:g.plasma,tx:muzzle.x+d.x,ty:muzzle.y+d.y,tz:muzzle.z+d.z})
      m.next=max(w.time-dt,m.next)+g.interval
      if(!--m.rounds)reload(w,v,k)
    }
  }
}
