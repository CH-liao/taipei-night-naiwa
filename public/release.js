export const maintenanceNote='維護模式 · 新增的 15 款裝備與車行交易暫停，既有資產保留'

// The loaded document and the executing bundle must both match the server.
// The unversioned local benchmark builds deliberately have neither marker.
export function clientVersion(script,page,mode,request=()=>fetch('/version',{
  cache:'no-store',priority:'high',signal:AbortSignal.timeout(12000)
})){
  const enabled=!!(script||page),recovery=mode==='1'
  const matches=info=>!enabled||!!script&&script===page&&info?.release===script&&
    (mode==='0'||mode==='1')&&info.recovery===recovery&&info.protocol===3&&info.format===2
  let pending,last,stamp=-Infinity
  function check(force=false){
    if(!enabled)return Promise.resolve(null)
    if(pending)return pending
    if(!force&&Date.now()-stamp<1200)return Promise.resolve(last)
    stamp=-Infinity
    // Coalesce pageshow + visibilitychange + a click on the join button.
    pending=(async()=>{
      const response=await request()
      if(!response.ok)throw Error('version unavailable')
      const value=await response.json()
      if(!value?.release||typeof value.release!=='string'||typeof value.recovery!=='boolean'||
         !Number.isInteger(value.protocol)||!Number.isInteger(value.format))throw Error('invalid version')
      last=value
      stamp=Date.now()
      return last
    })().finally(()=>{pending=null})
    return pending
  }
  return {enabled,release:script,recovery,check,matches}
}

// A marker in the address survives reloads even without sessionStorage.
// Remove it only after the replacement bundle has passed its own check.
export function updatePage(href,info){
  const next=new URL(href)
  if(next.searchParams.has('tn-update'))return null
  next.searchParams.set('tn-update',info.release+(info.recovery?'-m':''))
  return next.href
}

const key='tn-save-v2'
const validReceipt=text=>typeof text==='string'&&/^[A-Za-z0-9_.-]{1,1700}$/.test(text)
const validRev=n=>Number.isSafeInteger(n)&&n>=0
const unverified='無法確認瀏覽器備份，將保留原件並請伺服器核對存檔。'
const failed='瀏覽器無法儲存備份，請檢查網站儲存設定。'
const conflict='已有較新或不同的備份，已保留原件。'

// A revision is meaningful only together with its signed receipt. Never
// infer one from a separate localStorage counter or from the receipt body.
export function profileBackups(storage=()=>localStorage,locks=()=>globalThis.navigator?.locks){
  let writes=Promise.resolve()
  function read(){
    try{
      const db=storage(),raw=db.getItem(key)
      if(raw!==null){
        let value
        try{value=JSON.parse(raw)}catch{}
        if(validReceipt(value?.receipt)&&validRev(value.rev))return {receipt:value.receipt,rev:value.rev}
        // A nonempty invalid receipt makes the server fail closed when
        // neither authoritative copy exists. Never request a fresh account.
        return {receipt:'invalid',warning:unverified,corrupt:raw}
      }
      const legacy=db.getItem('tn-save')
      if(legacy===null||validReceipt(legacy))return {receipt:legacy??undefined}
      return {receipt:'invalid',warning:unverified}
    }catch{return {receipt:'invalid',warning:unverified,unreadable:true}}
  }
  function save({receipt,rev}){
    const write=()=>{
      const prior=read()
      if(!validRev(rev)||!validReceipt(receipt)||prior.unreadable)return {warning:failed}
      if(prior.rev>=rev){
        if(prior.rev===rev&&prior.receipt===receipt)return prior
        return {...prior,warning:conflict}
      }
      const db=storage()
      if(prior.corrupt!==undefined){
        // Keep the original bytes even if the storage quota is exhausted.
        const copy=key+'-quarantine'
        const held=db.getItem(copy)
        if(held===null)db.setItem(copy,prior.corrupt)
        else if(held!==prior.corrupt)return {warning:failed}
      }
      const entry={receipt,rev}
      db.setItem(key,JSON.stringify(entry))
      return entry
    }
    // Server saves can arrive in bursts. Serialize between documents where
    // supported and always re-read storage inside the critical section.
    writes=writes.then(()=>locks()?.request(key,write)??write()).catch(()=>({warning:failed}))
    return writes
  }
  return {read,save,settled:()=>writes}
}
