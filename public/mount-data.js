// [yaw pivot X, Y, Z, trunnion offset along rotated +Z, tube length] in metres.
// Hull basis is vehiclePose (YXZ), then local Y turret and local -X elevation.
export const hardpoints={
  tank:[0,2.25,0,.517,5.275],
  apc:[0,3.15,-.673,.275,1.985],
  military:[0,2.95,-.365,.225,1.46],
  gunship:[0,.195,2.901,0,1.688],
  jet:[0,.224,2.784,0,1.273],
  stealth:[0,.32,2.972,0,1.268],
  vtol:[0,.19,2.21,0,.904],
  hoverbike:[.346,.318,.93,0,.445]
}

export const auxiliary=[.419,2.806,0,0,1.412]
export function boreLength(v,coax=v.kind==='tank'&&v.coax){
  const length=(coax?auxiliary:hardpoints[v.kind])[4]
  const kick=Math.min(1,Math.max(0,v.recoil??(v.kind==='tank'?((v.cooldown||0)-2.72)/.28:0)))
  const retreat=kick*(coax?.064:v.kind==='tank'?.346:v.kind==='apc'?.109:length*.046)
  return Math.max(0,length*Math.min(1,v.extension??1)-retreat)
}
