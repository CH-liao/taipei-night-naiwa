// [yaw pivot X, Y, Z, trunnion offset along rotated +Z, tube length] in metres.
// Hull basis is vehiclePose (YXZ), then local Y turret and local -X elevation.
export const hardpoints={
  mech:[0,7.02,0,.18,2.56],railtank:[0,2.68,0,.38,5.32],spider:[0,3.35,0,.15,3.34],
  skyfort:[0,6.04,0,10.62,1.45],ufo2:[0,3.53,0,3.72,.87],
  tank:[0,2.25,0,.517,5.275],
  apc:[0,3.65,-.673,.275,1.985],
  military:[0,3.44,-.365,.225,1.46],
  hovercar:[0,.28,2.46,0,.54],
  ufo:[0,.22,0,0,.69],
  heli:[0,.32,3.05,0,.73],
  bizjet:[0,.56,5.9,0,.94],
  tandem:[0,.34,5.32,0,.91],
  skycar:[0,.32,2.63,0,.68],
  jetpack:[.39,1.13,.45,0,.39],
  gunship:[0,.425,3.87,0,1.688],
  jet:[0,.31,3.7,0,1.273],
  b2:[0,.34,4.1,0,1.12],
  stealth:[0,.34,3.85,0,1.268],
  vtol:[0,.3,3.05,0,.904],
  hoverbike:[.346,.28,1.58,0,.445]
}

// Common lift of the ring, primary and coaxial weapon.
export const ringHeight=.45
export const auxiliary=[.419,2.806,0,0,1.412]
export function boreLength(v,coax=v.kind==='tank'&&v.coax){
  const length=(coax?auxiliary:hardpoints[v.kind])[4]
  const kick=Math.min(1,Math.max(0,v.recoil??(v.kind==='tank'?((v.cooldown||0)-2.72)/.28:0)))
  const retreat=kick*(coax?.064:v.kind==='tank'?.346:v.kind==='apc'?.109:length*.046)
  return Math.max(0,length*Math.min(1,v.extension??1)-retreat)
}
