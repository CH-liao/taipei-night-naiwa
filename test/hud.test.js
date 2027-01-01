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

test('throwables occupy sector eight; switching skips missing equipment and release rechecks stock',()=>{
  const world=new World(),p=world.add('p1','旅客')
  p.inventory.fill(null,1);p.money=1200
  world.give(p,8)
  p.weapon=0
  assert.equal(throwableSlot(p),8)
  world.give(p,7)
  p.weapon=0
  p.slots[7]=8
  const slot=()=>{const span=element(),path=element()
    return {...element(),lastChild:element(),querySelector:key=>key==='span'?span:path}}
  const slots=Array.from({length:8},slot),paths=Array.from({length:8},element)
  const totals=[element(),element(),element(),element()],hub={}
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
  assert.equal(hub['.hub b'].textContent,'手榴彈')
  assert.equal(scroll(100),true)
  assert.equal(hub['.hub b'].textContent,'震爆球')
  assert.equal(scroll(100),true)
  assert.equal(hub['.hub b'].textContent,'手榴彈')
  p.inventory[8].reserve=4
  wheel.update(p)
  assert.equal(slots[7].lastChild.textContent,'共 5 顆')
  assert.deepEqual(totals.map(el=>el.textContent),['手榴彈 × 5','震爆球 × 3','煙霧彈 · 軍需店購買或重生補滿','燃燒瓶 · 軍需店購買或重生補滿'])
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
  for(const id of ['hp','armor','helmet','helmetValue','armorValue','radar','district','money','wanted','dispatch','invite','ping','kit',
    'reticle','down','prompt','targeting','mini','clock','arrow','journey','alert'])els[id]=element()
  els.toss={firstChild:element(),lastChild:{firstChild:element()}}
  els.mini.getContext=()=>new Proxy({},{get:()=>()=>{}})
}

function commerce(){
  prepareHud()
  const world=new World(),p=world.add('p1','旅客')
  p.inventory.fill(null,1);p.money=1200
  Object.assign(p,{x:31,z:-12.5})
  const state={},room={online:[p.id],profile:true,code:'007'}
  function frame(reconnected=false){
    if(reconnected)assert.equal(world.restore(world.disconnect(p.id)),p)
    unpack({ ...structuredClone(world.snapshot()),full:true },state)
    const fresh=state.players.get(p.id)
    ui.hud(fresh,state,{...room,reconnected})
    return fresh
  }
  return {world,p,frame}
}

test('wanted stars only have a caption while police are responding',()=>{
  const {p,frame}=commerce()
  p.wanted=5
  p.dispatch=0
  frame()
  assert.equal(els.wanted.textContent,'★★★★★')
  assert.equal(els.dispatch.textContent,'')
  p.dispatch=3.2
  frame()
  assert.equal(els.dispatch.textContent,'警方介入　4 秒')
  p.dispatch=0
  frame()
  assert.equal(els.dispatch.textContent,'')
  assert.equal(els.wanted.textContent,'★★★★★')
})

test('radar marks live players in the rotated viewport, keeps team pins and hides NPCs on both maps',async()=>{
  const {drawMap}=await import('../public/atlas.js')
  const me={id:'self',x:0,y:0,z:0,hp:100,team:'a',yaw:0}
  const point=(id,x,z,extra)=>({...me,id,x,z,team:null,...extra})
  const rider=point('driver',5,29,{vehicle:'car'})
  const protectedPlayer=point('new',31,3,{protect:2})
  const mate=point('mate',-9,8,{team:'a',pin:{x:4,z:5}})
  const behind=point('behind',11,-18)
  const down=point('down',6,8,{hp:0})
  const offline=point('away',27,0),far=point('far',210,150)
  const players=[me,rider,protectedPlayer,mate,behind,down,offline,far]
  const npcs=[point('police',-3,6,{role:'cop'}),point('swat',2,4,{role:'swat'})]
  const byId=list=>new Map(list.map(p=>[p.id,p]))
  const state={players:byId(players),npcs:byId(npcs),vehicles:new Map(),craft:new Map(),items:new Map(),shops:new Map()}
  const room={tick:0,atlas:{x:0,z:0,size:500},layers:{places:false,travel:false}}
  room.online=players.filter(p=>p!==offline).map(p=>p.id)
  const marks=[],arrows=[]
  let arc,scale
  const ctx=new Proxy({
    drawImage:false,
    moveTo(x,y){if(x===12&&y===0)arrows.push([x,y])},
    scale(s){scale=s},
    arc(x,z,r){arc={x,z,r:r*scale}},
    beginPath(){arc=null},
    fill(){if(arc)marks.push({...arc,color:this.fillStyle})}
  },{get:(obj,key)=>obj[key]??(()=>{})})
  function draw(large,view){
    marks.length=arrows.length=0
    drawMap({width:320,height:222,getContext:()=>ctx},state,me,large,room,view)
  }
  const at=p=>marks.filter(m=>m.x===p.x&&m.z===p.z)
  const ring=(p,color)=>at(p).some(m=>m.color===color&&m.r>10)
  draw(false)
  assert.ok(ring(rider,'#ffffff')&&ring(protectedPlayer,'#ffffff')&&ring(mate,'#41ffcf'))
  assert.equal(arrows.length,2) // behind and far
  for(const p of [behind,down,offline,far,...npcs])assert.deepEqual(at(p),[])
  assert.ok(!ring(me,'#41ffcf')&&!ring(me,'#ffffff'))
  draw(false,{yaw:Math.PI})
  assert.ok(ring(behind,'#ffffff'))
  assert.deepEqual(at(rider),[])
  mate.z=100
  draw(false)
  assert.deepEqual(at(mate),[])
  assert.ok(at(mate.pin).length)
  draw(true)
  for(const p of [offline,...npcs])assert.deepEqual(at(p),[])
  for(const p of [rider,protectedPlayer,far])assert.ok(at(p).length)
  assert.ok(at(mate).length)
  me.vehicle='car'
  const predictedCar={id:'car',x:125,z:50,yaw:Math.PI/2,speed:60}
  draw(false,{predictedCar})
  assert.ok(ring(predictedCar,'#ffffff'))
  assert.deepEqual(at(rider),[])
})

test('both armour slots purchase separately and show authoritative durability across a reconnect',()=>{
  const {world,p,frame}=commerce()
  assert.deepEqual([p.armor,p.helmet],[100,50])
  p.armor=p.helmet=0
  const initial=frame()
  const orders=[]
  ui.store({type:'arms',id:'forge'},(action,value)=>{
    orders.push(value)
    world.act(p.id,action,value)
    return p.order=orders.length
  },initial)
  assert.match(buttons[1].text,/85 \/ 34 \/ 25/)
  assert.match(buttons[3].text,/每顆 24 \/ 16 \/ 12/)
  assert.match(buttons[9].text,/背心 0\/100.*25%.*＄180/)
  assert.match(buttons[10].text,/頭盔 0\/50.*20%.*＄150/)
  buttons[10].onclick()
  buttons[9].onclick()
  const fresh=frame(true)
  assert.deepEqual([fresh.money,fresh.helmet,fresh.armor,els.helmet.value],[1050,50,0,50])
  assert.ok(buttons[10].disabled&&!buttons[9].disabled)
  buttons[9].onclick()
  frame()
  assert.deepEqual([p.money,els.armor.value,els.helmetValue.textContent,els.armorValue.textContent],[870,100,'50','100'])
  assert.deepEqual(orders,['helmet','armor'])
  assert.ok(buttons[9].disabled&&buttons[10].disabled)
  els.panel.close()
})

test('death report uses the server record for same names, simultaneous deaths, environment and self damage',()=>{
  const ids=['deathReport','deathNote','fatalInfo','taken','dealt','killerHp','duelNote']
  for(const id of ids){
    assert.ok(html.includes('id="'+id+'"'))
    els[id]=element()
  }
  const e={type:'kill',seq:23,id:'p1',by:'p2',victim:'同名 #1',attacker:'同名 #2',weapon:2,part:'head',
    distance:17.86,taken:100,dealt:91,killerHp:0}
  ui.showReport(e)
  assert.equal(els.deathReport.hidden,false)
  assert.match(els.deathNote.textContent,/同名 #2/)
  assert.match(els.fatalInfo.textContent,/手槍.*17\.9 m.*頭部/)
  assert.deepEqual([els.taken,els.dealt,els.killerHp].map(x=>x.textContent),['100 HP','91 HP','0 HP'])
  ui.showReport({...e,by:'p1',weapon:8,part:'body'})
  assert.equal(els.deathNote.textContent,'自傷')
  assert.match(els.fatalInfo.textContent,/手榴彈/)
  assert.equal(els.dealt.textContent,'—')
  ui.showReport({id:'p1',cause:'fall',taken:21})
  assert.equal(els.deathNote.textContent,'環境')
  assert.match(els.fatalInfo.textContent,/高處墜落/)
  assert.equal(els.killerHp.textContent,'—')
  ui.showReport(null)
  assert.ok(els.deathReport.hidden)
  for(const id of ids.slice(1))assert.equal(els[id].textContent,'')
})

test('kill log keeps names as text, caps old rows and isolates only the local kill banner',()=>{
  function node(){
    return {...element(),children:[],append(el){this.children.push(el)},
      prepend(el){this.children.unshift(el);el.remove=()=>this.children.splice(this.children.indexOf(el),1)},
      get childElementCount(){return this.children.length},get lastChild(){return this.children.at(-1)},
      getAnimations:()=>[],animate(){return this.animation={}}}
  }
  document.createElement=node
  const feed=els.killFeed=node(),finish=els.finish=node()
  const me={id:'a'},e={type:'kill',pvp:true,id:'b',by:'a',attacker:'<img> #1',victim:'<img> #2',part:'head',weapon:2,streak:2}
  for(const change of [{pvp:false},{pvp:undefined},{id:me.id},{by:null}])ui.logKill({...e,...change},me)
  assert.equal(feed.childElementCount,0)
  ui.logKill({...e,cause:'mounted',attacker:'長暱稱'.repeat(20),victim:'另一位玩家'.repeat(20)},{id:'observer'})
  const long=feed.children[0]
  assert.equal(long.dataset.head,'yes')
  assert.deepEqual(long.children.map(el=>el.textContent),['長暱稱'.repeat(20),'載具武器','另一位玩家'.repeat(20)])
  long.animation.onfinish()
  ui.logKill(e,{id:'observer'})
  assert.equal(feed.children[0].dataset.side,'other')
  feed.children[0].animation.onfinish()
  ui.logKill(e,me)
  const row=feed.children[0]
  assert.deepEqual(row.children.map(el=>el.textContent),['<img> #1','手槍','<img> #2'])
  assert.ok(row.children.every(el=>el.innerHTML===undefined))
  assert.equal(row.dataset.side,'mine')
  assert.match(finish.textContent,/雙殺.*爆頭擊殺.*#2/)
  for(let i=0;i<4;i++)ui.logKill({...e,by:'b',id:'a',attacker:'甲',victim:'乙',part:'chest',streak:0},me)
  assert.equal(feed.childElementCount,4)
  assert.ok(feed.children.every(el=>el.dataset.side==='victim'))
  assert.match(finish.textContent,/雙殺.*爆頭擊殺.*#2/)
  feed.children[0].animation.onfinish()
  assert.equal(feed.childElementCount,3)
  ui.logKill({...e,streak:3},me)
  assert.match(finish.textContent,/三殺/)
  finish.animation.onfinish()
  assert.equal(finish.textContent,'')
  for(const id of ['marker','mountedMark','breakNotice','breakText'])els[id]=node()
  ui.confirmHit({mark:'shield',head:false,broken:'背心破裂'},true,false)
  assert.equal(els.marker.dataset.mark,'shield')
  assert.equal(els.breakText.textContent,'對方背心破裂')
  ui.confirmHit({mark:'fatal',head:true},true,true)
  assert.equal(els.mountedMark.dataset.head,'yes')
  ui.confirmHit({mark:'shield',broken:'頭盔破裂'},false,false)
  assert.equal(els.breakText.textContent,'你的頭盔破裂')
})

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
  const w=new World(),p=w.add('p1','職員'),room={online:['p1'],profile:true,code:'007'}
  p.inventory.fill(null,1);p.money=1200
  const update=()=>{
    const state=unpack({...w.snapshot(),full:true},{})
    hud(state.players.get(p.id),state,room)
  }
  const item=w.items.find(a=>a.weapon===8)
  Object.assign(p,{x:item.x,z:item.z})
  update()
  assert.match(els.prompt.textContent,/拾取 手榴彈 × 3/)
  assert.equal(els.invite.textContent,'007 · 1/8　邀請')
  w.act(p.id,'spawnBot','infantry')
  w.act(p.id,'spawnBot','vehicle')
  p.threat=2;p.jamCooldown=7
  update()
  assert.equal(els.invite.textContent,'007 · 陪練 2/8　邀請')
  assert.equal(els.alert.textContent,'飛彈接近')
  w.act(p.id,'clearBots')
  p.threat=p.jamCooldown=0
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
  assert.equal(els.invite.textContent,'007 · 1/8　邀請')
  assert.doesNotMatch(readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),/id="profile"/)
  assert.equal(els.toss.lastChild.hidden,true)
  assert.match(els.kit.innerHTML,/手榴彈.*<b>3<\/b> 顆/)
})

import {fleetSpecs,craftSpecs} from '../public/rules.js'
test('every damaged vehicle keeps repairs last in the dash and basic inputs out of riding hints',()=>{
  const {world,p,frame}=commerce()
  for(const [kind,spec] of Object.entries(fleetSpecs)){
    const v={kind,id:'check',x:420,z:-940,y:0,yaw:0,speed:0,hp:spec.hp-10,seats:[p.id],_:{}}
    Object.assign(p,{kind,vehicle:v.id,seat:0})
    world.vehicles=craftSpecs[kind]?[]:[v]
    world.craft=craftSpecs[kind]?[v]:[]
    frame()
    assert.match(els.kit.innerHTML,/class="serviceHint">[^<]*按 B 維修 ＄\d+<\/small>$/,kind)
    assert.doesNotMatch(els.prompt.textContent,/維修|左鍵|右鍵|空白|\b[WASD]\b/,kind)
  }
})

test('frigate computer shows Space only while a missile can be launched',()=>{
  const {world,p,frame}=commerce()
  const v={id:'link',kind:'frigate',x:420,z:-940,y:0,yaw:0,speed:0,hp:fleetSpecs.frigate.hp,seats:[p.id],linkPilot:p.id,_:{}}
  Object.assign(p,{kind:v.kind,vehicle:v.id,seat:0})
  world.craft=[v]
  frame()
  assert.match(els.prompt.textContent,/艦載電腦　空白 就緒　Q 退出/)
  v.deckWait=4.2
  frame()
  assert.match(els.prompt.textContent,/導彈冷卻 5 秒/)
  assert.doesNotMatch(els.prompt.textContent,/空白/)
  v.linkRocket='r'
  frame()
  assert.match(els.prompt.textContent,/Q 中止/)
})
