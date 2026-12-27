// The signature always covers the exact text sent to the client, including
// the format marker. Decode only after the envelope has been authenticated.
import {deflateRawSync,inflateRawSync} from 'node:zlib'
const maxBytes=65536
const loadouts=['mods','styles','kits']
// In an unusually large receipt, reference the list in this same receipt.
// No global catalogue index or fixed ordering is needed to restore an old save.
// Only compact complete, lossless mappings of names to integer choices.
function columnar(data){
  const names=data.garage
  if(!Array.isArray(names)||new Set(names).size!==names.length)return null
  const columns={},rest={...data}
  for(const key of loadouts){
    const row=data[key]
    if(!row||Array.isArray(row)||typeof row!=='object')continue
    if(!Object.entries(row).every(([k,v])=>names.includes(k)&&Number.isSafeInteger(v)))continue
    columns[key]=names.map(k=>Object.hasOwn(row,k)?row[k]:null)
    delete rest[key]
  }
  if(Array.isArray(data.favorites)&&data.favorites.every(k=>names.includes(k))){
    columns.favorites=data.favorites.map(k=>names.indexOf(k))
    delete rest.favorites
  }
  return [rest,columns]
}
function restore(value){
  if(!Array.isArray(value)||value.length!==2)throw Error('Malformed columns')
  const [data,columns]=value,names=data?.garage
  if(!Array.isArray(names)||new Set(names).size!==names.length||
    !columns||typeof columns!=='object'||Array.isArray(columns))throw Error('Malformed garage')
  for(const [k,row] of Object.entries(columns)){
    if(Object.hasOwn(data,k)||!Array.isArray(row))throw Error('Ambiguous garage')
    if(k==='favorites'){
      if(!row.every(i=>Number.isSafeInteger(i)&&i>=0&&i<names.length))throw Error('Invalid favorite')
    }else if(!loadouts.includes(k)||row.length!==names.length||
      row.some(v=>v!==null&&!Number.isSafeInteger(v)))throw Error('Invalid loadout')
  }
  for(const key of loadouts)if(columns[key]){
    data[key]=Object.fromEntries(columns[key].flatMap((v,i)=>v===null?[]:[[data.garage[i],v]]))
  }
  if(columns.favorites)data.favorites=columns.favorites.map(i=>data.garage[i])
  return data
}
export function encodePayload(data){
  const json=Buffer.from(JSON.stringify(data))
  if(json.length>maxBytes)throw Error('Profile payload too large')
  const plain=json.toString('base64url')
  // Leave room for a dot and the existing 43-character signature.
  if(plain.length<=1656)return plain
  const zipped='z1_'+deflateRawSync(json).toString('base64url')
  if(zipped.length<=1656)return zipped
  const packed=columnar(data)
  if(!packed)return zipped
  const bytes=Buffer.from(JSON.stringify(packed))
  if(bytes.length>=json.length)return zipped
  return 'z2_'+deflateRawSync(bytes).toString('base64url')
}
export function decodePayload(text){
  const columns=text.startsWith('z2_'),compressed=columns||text.startsWith('z1_')
  const encoded=compressed?text.slice(3):text,bytes=Buffer.from(encoded,'base64url')
  if(bytes.toString('base64url')!==encoded||bytes.length>maxBytes)throw Error('Invalid profile encoding')
  const data=JSON.parse((compressed?inflateRawSync(bytes,{maxOutputLength:maxBytes}):bytes).toString())
  return columns?restore(data):data
}
