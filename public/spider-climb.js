import {roof} from './powertrain.js'
import {nearbyWalls,ground} from './map.js'
import {blockedByWall} from './driving.js'
import {roadSpecs} from './rules.js'

const {abs,sin,cos,sign,min,max,PI}=Math
const reach=3.12
function ease(t){
  t=max(0,min(1,t))
  return t*t*(3-2*t)
}
// Pitch follows distance along the wall and over its lip, also on
// reverse. The last part of the turn happens above the roof edge.
export function climbPitch(height,remaining){
  return -PI/2*min(ease(height/5.6),ease(remaining/6.2))
}
function drop(v,dt,occupied,input){
  // Carry momentum over the edge. Sweep in short segments so we can
  // still land on a narrow ledge, or stop against the next building.
  const steps=Math.ceil(max(1,dt*Math.hypot(v.speed,v.lateral||0)/.24))
  const h=dt/steps,q={...v}
  const steering=max(-1,min(1,-(input?.x||0)))
  // Aerial attitude control redirects momentum gradually. Test the rotated
  // hull first so a blocked turn cannot arrest an otherwise clear descent.
  for(let i=0;i<steps;i++){
    v.steer=(v.steer||0)+(steering-(v.steer||0))*(1-Math.exp(-13*h))
    const target=v.steer*roadSpecs.spider.turn*.72
    v.spin=(v.spin||0)+(target-(v.spin||0))*(1-Math.exp(-(steering?8:15)*h))
    const angle=v.spin*h
    q.yaw=v.yaw+angle
    if(blockedByWall(q,roadSpecs.spider,v)||occupied(q)){
      q.yaw=v.yaw
      v.spin=0
    }else{
      const forward=v.speed,side=v.lateral||0
      v.speed=forward*cos(angle)+side*sin(angle)
      v.lateral=(side*cos(angle)-forward*sin(angle))*Math.exp(-2.4*h)
      v.yaw=q.yaw
    }
    const c=cos(v.yaw),s=sin(v.yaw)
    q.x=v.x+h*(s*v.speed+c*(v.lateral||0))
    q.z=v.z+h*(c*v.speed-s*(v.lateral||0))
    if(blockedByWall(q,roadSpecs.spider,v)||occupied(q)){
      q.x=v.x;q.z=v.z
      v.speed=v.lateral=0
    }
    const floor=roof(q)
    v.fallSpeed=min(39,(v.fallSpeed||0)+19*h)
    q.y=max(floor,v.y-v.fallSpeed*h)
    if(blockedByWall(q,roadSpecs.spider,v)||occupied(q)){
      v.fallSpeed=v.speed=v.lateral=0
      return
    }
    v.x=q.x;v.z=q.z;v.y=q.y
    if(v.y<=floor){v.fallSpeed=0;return}
  }
}
// Probe the contact face, not the thickness of the solid behind it.
// Follow touching storeys and roof caps even when the index returns them out of order.
function facade(v){
  const walls=nearbyWalls(v.x,v.z,8)
  const sx=sin(v.yaw),sz=cos(v.yaw)
  const axes=abs(sx)>abs(sz)?['x','z']:['z','x']
  for(const axis of axes){
    const along=axis==='x'?sx:sz
    if(abs(along)<.45)continue
    const side=axis==='x'?'z':'x',w=axis==='x'?'w':'d',d=axis==='x'?'d':'w'
    const dir=sign(along)
    const face=b=>dir*b[axis]-b[w]/2
    const covers=b=>abs(b[side]-v[side])<=b[d]/2+.03
    let wall,gap=4.4
    for(const part of walls){
      const b=part.facade??part
      if(b.track||b.viaduct||b.signal||(!b.parkRail&&b.h<2.6)||b[d]<(b.parkRail?2.7:3)||b.base>v.y+.48||
         b.base+b.h<v.y+2||!covers(b))continue
      const distance=face(b)-dir*v[axis]
      if(distance<2.8||distance>gap)continue
      wall=b;gap=distance
    }
    if(!wall)continue
    let top=wall.base+wall.h,edge=face(wall),next=wall
    while(next){
      const last=next
      next=null
      for(const part of walls){
        const b=part.facade??part
        if(b.track||b.viaduct||b.signal||b.base>top+.1||b.base+b.h<=top+.001)continue
        // A stepped roof can narrow below the minimum width for attaching
        // to a new wall, while still crossing the outside pair of feet.
        if(b.ridge){
          if(abs(b[side]-v[side])>b[d]/2+roadSpecs.spider.w/2)continue
        }else if(b[d]<3||!covers(b))continue
        const setback=face(b)-face(last)
        if(abs(setback)>2.1||setback>last[w]+.1||setback< -b[w]-.1)continue
        if(!next||b.base+b.h>next.base+next.h)next=b
      }
      if(next){
        top=next.base+next.h
        edge=min(edge,face(next))
      }
    }
    return {axis,side,dir,edge:dir*edge,top,base:v.y,center:wall[side],span:wall[d]/2}
  }
}
export function spiderStep(v,input,dt,occupied){
  const throttle=!input&&v.cling?-1:input?.brake?0:input?.z||0
  const wall=v.cling||(throttle>0&&!v.roll&&!v.fallSpeed&&facade(v))
  if(!wall){
    if(v.y>ground(v.x,v.z,v.y)+.6&&roof(v)<v.y-.5){
      drop(v,dt,occupied,input)
      return true
    }
    v.fallSpeed=0
    return false
  }
  const {axis,side,dir,edge,top,base,center,span}=wall
  const start=dir*(v[axis]-edge)
  // Ease onto the lip, then taper the last stride into ground drive.
  // A short wall has less room to turn than a tower.
  const lip=ease((v.y-top+3.5)/3.5)
  const rise=throttle*dt*(16-lip*(4+5*ease((start+reach)/(reach+1))))
  const crest=v.y>=top-.001&&(rise>=0||start> -reach+.01)
  const q={...v}
  const normal=axis==='x'?dir*PI/2:dir>0?0:PI
  const turn=Math.atan2(sin(normal-v.yaw),cos(normal-v.yaw))
  q.yaw=v.yaw+max(-dt*5,min(dt*5,turn))
  const align=start> -reach+.001&&!crest&&v.y<top-.001
  q[axis]=edge+dir*(crest?max(-reach,start+rise):align?max(-reach,start-dt*8):min(-reach,start+dt*8))
  const lateral=dt*7*(input?.x||0)*(axis==='x'?-dir:dir)
  if(abs(q[side]+lateral-center)<=span+.03)q[side]+=lateral
  q.y=crest?top:align?v.y:min(top,max(base,v.y+rise))
  // On a diagonal approach keep the outside feet clear while aligning.
  const skew=abs(sin(q.yaw-normal))
  if(skew>.001&&!crest){
    const span=roadSpecs.spider.w*skew/2+roadSpecs.spider.d*abs(cos(q.yaw-normal))/2
    q[axis]=edge+dir*min(dir*(q[axis]-edge),-min(span+.02,-start+dt*8))
  }
  let hit=blockedByWall(q,roadSpecs.spider,v)
  // A recessed eave may require a later backstep. A low post behind us
  // should not prevent the initial vertical climb, but check the full hull
  // against the eave and overhead structures on every step.
  if(hit&&align&&rise>0&&hit['n'+axis]===dir){
    q[axis]=v[axis]
    q.y=min(top,v.y+rise)
    hit=blockedByWall(q,roadSpecs.spider,v)
  }
  // Leave room for an overhanging canopy without tunnelling through it.
  // Only back out against the contact normal and never into another body.
  if(hit&&!crest&&start< -reach-.01){
    q[axis]=v[axis]
    hit=blockedByWall(q,roadSpecs.spider,v)
  }
  if(hit&&rise>0&&!crest&&start> -reach-2.1&&hit['n'+axis]===-dir){
    q[axis]=v[axis]-dir*dt*8
    q.y=v.y
    hit=blockedByWall(q,roadSpecs.spider,v)
  }
  if(hit||occupied(q)){
    if(!v.cling)return false
    v.speed=v.lateral=v.climbingSpeed=0
    return true
  }
  // Don't drop through a narrow parapet while the rear feet still overlap it.
  const progress=dir*(q[axis]-edge)
  const cleared=crest&&progress>=1&&(roof(q)>=top-.12||progress>=6.1)
  v.cling=q.y<=base&&throttle<0||cleared?null:wall
  const angle=climbPitch(q.y-base,top-q.y+min(reach,max(0,-progress)))
  Object.assign(v,{x:q.x,y:q.y,z:q.z,yaw:q.yaw,speed:0,spin:0,lateral:0,
    climbingSpeed:(crest?dir*(q[axis]-v[axis]):q.y-v.y)/dt,pitchRoad:angle,bankRoad:0,spring:0,accel:0})
  return true
}
