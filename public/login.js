const el=id=>document.getElementById(id)
const params=new URL(location.href).searchParams
const admin=params.get('admin')==='1'
const room=params.get('room')
const home='/?guest=1'+(/^\d{3}$/.test(room)?'&room='+room:'')
el('back').href=home
if(admin)el('title').textContent='管理員登入'
async function post(route,data={}){
  const r=await fetch('/auth/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!r.ok)throw Object.assign(Error('login'),{status:r.status})
  return r.json()
}
function fail(){
  el('message').textContent='登入暫時無法完成，請重新整理再試。仍可返回大廳遊玩。'
}
el('logout').onclick=async()=>{
  try{await post('logout');location.replace(home)}catch{fail()}
}
async function signIn({credential}){
  try{
    const info=await post('google',{credential})
    if(admin&&!info.admin){location.reload();return}
    location.replace(admin?'/admin':home)
  }catch{fail()}
}
async function load(){
  const state=await post('status')
  const erase=el('erase')
  if(state.confirm){
    erase.hidden=false
    const scope=state.signedIn?'本瀏覽器的訪客統計及目前 Google 帳號的跨裝置統計':'本瀏覽器的訪客統計'
    erase.textContent=state.signedIn?'刪除訪客與帳號統計並登出':'刪除本瀏覽器訪客統計'
    erase.onclick=async()=>{
      if(!confirm('確定要刪除'+scope+'？刪除後無法復原。遊戲存檔不受影響。'))return
      erase.disabled=true
      try{
        await post('logout',{action:'erase-statistics',confirm:state.confirm})
        for(const id of ['erase','logout','google','admin'])el(id).hidden=true
        el('title').textContent='統計已刪除'
        el('message').textContent='遊戲存檔未變更。'
        el('eraseStatus').textContent='已刪除'+scope+'。'
      }catch(e){
        el('eraseStatus').textContent=e.status===409?'請先退出所有房間，重新整理後再試。':'尚未確認刪除結果，請重新整理後再試。'
      }
    }
  }else el('eraseStatus').textContent='目前沒有可辨識的訪客或登入身分。'
  if(location.hash==='#privacy'){
    el('title').textContent='遊玩與資料管理'
    el('message').textContent=state.signedIn?'已登入 Google 帳號。':'目前為訪客。若要管理帳號統計，請先從大廳登入。'
    el('google').hidden=true
    el('logout').hidden=!state.signedIn
    el('back').textContent='返回大廳'
    return
  }
  if(!state.enabled){fail();return}
  if(state.signedIn){
    el('title').textContent='已使用 Google 登入'
    el('message').textContent=admin&&!state.admin?'目前帳號沒有管理權限。請先登出再切換帳號。':'遊戲會沿用你在大廳輸入的暱稱。'
    el('logout').hidden=false
    el('admin').hidden=!state.admin
    el('back').textContent='返回大廳'
    return
  }
  el('message').textContent=admin?'請使用獲授權的 Google 帳號。':'登入可跨裝置識別你的遊玩紀錄，也可以直接以訪客身分遊玩。'
  const {client,nonce}=await post('challenge')
  const script=document.createElement('script')
  script.src='https://accounts.google.com/gsi/client'
  script.onerror=fail
  script.onload=()=>{
    google.accounts.id.initialize({client_id:client,nonce,callback:signIn,auto_select:false})
    google.accounts.id.renderButton(el('google'),{type:'standard',theme:'outline',size:'large',locale:'zh_TW'})
  }
  document.head.append(script)
}
load().catch(fail)
