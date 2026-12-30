import {traceScene,traceWall,lockPoint,traceActor,traceCar,fleetSpecs} from './public/rules.js'
import {breakawayPosts,poles} from './public/map.js'
import {streetProps} from './public/roadside.js'
import {shaft} from './public/obstacles.js'
import {forceRange} from './public/gunnery.js'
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
  const o={x:v.x,y:v.y+1.005,z:v.z}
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
      point=ahead(o,ray(o,home).dir,10.5+9*v.wingLeft/.35)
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
          if(target.seats)world.dent(target,4,p,end,'bullet',4.8,false,{mount:'hive',armament:'子艦隊'})
          else world.hurt(target,4,p,Math.atan2(shot.dir.x,shot.dir.z),{part,cause:'mounted',point:end,mount:'hive',armament:'子艦隊'})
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

// Terrain and the flight boundary are the only stops. Collect intersections
// first: destroying a hull ejects occupants and can remove it from the list.
export function forceShot(world,v,p,bodies,pose,gun){
  const {muzzle:o,dir:d}=pose,length=forceRange(o,d),end=ahead(o,d,length)
  const radius=gun.beamWidth/2,n=Math.hypot(d.x,d.z)
  const right=n?{x:d.z/n,y:0,z:-d.x/n}:{x:1,y:0,z:0}
  const up={x:-d.y*right.z,y:-n,z:d.y*right.x}
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
  function project(a){
    const r={x:a.x-o.x,y:a.y-o.y,z:a.z-o.z}
    const t=dot(r,d),x=dot(r,right),y=dot(r,up)
    return {t,x,y,r:Math.hypot(x,y)}
  }
  const hits=[]
  for(const a of world.actors){
    if(!a.hp||a===p||a.vehicle)continue
    const q=project(lockPoint(a))
    if(q.t< -1.5||q.t>length+1.5||q.r>radius+1.5)continue
    const {dist,part}=traceActor(o,d,a,null,radius)
    if(dist<=length)hits.push({a,t:dist,part})
  }
  for(const a of new Set(bodies)){
    if(a===v||a.ashed||a.expired)continue
    const spec=fleetSpecs[a.kind],q=project(lockPoint(a))
    const envelope=Math.hypot(spec.w,spec.d,spec.height??3)
    if(q.t< -envelope||q.t>length+envelope||q.r>radius+envelope)continue
    // Test actual oriented hulls, wings and windows, not bounding circles.
    const cast=(x,y)=>traceCar(ahead(ahead(o,right,x),up,y),d,a)
    const scale=q.r>radius?radius/q.r:1
    let t=Math.min(cast(0,0),cast(q.x*scale,q.y*scale))
    if(t>length)for(let i=0;i<64;i++){
      const angle=i*Math.PI/32
      t=Math.min(t,cast(radius*Math.cos(angle),radius*Math.sin(angle)))
    }
    if(t<=length)hits.push({a,t})
  }
  hits.sort((a,b)=>a.t-b.t)
  let ash=false
  for(const {a,t,part} of hits){
    if(a.seats){
      if(a.hp)world.dent(a,gun.damage,p,ahead(o,d,t),'piercing',undefined,false,{mount:v.kind,armament:gun.name,force:true})
      if(a.hp||a.seats.some(Boolean))continue
      if(!a.summoned){
        const list=world.craft.includes(a)?world.craft:world.vehicles
        const at=list.indexOf(a)
        if(at>=0){
          list.splice(at,1)
          a.grounded=true
          world.vaporized.push({body:a,list,when:world.time+18})
        }
      }
      delete a._.clearWreck
      a.respawn=0
    }else{
      if(!a.arcade&&!a.attraction&&a._.offlineSince===undefined)a.protect=0
      world.hurt(a,gun.damage,p,Math.atan2(d.x,d.z),{cause:'mounted',mount:v.kind,armament:gun.name,part,point:ahead(o,d,t)})
      if(a.hp)continue
    }
    a.ashed=ash=true
  }
  for(const prop of streetProps){
    const item=world.debris.get(prop.id)??prop
    if(item.ashed)continue
    const q=project({x:item.x,y:item.y+.32,z:item.z})
    if(q.t< -prop.radius||q.t>length+prop.radius||q.r>radius+prop.radius)continue
    world.debris.set(prop.id,{id:prop.id,x:item.x,y:item.y,z:item.z,ashed:true,crushed:true,
      yaw:0,tilt:0,_:{prop,age:0,vx:0,vy:0,vz:0}})
    ash=true
  }
  // Project each streetlight segment onto the plane normal to the beam.
  for(const group of [poles,breakawayPosts()])for(const pole of group){
    const snap=world.poles.get(pole.id)
    if(snap?.ashed)continue
    const s=shaft(pole,snap),q=project({x:pole.x,y:s.base,z:pole.z})
    if(q.r>radius+s.h+s.r)continue
    const u=dot(s,right),w=dot(s,up),rate=dot(s,d)
    let lo=0,hi=s.h
    if(Math.abs(rate)>.000001){
      const a=-q.t/rate,b=(length-q.t)/rate
      lo=Math.max(0,Math.min(a,b));hi=Math.min(s.h,Math.max(a,b))
    }else if(q.t<0||q.t>length)continue
    if(lo>hi)continue
    const along=Math.min(hi,Math.max(lo,-(u*q.x+w*q.y)/Math.max(.000001,u*u+w*w)))
    if(Math.hypot(q.x+u*along,q.y+w*along)>radius+s.r)continue
    const id=pole.id
    world.poles.set(id,{id,ashed:true,tilt:Math.PI/2,fallYaw:0,respawn:30,_:{pole,spin:0}})
    ash=true
  }
  p.protect=0
  world.events.push({type:'mounted',id:p.id,source:v.id,seq:++world.eventSeq,voice:gun.voice,
    forceBeam:true,ash,width:radius*2,...o,tx:end.x,ty:end.y,tz:end.z,targetId:hits[0]?.a.id,contact:hits.length?ahead(o,d,hits[0].t):undefined})
}
