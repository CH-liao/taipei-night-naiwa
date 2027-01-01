import {poles,nearbyPoles,breakawayPost} from './map.js'
const {abs,min,max,sin,cos,sqrt}=Math

// Same pivot, height and rotation as the two instanced streetlight shafts.
export function shaft(p,snap){
  const lamp=p.kind==='lamp',signal=p.kind==='signal',r=signal?.074:lamp?.16:.2,h=signal?5.04:lamp?5.6:7
  const slope=snap?sin(snap.tilt):0,yaw=snap?.fallYaw??0
  return {r,h,x:sin(yaw)*slope,y:snap?cos(snap.tilt):1,z:cos(yaw)*slope,base:p.y+r*slope}
}

const byId=items=>new Map(items.map(p=>[p.id,p]))
export function postContact(x,z,y,h,r,changes){
  if(Array.isArray(changes))changes=byId(changes)
  for(const p of nearbyPoles(x,z,r)){
    if(changes?.has(p.id)||y>=p.y+(p.kind==='lamp'?5.6:7)||y+h<=p.y)continue
    if((p.x-x)**2+(p.z-z)**2<(r+(p.kind==='lamp'?.16:.2))**2)return true
  }
  return changes?.size>0&&crossing(x,z,r,changes,y,h)===Infinity
}

// Low sections act as steps. A higher portion of the same falling shaft
// blocks the torso, including on the far side of a spatial grid boundary.
export function crossing(x,z,r,changes,y=0,h=1.8){
  let floor=0
  if(!changes?.size&&!changes?.length)return floor
  for(const snap of changes.values()){
    if(snap.ashed||snap.stage)continue
    const p=breakawayPost(snap.id)??poles[Number(snap.id.slice(1))]
    if(!p||p.id!==snap.id||abs(p.x-x)>8||abs(p.z-z)>8)continue
    const s=shaft(p,snap)
    const u=x-p.x,v=z-p.z,reach=s.x*s.x+s.z*s.z
    const t=reach?min(s.h,max(0,(u*s.x+v*s.z)/reach)):0
    const gap=(u-t*s.x)**2+(v-t*s.z)**2
    if(gap>=(r+s.r)**2)continue
    const height=s.base+s.y*t
    if(height+s.r>y+.42&&height-s.r<y+h||reach<.001&&y<s.h)return Infinity
    if(height+s.r<=y+.42){
      const overlap=min(1,(r+s.r-sqrt(gap))/r)
      floor=max(floor,(height+s.r)*overlap)
    }
  }
  return floor
}

function* tracedShafts(posts,changes){
  yield* posts
  if(changes?.size)for(const id of changes.keys()){
    const p=breakawayPost(id)
    if(p)yield p
  }
}

// Finite cylinder with two caps, shortened radius above the widened base.
export function traceShaft(o,d,limit,changes,pad=0){
  if(Array.isArray(changes))changes=byId(changes)
  let hit
  for(const p of tracedShafts(poles,changes)){
    const snap=changes?.get(p.id)
    if(snap?.ashed)continue
    const x=o.x-p.x,z=o.z-p.z,size=snap?7.5:.22+pad
    if(abs(x)>abs(d.x)*limit+size||abs(z)>abs(d.z)*limit+size||
      abs(x*d.z-z*d.x)>size*(abs(d.x)+abs(d.z)))continue
    const s=shaft(p,snap),y=o.y-s.base
    const along=x*s.x+y*s.y+z*s.z,rate=d.x*s.x+d.y*s.y+d.z*s.z
    const ox=x-s.x*along,oy=y-s.y*along,oz=z-s.z*along
    const dx=d.x-s.x*rate,dy=d.y-s.y*rate,dz=d.z-s.z*rate
    const a=dx*dx+dy*dy+dz*dz,b=ox*dx+oy*dy+oz*dz,c=ox*ox+oy*oy+oz*oz
    for(const [lo,hi,r] of [[0,.74,s.r+pad],[.74,s.h,s.r*.72+pad]]){
      let time=0,cap=0
      if(along<lo||along>hi){
        cap=along<lo?-1:1
        if(cap*rate>=0)continue
        time=((cap<0?lo:hi)-along)/rate
      }
      if(a*time*time+2*b*time+c>r*r){
        const disc=b*b-a*(c-r*r)
        if(a<1e-10||disc<0)continue
        time=(-b-sqrt(disc))/a
        cap=0
      }
      const at=along+rate*time
      if(time<0||time>=limit||at<lo-1e-7||at>hi+1e-7)continue
      const normal=cap?{x:cap*s.x,y:cap*s.y,z:cap*s.z}:
        {x:(ox+dx*time)/r,y:(oy+dy*time)/r,z:(oz+dz*time)/r}
      hit={time,normal,id:p.id}
      limit=time
    }
  }
  return hit
}
