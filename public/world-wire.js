import {wireNumber} from './sync.js'

// Short deltas already contain integer millimetres and bit masks. Store those
// rows directly, leaving every other patch and event in the usual JSON form.
// Zero row length is a placeholder for one verbatim row in that same group.
const groups=['npcs','vehicles','craft']
// A single tag fits both the small gap between adjacent entity IDs and
// a frequent field mask. Other masks use the ordinary length prefix.
const masks=[1,2,3,9,10,11,256,137,138,139,8,4,12,13,14,15]
const maskCodes=new Map(masks.map((mask,i)=>[mask,i]))
const counts=masks.map(m=>m.toString(2).replaceAll('0','').length)
// Regional pedestrians, drivers and vehicle IDs can also round-trip without
// stringifying them every tick. Unrecognised IDs stay in the JSON tail.
function regionalId(id){
  const m=/^(nr|nWalk|vr)(\d{1,4})(?:-(\d))?$/.exec(id)
  if(!m||String(+m[2])!==m[2]||(m[1]==='vr')!==(m[3]===undefined))return
  return {tag:m[1]==='vr'?33:m[1]==='nr'?34:35,n:+m[2],suffix:+m[3]}
}
export const deltaTag=0xd1
export function compactDelta(packet,scratch,encoder){
  const {type,npcs,vehicles,craft,tick,now,steps,syncHz,events,...rest}=packet
  if(type!=='frame'||packet.full||!npcs&&!vehicles&&!craft||!Array.isArray(events)||
    !Number.isSafeInteger(tick)||!Number.isSafeInteger(now)||!Number.isInteger(steps)||!Number.isInteger(syncHz))return
  let at=0
  scratch[at++]=deltaTag
  for(const group of groups){
    const rows=packet[group]
    if(rows?.length>254||at>=scratch.length)return
    scratch[at++]=rows?rows.length+1:0
    if(!rows)continue
    let previous=0
    for(const row of rows){
      const start=at
      if(Array.isArray(row)&&row.length>=2&&row.length<=32){
        const region=typeof row[0]==='string'?regionalId(row[0]):null
        const code=maskCodes.get(row[1]),gap=row[0]-previous
        const short=code!==undefined&&counts[code]+2===row.length&&Number.isSafeInteger(row[0])&&gap>0&&gap<=13
        if(region){
          scratch[at++]=region.tag
          scratch[at++]=region.n&255
          scratch[at++]=region.n>>8
          if(region.tag!==33)scratch[at++]=region.suffix
        }
        scratch[at++]=short?32+gap*16+code:row.length
        for(let i=short?2:region?1:0;i<row.length;i++){
          const n=row[i]
          if(!Number.isInteger(n)||n< -2147483648||n>2147483647){at=start;break}
          let u=((n<<1)^(n>>31))>>>0
          while(u>127){scratch[at++]=(u&127)|128;u>>>=7}
          scratch[at++]=u
        }
        if(at!==start&&!region)previous=row[0]
      }
      if(at===start){
        scratch[at++]=0
        ;(rest[group]??=[]).push(row)
      }
      if(at>=scratch.length)return
    }
  }
  const tail=JSON.stringify([tick,now,steps,syncHz,events,rest],wireNumber)
  if(at+tail.length>scratch.length)return
  const {read,written}=encoder.encodeInto(tail,scratch.subarray(at))
  if(read===tail.length)return scratch.subarray(0,at+written)
}

let decoder
export function expandDelta(bytes){
  if(bytes[0]!==deltaTag)throw Error('unknown delta')
  let at=1
  const output={type:'frame'}
  for(const group of groups){
    const size=bytes[at++]
    if(!size)continue
    const rows=output[group]=new Array(size-1)
    let previous=0
    for(let i=0;i<rows.length;i++){
      let tag=bytes[at++],id
      if(!tag)continue
      if(tag>=33&&tag<=35){
        const n=bytes[at++]|(bytes[at++]<<8)
        id=tag===33?'vr'+n:(tag===34?'nr':'nWalk')+n+'-'+bytes[at++]
        tag=bytes[at++]
        if(tag>32)throw Error('bad regional row')
      }
      const count=tag>=48?counts[tag&15]+2:tag
      if(count<2||count>32)throw Error('bad row')
      const row=rows[i]=new Array(count)
      if(id)row[0]=id
      if(tag>=48){row[0]=previous+(tag>>4)-2;row[1]=masks[tag&15]}
      for(let j=tag>=48?2:id?1:0;j<count;j++){
        let u=0,shift=0,b
        do{
          b=bytes[at++]
          if(b===undefined||shift===28&&b>15)throw Error('bad integer')
          u|=(b&127)<<shift
          shift+=7
        }while(b&128)
        row[j]=(u>>>1)^-(u&1)
      }
      if(!id)previous=row[0]
    }
  }
  decoder??=new TextDecoder('utf-8',{fatal:true})
  const [tick,now,steps,syncHz,events,rest]=JSON.parse(decoder.decode(bytes.subarray(at)))
  for(const group of groups){
    const rows=output[group]
    if(!rows)continue
    let index=0
    for(let i=0;i<rows.length;i++)if(!rows[i])rows[i]=rest[group][index++]
    if(index!==(rest[group]?.length??0))throw Error('bad patch count')
    delete rest[group]
  }
  return Object.assign(output,{tick,now,steps,syncHz,events},rest)
}
