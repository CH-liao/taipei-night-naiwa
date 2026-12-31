import {marinas,water} from './map.js'

const west=marinas.filter(m=>m.west),left=water[0].x-water[0].w/2
// The western piers extend 60 cm beyond the stone retaining wall.
export function westLip(z){
  for(const m of west)if(Math.abs(z-m.z)<=5.5)return m.x+2
  return left
}

// Pair the dry boarding lanes with airfield.js and world-sectors.js.
// These small dock posts are independent of the river bridge columns.
export function quayPost(x,y,z,r,h){
  if(y>3.42||y+h<-.57||Math.abs(x+107.1)>r+2.4&&Math.abs(x+205.4)>r+.15)return false
  for(let i=0;i<marinas.length;i++){
    const m=marinas[i],d=Math.abs(z-m.z)
    if(d>5.5)continue
    if(i<4){
      if(y<1.2&&Math.abs(d-4.29)<r+.21&&Math.abs(x+107.11)<r+.21)return true
      if(Math.abs(d-3.72)<r+.06&&Math.abs(x+106.32)<r+.06)return true
    }else if(Math.abs(x-m.x)<r+.095&&Math.abs(d-4.4)<r+.095)return true
  }
  return false
}

// Hand reach, pull to the lip, then push off the leading leg. Both hit
// volumes and rendering read the same percentages of the ascent.
export const climbSeconds=.8
const ease=(t,a,b)=>{
  const v=Math.max(0,Math.min(1,(t-a)/(b-a)))
  return v*v*(3-2*v)
}
export function climbPose(climb){
  const reach=ease(climb,0,.18),pull=ease(climb,.14,.55),stand=ease(climb,.61,1)
  return {climb,swim:true,stroke:0,beat:0,time:climb*climbSeconds,
    y:1.02-.13*pull+.012*stand,
    angle:(.38-.19*reach+.64*pull)*(1-stand),
    roll:-.17*Math.sin(2*Math.PI*climb)}
}
export function climbLimb(t,d){
  const grip=ease(t,d<0?0:.041,d<0?.15:.21),pull=ease(t,.13,.57),release=ease(t,.57,.92)
  const knee=ease(t,d>0?.25:.39,.64)*(1-ease(t,d>0?.69:.62,1))
  return {raise:-.65-1.38*grip+1.93*pull+.1*release,
    sweep:-d*.1*grip*(1-release),flare:d*(.74-.63*grip+.05*release),
    flex:-.87+.67*grip-.92*pull+.98*release,
    swing:-.18*(1-release)-(d>0?1.58:.68)*knee,roll:d*(.13-.09*release),
    bend:.52*(1-release)+1.39*knee,pitch:-.18*(1-release)+.36*knee}
}
export function climbPoint(plan,t){
  const forward=.18*ease(t,.28,.56)+.82*ease(t,.56,.96)
  return {
    x:plan.x+(plan.end.x-plan.x)*forward,
    z:plan.z+(plan.end.z-plan.z)*forward,
    y:plan.y+(plan.end.y-plan.y)*ease(t,.1,.66)
  }
}
