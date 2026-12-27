import {saddle,riderGrip} from './utility-riders.js'
import {lowSeat,seatedGrip,steeringRoll,shiftPull,shiftStyle,driverGrip} from './seat-posture.js'
import * as T from 'three'
import {objectModel,magazine,magazinePose} from './people.js'
import {fleetSpecs,vehiclePose,isThrowable,throwCount} from './rules.js'
import {upperStance,barrelLengths,drawTime} from './stance.js'
import {parts} from './coach.js'

const {smoothstep,lerp,clamp}=T.MathUtils
const {PI,sin,cos,max,min}=Math
const up=new T.Vector3(0,1,0),neutral={lean:0,twist:0,tilt:0}
const knit=0x20283a,leather=0x3b4150,hem=0xaa7146,edge=0x68768d
const sphere=new T.SphereGeometry(.5,14,10),tube=new T.CylinderGeometry(.5,.59,1,20)
const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.77})
function solid(builder){
  const body=parts()
  builder(body)
  return new T.Mesh(body.finishMesh(),cloth)
}
function glove(d){
  // The four curled digits have individual knuckles, seams and leather pads.
  return solid(({stamp,add})=>{
    stamp(sphere,knit,0,0,0,.105,.133,.136)
    stamp(sphere,leather,.027*d,.005,.018,.078,.111,.115)
    add(hem,.054*d,-.004,.025,.011,.046,.054,.21)
    for(let i=0;i<4;i++){
      const y=.043-i*.029,x=(i===3?.027:.022)*d
      stamp(sphere,edge,x,y,-.041,.05,.036,.054)
      stamp(sphere,knit,x-d*.034,y,-.051,.069,.031,.045)
      stamp(sphere,leather,x-d*.062,y,-.023,.032,.03,.06)
    }
    stamp(sphere,leather,-d*.041,.048,.014,.046,.056,.099,.62,-d*.5)
  })
}
function sleeve(){
  return solid(({stamp})=>{
    stamp(tube,0x303c54,0,0,0,.133,1,.134)
    for(const [y,c,r,h] of [[.12,knit,.145,.087],[.215,edge,.14,.028],[.34,knit,.138,.2],[.427,hem,.139,.021]])
      stamp(tube,c,0,y,0,r,h,r)
  })
}
function detail(k){
  const len=barrelLengths[k]
  return solid(({add,stamp})=>{
    const accent=[0,0,0xd6964b,0x63ccc6,0xb15b35,0xb6c2d5,0xa0b890][k]
    for(const d of [-1,1]){
      for(let i=0;i<6;i++)add(knit,d*.043,.104,-.019+i*.013,.006,.069,.006,.15)
      add(knit,d*.035,.151,.008,.016,.029,.032)
      add(accent,d*.032,.158,-.009,.008,.008,.005)
    }
    add(knit,0,.151,len*.597,.015,.035,.024)
    add(accent,0,.169,len*.593,.009,.006,.026)
    // Rear plate, inset extractor, slide chamfers and sight dots.
    const back=-len*.11
    add(knit,0,.096,back,.065,.073,.012)
    add(0x697689,0,.108,back-.007,.045,.02,.005)
    add(0x212737,0,.108,back-.011,.012,.014,.004)
    for(const d of [-1,1])add(0xa7acb2,.039*d,.136,len*.25,.006,.008,len*.692)
    if(k!==2){
      for(let i=0;i<10;i++)add(leather,0,.15,len*(.08+i*.042),.082,.011,.012)
      stamp(tube,knit,0,.097,len*.884,.067,.093,.067,PI/2)
      if(k===6){
        stamp(tube,0x193d55,0,.193,-.004,.081,.009,.081,PI/2)
        stamp(tube,edge,0,.26,.156,.057,.061,.057)
      }
    }
  })
}
function arm(parent,d){
  const hand=glove(d),forearm=sleeve(),axis=new T.Vector3()
  parent.add(hand,forearm)
  const reach=(from,to,roll)=>{
    hand.position.copy(to)
    hand.rotation.set(-.19,d*.18,roll)
    axis.subVectors(to,from)
    forearm.position.lerpVectors(from,to,.5)
    forearm.scale.y=axis.length()
    forearm.quaternion.setFromUnitVectors(up,axis.normalize())
  }
  return {hand,forearm,reach}
}

