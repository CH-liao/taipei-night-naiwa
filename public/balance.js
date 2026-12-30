import {weapons} from './arsenal.js'
// Per direct PvP contact, in weapon order. Never multiply the independent head value.
export const pvp=[
  [32,16,12],[65,34,25],[85,34,25],[38,24,17],[24,16,12],[108,36,27],[150,90,70],
  null,null,[82,43,32],[50,24,18],[99,48,36],[75,30,22],[44,27,20],[20,13,10],
  [88,30,23],[119,44,33],[175,98,74],[117,63,47],[21,12,9]
]

// Full-power limit, intermediate range, maximum range, intermediate and final factors.
export const rangeBands=[
  null,null,[12,32,weapons[2].range,.85,.6],[9,24,weapons[3].range,.75,.4],[5,13,weapons[4].range,.45,.06],
  [24,54,weapons[5].range,.95,.8],[50,100,weapons[6].range,1,.95],
  null,null,null,null,[13,35,weapons[11].range,.89,.65],[10,26,weapons[12].range,.8,.48],[10,32,weapons[13].range,.81,.45],[4,12,weapons[14].range,.4,.05],
  [19,45,weapons[15].range,.92,.73],[31,68,weapons[16].range,.97,.86],[60,144,weapons[17].range,1,.96],[35,78,weapons[18].range,.96,.85],[14,42,weapons[19].range,.84,.35]
]

export function falloff(k,metres){
  const band=rangeBands[k]
  if(!band||metres<=band[0])return 1
  const [near,mid,far,b,c]=band
  if(metres>far)return 0
  const t=metres<=mid?(metres-near)/(mid-near):(metres-mid)/(far-mid)
  const s=t*t*(3-2*t)
  return metres<=mid?1+(b-1)*s:b+(c-b)*s
}

export function pvpDamage(k,part,metres){
  const [head,chest,limb]=pvp[k]
  const amount=part==='head'?head:part==='neck'?chest*1.5:part==='belly'?chest*1.15:
    part==='arm'||part==='thigh'?limb:part==='shin'?chest*.65:part==='foot'?chest*.5:chest
  return amount*falloff(k,metres)
}

// Sum pellets at full precision. Round the final health loss once. The two
// integer durability debits must add up to exactly the damage prevented.
export function mitigate(actor,total,head,torso){
  const helmet=Math.min(actor.helmet||0,head*.20)
  const vest=Math.min(actor.armor||0,torso*.25)
  const damage=Math.round(total-helmet-vest)
  const absorbed=Math.round(total)-damage
  const helmetLoss=Math.min(absorbed,Math.max(absorbed-Math.ceil(vest),Math.round(helmet)))
  return {damage,absorbed,helmetLoss,vestLoss:absorbed-helmetLoss}
}
