import {traceScene,traceWall,lockPoint} from './public/rules.js'
import {breakawayPost,poles} from './public/map.js'
import {streetProps} from './public/roadside.js'
import {beamReach} from './public/gunnery.js'
import {formationPoint} from './public/formation.js'

function ray(a,b){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,r=Math.hypot(x,y,z)||.001
  return {dir:{x:x/r,y:y/r,z:z/r},r}
}
function ahead(o,d,t){
  return {x:o.x+d.x*t,y:o.y+d.y*t,z:o.z+d.z*t}
}

// Use the actual flight positions for visibility, damage, snapshots and
// muzzle flashes. Refresh target selection at 5 Hz, not per drone per tick.
export function sortie(world,v,p,bodies,dt){
  const m=v._,peers=bodies.filter(a=>a!==v),actors=world.actors.filter(a=>a!==p&&!a.vehicle)
  const eligible=a=>a?.hp&&!a.destroyed&&!a.expired&&!a.returning&&!a.protect&&
    !(p.team&&p.team===a.team)&&!a.seats?.some(id=>id===p.id||p.team&&world.players.get(id)?.team===p.team)&&!a.vehicle&&
    (!a.seats||a.seats.some(Boolean))&&!(a.kind==='mirage'&&a.wingLeft>0)
  const o={x:v.x,y:v.y+.67,z:v.z}
  if(!(m.scanAt>world.time)){
    m.scanAt=world.time+.2
    const options=[]
    for(const a of [...peers,...actors]){
      if(!eligible(a))continue
      const {dir,r}=ray(o,lockPoint(a))
      if(r>135)continue
      const player=a.seats?a.seats.some(id=>world.players.has(id)):world.players.has(a.id)
      options.push({a,dir,r,score:r+(player?0:150)})
    }
    options.sort((a,b)=>a.score-b.score)
    m.wingTarget=options.find(({a,dir,r})=>{
      if(traceScene(p,o,dir,r+1,peers,actors,null,world.poles).target===a)return true
      // A deployed drone can have a clear shot around the carrier's cover.
      return v.escorts?.some(drone=>{
        const shot=ray(drone,lockPoint(a))
        return shot.r<66&&traceScene(p,drone,shot.dir,shot.r+1,bodies,actors,null,world.poles).target===a
      })
    })?.a.id
  }
  const target=m.wingTarget&&[...peers,...actors].find(a=>a.id===m.wingTarget)
  const attack=eligible(target)&&v.wingLeft>2.1&&v.wingLeft<9.65&&ray(o,target).r<145
  const goal=attack&&lockPoint(target)
  const ready=attack&&world.time>=m.wingShot
  let fired=false
  v.escorts=Array.from({length:4},(_,i)=>{
    const home=formationPoint(v,i),old=v.escorts?.[i]??home
    let point=home
    if(attack){
      const line=ray(o,goal),a=i*Math.PI/2+.83+world.time*.75
      point=ahead(o,line.dir,Math.min(85,Math.max(0,line.r-9)))
      point.x+=Math.cos(a)*6;point.z+=Math.sin(a)*6;point.y+=4+.9*(i%2)
    }else if(v.wingLeft<.35){
      point=ahead(o,ray(o,home).dir,7+6*v.wingLeft/.35)
    }
    const {dir,r}=ray(old,point)
    const travel=Math.max(0,Math.min(r,(attack?48:96)*dt,traceWall(old,dir,.65,null,world.poles)-.02))
    const drone=ahead(old,dir,travel)
    if(ready&&!fired&&i===(m.wingIndex||0)){
      const shot=ray(drone,goal)
      if(shot.r<66){
        const hit=traceScene(p,drone,shot.dir,shot.r+1,bodies,actors,null,world.poles)
        if(hit.target===target){
          fired=true;p.protect=0
          const {end,part}=hit
          world.events.push({type:'mounted',id:p.id,source:v.id,seq:++world.eventSeq,voice:'mountedMG',
            pulse:true,escort:true,drone:i,...drone,tx:end.x,ty:end.y,tz:end.z,targetId:target.id})
          if(target.seats)world.dent(target,4,p,end,'bullet',4.8)
          else world.hurt(target,4,p,Math.atan2(shot.dir.x,shot.dir.z),{part,cause:'mounted',point:end})
        }
      }
    }
    return drone
  })
  if(ready){
    m.wingShot=world.time+(fired?.34:.09)
    m.wingIndex=((m.wingIndex||0)+1)%4
  }
}