// A separate short-frustum lens keeps the hands out of the street depth
// buffer. Both perspectives consume the same attack, draw and reload clocks.
export function firstPersonKit(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.012,4)
  const key=new T.DirectionalLight(0xffede0,2.36)
  key.position.set(-1,3,2)
  scene.add(new T.HemisphereLight(0xf1f5ff,0xc9b3a0,1.74),key)
  const left=arm(scene,-1),right=arm(scene,1)
  const a=new T.Vector3(),b=new T.Vector3(),hand=new T.Vector3(),rest=new T.Vector3()
  const tools=new Map()
  const flare=new T.Mesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:0xffde77}))
  let k,tool,clip,raised=0,drawAt=-1,lit=0
  function update(s,t,dt,aspect,flash){
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix()}
    const gun=barrelLengths[s.weapon],toss=isThrowable(s.weapon),age=s.age||0
    if(s.weapon!==k){
      drawAt=k===undefined?-1:t
      k=s.weapon
      if(tool)scene.remove(tool)
      if(k&&!tools.has(k)){
        const model=objectModel(k,!!gun)
        if(gun){model.add(detail(k));magazine(model,k)}
        tools.set(k,model)
      }
      tool=tools.get(k)
      clip=tool?.getObjectByName('magazine')
      if(tool)scene.add(tool)
      if(gun)tool.add(flare)
      lit=0
    }
    const mag=gun&&magazinePose(k,s.reload||0),change=mag?.reach||0
    const stance=upperStance(s,neutral,toss,change)
    const {wind,strike,follow,recoil,guarded,charge,cast,through}=stance
    const reach=max(.55,min(1,aspect)),low=1-smoothstep(t-drawAt,0,drawTime[k]||.14)
    const wall=gun?1-smoothstep(s.muzzleGap??10,.23,gun+.57):0
    raised=lerp(raised,s.aim&&gun&&!s.reload?1:0,1-Math.exp(-dt*23))
    a.set(.305*reach,-.46,-.02);b.set(-.31*reach,-.43,-.06)
    if(gun){
      const r=raised*(1-wall)
      const grip=tool.position.set((.167-.142*r+.036*change)*reach,-.224+.027*r-.2*low-.03*wall+.025*recoil+.06*change,
        -(k===2?.526:.505)-.045*r+.078*recoil+.049*wall)
      tool.rotation.set(-.088-.124*recoil+.94*wall+.83*low-.37*change,
        PI+.145*(1-r)+.02*r+.26*change,-.37*change-.036*recoil,'YXZ')
      clip.position.set(mag.x,mag.y,mag.z);clip.rotation.x=mag.tilt
      right.reach(a,hand.copy(grip).add(rest.set(.03,-.021,.01)),.02)
      hand.set(.036,-.034,k===2?.041:gun*.48)
      hand.lerp(rest.copy(clip.position).add(a.set(.041,-.034,0)),change)
      hand.applyQuaternion(tool.quaternion).add(grip)
      left.reach(b,hand,.4+change*.38)
      lit=flash?.weapon===k?.046:max(0,lit-dt)
      flare.visible=lit>0&&wall<.72
      flare.position.set(0,.096,gun*.935+.058)
      flare.scale.set(.036,.041,.114).multiplyScalar(min(1,lit*36))
      flare.rotation.z=t*87
    }else{
      const mixed=stance.side===1
      for(const side of [-1,1]){
        const extend=(side===-1)===mixed?strike:0
        const lift=guarded?.07:0
        const x=.189*reach*(1-extend*.67)
        hand.set(side*x,-.168+lift+.087*extend-.18*low,-.389-.36*extend+.087*wind)
        if(side===1&&toss)hand.set((.155+.075*charge-.114*cast)*reach,-.197+.089*charge+.122*cast-.031*through,-.43+.115*charge-.32*cast)
        const limb=side===1?right:left
        limb.reach(side===1?a:b,hand,-side*(.37+extend*.66))
      }
      if(tool){
        tool.position.copy(right.hand.position)
        tool.visible=!toss||(!s.inventory||throwCount(s)>0)&&(!stance.released||age>.364)
        if(toss){tool.position.y+=.061;tool.position.z-=.038;tool.rotation.set(charge,.1,-.35)}
        else tool.rotation.set(-.99+.83*strike-.36*wind+.54*follow,PI+.17+.55*follow,-.04)
      }
    }
    return {tool,clip,flare,stance,left,right}
  }
  function render(renderer){
    const clear=renderer.autoClear
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(scene,camera)
    renderer.autoClear=clear
  }
  return {scene,camera,update,render}
}

