// [yaw pivot X, Y, Z, trunnion offset along rotated +Z, tube length] in metres.
// Hull basis is vehiclePose (YXZ), then local Y turret and local -X elevation.
// The outer station follows the bore. Inside the fore/aft overlap use
// the selected feed, so the parallax correction cannot swap sides.
export function chainSide(v){
  const lateral=Math.sin(v.turret||0)*Math.cos(v.elevation||0)
  return Math.abs(lateral)>.17?Math.sign(lateral):v.port?1:-1
}
// In a radial section, the outer skin includes the rotating rim and thrusters.
// Project the luminous aperture along the bore to the last skin crossing.
const carrierSkin=[[0,.175],[1.45,.20],[2.5,.4],[5,.59],[7.6,.64],[10.4,.67],[11.3,1.15],[13.1,1.78],[15.12,2.5],[15.12,3.57],[8.2,5.36],[5.9,5.56],[0,5.56]]
export function carrierReach(pitch){
  const x=Math.cos(pitch),y=Math.sin(pitch),height=hardpoints.hive[1]
  let reach=0
  for(let i=1;i<carrierSkin.length;i++){
    const a=carrierSkin[i-1],b=carrierSkin[i]
    const dx=b[0]-a[0],dy=b[1]-a[1],det=x*dy-y*dx
    if(Math.abs(det)<1e-8)continue
    const t=(y*a[0]-x*(a[1]-height))/det
    if(t>=0&&t<=1)reach=Math.max(reach,(dy*a[0]-dx*(a[1]-height))/det)
  }
  return reach+.04
}
export const sternPivot=6.08
export const fangPort=.32
export const hardpoints={
  falcon:[0,3.44,-.365,3.1,1.86],tractor:[0,3.44,-.365,3.1,1.46],storm:[0,3.44,-.365,3.1,1.46],
  voidwalker:[0,.414,6.302,0,1.2765],seawolf:[0,2.56,2.19,0,1.75],sub:[0,1.06,2.68,0,.87],
  frigate:[0,4.96,11,1.27,3.57],hive:[0,1.005,0,0,.825],mirage:[1.45,.26,1.4,0,.65],
  mammoth:[0,5.52,-.525,1.5,2.28],fang:[0,2.17,-.2,0,1.48],salvo:[0,4.34,-1.76,0,2.19],
  // A forward hinge lets the outer tube depress clear of the hull.
  mech:[0,7.02,0,2.25,1.26],railtank:[0,2.68,0,3.94,1.76],spider:[0,3.35,0,2.52,1.32],
  skyfort:[0,6.04,0,10.62,1.45],ufo2:[0,3.53,0,3.72,.87],
  tank:[0,2.25,0,3.72,2.072],
  apc:[0,3.65,-.26,3.94,1.985],
  military:[0,3.44,-.365,3.1,1.46],
  hovercar:[0,.28,2.46,0,.54],
  ufo:[0,.71,0,2.57,.69],
  heli:[0,.32,2.57,0,.73],
  bizjet:[0,.56,5.9,0,.94],
  tandem:[0,.34,5.32,0,.91],
  skycar:[0,.32,2.63,0,.68],
  jetpack:[.39,1.13,.45,0,.39],
  gunship:[2.19,.55,-.79,0,1.688],
  jet:[1.45,.26,.4,0,1.273],
  b2:[0,.34,4.1,0,1.12],
  stealth:[1.45,.26,1.8,0,1.268],
  vtol:[1.45,.26,.2,0,.904],
  hoverbike:[.346,.28,1.58,0,.445]
}

// Retract long vehicle mounts over the roof until depression requires
// clearance. At steep angles retain the full original trunnion travel.
export function hingeReach(kind,pitch=0){
  const reach=hardpoints[kind][3]
  if(kind!=='military'&&kind!=='apc'&&kind!=='falcon'&&kind!=='tractor'&&kind!=='storm')return reach
  const folded=kind==='apc'?1.26:.92
  const t=Math.max(0,Math.min(1,(-pitch-.19)/.34))
  return folded+(reach-folded)*t*t*(3-2*t)
}

// The roof mount rises on its pedestal for steep shots over the roll cage.
export const pedestalLift=v=>v.kind==='mammoth'?Math.max(0,-Math.tan(v.elevation||0)*2.89-.315):0
// Common lift of the ring, primary and coaxial weapon.
export const ringHeight=.45
export const auxiliary=[.419,2.806,0,hardpoints.tank[3],1.412]
export function boreLength(v,coax=v.kind==='tank'&&v.coax){
  if(v.kind==='hive')return carrierReach(v.elevation||0)*(v.extension??1)
  const length=(coax?auxiliary:hardpoints[v.kind])[4]
  const kick=Math.min(1,Math.max(0,v.recoil??(v.kind==='tank'?((v.cooldown||0)-2.72)/.28:0)))
  const retreat=kick*(coax?.064:v.kind==='tank'?.346:v.kind==='apc'?.109:length*.046)
  return Math.max(0,length*Math.min(1,v.extension??1)-retreat)
}
