const {abs,cos,sin}=Math
export const padHeight=3.09
export function canDock(v){
  return ['heli','hoverbike','jetpack','hovercar','ufo'].includes(v.kind)
}
// Flight deck rails at ±3.65, central turret and bridge aft of the H.
// Test the rotated footprint, not just the pilot position.
export function overPad(v,ship,spec){
  if(!ship?.hp||!canDock(v)||v.y<ship.y+padHeight-.012)return false
  const dx=v.x-ship.x,dz=v.z-ship.z,c=cos(ship.yaw),s=sin(ship.yaw)
  const u=dx*c-dz*s,z=dx*s+dz*c
  const a=abs(cos(v.yaw-ship.yaw)),b=abs(sin(v.yaw-ship.yaw))
  const w=(spec.w*a+spec.d*b)/2,d=(spec.d*a+spec.w*b)/2
  return abs(u)+w<3.38&&z-d>1.31&&z+d<8.8
}
export function carry(v,from,to){
  const turn=to.yaw-from.yaw,c=cos(turn),s=sin(turn)
  const x=v.x-from.x,z=v.z-from.z
  return {x:to.x+x*c+z*s,y:to.y+padHeight,z:to.z+z*c-x*s,yaw:v.yaw+turn}
}