export function steeringHands(){
  const root=new T.Group(),left=arm(root,-1),right=arm(root,1)
  const stripe=solid(({add})=>add(0xffb33c,0,0,0,.027,.044,.046))
  root.add(stripe)
  const a=new T.Vector3(),b=new T.Vector3()
  const pull=shiftPull()
  function update(v,t=performance.now()*.001){
    const fit=saddle(v),{seatZ=v.kind==='bike'?.28:0,seatY,seatX:offset=fit?0:.49,seatOffsets}=fleetSpecs[v.kind]
    const seatX=seatOffsets?.[0]?.[0]??offset,{pitch,lean}=vehiclePose(v)
    root.position.copy(v)
    root.rotation.set(pitch,v.yaw,lean,'YXZ')
    const low=lowSeat(v.kind),turn=low?.craft?0:steeringRoll(v,false)
    function rim(angle){
      const y=.19*sin(angle)
      return b.set(seatX+.19*cos(angle),seatY+(low?.y??.71)+y*cos(.361),seatZ+(low?.z??.45)+y*sin(.361))
    }
    stripe.visible=!fit&&!low?.craft&&!['gt1','f1','tank','excavator'].includes(v.kind)
    stripe.position.copy(rim(PI/2+turn))
    stripe.rotation.z=turn
    const shift=pull(v,t),style=shiftStyle(v.kind)
    for(const d of [-1,1]){
      const side=d===1?left:right
      a.set(seatX+d*.24,seatY+.436,seatZ+.048)
      if(low){
        const [x,y,z]=seatedGrip(low,d,turn)
        a.set(seatX+d*.24,seatY+low.hip+.30*cos(low.lean),seatZ+.30*sin(low.lean))
        side.reach(a,b.set(seatX+x,seatY+y,seatZ+z),turn+d*.13)
        side.hand.rotation.x-=.25*max(0,d*shift)
        continue
      }
      if(fit){
        const [x,y,z]=riderGrip(v,d)
        a.set(seatX+d*.216,seatY+fit.hip+.26,seatZ+fit.lean*.29)
        side.reach(a,b.set(seatX+x,seatY+y,seatZ+z),turn+d*.19)
        if(style==='clutch')side.hand.rotation.x+=d>0?-.35*Math.abs(shift):-.21*shift
        continue
      }
      if(style){
        const [x,y,z]=driverGrip(v.kind,d,turn,shift)
        const release=d<0?min(1,Math.abs(shift)*1.8):0
        if(style==='stick'){
          a.x-=.125*release
          a.z-=.116*release
        }
        side.reach(a,b.set(seatX+x,seatY+y,seatZ+z),turn*(1-release)+d*.13)
        side.hand.rotation.x-=.37*release
        continue
      }
      side.reach(a,rim((d===1?.265:PI-.265)+turn),turn+d*.13)
      side.hand.rotation.x-=.25*max(0,d*shift)
    }
    return {left,right}
  }
  return {root,update}
}
