import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {weapons,carPrices} from '../../public/rules.js'
import {contracts} from '../../public/contracts.js'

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
  const d=JSON.parse(Buffer.from(body,'base64url').toString())
  const count=n=>Number.isSafeInteger(n)&&n>=0
  if(d.job!=null)check(count(d.job.kind)&&contracts[d.job.kind]&&count(d.job.index)&&
    d.job.index<=contracts[d.job.kind].steps.length&&count(d.job.until),'Incompatible mission')
  check(count(d.rev)&&d.rev<Number.MAX_SAFE_INTEGER&&count(d.money)&&
    count(d.completed??0)&&count(d.weapon)&&d.weapon<weapons.length&&
    Array.isArray(d.inventory)&&d.inventory.length<=weapons.length&&
    d.inventory.every(x=>x===null||count(x.ammo)&&count(x.reserve)&&Object.keys(x).every(k=>k==='ammo'||k==='reserve'))&&
    Array.isArray(d.garage??[])&&(d.garage??[]).every(k=>Object.hasOwn(carPrices,k))&&
    (d.starterClaimed===undefined||d.starterClaimed===true),'Incompatible save schema')
  return d.rev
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
    const rev=inspect(secret,id,value)
    low=Math.min(low,rev)
    high=Math.max(high,rev)
    previous=id
  }
  return {rows:sorted,count:sorted.length,low,high,hash:digest(JSON.stringify(sorted))}
}
export function covers(secret,newer,older){
  const index=new Map(newer.rows)
  for(const [key,receipt] of older.rows)compare(secret,key,index.get(key),receipt)
}
