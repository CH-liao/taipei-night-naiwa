import {fleetSpecs} from './rules.js'
import {chassis} from './driving.js'

const {hypot,sin,cos,min}=Math
const reach=Object.fromEntries(Object.entries(fleetSpecs).map(([k,s])=>[k,hypot(s.w,s.d)/2+1.18]))
export const walkerReach=v=>reach[v.kind]

// Both solvers apply the same linear and angular impulse to the chassis.
// The actor may be a frozen network snapshot. Only the room moves it.
export function walkerImpulse(v,a,nx,nz){
  const dx=a.x-v.x,dz=a.z-v.z
  const u=a._?.tumble
  const vx=sin(v.yaw)*v.speed+cos(v.yaw)*(v.lateral||0)+(v.spin||0)*dz
  const vz=cos(v.yaw)*v.speed-sin(v.yaw)*(v.lateral||0)-(v.spin||0)*dx
  const closing=nx*(vx-(u?.x??sin(a.yaw||0)*(a.speed||0)))+nz*(vz-(u?.z??cos(a.yaw||0)*(a.speed||0)))
  if(closing>3){
    const kg=chassis[v.kind]?.mass??fleetSpecs[v.kind].mass
    const side=Math.max(-4,Math.min(4,(dx*nz-dz*nx)*2.3+(vx*nz-vz*nx)*.19))
    const loss=min(.31,85/(kg+85))
    v.speed*=1-loss
    v.lateral*=1-loss
    v.spin+=side*loss*.46
    return {side,closing,mass:kg/(kg+170)}
  }
}
