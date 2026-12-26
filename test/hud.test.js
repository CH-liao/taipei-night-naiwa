import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../sim.js'
import {unpack} from '../public/sync.js'
import {throwableSlot,weaponWheel} from '../public/wheel.js'

// Exercise the actual event handlers and HTML templates in Node. Layout and
// pointer locking are checked separately by the local browser preview.
const element=()=>({
  dataset:{},style:{},classList:{toggle(){}},focus(){},
  setAttribute(key,value){this[key]=value}
})

test('eight sectors share the last slot, wheel movement selects either throwable and release rechecks stock',()=>{
  const world=new World(),p=world.add('p1','旅客')
  p.inventory.fill(null,1);p.money=1200
  world.give(p,8)
  p.weapon=0
  assert.equal(throwableSlot(p),8)
  world.give(p,7)
  const slot=()=>{const span=element(),path=element()
    return {...element(),lastChild:element(),querySelector:key=>key==='span'?span:path}}
  const slots=Array.from({length:8},slot),paths=Array.from({length:8},element)
  const totals=[element(),element()],hub={}
  const root={hidden:true,ownerDocument:new EventTarget(),firstChild:{getBoundingClientRect:()=>({width:400})},
    querySelector:key=>hub[key]??=element(),
    querySelectorAll:key=>({'.slot':slots,'.ring path':paths,'.wheel-guide span':totals})[key]}
  const wheel=weaponWheel(root)
  assert.equal(root.innerHTML.match(/class="slot"/g).length,8)
  assert.equal(root.innerHTML.match(/<path transform=/g).length,8)
  const scroll=deltaY=>{
    const e=Object.assign(new Event('wheel',{cancelable:true}),{deltaY})
    root.ownerDocument.dispatchEvent(e)
    return e.defaultPrevented
  }
  const select=()=>wheel.move({movementX:-80,movementY:-80},p,true)
  wheel.open(p)
  assert.equal(scroll(100),false)
  select()
  assert.equal(hub['.hub b'].textContent,'震爆球')
  assert.equal(scroll(100),true)
  assert.equal(hub['.hub b'].textContent,'手榴彈')
  p.inventory[8].reserve=4
  wheel.update(p)
  assert.equal(slots[7].lastChild.textContent,'共 5 顆')
  assert.deepEqual(totals.map(el=>el.textContent),['震爆球 × 3','手榴彈 × 5'])
  assert.equal(wheel.close(p),8)
  assert.equal(scroll(-100),false)
  p.weapon=8
  wheel.open(p);select();scroll(-100)
  assert.equal(wheel.close(p),7)
  wheel.open(p);select();scroll(100)
  p.inventory[7]=null
  assert.equal(wheel.close(p),null)
  wheel.open(p);select();scroll(100)
  assert.equal(wheel.close(),null)
})

const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8')
const els={panel:{...element(),showModal(){this.open=true},close(){this.open=false},
  querySelectorAll:()=>[els.close,...Object.values(controls)]},
  content:element(),heading:element(),close:element(),sound:element()}
for(const [,key,innerHTML] of html.matchAll(/<template id="(\w+)">([\s\S]*?)<\/template>/g))els[key]={innerHTML}
let controls={},buttons=[]
els.content.querySelectorAll=selector=>selector==='.listing'?buttons:[]
Object.defineProperty(els.content,'innerHTML',{set(value){
  controls=Object.fromEntries(Array.from(value.matchAll(/id="(\w+)"/g),([,id])=>[id,element()]))
  buttons=Array.from(value.matchAll(/<button class="listing[^"]*"([^>]*)>(.*?)<\/button>/g),
    ([,props,text])=>({disabled:props.includes('disabled'),text}))
}})
for(const [name,value] of Object.entries({
  document:{querySelectorAll:()=>[],addEventListener(){},getElementById:key=>els[key]??controls[key]},
  localStorage:{getItem(){return null},setItem(){}},
  Path2D:class {rect(){}}
})){
  const old=Object.getOwnPropertyDescriptor(globalThis,name)
  Object.defineProperty(globalThis,name,{configurable:true,value})
  after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name])
}
let ui
before(async()=>{ui=await import('../public/hud.js')})

