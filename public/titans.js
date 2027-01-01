import {ground} from './map.js'
import {coachForm} from './coach-form.js'
import * as T from 'three'
import {parts,finish,enamel as paint,chrome,carbon,dark,cyan,ice,amber,red,blue} from './coach.js'
import {fleetSpecs,craftSpecs,vehiclePose,craftPanes} from './rules.js'
import {bridgeWalls,mechChest} from './titan-shell.js'
import {hardpoints,boreLength} from './mount-data.js'
import {hullWear} from './craft.js'
import {sportFinish} from './sport-custom.js'
import {pilotPanel} from './fleet-craft-instruments.js'
import {wreckShell} from './wreck.js'

const sides=[-1,1],tau=2*Math.PI,half=Math.PI/2
const drum=new T.CylinderGeometry(.5,.5,1,20)
const pod=new T.SphereGeometry(.5,20,12)
const build=fn=>{const b=parts();fn(b);return b.finishMesh()}
const tint={mech:0xf15327,spider:0x902a58,railtank:0x316090,skyfort:0x556689,ufo2:0x7139b8}
export const isTitan=k=>Object.hasOwn(tint,k)
function vents(b,x,y,z,n,step,width){
  for(let i=0;i<n;i++)b.add(i%4?dark:chrome,x,y+i*step,z,width,step*.6,.06)
}
function mech(b){
  b.add(dark,0,3.11,0,1.86,1.58,1.4)
  for(const slab of mechChest)b.add(paint,...slab)
  for(const x of [-.618,.618])b.rail(chrome,[x,4.6,1],[x,5.28,.905],.049)
  b.add(carbon,0,5.88,0,1.2,1.09,1.25)
  b.add(paint,0,6.39,0,1.37,.36,1.45)
  b.add(cyan,0,6.11,.643,1.08,.136,.052)
  for(const s of sides){
    b.add(chrome,s*.56,6.41,.13,.095,.88,.2,0,0,-s*.21)
    b.add(paint,s*1.61,5.12,0,.99,.88,1.88,0,0,s*-.16)
    b.add(ice,s*1.61,5.02,.96,.73,.115,.03)
    b.add(carbon,s*1.59,4.31,-.12,.62,1.18,.81,-.29)
    b.stamp(drum,chrome,s*1.59,3.84,-.24,.79,.83,.79,0,0,half)
    b.add(paint,s*1.63,3.58,.46,.82,.83,1.63,-.23)
    for(let i=0;i<4;i++)b.add(dark,s*(1.34+.18*i),3.71,1.34,.15,.47,.43)
    b.add(carbon,s*.91,4.52,-1.02,.68,1.84,.63)
    vents(b,s*.91,4.12,-1.35,8,.125,.56)
    b.rail(chrome,[s*1.18,5.19,.92],[s*.69,4.61,.98],.23,.34)
    b.rail(amber,[s*1.07,5.15,1.08],[s*.72,4.68,1.15],.066)
    b.add(paint,s*.87,2.82,0,1.03,.62,1.41)
  }
  // Split breastplate, swept pauldrons, heat ducts and paired thrusters.
  for(const s of sides){
    b.rail(paint,[.09*s,4.23,1.06],[1.08*s,4.68,1.02],.49,.32)
    b.rail(carbon,[.17*s,4.03,1.18],[1.15*s,4.48,1.11],.126,.16)
    b.rail(ice,[.24*s,4.08,1.26],[.93*s,4.38,1.2],.041)
    b.rail(paint,[1.1*s,5.26,-.18],[1.89*s,5.74,-.88],.44,.53)
    b.rail(chrome,[.28*s,6.25,.73],[.92*s,6.66,.4],.086,.13)
    b.add(amber,1.65*s,5.57,-.32,.65,.05,.58,0,0,-.18*s)
    b.add(paint,1.38*s,4.98,-1.02,.33,1.15,.56,-.19)
    for(const j of [-1,1]){
      const x=s*(.86+.177*j)
      b.stamp(drum,dark,x,5.15,-1.32,.39,.52,.39,half)
      b.stamp(drum,chrome,x,5.15,-1.59,.34,.08,.34,half)
      b.stamp(drum,cyan,x,5.15,-1.64,.24,.04,.24,half)
    }
    b.rail(chrome,[.41*s,3.02,-.75],[.77*s,3.79,-1.09],.16)
    b.rail(paint,[.24*s,4.27,-1.04],[.22*s,5.32,-1.19],.32,.39)
    b.add(ice,s*.23,4.85,-1.42,.08,.71,.06)
    for(let i=0;i<3;i++)b.add(amber,s*1.62,3.45+i*.14,-.48,.48,.053,.05)
  }
  b.stamp(drum,carbon,0,4.24,1.23,.54,.19,.54,half)
  b.stamp(drum,cyan,0,4.24,1.34,.38,.05,.38,half)
  vents(b,0,3.43,.96,6,.135,1.13)
}
function boot(b){
  b.add(carbon,0,2.08,-.12,.85,1.17,.91,-.22)
  b.stamp(drum,chrome,0,1.53,.1,.83,1.02,.83,0,0,half)
  b.add(paint,0,1.11,0,1.03,1.28,1.2,.15)
  b.add(dark,0,.19,.16,1.22,.38,2.12)
  b.add(paint,0,.45,.29,1.15,.39,1.87,-.11)
  for(const s of sides){
    b.rail(chrome,[s*.39,.61,-.42],[s*.39,2.11,-.58],.12)
    b.add(paint,s*.49,1.12,.01,.22,.75,.78,.11)
  }
  b.add(dark,0,1.39,-.59,.81,.66,.29)
  vents(b,0,1.18,-.76,5,.1,.74)
  b.add(ice,0,.41,1.22,.85,.065,.032)
  vents(b,0,.91,.65,4,.14,.61)
}
function spider(b){
  b.stamp(pod,carbon,0,1.89,-.3,2.81,1.84,3.62)
  for(let i=0;i<5;i++){
    b.add(paint,0,2.44-i*.09,.52-i*.52,2.42-i*.23,.58,.63,.19)
    b.add(red,0,2.72-i*.09,.53-i*.52,.43,.051,.25,.19)
  }
  b.stamp(pod,paint,0,1.88,1.14,2.36,1.44,1.95)
  for(const s of sides){
    b.rail(chrome,[s*.63,1.61,1.68],[s*.42,1.11,2.52],.19)
    for(let i=0;i<3;i++)b.stamp(pod,red,s*(.25+i*.3),1.95+i*.08,2.08-i*.117,.32-i*.05,.32-i*.05,.24)
  }
}
function limb(b){
  b.rail(carbon,[0,0,0],[1.47,.63,0],.39,.41)
  b.rail(paint,[.1,.23,0],[1.42,.81,0],.34,.24)
  b.stamp(drum,chrome,1.57,.6,0,.53,.47,.53,half)
  b.rail(paint,[1.57,.56,0],[1.94,-.67,0],.39,.41)
  b.rail(red,[1.82,.47,0],[2.05,-.36,0],.06)
  b.rail(chrome,[1.94,-.67,0],[1.66,-1.82,0],.19)
  b.add(dark,1.66,-1.82,0,.37,.2,.43)
}
function tank(b){
  b.add(carbon,0,.86,0,3.44,1,6.6)
  b.add(paint,0,1.43,-.16,3.67,.64,6.36)
  b.add(paint,0,1.11,3.12,3.55,.54,.87,.38)
  b.stamp(drum,dark,0,1.96,0,2.86,.48,2.86)
  for(const s of sides){
    b.add(dark,s*1.43,.59,0,.84,1.14,6.98)
    for(let i=0;i<8;i++){
      b.stamp(drum,chrome,s*1.82,.52,i*.84-2.94,.76,.081,.76,0,0,half)
      b.stamp(drum,carbon,s*1.868,.52,i*.84-2.94,.55,.07,.55,0,0,half)
      b.add(paint,s*1.86,1.2,i*.84-2.94,.1,.48,.792)
    }
    b.add(cyan,s*1.41,1.27,3.51,.6,.14,.065)
    b.add(red,s*1.41,1.41,-3.37,.6,.14,.065)
    for(let i=0;i<12;i++)b.add(carbon,s*.86,1.78,-1.7-i*.126,1.03,.05,.077)
  }
}
function carrier(b){
  b.add(carbon,0,1.65,0,6.9,1.97,16.83)
  b.add(paint,0,2.54,0,8.1,.61,17.4)
  b.add(0x2e3f58,0,2.88,0,9.98,.32,17.96)
  // Leave the bridge interior clear for the seated pilot and cockpit camera.
  for(const slab of bridgeWalls)b.add(slab[1]===4.59?carbon:slab[1]>4.8?chrome:paint,...slab)
  b.add(dark,-2.6,5.28,-4.21,.14,.62,.14)
  b.add(red,-2.6,5.58,-4.21,.21,.09,.21)
  // Recessed aft hangar, engine bells, perimeter trusses and landing gates.
  b.add(carbon,0,1.56,-8.01,6,1.52,1.16)
  b.add(dark,0,1.54,-8.63,3.7,1.28,.1)
  b.add(chrome,0,.86,-8.74,3.98,.12,.48)
  for(let i=0;i<7;i++)b.add(i%2?blue:ice,0,1.03+i*.15,-8.697,3.43,.05,.026)
  for(const s of sides){
    const x=s*2.54
    for(const [r,z,c] of [[1.31,-8.53,carbon],[1.13,-8.76,chrome],[.99,-8.82,dark],[.83,-8.88,cyan],[.54,-8.92,ice]]){
      b.stamp(drum,c,x,1.58,z,r,.104,r,half)
    }
    b.rail(paint,[s*3.21,1.24,-7.87],[s*4.78,2.59,-8.46],.55,.58)
    b.rail(ice,[s*3.21,1.24,-8.24],[s*4.76,2.59,-8.84],.09)
    for(let j=0;j<8;j++){
      const z=j*2-8
      b.rail(chrome,[s*4.72,2.7,z],[s*4.64,1.94,z+1],.13)
      b.rail(carbon,[s*4.64,1.94,z+1],[s*4.72,2.7,z+2],.18)
      b.add(blue,s*4.86,2.51,z+1,.13,.12,1.71)
      b.add(ice,s*4.32,3.063,z+.5,.18,.026,.6)
    }
    for(let j=0;j<5;j++)b.add(ice,.68+s*(.39+.22*j),3.057,-7.73,.11,.023,1.02)
    for(let j=0;j<5;j++)b.rail(amber,[.68,3.07,j*2-4],[.68+s*.51,3.07,j*2-4.47],.084,.025)
    b.add(carbon,s*4.77,3.31,-7.25,.29,.72,2.32,-.41,0,-s*.16)
    b.add(red,s*4.8,3.71,-7.4,.17,.078,1.64,-.41)
  }
  b.add(ice,-2.6,4.18,-5.22,1.94,.15,.09)
  b.stamp(pod,chrome,-2.45,5.29,-2.69,.87,.58,.87)
  for(let j=-7;j<=8;j++)if(j<3||j>7)b.add(ice,.68,3.056,j,.095,.027,.55)
  for(let j=0;j<28;j++){
    const a=j*Math.PI/14
    b.add(j%7?ice:cyan,2.35*Math.sin(a),3.077,5+2.35*Math.cos(a),.49,.015,.109,0,a)
  }
  for(const side of sides)b.add(ice,.61*side,3.078,5,.25,.016,2.14)
  b.add(ice,0,3.078,5,1.2,.016,.27)
  for(const s of sides){
    b.add(amber,.68+1.72*s,3.06,0,.064,.04,17.6)
    for(let j=-8;j<=8;j+=2)b.add(cyan,s*4.9,3.071,j,.13,.075,.36)
    for(const z of [-5,5]){
      b.stamp(drum,paint,4*s,1.67,z,2,2.18,4.6)
      b.stamp(drum,dark,4*s,.64,z,1.71,.31,3.76)
      b.stamp(drum,cyan,4*s,.43,z,1.3,.17,3.26)
      b.add(chrome,3.1*s,.4,1.2*z,.32,.8,.48)
      b.add(dark,3.1*s,.1,1.2*z,.85,.2,1.24)
    }
    for(const z of [2.4,5.81]){
      const x=3.65*s
      b.add(chrome,x,3.23,z,.45,.34,2.45)
      for(const a of sides){
        b.rail(0xb6cdde,[x,3.25,z+.14],[x+a*1.03,3.25,z-.65],.46,.1)
        b.add(blue,x+a*.21,3.48,z-.93,.06,.51,.46,0,0,-a*.22)
      }
    }
  }
}
function voidShip(b){
  b.stamp(pod,carbon,0,.84,.2,2.74,1.42,3.28)
  b.stamp(drum,chrome,0,1.49,.2,2.74,.12,3.28)
  for(const s of sides){
    for(let i=0;i<13;i++){
      const a=(i-6)*.186
      const x=(.55+2.15*Math.cos(a))*s,z=2.89*Math.sin(a),y=1.48+.37*Math.sin(2*a)
      b.add(paint,x,y,z,.94,.77,.76,0,-a*s,.24*s)
      b.add(amber,x,y+.4,z,.34,.05,.58,0,-a*s,.24*s)
      b.add(cyan,x-.51*s,y,z,.09,.14,.59,0,-a*s)
    }
    b.rail(chrome,[s*.87,1.12,-.47],[s*2.64,1.62,-.87],.48,.34)
    for(const z of sides)b.rail(dark,[s*.49,.78,z*.41],[s*.85,.09,z*.84],.2)
  }
}
function dial(b){
  for(let i=0;i<18;i++){
    const a=tau*i/18
    b.add(i%3?cyan:amber,1.6*Math.cos(a),1.6*Math.sin(a),0,.43,.113,.134,0,0,a+half)
  }
}
export function buildTitan(kind){
  const [, , , ,len]=hardpoints[kind]
  const frame=build(b=>{
    const design={mech,spider,railtank:tank,skyfort:carrier,ufo2:voidShip}
    design[kind](b)
    coachForm(b,kind)
    if(['skyfort','mech','ufo2'].includes(kind)){
      const y=hardpoints[kind][1]
      if(kind==='skyfort'){
        // Carry the bearing above the bridge radar. The foot stays on the flight deck.
        b.stamp(drum,paint,0,4.19,0,.85,2.42,.85)
        for(const h of [3.18,4.25,5.24])b.stamp(drum,chrome,0,h,0,.96,.11,.96)
      }
      b.stamp(drum,carbon,0,y-.43,0,.9,.7,.9)
      b.stamp(drum,chrome,0,y-.19,0,.93,.1,.93)
    }
  })
  const head=build(b=>{
    if(kind==='railtank'){
      b.add(paint,0,-.36,0,2.46,1.04,2.65)
      for(const s of sides)b.add(carbon,s*1.17,-.21,-.35,.36,.66,2.34)
    }
    {
      // Keep the emitter outside the hull, even when shooting straight down.
      const pin=hardpoints[kind][3]
      b.add(carbon,0,0,pin/2,.29,.19,pin)
      if(kind==='skyfort'){
        b.add(paint,0,0,-.58,.57,.4,.94)
        b.add(amber,0,.21,-.78,.42,.04,.18)
        for(let j=0;j<9;j++){
          b.rail(chrome,[0,.09,j+1],[0,.29,j+1.5],.08)
          b.rail(chrome,[0,.29,j+1.5],[0,.09,j+2],.08)
        }
      }
      for(const side of sides){
        b.add(paint,side*.168,0,pin/2,.085,.23,pin)
        b.add(cyan,side*.175,.12,pin/2,.052,.02,pin-.18)
        b.add(chrome,side*.275,0,pin,.11,.32,.32)
      }
    }
    b.stamp(pod,carbon,0,0,0,.72,.63,.62)
  })
  const tube=build(b=>{
    const rail=kind==='railtank',color=({mech:amber,railtank:cyan,spider:red,ufo2:cyan,skyfort:amber})[kind]
    b.stamp(drum,dark,0,0,len*.48,.275,len*.96,.275,half)
    for(const s of sides){
      b.add(paint,.164*s,0,len*.5,.142,.22,len*.99)
      b.add(color,.24*s,0,len*.5,.016,.06,len*.92)
      if(rail)for(let j=0;j<8;j++)b.add(chrome,s*.175,0,len*(.12+j*.105),.17,.32,.07)
    }
    b.stamp(drum,color,0,0,len-.03,.231,.06,.231,half)
  })
  const radar=kind==='skyfort'?build(b=>{
    b.add(carbon,0,0,0,1.61,.35,.124)
    b.add(cyan,0,0,.078,1.54,.23,.04)
    for(const s of sides)b.add(red,s*.81,0,0,.09,.36,.14)
  }):null
  const panes=craftPanes(kind)
  const closedGlass=panes.length?build(b=>{for(const pane of panes)b.panel(0xffffff,pane)}):null
  return {closedFrame:frame,head,tube,radar,leg:kind==='mech'?build(boot):kind==='spider'?build(limb):null,
    ring:kind==='ufo2'?build(dial):null,panes,closedGlass,axles:fleetSpecs[kind].axles??[]}
}

