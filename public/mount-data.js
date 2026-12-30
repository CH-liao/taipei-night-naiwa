// [yaw pivot X, Y, Z, trunnion offset along rotated +Z, tube length] in metres.
// Hull basis is vehiclePose (YXZ), then local Y turret and local -X elevation.
// The outer station follows the bore. Inside the fore/aft overlap use
// the selected feed, so the parallax correction cannot swap sides.
export function chainSide(v){
  const lateral=Math.sin(v.turret||0)*Math.cos(v.elevation||0)
  return Math.abs(lateral)>.17?Math.sign(lateral):v.port?1:-1
}
export const fangPort=.32
export const hardpoints={
  frigate:[0,3.88,11,1.27,3.57],hive:[0,1.005,0,0,.825],mirage:[0,.39,4.1,0,.65],
  mammoth:[0,5.52,-.525,.48,2.28],fang:[0,2.17,-.2,0,1.48],salvo:[0,3.34,-1.76,0,2.19],
  // A forward hinge lets the outer tube depress clear of the hull.
  mech:[0,7.02,0,2.25,1.26],railtank:[0,2.68,0,3.94,1.76],spider:[0,3.35,0,2.52,1.32],
  skyfort:[0,6.04,0,10.62,1.45],ufo2:[0,3.53,0,3.72,.87],
  tank:[0,2.25,0,3.72,2.072],
  apc:[0,3.65,-.673,3.94,1.985],
  military:[0,3.44,-.365,2.56,1.46],
  hovercar:[0,.28,2.46,0,.54],
  ufo:[0,.71,0,2.57,.69],
  heli:[0,.32,2.57,0,.73],
  bizjet:[0,.56,5.9,0,.94],
  tandem:[0,.34,5.32,0,.91],
  skycar:[0,.32,2.63,0,.68],
  jetpack:[.39,1.13,.45,0,.39],
  gunship:[2.19,.55,-.79,0,1.688],
  jet:[0,.31,3.7,0,1.273],
  b2:[0,.34,4.1,0,1.12],
  stealth:[0,.34,4.04,0,1.268],
  vtol:[0,.3,3.05,0,.904],
  hoverbike:[.346,.28,1.58,0,.445]
}

// The roof mount rises on its pedestal for steep shots over the roll cage.
export const pedestalLift=v=>v.kind==='mammoth'?Math.max(0,-Math.tan(v.elevation||0)*1.935-.315):0
// Common lift of the ring, primary and coaxial weapon.
export const ringHeight=.45
export const auxiliary=[.419,2.806,0,hardpoints.tank[3],1.412]
export function boreLength(v,coax=v.kind==='tank'&&v.coax){
  const length=(coax?auxiliary:hardpoints[v.kind])[4]
  const kick=Math.min(1,Math.max(0,v.recoil??(v.kind==='tank'?((v.cooldown||0)-2.72)/.28:0)))
  const retreat=kick*(coax?.064:v.kind==='tank'?.346:v.kind==='apc'?.109:length*.046)
  return Math.max(0,length*Math.min(1,v.extension??1)-retreat)
}
