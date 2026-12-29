const el=id=>document.getElementById(id)
const time=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'medium',hour12:false})
function duration(ms){
  const s=Math.floor(ms/1000)
  return s<60?s+' 秒':s<3600?Math.floor(s/60)+' 分 '+s%60+' 秒':Math.floor(s/3600)+' 時 '+Math.floor(s%3600/60)+' 分'
}
function append(parent,tag,value){
  const node=document.createElement(tag)
  if(value!=null)node.textContent=String(value)
  parent.append(node)
  return node
}
function table(id,labels,rows){
  const box=el(id)
  box.replaceChildren()
  if(!rows.length){append(box,'p','目前沒有紀錄');return}
  const t=append(box,'table'),head=append(t,'tr')
  for(const label of labels)append(head,'th',label)
  for(const row of rows){
    const tr=append(t,'tr')
    for(const v of row)append(tr,'td',v)
  }
}
function chart(data){
  const box=el('chart')
  box.replaceChildren()
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 900 180')
  const max=Math.max(1,...data.flatMap(d=>[d.visitors,d.players]))
  const x=i=>40+29*i,y=n=>145-125*n/max
  function shape(name,attrs,text){
    const node=document.createElementNS(svg.namespaceURI,name)
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v)
    if(text!=null)node.textContent=text
    svg.append(node)
    return node
  }
  for(const n of new Set([0,Math.round(max/2),max])){
    shape('line',{x1:40,x2:881,y1:y(n),y2:y(n),stroke:'#293a50'})
    shape('text',{x:0,y:y(n)+4},n)
  }
  for(const key of ['visitors','players']){
    const color=key==='players'?'#ffda54':'#78f4da'
    shape('polyline',{points:data.map((d,i)=>x(i)+','+y(d[key])).join(' '),stroke:color,'stroke-width':2,fill:'none'})
    data.forEach((d,i)=>{
      if(key==='players'&&i%5===0)shape('text',{x:x(i)-12,y:172},d.day.slice(5))
      const dot=shape('circle',{cx:x(i),cy:y(d[key]),r:4,fill:color})
      const tip=document.createElementNS(svg.namespaceURI,'title')
      tip.textContent=d.day+'　訪客 '+d.visitors+'　玩家 '+d.players
      dot.append(tip)
    })
  }
  box.append(svg)
}
let page=0,loading=false,stopped=false
function render(d){
  const today=d.trend.at(-1)
  el('cards').replaceChildren()
  for(const [label,value] of [['在線玩家',d.online],['活躍房間',d.rooms],['同時在線峰值',d.peak],['平均每次遊玩',duration(d.average)],
    ['今日訪客',today.visitors],['累積訪客',d.visitors],['累積玩家',d.players],['Google 帳號',d.accounts],
    ['今日玩家',today.players],['近 7 日玩家',d.weekly],['近 30 日玩家',d.monthly],['目前連線',d.connections.length]]){
    const card=append(el('cards'),'article')
    append(card,'small',label)
    append(card,'strong',value)
  }
  chart(d.trend)
  table('live',['暱稱','身分','房間','本次連線'],d.connections.map(p=>[p.nick,p.email||'訪客',p.room,duration(p.ms)]))
  table('players',['暱稱','Google 信箱','最近活動','入房','遊玩時間','擊殺'],d.recent.map(p=>
    [p.nick||'尚未入房',p.email||'訪客',time.format(p.last),p.games,duration(p.ms),p.kills]))
  for(const type of ['vehicle','weapon'])table(type+'s',['名稱','使用時間'],d.usage.filter(x=>x.type===type).slice(0,10).map(x=>[x.name,duration(x.ms)]))
  table('leaders',['暱稱','擊殺'],d.leaders.map(x=>[x.nick,x.kills]))
  el('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(d.total/25))
  el('prev').disabled=!page
  el('next').disabled=d.total<=(page+1)*25
  el('status').textContent='統計起點 '+time.format(d.started)+'　·　更新於 '+time.format(Date.now())+'　·　每 10 秒更新'
  el('report').hidden=false
}
async function load(){
  if(loading||stopped)return
  loading=true
  try{
    const r=await fetch('/auth/report?page='+page,{cache:'no-store'})
    if(r.status===403){location.replace('/auth/login?admin=1');return}
    if(!r.ok)throw Error()
    const data=await r.json()
    if(!stopped)render(data)
  }catch{
    el('report').hidden=true
    el('status').textContent='暫時無法取得資料，稍後自動重試。'
  }finally{loading=false}
}
el('prev').onclick=()=>{if(!loading&&page){page--;load()}}
el('next').onclick=()=>{if(!loading){page++;load()}}
el('logout').onclick=async()=>{
  stopped=true
  el('report').hidden=true
  try{
    const res=await fetch('/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    if(!res.ok)throw Error()
    location.replace('/?guest=1')
  }catch{el('status').textContent='登出失敗，請重試。'}
}
addEventListener('pagehide',()=>{el('report').hidden=true})
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
setInterval(load,10000)
load()
