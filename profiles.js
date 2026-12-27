import {encodePayload,decodePayload} from './profile-payload.js'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { fleetPrices as carPrices } from './public/rules.js'
import { weapons, groups, defaultSlots, categoryOf, isGun, reserveLimit } from './public/arsenal.js'

const random=()=>randomBytes(24).toString('hex')
const lifetime=365*86400
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const originalSize=9
const fullSlot=(w,k)=>({ammo:w.clip,reserve:reserveLimit(k)-(w.throwable?w.clip:0)})
function preferences(data){
  return groups.map((ids,i)=>{
    const saved=data.slots?.[i]
    if(ids.includes(saved)&&data.inventory?.[saved])return saved
    if(ids.includes(data.weapon)&&data.inventory?.[data.weapon])return data.weapon
    return ids.find(k=>data.inventory?.[k])??defaultSlots[i]
  })
}

// An absent marker denotes a pre-grant save. Missing slots in a marked
// receipt are intentional (e.g. a weapon was dropped or used up).
function starter(data){
  const inventory=weapons.map(fullSlot)
  const selected=data?.weapon
  const weapon=Number.isInteger(selected)&&inventory[selected]&&data.inventory?.[selected]?selected:0
  return {...data,money:Math.max(data?.money??0,1_000_000),
    armor:data?.armor??0,helmet:data?.helmet??0,garage:data?.garage??[],mods:data?.mods??{},
    weapon,slots:preferences({weapon,inventory}),inventory,starterClaimed:true,arsenalVersion:1,rev:(data?.rev??0)+1}
}

// The previous server knows ids 0..8 and drops unknown fields when saving.
// Recover only new ids and preferences from the last server-side copy. An
// old client receipt can never replace a primary row or this recovery copy.
function expand(data,prior){
  const inventory=weapons.map((w,i)=>i<originalSize?data.inventory?.[i]??null:
    prior?prior.inventory?.[i]??null:fullSlot(w,i))
  const selected=data.weapon===0&&prior?.weapon>=originalSize?prior.weapon:data.weapon
  const weapon=inventory[selected]?selected:0
  const slots=preferences({inventory,weapon,slots:prior?.slots})
  if(weapon)slots[weapons[weapon].category]=weapon
  return {...data,inventory,slots,weapon,heat:prior?.heat??0,overheat:prior?.overheat??false,
    sling:prior?.sling??null,holster:prior?.holster??null,
    starterClaimed:true,arsenalVersion:1,rev:(data.rev??0)+1}
}

