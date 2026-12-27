import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {decodePayload} from '../../profile-payload.js'
import {validProfile} from '../../profile-validation.js'

export const randomKey=()=>randomBytes(32).toString('hex')
export const validKey=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
export const digest=s=>createHash('sha256').update(s).digest('hex')
export const identity=id=>'tn:'+digest(id)
export function check(ok,message='Invalid migration data'){
  if(!ok)throw Error(message)
}
export function seal(key,purpose,payload){
  check(validKey(key))
  const nonce=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),nonce)
  cipher.setAAD(Buffer.from(purpose))
  const bytes=Buffer.concat([cipher.update(JSON.stringify(payload)),cipher.final()])
  return Buffer.concat([nonce,cipher.getAuthTag(),bytes]).toString('base64url')
}
export function unseal(key,purpose,text){
  check(validKey(key)&&typeof text==='string'&&/^[A-Za-z0-9_-]+$/.test(text))
  const bytes=Buffer.from(text,'base64url')
  check(bytes.length>28&&bytes.toString('base64url')===text)
  const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),bytes.subarray(0,12))
  cipher.setAAD(Buffer.from(purpose))
  cipher.setAuthTag(bytes.subarray(12,28))
  return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString())
}

// Bind the exact receipt to its original identity and signing key. Never
// reserialize the signed data while moving it. Refuse incompatible loadouts.
export function inspect(secret,id,receipt){
  check(typeof secret==='string'&&secret.length>=32&&/^tn:[a-f0-9]{64}$/.test(id))
  check(typeof receipt==='string'&&receipt.length<=1700&&/^[\w-]+\.[\w-]{43}$/.test(receipt))
  const [body,tag]=receipt.split('.')
  const mac=createHmac('sha256',secret).update(id+'.'+body).digest('base64url')
  check(timingSafeEqual(Buffer.from(mac),Buffer.from(tag)),'Invalid receipt signature')
  const d=decodePayload(body)
  check(validProfile(d),'Incompatible save schema')
  return d.rev
}

// A raw legacy receipt is a one-copy row. A v2 row retains the exact
// signed bytes of both copies and its independent watermark, including
// pending first visits. Quarantine partial, contradictory or unknown rows.
export function rowInfo(secret,id,value){
  check(/^tn:[a-f0-9]{64}$/.test(id)&&typeof value==='string'&&value.length<=3700)
  const rows=value.startsWith('[')?JSON.parse(value):[value,null,null]
  check(Array.isArray(rows)&&rows.length===3)
  const [main,copy,mark]=rows
  if(main===null&&copy===null){
    const proof=createHmac('sha256',secret).update(id+'.first-activation').digest('base64url')
    check(mark==='pending.'+proof,'Unresolved activation or missing receipts')
    return {rows,rev:0}
  }
  const rev=inspect(secret,id,main)
  if(copy!==null||mark!==null){
    check(copy===main&&typeof mark==='string','Divergent copies require rescue')
    const [version,tag,tail,...extra]=mark.split('.')
    check(version===String(rev)&&tag===main.split('.')[1]&&!extra.length&&
      (tail===undefined||/^[a-f0-9]{48}$/.test(tail)),'Unverified revision')
  }
  return {rows,rev}
}

export function compare(secret,id,current,other){
  const rev=inspect(secret,id,current)
  if(other&&other!==current){
    check(inspect(secret,id,other)<rev,'Version conflict or rollback')
  }
  return rev
}

export function snapshot(secret,rows){
  const sorted=Array.from(rows).sort(([a],[b])=>a<b?-1:a>b?1:0)
  check(sorted.length>0,'Empty source refused')
  let high=0,low=Infinity,previous
  for(const [id,value] of sorted){
    check(id!==previous,'Duplicate identity')
    const {rev}=rowInfo(secret,id,value)
    low=Math.min(low,rev)
    high=Math.max(high,rev)
    previous=id
  }
  return {rows:sorted,count:sorted.length,low,high,hash:digest(JSON.stringify(sorted))}
}
export function covers(secret,newer,older){
  const index=new Map(newer.rows)
  for(const [key,value] of older.rows){
    const a=rowInfo(secret,key,index.get(key)),b=rowInfo(secret,key,value)
    check(a.rev>b.rev||a.rev===b.rev&&a.rows[0]===b.rows[0]&&(!b.rows[1]||a.rows[1]===b.rows[1]),'Version conflict or rollback')
  }
}
