const el=id=>document.getElementById(id)
const params=new URL(location.href).searchParams
const admin=params.get('admin')==='1'
const room=params.get('room')
const home='/?guest=1'+(/^\d{3}$/.test(room)?'&room='+room:'')
el('back').href=home
if(admin)el('title').textContent='管理員登入'
async function post(route,data={}){
  const r=await fetch('/auth/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!r.ok)throw Error('login')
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