test('personal save blocks duplicate exits and Esc, supports retry, and can return through settings',async()=>{
  const {pause,saveState}=ui
  let requests=0
  pause({},()=>{requests++},true)
  assert.equal(controls.saveMode.textContent,'個人存檔')
  assert.equal(controls.saveExit.textContent,'儲存並退出至主選單')
  await controls.saveExit.onclick()
  await controls.saveExit.onclick()
  assert.equal(requests,1)
  assert.ok(els.close.disabled&&controls.resume.disabled)
  const cancel=new Event('cancel',{cancelable:true})
  els.panel.oncancel(cancel)
  assert.ok(cancel.defaultPrevented)
  saveState('failed','暫時無法連線')
  assert.equal(els.panel.oncancel,null)
  assert.ok(!els.close.disabled&&!controls.resume.disabled)
  controls.pauseSettings.onclick()
  controls.back.onclick()
  assert.equal(controls.saveStatus.textContent,'暫時無法連線')
  assert.match(controls.saveExit.textContent,/重試/)
  await controls.saveExit.onclick()
  assert.equal(requests,2)
  saveState('retry')
  assert.ok(els.close.disabled&&controls.resume.disabled&&!controls.saveExit.disabled)
  assert.match(controls.saveStatus.textContent,/上次成功儲存/)
  await controls.saveExit.onclick()
  assert.equal(requests,3)
  saveState('idle')
  controls.resume.onclick()
  assert.equal(els.panel.open,false)
})

test('guest exit and continue are distinct and make no promise to save',async()=>{
  const {pause}=ui
  let left=false
  pause({},()=>{left=true},false)
  assert.equal(controls.saveMode.textContent,'訪客 · 不存檔')
  assert.equal(controls.saveExit.textContent,'退出至主選單')
  controls.pauseGuide.onclick()
  controls.guideBack.onclick()
  controls.resume.onclick()
  assert.equal(left,false)
  pause({},()=>{left=true},false)
  await controls.saveExit.onclick()
  assert.equal(left,true)
  els.panel.close()
})

test('arms counter lists both stacks with partial prices and sends the selected inventory id',()=>{
  const {store}=ui
  const world=new World(),p=world.add('p1','旅客')
  p.inventory.fill(null,1);p.money=1200
  const orders=[],show=()=>store({type:'arms',id:'forge'},(...args)=>orders.push(args),p)
  show()
  assert.match(buttons[6].text,/震爆球.*× 3.*＄300/)
  assert.match(buttons[7].text,/手榴彈.*× 3.*＄360/)
  buttons[7].onclick()
  assert.deepEqual(orders,[['buy',8]])
  p.inventory[7]={ammo:1,reserve:29}
  p.inventory[8]={ammo:1,reserve:28}
  show()
  assert.ok(buttons[6].disabled)
  assert.match(buttons[7].text,/× 1.*29 \/ 30.*＄120/)
  assert.ok(!buttons[7].disabled)
  els.panel.close()
})

test('shop stays open, waits for the authoritative receipt and updates quantities in place',()=>{
  const {store}=ui
  const world=new World(),p=world.add('p1','旅客')
  p.inventory.fill(null,1);p.money=1200
  world.give(p,2,{ammo:12,reserve:719})
  let orders=0
  store({type:'arms',id:'forge'},()=>++orders,p)
  assert.match(buttons[1].text,/已裝備/)
  assert.match(buttons[8].text,/手槍 × 1 · 719\/720.*＄3/)
  buttons[8].onclick()
  buttons[8].onclick()
  assert.equal(orders,1)
  assert.ok(els.panel.open&&buttons.every(b=>b.disabled))
  p.order=1;p.inventory[2].reserve=720;p.money-=3
  controls.rob.refresh()
  assert.ok(buttons[8].disabled)
  assert.match(buttons[8].innerHTML,/已滿/)
  assert.match(controls.cash.textContent,/1,197/)
  buttons[7].onclick()
  assert.equal(orders,2)
  els.panel.close()
})

function prepareHud(){
  for(const id of ['hp','armor','energy','district','money','wanted','dispatch','invite','ping','profile','kit',
    'reticle','down','prompt','targeting','mini','clock','arrow','journey','alert'])els[id]=element()
  els.toss={firstChild:element(),lastChild:{firstChild:element()}}
  els.mini.getContext=()=>new Proxy({},{get:()=>()=>{}})
}

function commerce(){
  prepareHud()
  const world=new World(),p=world.add('p1','旅客')
  p.inventory.fill(null,1);p.money=1200
  Object.assign(p,{x:31,z:-12.5})
  const state={},room={online:[p.id],profile:true,code:'ABC123'}
  function frame(reconnected=false){
    if(reconnected)assert.equal(world.restore(world.disconnect(p.id)),p)
    unpack({ ...structuredClone(world.snapshot()),full:true },state)
    const fresh=state.players.get(p.id)
    ui.hud(fresh,state,{...room,reconnected})
    return fresh
  }
  return {world,p,frame}
}

