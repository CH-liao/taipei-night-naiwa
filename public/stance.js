// Body coordinates are metres in the player's local frame. Both the
// drawable rig and the server use these same attack and impact curves.
const {abs,min,max,sin,cos}=Math
const clamp=(x,a,b)=>max(a,min(b,x))
const lerp=(a,b,t)=>a+(b-a)*t
function smoothstep(x,a,b){
  const t=clamp((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}
function windowPhase(id=''){
  let n=0
  for(let i=0;i<id.length;i++)n=(31*n+id.charCodeAt(i))%103
  return n*.091
}
export function strikePeak(weapon,heavy,combo){
  return heavy?.155:weapon===1||combo===2?.13:.105
}

export function upperStance(s,gait,throwing,changing=0,id=s.id){
  const vehicle=!!s.vehicle,dead=s.hp===0,age=s.age||0
  // Pull the limbs in while airborne, brace with the forearms, then
  // progressively put weight back on the feet during the recovery.
  const brace=vehicle||dead?0:smoothstep(s.bail||0,0,.2)
  const passenger=vehicle&&s.seat>0
  const alarm=vehicle&&!dead?max(s.action==='scared'?1:0,clamp((s.hit||0)/.36,0,1)):0
  const decel=vehicle?clamp(s.braking||0,0,1)*smoothstep(abs(s.speed||0),.35,4)*(1-alarm):0
  const passengerOffset=passenger?windowPhase(id):0
  const lookTime=((age||0)+passengerOffset)%9.3
  const free=passenger&&s.kind!=='bike'&&s.kind!=='hoverbike'?(1-alarm)*(1-decel):0
  const glance=free*smoothstep(lookTime,.6,1.5)*(1-smoothstep(lookTime,3.08,4.15))
  const gesture=free*smoothstep(lookTime,5.3,6)*(1-smoothstep(lookTime,7.23,7.85))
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
  const guarded=(s.blockedHit&&hit>0&&!dead)||s.aim&&s.weapon<2&&!attack&&!vehicle&&!dead
  const released=throwing&&s.action==='throw'&&age<.46
  const cancel=throwing&&s.action==='cancel'&&age<.28
  const cocked=throwing&&!released&&!cancel&&s.primed
  const charge=cocked?smoothstep(max(age,s.charge*.8||0),0,.21):
    cancel?1-smoothstep(age,0,.28):released?1-smoothstep(age,0,.125):0
  const cast=released?smoothstep(age,0,.116)*(1-smoothstep(age,.169,.46)):0
  const through=released?smoothstep(age,.084,.209)*(1-smoothstep(age,.209,.46)):0
  const armed=!throwing&&!attack&&!brace&&(s.weapon>1||s.aim)
  const recoil=s.action==='shoot'?([0,0,.72,.53,1.32,.86,1.18,.36][s.weapon]||0)*Math.exp(-18*age):0
  const x=.062*sideways,z=strike*(heavy?.169:finish?.148:.104)+.059*forward-.045*wind
  let y=.24-.046*jolt-(heavy?.055:.021)*wind
  let rx=gait.lean*(1-strike*.73)+.27*forward-.17*recoil+
    strike*(heavy?.24:baton?.16:.2)-wind*(heavy?.17:.045)
  let ry=turn-.15*sideways+gait.twist*(armed?0:1-ready)
  let rz=gait.tilt*(1-ready*.68)-.29*sideways-side*(strike*(heavy?.13:.07)-wind*.09)
  let hx=dead?0:-(s.pitch||0)*.58-strike*.09+.065*forward,hy=-turn*.71,hz=-sideways*.09-gait.tilt*.43
  if(vehicle&&!dead){
    const turn=clamp(s.steer||0,-1,1),bike=s.kind==='bike'||s.kind==='hoverbike'
    rz+=turn*(bike?-.17:.096)-alarm*.13*sin(direction)
    rx+=alarm*(passenger?.28:.126)+decel*(passenger?.155:.073)
    y-=alarm*.045+decel*.012
    ry+=glance*.117-gesture*.094
    hy+=turn*.16+glance*.72-gesture*.43
    hx+=alarm*.3+decel*.083+.037*gesture
  }
  if(jolt){
    if(s.hitPart==='head'){
      hx+=.45*forward
      hz-=.46*sideways
      hy+=.29*jolt
    }else if(s.hitPart==='arm')ry+=.47*jolt*(sin(direction)>0?-1:1)
    else if(s.hitPart==='leg'){
      y-=.115*jolt
      rx+=.27*jolt
    }
  }
  if(changing)ry-=.18*changing
  if(brace){
    rx+=brace*(s.airborne?.32:.61)
    rz-=brace*(s.airborne?.12:.28)
    hx=lerp(hx,.24,brace)
  }
  if(throwing){
    const twist=-.441*charge+.517*cast+.144*through
    ry+=twist
    rx+=-.111*charge+.17*cast+.112*through
    rz+=.074*charge-.112*cast
    hy-=twist*.78
  }
  return {x,y,z,rx,ry,rz,hx,hy,hz,brace,passenger,alarm,decel,lookTime,glance,gesture,
    heavy,baton,attack,side,finish,ready,wind,strike,follow,twist,jolt,guarded,released,charge,cast,through,armed,recoil}
}

// Recover the neck in the local, unbanked player frame. Client-only
// footstep sway is deliberately omitted from both authoritative ray tests.
export function headCentre(s,throwing){
  const seated=!!s.vehicle
  const load=seated?0:s.crouch?1:s.action==='dodge'?smoothstep(s.age??.1,0,.1):0
  const a=upperStance(s,{lean:.26*load,tilt:0,twist:0},throwing)
  // XYZ rotation of the rig's head offset (0,.503,.018), about the spine.
  const h=.503*cos(a.rz),side=-.503*sin(a.rz)
  const forward=.018*cos(a.ry)-side*sin(a.ry)
  return {
    x:a.x+side*cos(a.ry)+.018*sin(a.ry),
    y:(seated?.34:.824-.35*load)+a.y+h*cos(a.rx)-forward*sin(a.rx),
    z:-.09*load+a.z+h*sin(a.rx)+forward*cos(a.rx)
  }
}
