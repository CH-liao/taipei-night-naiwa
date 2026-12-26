import * as T from 'three'
import {stride} from './motion.js'
import {strikePeak} from './feedback.js'
const {smoothstep,lerp}=T.MathUtils
const mats=new Map(),block=new T.BoxGeometry(),round=new T.SphereGeometry(.5,14,10),tube=new T.CylinderGeometry(.47,.51,1,12)
function part(parent,geo,c,x,y,z,w,h,d){
  if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}))
  const m=new T.Mesh(geo,mats.get(c))
  m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m)
  return m
}
function joint(parent,x,y,z){
  const g=new T.Group()
  g.position.set(x,y,z);parent.add(g);return g
}
const black=0x191a2b,steel=0x465266,yellow=0xf7bd31
export function objectModel(index){
  const g=new T.Group()
  if(typeof index==='string'){
    part(g,block,index==='med'?0xf4765a:0x308891,0,0,0,.35,.24,.21)
    part(g,block,0xffffed,0,0,0,.06,.245,.22)
    part(g,block,0xffffed,0,0,0,.19,.06,.222)
  }else if(index===7){
    part(g,round,0x32635a,0,.015,0,.19,.2,.19)
    part(g,block,yellow,0,.13,.01,.065,.07,.095)
  }else if(index===1){
    part(g,tube,steel,0,0,.22,.074,.73,.074).rotation.x=Math.PI/2
    part(g,tube,yellow,0,0,.035,.08,.045,.08).rotation.x=Math.PI/2
  }else if(index){
    const len=[0,0,.26,.39,.7,.62,.86][index]
    part(g,block,black,0,-.015,0,.073,.21,.085).rotation.x=.22
    part(g,block,steel,0,.095,len*.27,.086,.104,len*.76)
    part(g,tube,black,0,.096,len*.72,.056,len*.43,.056).rotation.x=Math.PI/2
    part(g,block,yellow,0,.147,.036,.051,.026,.07)
    if(index>2){
      part(g,block,index===4?0x834632:black,0,.07,-.145,.086,.114,.26)
      part(g,block,black,0,.003,len*.31,.08,.166,.11)
      if(index===6)part(g,tube,black,0,.193,.16,.091,.32,.091).rotation.x=Math.PI/2
    }
  }
  return g
}
export function person(p){
  const root=new T.Group(), body=joint(root,0,.85,0), upper=joint(body,0,.24,0)
  const skin=0xca8765,pants=0x303451,trim=[0x26daca,0xf06069,0xd395fa,0xffbd40][p.id.charCodeAt(1)%4]
  part(upper,tube,black,0,.046,0,.47,.53,.319)
  part(upper,round,black,0,.249,0,.55,.22,.365)
  part(upper,tube,trim,0,-.18,0,.492,.034,.33)
  part(upper,round,trim,0,.28,-.112,.455,.207,.288)
  part(upper,round,black,0,.31,-.111,.404,.196,.25)
  part(upper,block,0xece7dd,0,.109,-.165,.229,.033,.04).rotation.z=.62
  part(upper,block,trim,.015,.064,-.166,.154,.03,.043).rotation.z=.62
  part(upper,tube,skin,0,.36,0,.154,.22,.148)
  const head=joint(upper,0,.503,.018)
  head.name='head'
  part(head,round,skin,0,0,0,.306,.383,.316)
  part(head,round,black,0,.084,-.029,.352,.304,.36)
  part(head,round,black,0,-.019,-.083,.317,.314,.246)
  part(head,round,0x191b29,0,-.047,.081,.3,.159,.172)
  part(head,round,skin,0,.023,.153,.04,.061,.045)
  const limbs=[]
  for(const d of [-1,1]){
    part(head,round,black,.066*d,.05,.138,.032,.021,.016)
    part(head,round,skin,.145*d,-.016,0,.058,.09,.061)
    const leg=joint(body,d*.117,0,0),knee=joint(leg,0,-.384,0)
    part(leg,tube,pants,0,-.165,0,.207,.451,.212)
    part(knee,round,pants,0,0,0,.2,.206,.2)
    part(knee,tube,pants,0,-.177,0,.161,.363,.174)
    part(knee,round,black,0,-.358,.063,.19,.176,.32)
    part(knee,block,0xe1e1db,0,-.424,.063,.165,.046,.296)
    const arm=joint(upper,d*.26,.221,0),elbow=joint(arm,0,-.294,0)
    part(arm,round,black,0,0,0,.19,.19,.19)
    part(arm,tube,black,0,-.135,0,.174,.299,.181)
    part(arm,tube,trim,0,-.169,0,.181,.053,.189)
    part(elbow,round,black,0,0,0,.168,.174,.172)
    part(elbow,tube,black,0,-.121,0,.141,.255,.149)
    const hand=part(elbow,round,skin,0,-.288,0,.123,.165,.142)
    arm.rotation.order='YXZ'
    hand.name=d<0?'leftFist':'rightFist'
    limbs.push({d,leg,knee,arm,elbow,hand})
  }
  const step=stride()
  let held,index
  root.userData.update=(s,t,dt)=>{
    const vehicle=!!s.vehicle,run=s.speed>5,dead=!s.hp,age=s.age
    const gait=step(root.position,dt,!vehicle&&!dead&&s.action!=='jump')
    const heavy=s.action==='heavy',baton=s.weapon===1
    const attack=!vehicle&&!dead&&s.weapon<2&&(s.action==='punch'||heavy)&&age<.26
    const side=baton||s.combo!==1?-1:1,finish=s.combo===2
    const peak=strikePeak(s.weapon,heavy,s.combo)
    const load=heavy?.08:baton||finish?.052:.032
    const ready=attack?smoothstep(age,0,load)*(1-smoothstep(age,.18,.26)):0
    const wind=attack?smoothstep(age,0,load)*(1-smoothstep(age,load,peak)):0
    const strike=attack?smoothstep(age,load,peak)*(1-smoothstep(age,peak+.01,.26)):0
    const follow=attack?smoothstep(age,peak,peak+.04)*(1-smoothstep(age,peak+.04,.26)):0
    const twist=heavy?.76:finish?.66:baton?.59:.46
    const turn=-side*(strike*twist-wind*(heavy?.52:baton?.37:.22)+follow*(baton?.32:finish?.24:.095))
    const hit=vehicle||dead?0:(s.hit||0)/.36
    const jolt=hit*Math.sin(hit*2.27),direction=(s.impact||0)-(s.yaw||0)
    const sideways=jolt*Math.sin(direction),forward=jolt*Math.cos(direction)
    const armed=!attack&&(s.weapon>1||s.aim)
    const recoil=s.action==='shoot'?Math.exp(-18*age):0
    const duck=s.crouch||s.action==='dodge'
    const fall=dead?Math.min(1,age*2.9):0
    body.position.y=.85-(vehicle?.51:duck?.35:0)+Math.abs(gait)*.035-fall*.64
    body.rotation.x=-fall*1.57
    upper.position.set(.062*sideways,.24-.046*jolt-(heavy?.055:.021)*wind,
      strike*(heavy?.169:finish?.148:.104)+.059*forward-.045*wind)
    upper.rotation.x=(run?.16:duck?.26:0)*(1-strike*.73)+.27*forward-.17*recoil+
      strike*(heavy?.24:baton?.16:.2)-wind*(heavy?.17:.045)
    upper.rotation.y=turn-.15*sideways
    upper.rotation.z=-gait*.047-.29*sideways-side*(strike*(heavy?.13:.07)-wind*.09)
    head.rotation.set(-s.pitch*.58-strike*.09+.065*forward,-turn*.71,-sideways*.09)
    for(const {d,arm,elbow,leg,knee,hand} of limbs){
      leg.rotation.x=vehicle?-1.46:duck?-1.05+gait*d*.36:gait*d*.68
      knee.rotation.x=vehicle?1.37:duck?1.68:Math.max(0,-gait*d)*.76
      const active=d===side
      const shoulder=vehicle?-1.12:armed?-1.25-(baton?Math.max(-.44,s.pitch):s.pitch)-recoil*.21:-gait*d*.65
      const bend=vehicle?-.32:armed?s.reload?-1.52:-.53:run?-.95:-.24
      let raise=lerp(shoulder,active?(heavy?.26:baton?-.26:-.47):-.84,ready)
      let flex=lerp(bend,active?-1.9:-2.02,ready)-.42*jolt
      let sweep=0,flare=armed?-.22:.092
      if(active){
        raise=lerp(raise,-1.535,strike)
        flex=lerp(flex,-.071,strike)
        // Counter-rotate the shoulder to keep the fist on the forward line during torso twist.
        sweep=d*(twist-.315)*strike-d*follow*(baton?.34:finish?.21:.07)
        flare=flare*(1-strike)+wind*(heavy||baton?.38:.17)
      }
      arm.rotation.set(raise,sweep,d*(flare+.23*jolt))
      elbow.rotation.x=flex
      hand.scale.set(.123+.047*ready,.165,.142+.034*ready)
      if(d===-1){
        if(index!==s.weapon){
          if(held)elbow.remove(held)
          index=s.weapon;held=objectModel(index);held.name='held';elbow.add(held);held.position.y=-.28
        }
        held.visible=!vehicle&&!dead
        const raiseTip=baton&&duck?(.97+Math.max(0,shoulder))*(1-ready):0
        held.rotation.set(armed?Math.PI/2:1.17+.38*strike-.55*wind+.64*follow-raiseTip,
          baton?-.63*wind-.31*strike+.82*follow:0,0)
      }
    }
  }
  return root
}