test('reconnecting after a committed order refreshes the open shelf and never resends the charge',()=>{
  const {world,p,frame}=commerce(),old=frame()
  let orders=0
  ui.store({type:'arms',id:'forge'},(act,value)=>{
    world.act(p.id,act,value)
    return p.order=++orders
  },old)
  buttons[7].onclick()
  assert.ok(buttons.every(b=>b.disabled))
  const fresh=frame(true)
  assert.notEqual(fresh,old)
  assert.equal(orders,1)
  assert.equal(fresh.money,840)
  assert.equal(fresh.inventory[8].reserve,2)
  assert.ok(els.panel.open&&!buttons[7].disabled)
  assert.match(controls.cash.textContent,/840/)
  assert.match(buttons[7].innerHTML,/持有 3 \/ 30/)
  assert.doesNotMatch(controls.purchaseInfo.textContent,/確認交易中/)
  buttons[7].onclick()
  controls.purchaseInfo.textContent='購買 手榴彈 ×3'
  frame()
  assert.equal(orders,2)
  assert.match(controls.cash.textContent,/480/)
  assert.match(buttons[7].innerHTML,/持有 6 \/ 30/)
  assert.equal(controls.purchaseInfo.textContent,'購買 手榴彈 ×3')
  els.panel.close()
})

test('an ordinary full frame waits for the order and a confirmed reconnect unlocks an undelivered order',()=>{
  const {p,frame}=commerce(),old=frame()
  let orders=0
  ui.store({type:'arms',id:'forge'},()=>++orders,old)
  buttons[7].onclick()
  frame()
  assert.ok(buttons.every(b=>b.disabled))
  assert.match(controls.purchaseInfo.textContent,/確認交易中/)
  frame(true)
  assert.equal(p.money,1200)
  assert.equal(orders,1)
  assert.ok(!buttons[7].disabled)
  assert.match(controls.purchaseInfo.textContent,/未送達/)
  buttons[7].onclick()
  assert.equal(orders,2)
  els.panel.close()
})

test('a disconnected buy never enters pending state, and a reconnect preserves the exit retry panel',()=>{
  const {frame}=commerce(),old=frame()
  ui.store({type:'arms',id:'forge'},()=>null,old)
  buttons[7].onclick()
  assert.ok(!buttons[7].disabled)
  assert.match(controls.purchaseInfo.textContent,/未送出/)
  frame(true)
  assert.match(controls.purchaseInfo.textContent,/重新選購/)
  els.panel.close()
  ui.pause({},()=>{},true)
  ui.saveState('retry')
  const message=controls.saveStatus.textContent
  frame(true)
  assert.equal(controls.saveStatus.textContent,message)
  assert.ok(els.panel.open&&els.close.disabled&&!controls.saveExit.disabled)
  ui.saveState('idle')
  els.panel.close()
})

test('HUD follows a real grenade pickup, prepare and cancel without spending the stack',()=>{
  const {hud}=ui
  prepareHud()
  const w=new World(),p=w.add('p1','職員'),room={online:['p1'],profile:true,code:'ABC123'}
  p.inventory.fill(null,1);p.money=1200
  const update=()=>{
    const state=unpack({...w.snapshot(),full:true},{})
    hud(state.players.get(p.id),state,room)
  }
  const item=w.items.find(a=>a.weapon===8)
  Object.assign(p,{x:item.x,z:item.z})
  update()
  assert.match(els.prompt.textContent,/拾取 手榴彈 × 3/)
  assert.equal(els.profile.textContent,'個人存檔')
  w.act(p.id,'use')
  w.input(p.id,{aim:true})
  w.step(1/30)
  update()
  assert.match(els.kit.innerHTML,/手榴彈.*<b>3<\/b> 顆/)
  assert.match(els.toss.firstChild.textContent,/放開右鍵取消/)
  assert.equal(els.toss.lastChild.hidden,false)
  room.profile=false
  w.input(p.id,{aim:false})
  w.step(1/30)
  update()
  assert.equal(els.profile.textContent,'訪客 · 不存檔')
  assert.equal(els.toss.lastChild.hidden,true)
  assert.match(els.kit.innerHTML,/手榴彈.*<b>3<\/b> 顆/)
})
