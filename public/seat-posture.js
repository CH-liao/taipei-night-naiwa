// Measured from the cushion datum returned by seatPose, +Z forward.
// Human and milk-frog rigs keep their original bone lengths and scale.
const {cos,sin,abs,min,max}=Math
function setup(lean,craft=false,pedal=0){
  const hip=.118
  const y=craft?.593:.49,z=craft?.43:.209,r=craft?.195:.19,tilt=.361
  const eyeY=hip+.743*cos(lean)-.018*sin(lean)+.05
  const eyeZ=.743*sin(lean)+.018*cos(lean)+.138
  return {lean,hip,y,z,r,tilt,craft,pedal,eyeY,eyeZ}
}
const air=setup(-.22,true)
const positions={
  apex:setup(-.685),gt1:setup(-.71,false,.03),f1:setup(-.71,false,.092),viper:setup(-.642),
  nova:setup(-.642),gt:setup(-.553),sport:setup(-.553),skycar:air,catamaran:air
}
export const lowSeat=kind=>positions[kind]
export function steeringRoll(s,npc){
  return max(-1,min(1,s.steer||0))*(npc?-min(.61,abs(s.speed||0)*.18):.93)
}
export function seatedGrip(fit,d,turn){
  const {r,y,z,tilt,craft}=fit
  const h=d*r*sin(turn)
  return craft?[d*r,y,z]:[d*r*cos(turn),y+h*cos(tilt),z+h*sin(tilt)]
}

// Observe the replicated gear change. Missing a packet still produces one
// pull, and starting to watch another vehicle never replays its last shift.
export function shiftPull(){
  let source,last,lastTime=-Infinity,start=-Infinity,side=0
  return (v,t)=>{
    const gear=v.gearIndex
    const id=v.id??v.kind
    if(id!==source||t-lastTime>.36||t<lastTime||v.ignition===false||!gear||v.hp<=0)side=0
    else if(last&&last!==gear){
      side=gear>last?-1:1
      start=t
    }
    source=id
    last=gear
    lastTime=t
    if(!side||t-start>=.19)return 0
    const phase=(t-start)/.19
    return side*sin(Math.PI*(phase*.78+.22))**2
  }
}
