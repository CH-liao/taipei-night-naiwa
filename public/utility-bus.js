// The station route boards on the -X (curb) side. Three of the existing
// eight slots point to the floor instead of a cushion. Never store a second
// passenger list or a separate stance flag on either end of the connection.
export const busFloor=.52
export const busPoles=[2.558,1.378,-1.441]
export const poleX=-.67
const grip=[-.377,1.201,.36]
const aisle=i=>[poleX-grip[0],busFloor,busPoles[i]-grip[2]]
const seated=z=>[.681,.739,z]
export const busSlots=[
  [.649,.89,4.29],aisle(0),seated(1.69),aisle(1),seated(.61),aisle(2),seated(-1.684),[-.645,.739,-3.809]
]
export const busStand=s=>s.kind==='bus'&&!!s.vehicle&&(s.seat===1||s.seat===3||s.seat===5)
export const busGrip=d=>d<0?grip:[.278,.843,.186]

// Reconstruct weight transfer from the same inputs as the driver animation.
// No local clocks or pose history: a late join starts in the same lean.
// +Z is forward, +X is left. Positive roll shifts the head towards -X.
export function busBalance(s){
  const speed=s.speed||0,travel=Math.min(1,Math.abs(speed)*.29)
  const brake=travel*Math.max(0,Math.min(1,s.braking||0))
  const corner=travel*Math.tanh((s.steer||0)*Math.min(5.2,Math.abs(speed)*.48))
  const brace=Math.max(0,Math.min(1,Math.max(s.brace||0,(s.hit||0)/.36)))
  const load=Math.max(brake,Math.abs(corner)*.63,brace)
  return {lean:.021+.246*Math.sign(speed)*brake+.072*brace,tilt:.211*corner,load}
}
