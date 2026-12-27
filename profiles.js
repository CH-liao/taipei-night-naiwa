import {profileStore} from './profile-store.js'
import {validProfile} from './profile-validation.js'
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
  // Older fleet binaries omit favorites and may only know six titles.
  // Explicitly clearing a list or a modification is still a real change.
  const fleet=prior?{
    garage:[...new Set([...data.garage,...prior.garage])],
    favorites:data.favorites??prior.favorites??[],
    mods:{...prior.mods,...data.mods},styles:{...prior.styles,...data.styles},
    kits:{...prior.kits,...data.kits}
  }:{}
  return {...data,...fleet,inventory,slots,weapon,heat:prior?.heat??0,overheat:prior?.overheat??false,
    sling:prior?.sling??null,holster:prior?.holster??null,
    starterClaimed:true,arsenalVersion:1,rev:(data.rev??0)+1}
}

const rescue=()=>Object.assign(Error('Progress requires recovery'),{code:'SAVE_RESCUE'})
const lost=()=>Object.assign(Error('Progress lease expired'),{code:'LEASE_LOST'})
const cookieValue=(req,name)=>{
  const values=req.headers.cookie?.split(/;\s*/).filter(s=>s.startsWith(name+'='))||[]
  return values.length>1?'':values[0]?.slice(name.length+1)
}
const stampOf=(rev,receipt)=>rev+'.'+receipt.split('.')[1]
const reportable=(stamp,rev,receipt)=>!stamp||rev>stamp.rev||rev===stamp.rev&&receipt.split('.')[1]===stamp.tag

