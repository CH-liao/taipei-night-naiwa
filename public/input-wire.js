// One independent sample per input edge or tick. No coordinate quantization
// or previous-packet state. Missing and false differ for some flight controls.
const flags=['fire','aim','sprint','jump','crouch','brake','heavy','safe','wheel',
  'flight','rotorStart','nitro','coax','gateMode','bombSight','footBrake']
const bits=new Map(flags.map((key,i)=>[key,1<<i]))
const base=new Set(['type','seq','x','z','yaw','pitch','walkAt'])
const mask=(1<<flags.length)-1

export function packInput(input){
  if(input.type!=='input'||!Number.isSafeInteger(input.seq)||input.seq<=0||
     !Number.isFinite(input.x)||!Number.isFinite(input.z)||!Number.isFinite(input.yaw)||
     !Number.isFinite(input.pitch)||input.walkAt!==undefined&&!Number.isFinite(input.walkAt))return input
  let present=0,pressed=0
  for(const name of Object.keys(input)){
    if(base.has(name)||input[name]===undefined)continue
    const bit=bits.get(name)
    // Use the existing representation for extra fields such as a ballistic
    // zero, a missile camera or parachute axes. Never discard an extension.
    if(!bit||typeof input[name]!=='boolean')return input
    present|=bit
    if(input[name])pressed|=bit
  }
  const v=[input.seq,input.x,input.z,input.yaw,input.pitch,present,pressed]
  if(input.walkAt!==undefined)v.push(input.walkAt)
  return {type:'i',v}
}

export function unpackInput(v){
  if(!Array.isArray(v)||(v.length!==7&&v.length!==8)||!v.every(Number.isFinite))return null
  const [seq,x,z,yaw,pitch,present,pressed,walkAt]=v
  if(!Number.isSafeInteger(seq)||seq<=0||!Number.isInteger(present)||present<0||present>mask||
     !Number.isInteger(pressed)||pressed<0||pressed>mask||(pressed&~present))return null
  const input={type:'input',seq,x,z,yaw,pitch}
  if(walkAt!==undefined)input.walkAt=walkAt
  for(let i=0;i<flags.length;i++)if(present&(1<<i))input[flags[i]]=!!(pressed&(1<<i))
  return input
}
