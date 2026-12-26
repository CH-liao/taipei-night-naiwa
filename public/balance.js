// Per direct PvP contact, in weapon order. Never multiply the independent head value.
export const pvp=[
  [32,16,12],[65,34,25],[85,34,25],[48,24,17],[24,16,12],[108,36,27],[150,90,70]
]

// Full-power limit, intermediate range, maximum range, intermediate and final factors.
export const rangeBands=[
  null,null,[12,32,64,.85,.6],[9,24,54,.75,.4],[5,13,30,.45,.06],
  [24,54,90,.95,.8],[50,100,172,1,.95]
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