// Keep the latest signed receipt outside the web process. One expiring writer
// lease per profile covers overlapping deploys as well as competing tabs.
export async function accounts({url,secret,file='progress.local',store:managed}={}){
  const store=managed??await profileStore({url,secret,file})
  if(managed&&(!secret||secret.length<32))throw rescue()
  secret=managed?secret:store.secret
  const {read,write,close}=store
  const sign=(key,text)=>createHmac('sha256',secret).update(key+'.'+text).digest('base64url')
  const authentic=(key,text,tag)=>/^[A-Za-z0-9_-]{43}$/.test(tag)&&
    timingSafeEqual(Buffer.from(tag),Buffer.from(sign(key,text)))
  function pack(key,data){
    if(!validProfile(data))throw rescue()
    const text=encodePayload(data)
    const receipt=text+'.'+sign(key,text)
    if(receipt.length>1700)throw Error('Save exceeds receipt size')
    return receipt
  }
  function unpack(key,receipt,prior){
    if(typeof receipt!=='string'||receipt.length>1700)return
    const parts=receipt.split('.')
    if(parts.length!==2||!authentic(key,...parts))return
    try{
      const data=decodePayload(parts[0])
      if(validProfile(data))return {data,receipt}
      // The six-car release filtered garage names but retained their styles
      // and tunes. Only a verified, earlier server copy can prove ownership
      // of such a missing title. Recheck the whole legacy row after repair.
      if(prior?.arsenalVersion===1&&prior.rev<data?.rev&&data.arsenalVersion===undefined&&
        data.kits===undefined&&Array.isArray(data.garage)&&new Set(data.garage).size===data.garage.length){
        data.garage=[...new Set([...data.garage,...prior.garage])]
        if(validProfile(data))return {data,receipt}
      }
    }catch{}
  }
  const secure=req=>!!managed||!!url||req.socket.encrypted
  const nameOf=req=>secure(req)?'__Host-tn-player':'tn-player-'+req.socket.localPort
  const pending=key=>'pending.'+sign(key,'first-activation')
  function identity(req,res,prepareNew){
    const name=nameOf(req)
    let id=cookieValue(req,name)
    const fresh=id===undefined&&cookieValue(req,name+'-start')===undefined
    if(fresh&&res&&prepareNew)id=random()
    if(!/^[0-9a-f]{48}$/.test(id))return
    const key='tn:'+createHash('sha256').update(id).digest('hex')
    if(!res)return key
    const attributes='; Path=/; HttpOnly; SameSite=Lax; Max-Age='+lifetime+(secure(req)?'; Secure':'')
    const primary=name+'='+id+attributes
    if(!fresh){
      res.setHeader('Set-Cookie',primary)
      return key
    }
    // Never authorize a new profile solely from a browser proof. The server
    // must have retained the matching unused activation record as well.
    const issue=reserved=>{
      if(!reserved)return
      const until=Math.floor(Date.now()/1000)+lifetime
      res.setHeader('Set-Cookie',[primary,name+'-start='+until+'.'+sign(key,'start:'+until)+attributes])
      return key
    }
    const reserved=store.reserve(key,pending(key))
    return url||managed?reserved.then(issue):issue(reserved)
  }
  // Existing callers that use the synchronous SQLite store may still get
  // cookies synchronously. HTTP on either backend should await prepare().
  function cookie(req,res){
    return identity(req,res,!url&&!managed)
  }
  async function prepare(req,res){
    try{return await identity(req,res,true)}
    catch{return undefined}
  }
  function canStart(req,key){
    if(!key||cookie(req)!==key)return false
    const ticket=cookieValue(req,nameOf(req)+'-start')?.split('.')
    return ticket?.length===2&&/^\d{10}$/.test(ticket[0])&&Number(ticket[0])>Date.now()/1000&&
      authentic(key,'start:'+ticket[0],ticket[1])
  }

  async function open(key,backup,options){
    const token=random(),releaseProof=random(),strict=options!==undefined
    let data,receipt,starterGrant=false,arsenalGrant=false
    async function commit(value,revision,release,attempts){
      const stamp=value?stampOf(revision,value)+(release?'.'+releaseProof:''):''
      for(let attempt=1;;attempt++){
        let held
        try{held=await write(key,token,value,stamp,release)}
        catch(error){
          if(attempt>=attempts)throw error
          await pause(60*attempt)
          continue
        }
        if(!held)throw lost()
        return
      }
    }
    try{
      let rows=await read(key,token)
      if(rows===0){
        await pause(240)
        rows=await read(key,token)
        if(rows===0)return null
      }
      const [primary,copy,mark]=rows
      const unused=mark===pending(key)
      if(managed&&!unused){
        if(!primary||options===true)throw rescue()
        if(backup!=null)managed.validate(key,primary,backup)
      }
      let stamp
      if(mark!=null&&!unused){
        const match=/^([1-9]\d*)\.([A-Za-z0-9_-]{43})(?:\.[a-f0-9]{48})?$/.exec(mark)
        if(!match||!Number.isSafeInteger(+match[1]))throw rescue()
        stamp={rev:+match[1],tag:match[2]}
      }
      const b=unpack(key,copy)
      const verified=b&&reportable(stamp,b.data.rev,b.receipt)
      const a=copy===primary?b:unpack(key,primary,verified?b.data:null)
      // Before watermarks existed, a damaged record could have been the
      // newest one. Do not replace either original with an unverifiable age.
      if(!stamp&&((primary!=null&&!a)||(copy!=null&&!b)))throw rescue()
      const sources=[a,b].filter(row=>row&&reportable(stamp,row.data.rev,row.receipt))
        .sort((x,y)=>y.data.rev-x.data.rev)
      if(sources.length===2&&sources[0].data.rev===sources[1].data.rev&&a.receipt!==b.receipt)throw rescue()
      // A browser may supply missing bytes but may never choose a revision
      // over an existing, newer server record, including after a rollback.
      let browser
      if(!sources.length||!sources[0].data.arsenalVersion){
        browser=unpack(key,backup)
        if(stamp&&browser&&(browser.data.rev!==stamp.rev||browser.receipt.split('.')[1]!==stamp.tag))browser=null
      }
      const selected=sources[0]??browser
      if(selected){
        data=selected.data
        receipt=selected.receipt
        if(!data.arsenalVersion){
          const previous=(sources.find(row=>row.data.arsenalVersion)||
            (stamp&&browser?.data.arsenalVersion?browser:null))?.data
          if(previous)data=expand(data,previous)
          else if(stamp||copy!=null)throw rescue()
          else if(data.starterClaimed===true){
            arsenalGrant=true
            data=expand(data)
          }else{
            starterGrant=true
            data=starter(data)
          }
          receipt=pack(key,data)
        }
      }else{
        // All production joins pass explicit options. Older local fixtures
        // with arbitrary synthetic ids retain their no-options constructor.
        if(primary!=null||copy!=null||stamp||
          strict&&(!unused||options?.allowNew!==true||backup!=null))throw rescue()
        data=starter()
        receipt=pack(key,data)
      }
      if(primary!==receipt||copy!==receipt||!stamp||stamp.rev!==data.rev)
        await commit(receipt,data.rev,false,3)
    }catch(error){
      try{await write(key,token,'','',true)}catch{}
      throw error
    }
    let serial=Promise.resolve(),last='',updated=0,queued=data,closed=false,closing=false,retry=false
    return {
      key,rev:data.rev,starterGrant,arsenalGrant,initialReceipt:receipt,
      restore(p){
        p.money=data.money
        p.armor=data.armor
        p.helmet=data.helmet??0
        p.garage=(data.garage??[]).filter(k=>Object.hasOwn(carPrices,k))
        p.favorites=[...new Set((data.favorites??[]).filter(k=>p.garage.includes(k)))]
        p.mods={...data.mods}
        p.styles={...data.styles}
        p.kits={...data.kits}
        p.completed=data.completed??0
        p.job=data.job?{...data.job}:null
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
        if(closed||closing)return serial
        closing=true
        try{
          await commit('',0,true,1)
          closed=true
        }finally{closing=false}
      },
      save(p,release=false){
        if(closed||closing)return serial
        const body=JSON.stringify({starterClaimed:true,arsenalVersion:1,money:p.money,armor:p.death?0:p.armor,helmet:p.death?0:p.helmet,
          inventory:p.inventory,slots:p.slots,weapon:p.weapon,sling:p.sling,holster:p.holster,
          garage:p.garage,favorites:p.favorites,mods:p.mods,styles:p.styles,kits:p.kits,completed:p.completed,job:p.job})
        // Save heat with every debit. Idle cooling only needs the lease renewal.
        if(!release&&!retry&&body===last&&Date.now()-updated<4000)return
        const heat=p.heat??0,overheat=!!p.overheat
        const changed=body!==last||heat!==queued.heat||overheat!==queued.overheat
        if(changed){
          const next={...JSON.parse(body),heat,overheat,rev:queued.rev+1}
          // Older local callers pass a short array after dropping a weapon.
          if(Array.isArray(next.inventory))while(next.inventory.length<weapons.length)next.inventory.push(null)
          next.slots=preferences(next)
          try{receipt=pack(key,next)}
          catch(error){return Promise.reject(error)}
          queued=next
        }
        if(release)closing=true
        updated=Date.now()
        last=body
        const value=receipt,snapshot=queued
        const persist=async()=>{
          const transfer=changed||release||retry
          retry=false
          try{
            await commit(transfer?value:'',snapshot.rev,release,release||strict?3:1)
          }catch(error){
            retry=true
            if(release)closing=false
            throw error
          }
          data=snapshot
          this.rev=snapshot.rev
          if(release)closed=true
          return transfer?value:null
        }
        serial=serial.then(persist,persist)
        return serial
      }
    }
  }
  // Only the server-side, origin-checked enrollment route may request this.
  async function enroll(key){
    if(!managed||!await store.reserve(key,pending(key)))throw rescue()
    const session=await open(key,undefined,{allowNew:true})
    if(!session)throw rescue()
    await session.release()
  }
  return {cookie,prepare,canStart,open,close,enroll}
}
