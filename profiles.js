import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { weapons, fleetPrices as carPrices, ammoCapacity } from './public/rules.js'

const random=()=>randomBytes(24).toString('hex')
const lifetime=365*86400
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))

// An absent marker denotes a pre-grant save. Missing slots in a marked
// receipt are intentional (e.g. a weapon was dropped or used up).
function starter(data){
  const inventory=weapons.map(w=>({
    ammo:w.clip,
    reserve:ammoCapacity(w)-(w.throwable?w.clip:0)
  }))
  const selected=data?.weapon
  return {...data,money:Math.max(data?.money??0,1_000_000),
    armor:data?.armor??0,helmet:data?.helmet??0,garage:data?.garage??[],mods:data?.mods??{},
    weapon:Number.isInteger(selected)&&inventory[selected]&&data.inventory?.[selected]?selected:0,
    inventory,starterClaimed:true,rev:(data?.rev??0)+1}
}

// Keep the latest signed receipt outside the web process. One expiring writer
// lease per profile covers overlapping deploys as well as competing tabs.
export async function accounts({url,secret,file='progress.local'}={}){
  let read,write,close
  if(url){
    if(!secret||secret.length<32)throw Error('Save signing key missing')
    const {createClient}=await import('@redis/client')
    const client=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:3500}})
    client.on('error',()=>console.warn('Progress storage unavailable'))
    await client.connect()
    read=async(key,token)=>client.eval(`
      if not redis.call('SET',KEYS[2],ARGV[1],'NX','EX',15) then return 0 end
      return redis.call('GET',KEYS[1]) or ''`,{keys:[key,key+':writer'],arguments:[token]})
    write=(key,token,value,release)=>client.eval(`
      if redis.call('GET',KEYS[2])~=ARGV[1] then return 0 end
      if ARGV[2]~='' then redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) end
      if ARGV[4]=='1' then redis.call('DEL',KEYS[2]) else redis.call('EXPIRE',KEYS[2],15) end
      return 1`,{keys:[key,key+':writer'],arguments:[token,value,String(lifetime),release?'1':'0']})
    close=()=>client.destroy()
  }else{
    // A standalone server runs one process. Store only signed receipts on disk.
    const {DatabaseSync}=await import('node:sqlite')
    const db=new DatabaseSync(file)
    db.exec('CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
    const set=db.prepare('INSERT OR REPLACE INTO profiles VALUES(?,?)')
    const get=db.prepare('SELECT value FROM profiles WHERE id=?')
    if(!secret){
      if(!get.get('key'))set.run('key',random())
      secret=get.get('key').value
    }
    const active=new Map()
    read=(key,token)=>{
      if(active.has(key))return 0
      active.set(key,token)
      return get.get(key)?.value??''
    }
    write=(key,token,value,release)=>{
      if(active.get(key)!==token)return 0
      if(value)set.run(key,value)
      if(release)active.delete(key)
      return 1
    }
    close=()=>db.close()
  }
  const sign=(key,text)=>createHmac('sha256',secret).update(key+'.'+text).digest('base64url')
  function pack(key,data){
    let text=Buffer.from(JSON.stringify(data)).toString('base64url')
    if(text.length>1656&&Array.isArray(data.garage)){
      // Keep the full ownership list, inventory, grant marker and receipt
      // envelope. Only large garages need this optional dense tuning vector.
      // Slots follow the saved list (never a changing catalogue index).
      const {mods,styles,kits,...rest}=data
      const slots=Buffer.alloc(4*data.garage.length)
      data.garage.forEach((kind,i)=>{
        slots[i*4]=(styles?.[kind]??0)*3+(mods?.[kind]??0)
        slots.writeUIntLE(kits?.[kind]??0,i*4+1,3)
      })
      text=Buffer.from(JSON.stringify({...rest,fleet1:slots.toString('base64url')})).toString('base64url')
    }
    const receipt=text+'.'+sign(key,text)
    if(receipt.length>1700)throw Error('Save exceeds receipt size')
    return receipt
  }
  function unpack(key,receipt){
    if(typeof receipt!=='string'||receipt.length>1700)return
    const [text,tag,extra]=receipt.split('.')
    if(extra!==undefined||!tag||!/^[A-Za-z0-9_-]{43}$/.test(tag)||
      !timingSafeEqual(Buffer.from(tag),Buffer.from(sign(key,text))))return
    const data=JSON.parse(Buffer.from(text,'base64url').toString())
    if(data.fleet1!==undefined){
      const slots=Buffer.from(data.fleet1,'base64url')
      if(slots.length!==data.garage.length*4)throw Error('Incomplete garage settings')
      data.mods={};data.styles={};data.kits={}
      data.garage.forEach((kind,i)=>{
        if(!Object.hasOwn(carPrices,kind))return
        const packed=slots[i*4],kit=slots.readUIntLE(i*4+1,3)
        if(packed%3)data.mods[kind]=packed%3
        if(packed>=3)data.styles[kind]=Math.floor(packed/3)
        if(kit)data.kits[kind]=kit
      })
      delete data.fleet1
    }
    return data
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
    let data,receipt,starterGrant=false
    try{
      let prior=await read(key,token)
      if(prior===0){
        // A quick reload can arrive while the previous connection is flushing.
        await pause(240)
        prior=await read(key,token)
        if(prior===0)return null
      }
      receipt=prior||backup
      data=unpack(key,receipt)
      if(prior&&!data)throw Error('Save validation failed')
      if(data?.starterClaimed!==true){
        starterGrant=!!data
        data=starter(data)
        receipt=pack(key,data)
      }
      if(!prior||starterGrant){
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
    let serial=Promise.resolve(),last='',updated=0,rev=data.rev||0,closed=false
    return {
      key,rev,starterGrant,initialReceipt:receipt,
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
      },
      async release(){
        await write(key,token,'',true)
        closed=true
      },
      save(p,release=false){
        if(closed)return serial
        // A room change during the countdown must not bypass the respawn loadout.
        const body=JSON.stringify({starterClaimed:true,money:p.money,armor:p.death?0:p.armor,helmet:p.death?0:p.helmet,
          inventory:p.inventory,weapon:p.weapon,garage:p.garage,mods:p.mods,styles:p.styles,kits:p.kits,completed:p.completed,job:p.job})
        if(!release&&body===last&&Date.now()-updated<4000)return
        const changed=body!==last
        if(changed){
          try{receipt=pack(key,{...JSON.parse(body),rev:rev+1})}
          catch(error){return Promise.reject(error)}
          this.rev=++rev
        }
        updated=Date.now()
        last=body
        const value=receipt
        const commit=async()=>{
          if(!await write(key,token,changed||release?value:'',release))throw Error('Progress lease expired')
          if(release)closed=true
          return changed||release?value:null
        }
        serial=serial.then(commit,commit)
        return serial
      }
    }
  }
  return {cookie,open,close}
}