// Keep the latest signed receipt outside the web process. One expiring writer
// lease per profile covers overlapping deploys as well as competing tabs.
export async function accounts({url,secret,file='progress.local'}={}){
  let read,readArsenal,write,close
  if(url){
    if(!secret||secret.length<32)throw Error('Save signing key missing')
    const {createClient}=await import('@redis/client')
    const client=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:3500}})
    client.on('error',()=>console.warn('Progress storage unavailable'))
    await client.connect()
    read=async(key,token)=>client.eval(`
      if not redis.call('SET',KEYS[2],ARGV[1],'NX','EX',15) then return 0 end
      return redis.call('GET',KEYS[1]) or ''`,{keys:[key,key+':writer'],arguments:[token]})
    readArsenal=key=>client.get(key+':arsenal')
    write=(key,token,value,release)=>client.eval(`
      if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
      if ARGV[2]~='' then
        redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3])
        redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3])
      end
      if ARGV[4]=='1' then redis.call('DEL',KEYS[2]) else redis.call('EXPIRE',KEYS[2],15) end
      return 1`,{keys:[key,key+':writer',key+':arsenal'],arguments:[token,value,String(lifetime),release?'1':'0']})
    close=()=>client.destroy()
  }else{
    // A standalone server runs one process. Store only signed receipts on disk.
    const {DatabaseSync}=await import('node:sqlite')
    const db=new DatabaseSync(file)
    db.exec('CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
    const set=db.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?)')
    const setBoth=db.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?),(?,?)')
    const get=db.prepare('SELECT value FROM profiles WHERE id=?')
    if(!secret){
      if(!get.get('key'))set.run('key',random())
      secret=get.get('key').value
    }
    const active=new Map()
    readArsenal=key=>get.get(key+':arsenal')?.value
    read=(key,token)=>{
      if(active.has(key))return 0
      active.set(key,token)
      return get.get(key)?.value??''
    }
    write=(key,token,value,release)=>{
      if(active.get(key)!==token)return 0
      if(value)setBoth.run(key,value,key+':arsenal',value)
      if(release)active.delete(key)
      return 1
    }
    close=()=>db.close()
  }
  const sign=(key,text)=>createHmac('sha256',secret).update(key+'.'+text).digest('base64url')
  function pack(key,data){
    const text=encodePayload(data)
    const receipt=text+'.'+sign(key,text)
    if(receipt.length>1700)throw Error('Save exceeds receipt size')
    return receipt
  }
  function unpack(key,receipt){
    if(typeof receipt!=='string'||receipt.length>1700)return
    const [text,tag,extra]=receipt.split('.')
    if(extra!==undefined||!tag||!/^[A-Za-z0-9_-]{43}$/.test(tag)||
      !timingSafeEqual(Buffer.from(tag),Buffer.from(sign(key,text))))return
    return decodePayload(text)
  }
  function cookie(req,res){
    const secure=!!url||req.socket.encrypted
    const name=secure?'__Host-tn-player':'tn-player-'+req.socket.localPort
    let id=req.headers.cookie?.split(/;\s*/).find(s=>s.startsWith(name+'='))?.slice(name.length+1)
    if(!/^[0-9a-f]{48}$/.test(id)){
      if(!res)return
      id=random()
    }
    if(res)res.setHeader('Set-Cookie',name+'='+id+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+lifetime+(secure?'; Secure':''))
    return 'tn:'+createHash('sha256').update(id).digest('hex')
  }
  async function open(key,backup){
    const token=random()
    let data,receipt,starterGrant=false,arsenalGrant=false
    try{
      let prior=await read(key,token)
      if(prior===0){
        // A quick reload can arrive while the previous connection is flushing.
        await pause(240)
        prior=await read(key,token)
        if(prior===0)return null
      }
      const serverReceipt=prior||await readArsenal(key)
      receipt=serverReceipt||backup
      data=unpack(key,receipt)
      if(serverReceipt&&!data)throw Error('Save validation failed')
      const copy=prior&&!data.arsenalVersion&&await readArsenal(key)
      if(copy){
        const saved=unpack(key,copy)
        if(!saved?.arsenalVersion)throw Error('Arsenal recovery validation failed')
        // A previous release can strip either marker. Always reconcile with
        // the signed server copy first, before considering any starter grant.
        data=saved.rev>=data.rev?saved:expand(data,saved)
        receipt=pack(key,data)
      }else if(data?.starterClaimed!==true){
        starterGrant=!!data
        data=starter(data)
        receipt=pack(key,data)
      }else if(!data.arsenalVersion){
        arsenalGrant=true
        data=expand(data)
        receipt=pack(key,data)
      }
      if(prior!==receipt){
        // Commit the grant and its marker as one signed value while holding
        // the writer lease. Retry the identical bytes after an ambiguous I/O
        // failure. A lost lease must never be retried as a different writer.
        for(let attempt=0;;attempt++){
          let held
          try{held=await write(key,token,receipt,false)}
          catch(error){
            if(attempt>=2)throw error
            await pause(60*(attempt+1))
            continue
          }
          if(!held)throw Error('Progress lease expired')
          break
        }
      }
    }catch(error){
      // Also clear the local one-process lease after a failed disk write.
      try{await write(key,token,'',true)}catch{}
      throw error
    }
    let serial=Promise.resolve(),last='',updated=0,rev=data.rev||0,closed=false,retry=false
    return {
      key,rev,starterGrant,arsenalGrant,initialReceipt:receipt,
      restore(p){
        p.money=data.money
        p.armor=data.armor
        p.helmet=data.helmet??0
        p.garage=(data.garage??[]).filter(k=>Object.hasOwn(carPrices,k))
        p.mods=data.mods??{}
        p.styles=data.styles??{}
        p.kits=data.kits??{}
        p.completed=data.completed??0
        p.job=data.job??null
        p.inventory=weapons.map((w,i)=>{
          // Empty and pre-expansion slots both mean the weapon was absent.
          // Never fill a returning player's inventory from the starter kit.
          const slot=data.inventory?.[i]
          if(!slot)return i===0?{ammo:0,reserve:0}:null
          if(w.throwable&&!slot.ammo&&slot.reserve>0)return {ammo:1,reserve:slot.reserve-1}
          return {ammo:slot.ammo,reserve:slot.reserve}
        })
        p.weapon=p.inventory[data.weapon]?data.weapon:0
        p.loaded=!!p.inventory[p.weapon]?.ammo
        const carries=k=>k!==p.weapon&&p.inventory[k]&&isGun(k)
        p.holster=carries(data.holster)&&categoryOf(data.holster)===1?data.holster:null
        p.sling=carries(data.sling)&&categoryOf(data.sling)!==1?data.sling:null
        p.slots=preferences({...data,inventory:p.inventory})
        p.heat=data.heat??0
        p.overheat=!!data.overheat
        p.spin=0
      },
      async release(){
        await write(key,token,'',true)
        closed=true
      },
      save(p,release=false){
        if(closed)return serial
        // A room change during the countdown must not bypass the respawn loadout.
        const body=JSON.stringify({starterClaimed:true,arsenalVersion:1,money:p.money,armor:p.death?0:p.armor,helmet:p.death?0:p.helmet,
          inventory:p.inventory,slots:p.slots,weapon:p.weapon,sling:p.sling,holster:p.holster,
          garage:p.garage,mods:p.mods,styles:p.styles,kits:p.kits,completed:p.completed,job:p.job})
        // Save firing heat with each ammo debit. Cooling alone is sampled on
        // the regular lease refresh or disconnect, not 30 writes per second.
        if(!release&&!retry&&body===last&&Date.now()-updated<4000)return
        const heat=p.heat??0,overheat=!!p.overheat
        const changed=body!==last||heat!==data.heat||overheat!==data.overheat
        if(changed){
          const next={...JSON.parse(body),heat,overheat,rev:rev+1}
          try{receipt=pack(key,next)}
          catch(error){return Promise.reject(error)}
          data=next
          this.rev=++rev
        }
        updated=Date.now()
        last=body
        const value=receipt
        const commit=async()=>{
          // A failed commit may have reached the store. Retry the same signed
          // revision, even when a subsequent call has no new gameplay changes.
          const persist=changed||release||retry
          retry=false
          try{
            if(!await write(key,token,persist?value:'',release))throw Error('Progress lease expired')
          }catch(error){
            retry=true
            throw error
          }
          if(release)closed=true
          return persist?value:null
        }
        serial=serial.then(commit,commit)
        return serial
      }
    }
  }
  return {cookie,open,close}
}
