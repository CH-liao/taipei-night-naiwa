// Record in-process server ticks. The local visual run replays the resulting
// public pose fields, without adding a warp or debug command to the game.
import {World} from '../sim.js'
import {emergencyExit,specialMovement} from '../recovery.js'

export function descentFrames(){
  const frames={}
  for(const brake of [false,true]){
    const w=new World(()=>.5),p=w.add('pilot','Test'),v=w.act(p.id,'callCraft','heli')
    Object.assign(v,{x:550,y:105,z:-940,yaw:Math.PI/2,grounded:false,speed:13,vy:-3})
    w.vehicles=[];w.npcs=[];w.craft=[v];w.actors=[p]
    w.board(p,v,0,true)
    if(!emergencyExit(w,p,v))throw Error('exit failed')
    w.craft=[]
    const history=[]
    for(let n=0;n<1200;n++){
      const turn=p.canopy==='glide'&&p.chuteTime<1.6
      w.input(p.id,{glideX:turn?.84:0,glideZ:brake&&p.y<8?-1:1,jump:n===68})
      specialMovement(w,p,1/30)
      const {x,y,z,vy,speed,yaw,bodyYaw,airborne,parachute,skydive,canopy,chuteTime,bankInput,
        pendulum,trimInput,flare,action}=p
      history.push({x,y,z,vy,speed,yaw,bodyYaw,airborne,parachute,skydive,canopy,chuteTime,bankInput,
        pendulum,trimInput,flare,action,age:chuteTime})
      if(!canopy)break
    }
    const land=history.findIndex(p=>p.canopy==='step'||p.canopy==='roll')
    if(land<0)throw Error('no landing')
    if(!brake){
      frames.dive=history.slice(0,68)
      frames.opening=history.slice(68,91)
      frames.turn=history.slice(91,151)
    }
    frames[brake?'flare':'approach']=history.slice(land-53,land)
    frames[brake?'step':'roll']=history.slice(land)
  }
  return frames
}

export function descent(frames){
  const names=Object.keys(frames)
  return (at,state,me,view,options)=>{
    const name=names[Math.floor(at/2500)%names.length],list=frames[name]
    const pose=list[Math.floor(at%2500/2500*list.length)]
    const self={...me,...pose,pitch:0,kind:null,vehicle:null,seat:0,aim:false,hp:100,hit:0}
    const frame={...state,players:new Map([[self.id,self]]),npcs:new Map(),vehicles:new Map(),craft:new Map(),projectiles:new Map()}
    const yaw=pose.yaw+(name==='turn'?2.75:name==='opening'?1.16:name==='roll'?1.45:.23)
    const lens={...view,settings:{...options,firstPerson:false},received:undefined,tick:60+at*.03,
      pos:{...self},yaw,pitch:name==='turn'?.11:-.14,online:[self.id],aim:false,thermal:false,
      photo:null,rear:false,predictedCar:null,pin:null,draw:null,gun:null,swing:null,gestures:null}
    return {state:frame,me:self,view:lens,name}
  }
}