// Trace only on discharge. Keep the ring spacing near the original beam
// radius and include narrow targets between spokes, stopping at first cover.
export function forceShot(world,v,p,bodies,pose,gun){
  const {muzzle:o,dir:d}=pose,peers=bodies.filter(a=>a!==v)
  const actors=world.actors.filter(a=>!a.vehicle&&a!==p)
  const radius=gun.beamWidth/2,n=Math.hypot(d.x,d.z)
  const right=n?{x:d.z/n,y:0,z:-d.x/n}:{x:1,y:0,z:0}
  const up={x:d.y*right.z,y:n,z:-d.y*right.x}
  let length=beamReach(o,d),contact=null
  function sample(x,y){
    const start=ahead(ahead(o,right,x),up,y)
    const hit=traceScene(p,start,d,length,peers,actors,null,world.poles)
    const dist=ray(start,hit.end).r
    if(dist<length-1e-5){length=dist;contact=hit}
  }
  sample(0,0)
  for(let ring=1;ring<=3;ring++){
    const r=radius*ring/3-.06
    for(let i=0;i<8*ring;i++){
      const angle=i*Math.PI/(4*ring)
      sample(r*Math.cos(angle),r*Math.sin(angle))
    }
  }
  for(const a of [...actors,...peers]){
    if(!a.hp)continue
    const pos=lockPoint(a),x=pos.x-o.x,y=pos.y-o.y,z=pos.z-o.z
    const t=x*d.x+y*d.y+z*d.z
    if(t<0||t>length+10)continue
    const h=x*right.x+z*right.z,k=x*up.x+y*up.y+z*up.z
    const dist=Math.hypot(h,k)
    if(dist>radius+(a.seats?2:.6))continue
    const scale=dist>radius?radius/dist:1
    sample(h*scale,k*scale)
  }
  for(const prop of streetProps){
    const item=world.debris.get(prop.id)??prop
    if(item.ashed)continue
    const x=item.x-o.x,y=item.y+.32-o.y,z=item.z-o.z,t=x*d.x+y*d.y+z*d.z
    if(t<0||t>length+prop.radius)continue
    const dist2=x*x+y*y+z*z-t*t
    if(dist2>(radius+prop.radius)**2)continue
    const edge=Math.max(0,t-prop.radius)
    if(edge<length){length=edge;contact={prop,item}}
  }
  const end=ahead(o,d,length),a=contact?.target,id=contact?.post
  let ash=false
  if(a?.seats){
    if(a.hp)world.destroyHull(a,p,false,true)
    if(!a.hp&&!a.seats.some(Boolean)){
      a.ashed=true
      if(!a.summoned){
        const list=world.craft.includes(a)?world.craft:world.vehicles
        const at=list.indexOf(a)
        if(at>=0){
          list.splice(at,1)
          a.grounded=true
          world.vaporized.push({body:a,list,when:world.time+18})
        }
      }
      a.respawn=0
      ash=true
    }
  }else if(a){
    world.hurt(a,a.hp,p,Math.atan2(d.x,d.z),{cause:'mounted',part:contact.part,point:end})
    if(!a.hp)a.ashed=ash=true
  }else if(id!=null){
    const pole=breakawayPost(id)??poles.find(b=>b.id===id)
    if(pole){
      world.poles.set(id,{id,ashed:true,tilt:Math.PI/2,fallYaw:0,respawn:30,_:{pole,spin:0}})
      ash=true
    }
  }else if(contact?.prop){
    const {prop,item}=contact
    world.debris.set(prop.id,{id:prop.id,x:item.x,y:item.y,z:item.z,ashed:true,crushed:true,
      yaw:0,tilt:0,_:{prop,age:0,vx:0,vy:0,vz:0}})
    ash=true
  }
  p.protect=0
  world.events.push({type:'mounted',id:p.id,source:v.id,seq:++world.eventSeq,voice:gun.voice,
    forceBeam:true,ash,width:radius*2,...o,tx:end.x,ty:end.y,tz:end.z,targetId:a?.id})
}
