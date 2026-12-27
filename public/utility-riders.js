// Independent from rules.js. The same seat-space anchors drive the rider,
// steering grips and the server-side collision volumes of both avatar types.
const {abs,min,max,sin,cos}=Math
const fit=(lean,hip,hand,foot,pillion=false)=>({lean,hip,hand,foot,pillion})
const pillion=fit(.27,.118,[.261,.326,.384],[.313,-.306,.131],true)
const presets={
  // Scooter seatPose is below the cushion by design.
  bike:fit(.145,.341,[.279,.64,.5],[.287,-.157,.243]),
  jetpack:fit(.02,.832,[.299,.91,.39],[.152,.04,.056]),
  hoverbike:fit(.157,.34,[.307,.601,.495],[.312,-.311,.143]),
  maglev:fit(.217,.34,[.312,.623,.501],[.308,-.272,.091]),
  jetski:fit(.223,.34,[.312,.635,.525],[.414,-.36,-.012]),
  superbike:fit(.61,.152,[.322,.355,.506],[.332,-.438,-.083]),
  naked:fit(.385,.124,[.342,.412,.529],[.314,-.421,-.04]),
  dirtbike:fit(.324,.141,[.328,.419,.531],[.296,-.442,.045]),
  cruiser:fit(.105,.151,[.354,.583,.477],[.334,-.376,.387]),
  motogp:fit(.711,.117,[.289,.311,.482],[.343,-.412,-.107])
}
const rearScooter=fit(.193,.373,[.283,.548,.561],[.289,-.127,.314],true)
// Rise progressively on the pegs when the trail bike gathers speed.
export const standing=s=>s.kind==='dirtbike'&&!!s.vehicle?min(1,max(0,(abs(s.speed||0)-9)/8)):0
export function saddle(s){
  return s.seat>0&&presets[s.kind]?s.kind==='bike'?rearScooter:pillion:presets[s.kind]
}
export function riderTurn(s){
  return max(-1,min(1,s.steer||0))*.365/(1+abs(s.speed||0)*.074)
}
export function riderGrip(s,d){
  const setup=saddle(s)
  if(!setup)return [d*.27,.64,.5]
  const [x,y,z]=setup.hand
  if(setup.pillion||['bike','jetpack','hoverbike','maglev','jetski'].includes(s.kind))return [d*x,y,z]
  const a=riderTurn(s)
  return [d*x*cos(a)-.059*sin(a),y,z+.059*(1-cos(a))-d*x*sin(a)]
}
