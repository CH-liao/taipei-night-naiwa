import {newRoad} from './utility-data.js'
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
  nova:setup(-.642),gt:setup(-.553),sport:setup(-.553),skycar:air,seawolf:air,catamaran:air,
  // The hover coupe keeps its raised sight line above the dashboard.
  hovercar:{...air,eyeY:1.06,eyeZ:0}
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

// Clearance for the selector and the hand is measured from the driver's
// seat. A column selector leaves the bus aisle unobstructed.
const consoleShift=new Set(['amphibian','buggy','military','storm','tractor','falcon','armored','apc','semi','firetruck','ambulance'])
export function shiftStyle(kind){
  return consoleShift.has(kind)?'stick':kind==='bus'?'column':newRoad[kind]?.bike?'clutch':null
}
export function selectorAngle(pull){
  // Reach the knob before moving the lever. Return it to centre before
  // the grip releases, including when changing down under braking.
  return Math.sign(pull)*.41*max(0,(abs(pull)-.62)/.38)
}
export function driverGrip(kind,d,turn,pull=0){
  const angle=(d===1?.265:Math.PI-.265)+turn,h=.19*sin(angle)
  const x=.19*cos(angle),y=.71+h*cos(.361),z=.45+h*sin(.361)
  if(d>0||!pull)return [x,y,z]
  const column=kind==='bus',a=selectorAngle(pull)
  const u=min(1,abs(pull)/.62),t=u*u*(3-2*u)
  const targetX=column?-.208-.104*cos(a):.018-newRoad[kind].seatX
  const targetY=column?.692-.104*sin(a):.323+.119*cos(a)
  const targetZ=column?.477:.165+.119*sin(a)
  return [x+(targetX-x)*t,y+(targetY-y)*t,z+(targetZ-z)*t-.048*4*t*(1-t)]
}

// Observe the replicated gear change. Missing a packet still produces one
// pull, and starting to watch another vehicle never replays its last shift.
export function shiftPull(){
  let source,last,driver,lastTime=-Infinity,start=-Infinity,side=0,queued=0,duration=0
  return (v,t)=>{
    const gear=v.gearIndex
    const id=v.id??v.kind
    const current=v.seats?.[0],enabled=v.ignition!==false&&!(v.hp<=0)&&gear&&(!v.seats||current!=null)
    if(id!==source||driver!==current||t-lastTime>.36||t<lastTime||!enabled)side=queued=0
    else{
      if(side&&t-start>=duration){
        side=queued
        queued=0
        start+=duration
      }
      if(last&&last!==gear){
        const next=gear>last?-1:1
        // On consecutive downshifts, finish the current reach instead of
        // snapping the arm to the wheel while it is still on the lever.
        if(side&&duration>.19)queued=next
        else{
          const style=shiftStyle(v.kind)
          duration=style==='stick'?.41:style==='column'?.29:.19
          side=next
          start=t
        }
      }
    }
    source=id
    driver=current
    last=enabled?gear:0
    lastTime=t
    if(!side)return 0
    const phase=(t-start)/duration
    return side*sin(Math.PI*(duration>.19?phase:phase*.78+.22))**2
  }
}
