import {krakenArms} from './kraken.js'
import {seekerPrompt,direction,validSightOffset} from './gunnery.js'
import {traceScene,traceWall} from './rules.js'

const {min,max,atan2,hypot,sin,cos,asin}=Math
const along=(a,d,r)=>({x:a.x+r*d.x,y:a.y+r*d.y,z:a.z+r*d.z})
function pivotAt(v,k){
  return {x:v.x,y:k===2?min(-.9,v.y+.45):v.y+(k===1?7.53:5.64),z:v.z}
}
function lateral(k,rounds){return (rounds%2?1:-1)*(k===1?.19:1.353)}

// Authoritative muzzle construction is shared with the projected impact pip.
export function krakenBore(v,k,rounds,yaw,angle){
  const g=krakenArms[k],pitch=k===2||k===3?0:min(g.high??1.45,max(g.low??-1.45,angle))
  const pivot=pivotAt(v,k),dir=direction(yaw,pitch)
  const muzzle=along(pivot,dir,k===1?1.8:5.25),side=lateral(k,rounds)
  muzzle.x+=cos(yaw)*side
  muzzle.z-=sin(yaw)*side
  return {pivot,dir,muzzle,pitch}
}

// Converge the alternating barrels on a point on the optical ray. No target
// selection, velocity prediction or leading a moving aircraft.
export function krakenSight(v,p,camera,optical,yaw,pitch,bodies,actors,poles){
  const k=p.krakenGun??0,g=krakenArms[k],rounds=p.krakenAmmo??g.clip
  const pivot=pivotAt(v,k)
  let offset=[0,0]
  if(k<=1){
    const start=along(camera,optical,max(0,(pivot.x-camera.x)*optical.x+(pivot.y-camera.y)*optical.y+(pivot.z-camera.z)*optical.z))
    const {end}=traceScene(null,start,optical,g.range,bodies,actors,null,poles)
    const x=end.x-pivot.x,z=end.z-pivot.z,r=hypot(x,z),side=lateral(k,rounds)
    if(r>Math.abs(side)){
      const a=atan2(x,z)-asin(side/r)-yaw,b=atan2(end.y-pivot.y,Math.sqrt(r*r-side*side))-pitch
      const delta=atan2(sin(a),cos(a))
      if(validSightOffset(pitch,delta,b))offset=[delta,b]
    }
  }
  const angle=pitch+offset[1]
  const {muzzle,dir,pitch:actual}=krakenBore(v,k,rounds,yaw+offset[0],angle)
  const distance=hypot(muzzle.x-pivot.x,muzzle.y-pivot.y,muzzle.z-pivot.z)
  const ray={x:(muzzle.x-pivot.x)/distance,y:(muzzle.y-pivot.y)/distance,z:(muzzle.z-pivot.z)/distance}
  const blocked=k===3?traceWall(pivot,dir,.28,null,poles)<18:traceWall(pivot,ray,.08,null,poles)<distance
  const hit=k===3?{...along(pivot,dir,g.range),y:v.y+.46}:k<=1?traceScene(null,muzzle,dir,g.range,bodies,actors,null,poles).end:null
  const status=p.krakenWait?'裝填 '+p.krakenWait+' 秒':blocked?'受阻':k===4?(v.y< -1.2?'需上浮發射':p.krakenLock?'已鎖定':seekerPrompt):
    k===2?(p.torpedoReady?'已捕捉水中目標':'瞄準水中載具'):k===3?'前方 18 m':actual!==angle?'角度受限':''
  return {offset,hit:blocked?muzzle:hit,blocked,caption:g.name+(g.clip?' '+rounds+'/'+g.clip:'')+(status?'　'+status:'')}
}
