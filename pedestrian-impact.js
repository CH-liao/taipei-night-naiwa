import {bodyRadius,vehicleContact,fleetSpecs,moveBody} from './public/rules.js'
import {chassis} from './public/driving.js'
import {ground} from './public/map.js'

const {abs,min,max,hypot,sin,cos}=Math
const reach=Object.fromEntries(Object.entries(fleetSpecs).map(([k,s])=>[k,hypot(s.w,s.d)/2+1.18]))
export const walkerReach=v=>reach[v.kind]

// Invoked at the vehicle solver's swept substeps. A downed NPC occupies
// a wider, lower volume until the normal respawn removes the body.
export function bumpWalker(world,v,a,driver){
  const dx=a.x-v.x,dz=a.z-v.z,r=walkerReach(v)
  if(abs(dx)>r||abs(dz)>r||a.vehicle||a.waitingSpawn||a.transfer?.id===v.id||a.dragged?.id===v.id)return true
  const spec=fleetSpecs[v.kind]
  if(a.y>=v.y+spec.height||a.y+(a.hp?1.7:.56)<=v.y)return true
  const radius=a.hp?bodyRadius(a):1.04
  const push=vehicleContact(v,a,radius)
  if(!push)return true
  const depth=hypot(push.x,push.z),nx=push.x/depth,nz=push.z/depth
  const u=a._.tumble
  const vx=sin(v.yaw)*v.speed+cos(v.yaw)*(v.lateral||0)+(v.spin||0)*dz
  const vz=cos(v.yaw)*v.speed-sin(v.yaw)*(v.lateral||0)-(v.spin||0)*dx
  const closing=nx*(vx-(u?.x??sin(a.yaw||0)*(a.speed||0)))+nz*(vz-(u?.z??cos(a.yaw||0)*(a.speed||0)))
  const fresh=a._.lastBumper!==v.id||world.time-a._.lastBump>.28
  a._.lastBumper=v.id
  a._.lastBump=world.time
  if(fresh&&closing>3){
    const kg=chassis[v.kind]?.mass??spec.mass
    const mass=kg/(kg+170)
    const impulse=min(29,closing*mass*1.09)
    const side=Math.max(-4,Math.min(4,(dx*nz-dz*nx)*2.3+(vx*nz-vz*nx)*.19))
    const x=nx*impulse+nz*side,z=nz*impulse-nx*side
    const yaw=Math.atan2(x,z)
    if(a.hp)world.hurt(a,closing*mass*6.5,driver,yaw,{cause:'vehicle'})
    a._.tumble={x,z,vy:min(8,impulse*.32),age:0}
    a.impact=yaw
    a.speed=0
    const loss=min(.31,85/(kg+85))
    v.speed*=1-loss
    v.lateral*=1-loss
    v.spin+=side*loss*.46
  }
  // Correct even on the fatal substep. If the pavement is blocked the
  // bumper must stop instead of pushing a character through a wall.
  const gap=depth+(a.hp?0:1.04-radius)+.003
  return moveBody(a,nx*gap,nz*gap,bodyRadius(a),a.hp?1.7:.56,world.poles)&&!vehicleContact(v,a,a.hp?radius:1.04)
}

export function slideWalker(world,a,dt){
  const u=a._.tumble
  u.age+=dt
  const floor=ground(a.x,a.z,a.y)
  u.vy-=18*dt
  a.y=max(floor,a.y+u.vy*dt)
  const airborne=a.y>floor+.001
  if(!airborne)u.vy=0
  const count=max(1,Math.ceil(hypot(u.x,u.z)*dt/.19))
  for(let i=0;i<count;i++){
    if(!moveBody(a,u.x*dt/count,u.z*dt/count,bodyRadius(a),a.hp?1.7:.56,world.poles)){
      u.x=u.z=0
      break
    }
  }
  // A parked vehicle can be at rest between solver ticks. Resolve the
  // landing footprint as well as the slide without awarding another hit.
  for(const v of world.mobile??[]){
    if(!v.hp||a.y>=v.y+fleetSpecs[v.kind].height||a.y+(a.hp?1.7:.56)<=v.y)continue
    const r=walkerReach(v)
    if(abs(a.x-v.x)>r||abs(a.z-v.z)>r)continue
    const push=vehicleContact(v,a,a.hp?bodyRadius(a):1.04)
    if(!push)continue
    const length=hypot(push.x,push.z),nx=push.x/length,nz=push.z/length
    const normal=min(0,u.x*nx+u.z*nz)
    u.x-=normal*nx;u.z-=normal*nz
    moveBody(a,push.x,push.z,bodyRadius(a),a.hp?1.7:.56,world.poles)
  }
  const drag=Math.exp(-dt*(airborne?.86:6.3))
  u.x*=drag;u.z*=drag
  a.tumble=min(1,u.age*6)*min(1,hypot(u.x,u.z)*.25)
  if(!airborne&&(hypot(u.x,u.z)<.35||u.age>2)){
    delete a._.tumble
    delete a.tumble
  }
}
