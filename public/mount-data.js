// [yaw pivot X, Y, Z, trunnion offset along rotated +Z, tube length] in metres.
// Hull basis is vehiclePose (YXZ), then local Y turret and local -X elevation.
export const hardpoints={
  mech:[0,6.04,1.79,.18,2.56],railtank:[0,2.68,0,.38,5.32],spider:[0,3.35,0,.15,3.34],
  skyfort:[0,1.35,9.08,0,1.45],ufo2:[0,1.31,2.94,0,.87],
  tank:[0,2.25,0,.517,5.275],
  apc:[0,3.65,-.673,.275,1.985],
  military:[0,3.44,-.365,.225,1.46],
  hovercar:[0,.48,2.49,0,.54],
  ufo:[0,.42,2.39,0,.59],
  heli:[0,.36,3.49,0,.73],
  bizjet:[0,.56,6.86,0,.94],
  tandem:[0,.53,5.96,0,.91],
  skycar:[0,.37,2.51,0,.68],
  jetpack:[.39,1.13,.61,0,.39],
  gunship:[0,.195,4.83,0,1.688],
  jet:[0,.224,4.32,0,1.273],
  b2:[0,.34,4.72,0,1.12],
  stealth:[0,.32,4.5,0,1.268],
  vtol:[0,.19,3.38,0,.904],
  hoverbike:[.346,.318,1.586,0,.445]
}

// Common lift of the ring, primary and coaxial weapon.
export const ringHeight=.45
// Mirrored fire control on aircraft: a shared magazine, one active muzzle.
// A shot looking aft must never originate behind the nose and cross the pilot.
export const tailZ={mech:-1.79,ufo2:-2.94,skyfort:-9.08,hovercar:-2.49,ufo:-2.39,heli:-3.45,bizjet:-6.86,tandem:-5.96,skycar:-2.51,jetpack:-.61,jet:-4.4,b2:-4.71,stealth:-4.52,gunship:-4.95,vtol:-3.48,hoverbike:-1.61}
export function podZ(kind,yaw,aft){
  return tailZ[kind]&&(aft??(Math.cos(yaw)<-1e-8))?tailZ[kind]:hardpoints[kind][2]
}
export const auxiliary=[.419,2.806,0,0,1.412]
export function boreLength(v,coax=v.kind==='tank'&&v.coax){
  const length=(coax?auxiliary:hardpoints[v.kind])[4]
  const kick=Math.min(1,Math.max(0,v.recoil??(v.kind==='tank'?((v.cooldown||0)-2.72)/.28:0)))
  const retreat=kick*(coax?.064:v.kind==='tank'?.346:v.kind==='apc'?.109:length*.046)
  return Math.max(0,length*Math.min(1,v.extension??1)-retreat)
}