export function makeTitan(kind,model){
  const group=new T.Group(),nodes=[]
  const mesh=(geo,name,parent=group)=>{
    const part=new T.Mesh(geo,finish(tint[kind]))
    part.castShadow=part.receiveShadow=true
    part.name=name
    parent.add(part);nodes.push(part)
    return part
  }
  const body=mesh(model.closedFrame,'coachwork'),hull=wreckShell(body,kind)
  const turret=mesh(model.head,'turret'),gun=mesh(model.tube,'barrel',turret)
  const [x,y,z,pin,len]=hardpoints[kind]
  gun.position.z=pin
  const rotor=model.ring&&mesh(model.ring,'flux')
  if(rotor)rotor.position.set(0,1.71,-.22)
  const radar=model.radar&&mesh(model.radar,'radar')
  if(radar)radar.position.set(-2.6,5.32,-4.21)
  const legs=[]
  if(model.leg)for(const s of sides)for(const z of kind==='mech'?[0]:[-2.4,-.8,.8,2.4]){
    const leg=mesh(model.leg,'limb')
    leg.scale.x=s
    legs.push({leg,s,z})
  }
  group.rotation.order='YXZ'
  const spec=craftSpecs[kind]
  const wear=spec&&hullWear(body,model.closedFrame,spec)
  const panel=spec&&pilotPanel(group,kind,spec)
  let phase=0,last,lastKit
  group.userData.update=(v,time,dt,dist,seat=-1)=>{
    const {pitch,lean}=vehiclePose(v.kind?v:{...v,kind})
    group.rotation.x=pitch;group.rotation.z=lean
    const yaw=v.turret||0
    turret.position.set(x,y,z)
    turret.rotation.y=yaw;gun.rotation.x=-(v.elevation||0)
    gun.scale.z=boreLength({...v,kind},false)/len
    gun.visible=gun.scale.z>0
    if(radar)radar.rotation.y=time*1.8
    if(rotor)rotor.rotation.z+=dt*(v.gunWait?1.3:2.2)
    if(legs.length){
      const velocity=v.cling?v.climbingSpeed||0:v.speed||0,pace=Math.min(1,Math.abs(velocity)/3+Math.abs(v.spin||0))
      phase+=dt*(velocity+(v.spin||0)*1.4)*1.52
      if(kind==='mech')body.rotation.z=Math.sin(phase)*pace*.027
      for(const {leg,s,z} of legs){
        const step=phase+(s===1?Math.PI:0)+Math.round(z/1.6+.5)*Math.PI
        const lift=Math.max(0,Math.sin(step))*pace
        leg.position.set(s*(z ? .92 : .98),(z?1.92:0)+lift*.43,z+Math.cos(step)*pace*(kind==='spider'?.29:.46))
        leg.rotation.z=s*lift*.068
        if(!v.cling&&Number.isFinite(v.x+v.y+v.z)&&dist<75){
          const x=s*(z?2.58:.98),c=Math.cos(v.yaw||0),b=Math.sin(v.yaw||0)
          const support=ground(v.x+x*c+leg.position.z*b,v.z-x*b+leg.position.z*c,v.y)-v.y
          const delta=support+leg.position.z*pitch-x*group.rotation.z
          if(Math.abs(delta)<.67){
            if(z)leg.scale.y=1-delta/1.92
            else leg.position.y+=delta
          }else leg.scale.y=1
        }else leg.scale.y=1
      }
    }
    if(!v.destroyed){
      hull.restore()
      wear?.update(v.damage)
    }else hull.pose(v)
    panel?.update(v,time,seat)
    const style=v.destroyed?-1:v.style||0
    const kit=style<0?0:v.kit&3
    if(last!==style||lastKit!==kit){
      const color=style===-1?0x352c35:[tint[kind],0xad1731,0x047369,0xfbefe4,0xff963a,0x333f63][style%6]
      const material=sportFinish(finish(color),kit)
      for(const node of nodes)node.material=material
      lastKit=kit
      last=style
    }
    body.visible=true
    if(rotor)rotor.visible=!v.cabin&&!v.destroyed
    turret.visible=!v.destroyed
  }
  group.userData.dispose=()=>{hull.restore();wear?.dispose();panel?.dispose()}
  group.userData.update({kind,hp:fleetSpecs[kind].hp},0,0)
  return group
}
