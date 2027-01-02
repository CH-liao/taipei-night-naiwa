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

// Deltas apply only to consecutive ordinary samples on one ordered socket.
// Even when controls match, send the timestamp and sequence at full rate.
export function controlStream(){
  let previous
  return input=>{
    const shot=input.zero!==undefined&&Array.isArray(input.zero)&&input.zero.length===2&&input.zero.every(Number.isFinite)
    const packed=packInput(shot?{...input,zero:undefined}:input)
    const v=packed.type==='i'?packed.v:null
    const prior=previous
    previous=shot?null:v
    if(!v)return input
    if(shot)return {...packed,zero:input.zero}
    if(prior&&prior[0]+1===v[0]&&prior.length===v.length){
      for(let i=1;i<7;i++)if(prior[i]!==v[i])return packed
      return {type:'r',seq:v[0],walkAt:v[7]}
    }
    return packed
  }
}

export function readControl(socket,msg){
  if(msg.type==='r'){
    const v=socket.sample
    if(!v||msg.seq!==v[0]+1||!Number.isSafeInteger(msg.seq)||
      (v.length===8?!Number.isFinite(msg.walkAt):msg.walkAt!==undefined))return null
    v[0]=msg.seq
    if(v.length===8)v[7]=msg.walkAt
    return unpackInput(v)
  }
  socket.sample=null
  if(msg.type!=='i')return msg
  const input=unpackInput(msg.v)
  if(!input)return null
  if(msg.zero!==undefined){
    if(!Array.isArray(msg.zero)||msg.zero.length!==2||!msg.zero.every(Number.isFinite))return null
    input.zero=msg.zero
  }else socket.sample=msg.v
  return input
}
