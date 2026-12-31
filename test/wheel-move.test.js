import test from 'node:test'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {hasSecondary,stations} from '../public/gunnery.js'
import {flies} from '../public/flight-input.js'
import {World} from '../sim.js'
import {remap} from '../public/controls.js'

// Use the shipped game, wheel, bindings, look controller and prediction in a
// fresh document per scenario. Only replace rendering, audio and browser I/O.
const game=new Script(buildSync({
  absWorkingDir:fileURLToPath(new URL('../public/',import.meta.url)),
  entryPoints:['game.js'],external:['./view.js','./hud.js','./sfx.js'],
  define:{'globalThis.tnIntro':'undefined'},bundle:true,write:false,format:'cjs'
}).outputFiles[0].text,{filename:'game.bundle.js'})

async function session(keys={},query=''){
  const document=Object.assign(new EventTarget(),{fullscreenEnabled:false,querySelectorAll:()=>[]})
  const window=new EventTarget(),nodes=new Map(),packets=[]
  function element(){
    return Object.assign(new EventTarget(),{style:{setProperty(){}},classList:{toggle(){}},
      focus(){},setAttribute(k,v){this[k]=v},querySelector:element})
  }
  function $(id){
    if(id==='map')return nodes.get('panel')?.map
    if(!nodes.has(id))nodes.set(id,element())
    return nodes.get(id)
  }
  const wheel=$('loadout'),canvas=$('world'),panel=$('panel')
  $('quick').firstChild=element()
  document.createElement=element
  canvas.parentElement={append(){}}
  Object.assign(wheel,{ownerDocument:document,hidden:true,firstChild:{getBoundingClientRect:()=>({width:400})},
    querySelectorAll:selector=>Array.from({length:selector==='.wheel-guide span'?2:8},
      ()=>Object.assign(element(),{lastChild:element()}))})
  const ring=$('summonWheel'),menu=Array.from({length:4},element),confirm=element(),choices=element()
  Object.assign(ring,{hidden:true,firstChild:wheel.firstChild,querySelectorAll:()=>Array.from({length:4},element)})
  Object.assign(panel,{querySelectorAll:()=>menu,querySelector:sel=>sel==='#callConfirm'?confirm:sel==='#fleetChoices'?choices:element(),
    close(){this.open=this.map=false;this.dispatchEvent(new Event('close'))}})
  let socket,renderFrame,sendInput,now=1000,view,content
  class Socket{
    static OPEN=1
    constructor(){socket=this;this.readyState=1}
    send(raw){packets.push(JSON.parse(raw))}
  }
  const noop=()=>{},audio=[],effects=[],flashes=[],messages=[]
  let lobby
  const hear=name=>audio.push({name,now})
  const mocks={
    './view.js':{createView:()=>({waitForAssets:noop,metrics:{},recover:noop,
      effect(e,me,material,previewed){effects.push({e,previewed,now})},
      render(t,dt,state,player,v){
        view=v
        if(view.flash){flashes.push({weapon:view.flash.weapon,now});view.flash=null}
      }})},
    './hud.js':{$,options:{keys,sensitivity:4,hip:1,vertical:1,horizontal:1},notify:message=>messages.push(message),
      clearCombat:noop,previewRounds:noop,hud(me,state,room){lobby=room},pause(){panel.open=true},save:noop,
      practiceCount:noop,showPractice(state,act){panel.open=true;panel.spawn=mode=>act('spawnBot',mode);panel.clear=()=>act('clearBots')},
      showMap(){panel.open=panel.map=true},
      dialog(title,html){content=title+' '+html;panel.open=true}},
    './sfx.js':{startAudio:noop,sound:hear,spatial:(name,gain,origin,yaw,me)=>hear(name),environment:noop,ambience:noop}
  }
  const storage=[]
  game.runInNewContext({document,window,URL,location:new URL('http://localhost/'+query),WebSocket:Socket,
    innerWidth:1280,innerHeight:720,performance:{now:()=>now},require:name=>mocks[name],
    fetch:async()=>({json:async()=>({ok:true})}),localStorage:{
      getItem(k){storage.push(k);return k==='tn-save'?'receipt':null},setItem(k){storage.push(k)}},
    setTimeout:noop,clearTimeout:noop,requestAnimationFrame:fn=>{renderFrame=fn},
    setInterval(fn,delay){if(delay===1000/30)sendInput=fn}})
  renderFrame(now) // First scheduled lobby frame, before the guest clicks.
  $('name').value='輪盤'
  $('quick').onclick()
  await socket.onopen()
  const receive=packet=>socket.onmessage({data:JSON.stringify(packet)})
  const world=new World(),player=world.add('p1','輪盤')
  Object.assign(player,{x:0,z:127,yaw:0})
  receive({type:'welcome',id:player.id})
  receive({type:'frame',full:true,tick:0,players:world.snapshot().players,events:[]})
  const emit=(type,data={},stamp=now)=>{
    const event=Object.assign(new Event(type,{cancelable:true}),data)
    Object.defineProperty(event,'timeStamp',{value:stamp})
    return document.dispatchEvent(event)
  }
  const scroll=(deltaY,extra={})=>{
    const e=Object.assign(new Event('wheel',{cancelable:true}),{deltaY,...extra})
    Object.defineProperty(e,'timeStamp',{value:now})
    return window.dispatchEvent(e)
  }
  const down=(code,repeat=false)=>emit('keydown',{code,repeat}),up=code=>emit('keyup',{code})
  const tick=()=>{
    renderFrame(now+=1000/30)
    sendInput()
    return packets.at(-1)
  }
  const press=button=>canvas.onmousedown({button,buttons:button===2?2:1,clientX:640,clientY:360,timeStamp:now})
  const release=button=>emit('mouseup',{button,buttons:0})
  const acquire=locked=>{
    if(locked)document.pointerLockElement=canvas
    press(0);release(0)
  }
  return {scroll,wheel,panel,window,document,canvas,packets,world,player,view,emit,down,up,tick,press,release,acquire,storage,
    audio,effects,flashes,ring,menu,choices,confirm,dialog:()=>content,render:ms=>renderFrame(now+=ms),
    messages,room:()=>lobby,receive,
    move:(dx,dy,age=0)=>emit('mousemove',{movementX:dx,movementY:dy,clientX:640+dx,clientY:360+dy,buttons:1},now-age),
    actions:()=>packets.filter(p=>p.type==='act'),
    change:(patch,events=[])=>receive({type:'frame',tick:2,players:[{id:player.id,...patch}],events})}
}

test('three-digit invitations preserve leading zeros without requesting personal progress',async()=>{
  const {packets}=await session({},'?guest=1&room=007')
  const join=packets.find(p=>p.type==='join')
  assert.deepEqual([join.mode,join.code,join.profile],['join','007',false])
})

async function mounted(kind,seat=0,keys={}){
  const s=await session(keys)
  const air=flies(kind)
  const v={kind,id:'mount',hp:115,seats:seat?['pilot',s.player.id]:[s.player.id],x:0,y:air?60:0,z:127,yaw:0,grounded:!air}
  s.receive({type:'frame',tick:2,[air?'craft':'vehicles']:[v],events:[],
    players:[{id:s.player.id,vehicle:v.id,kind,seat}]})
  s.acquire(true)
  return s
}

for(const kind of Object.keys(stations))test(kind+' • E magnifies without switching or locking and the wheel cycles mounted pairs',async()=>{
  const {scroll,tick,down,up,view,actions,render,move,panel}=await mounted(kind)
  const paired=hasSecondary(kind)
  if(kind==='hoverbike'){
    for(const key of ['Digit1','Digit2','Digit3','Digit8','Tab']){down(key);up(key)}
    assert.ok(!actions().some(p=>p.action==='equip'))
  }
  const start=tick()
  down('KeyE')
  tick()
  assert.ok(view.magnification>1&&view.magnification<4)
  render(80);render(80)
  assert.equal(view.magnification,4)
  const end=tick()
  assert.deepEqual([end.yaw,end.pitch,end.aim,end.coax],[start.yaw,start.pitch,start.aim,false])
  assert.equal(scroll(120),!paired)
  assert.equal(tick().coax,paired)
  assert.equal(scroll(-120),!paired)
  assert.equal(tick().coax,false)
  const before=view.yaw
  move(10,0)
  const fine=view.yaw-before
  up('KeyE')
  render(80);render(80)
  assert.equal(view.magnification,1)
  move(10,0)
  assert.ok(fine&&Math.abs(view.yaw-before-5*fine)<1e-9)
  panel.open=true
  assert.ok(scroll(120))
  assert.equal(tick().coax,false)
  assert.equal(actions().filter(p=>p.action==='reload'||p.action==='equip'||p.action==='equipment').length,0)
  panel.open=false
  down('KeyR');tick();up('KeyR')
  assert.equal(view.magnification,1)
  assert.equal(actions().filter(p=>p.action==='reload').length,1)
})

test('handheld reload and excavator controls keep priority outside mounted gunnery',async()=>{
  const bike=await mounted('bike')
  bike.change({rideGun:true,weapon:2})
  bike.down('KeyR')
  assert.equal(bike.tick().coax,false)
  assert.equal(bike.view.magnification,1)
  assert.equal(bike.actions().at(-1).action,'reload')
  bike.up('KeyR')
  bike.change({vehicle:null,kind:null,rideGun:false})
  bike.down('KeyR');bike.tick()
  assert.equal(bike.view.magnification,1)
  assert.equal(bike.actions().filter(p=>p.action==='reload').length,2)
  const dig=await mounted('excavator')
  dig.down('KeyR');dig.tick()
  assert.equal(dig.view.magnification,1)
  assert.equal(dig.messages.at(-1),'大臂')
  dig.scroll(-120)
  assert.equal(dig.actions().at(-1).value,'+bucket')
})

test('flight passenger can inspect the ground, gunner retains the rotary cannon and loss of focus resets remapped zoom',async()=>{
  for(const kind of ['heli','gunship']){
    const {down,view,render,window,scroll,tick}=await mounted(kind,1,{KeyE:'KeyI'})
    down('KeyI');render(80);render(80);tick()
    assert.equal(view.magnification,4)
    scroll(12);scroll(12)
    assert.equal(tick().coax,false)
    scroll(12)
    assert.equal(tick().coax,false)
    window.dispatchEvent(new Event('blur'))
    assert.equal(view.magnification,1)
  }
})

test('E while climbing and firing zooms, Ctrl + wheel switches without cancelling the chord',async()=>{
  const {receive,player,down,up,tick,press,release,emit,acquire,scroll,view}=await session()
  const v={kind:'jet',id:'c3',hp:115,seats:[player.id],x:0,y:60,z:127,yaw:0,grounded:false}
  receive({type:'frame',tick:2,craft:[v],events:[],players:[{id:player.id,vehicle:v.id,kind:v.kind,seat:0}]})
  acquire(true)
  down('KeyW');down('KeyA');down('Space');down('KeyX');down('ControlLeft')
  press(0)
  assert.equal(emit('keydown',{code:'KeyE',ctrlKey:true}),false)
  emit('keydown',{code:'KeyE',ctrlKey:true,repeat:true})
  assert.equal(tick().coax,false)
  assert.ok(view.magnification>1)
  assert.equal(scroll(-120,{ctrlKey:true}),false)
  const a=tick()
  assert.deepEqual([a.x,a.z,a.sprint,a.nitro,a.jump,a.fire,a.coax],[-1,1,false,true,true,true,true])
  up('KeyE');up('ControlLeft');down('ShiftLeft');down('KeyE')
  const b=tick()
  assert.deepEqual([b.x,b.z,b.crouch,b.fire,b.coax],[-1,1,true,true,true])
  release(0)
})

test('context loss sends neutral controls once and restoration never replays the held attack',async()=>{
  const {canvas,down,tick,press,release,acquire,packets,view,move}=await session()
  acquire(true)
  down('KeyW');press(0)
  const moving=tick()
  assert.ok(moving.fire&&Math.abs(moving.z)>.5)
  const yaw=view.yaw
  canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))
  assert.ok(packets.at(-1).safe)
  const at=packets.length
  down('KeyD');press(0);move(14,0)
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  tick();release(0);tick()
  assert.equal(view.yaw,yaw)
  assert.equal(packets.filter(m=>m.type==='join').length,1)
  for(const m of packets.slice(at))assert.ok(!m.fire&&!m.heavy&&!m.x&&!m.z)
  press(0)
  assert.ok(!tick().fire)
  release(0);press(0)
  assert.ok(tick().fire)
})

test('both shifts immediately sprint while moving, and safe climb, descent and remaps survive release',async()=>{
  for(const keys of [{},{KeyW:'KeyF',KeyF:'KeyW',Space:'KeyJ',KeyJ:'Space',KeyC:'KeyB',KeyB:'KeyC'}]){
    const {down,up,change,tick,packets,actions,view,window}=await session(keys)
    const w=keys.KeyW||'KeyW',upward=keys.KeyW?'ControlRight':'ControlLeft',lower='ShiftRight'
    down(w);tick()
    const before=view.pos.z
    down('ShiftRight')
    assert.ok(packets.at(-1).sprint)
    tick()
    assert.ok(Math.abs(view.pos.z-before-.30)<1e-7)
    down('ShiftLeft');up('ShiftRight')
    assert.ok(tick().sprint)
    up('ShiftLeft')
    assert.equal(tick().sprint,false)
    change({vehicle:'c3',seat:0,kind:'heli'})
    down(w);down(keys.KeyC||'KeyC')
    assert.equal(tick().jump,false)
    up(keys.KeyC||'KeyC')
    down(keys.Space||'Space')
    assert.equal(tick().jump,false)
    up(keys.Space||'Space');down(upward)
    assert.ok(packets.at(-1).jump)
    const rising=tick()
    assert.ok(rising.z===1&&rising.jump&&!rising.sprint&&!rising.crouch)
    up(upward);down(lower)
    const descending=tick()
    assert.ok(descending.z===1&&!descending.jump&&descending.crouch)
    window.dispatchEvent(new Event('blur'))
    const stopped=tick()
    assert.ok(!stopped.z&&!stopped.jump&&!stopped.crouch&&!stopped.sprint)
    assert.deepEqual(actions(),[])
  }
})

test('submarine dive and surface use the same pilot keys and stop on release',async()=>{
  const {down,up,tick,change,packets}=await session()
  change({vehicle:'s1',kind:'sub',seat:0})
  down('Space');assert.ok(!tick().jump);up('Space')
  down('ControlLeft');assert.ok(packets.at(-1).jump)
  down('ControlRight');up('ControlLeft');assert.ok(tick().jump)
  up('ControlRight');assert.ok(!packets.at(-1).jump)
  down('ShiftRight');assert.ok(tick().crouch);up('ShiftRight')
  assert.ok(!tick().crouch)
})

test('browser modifier chords cancel movement, firing and both wheels without invoking their actions',async()=>{
  for(const [code,prop] of [['ControlLeft','ctrlKey'],['AltLeft','altKey'],['MetaLeft','metaKey']]){
    const {down,up,tick,emit,window,actions,acquire,move,wheel,ring,render,press,release,panel}=await session()
    acquire(true)
    down('KeyW');down('Tab');move(100,0)
    assert.equal(emit('keydown',{code,[prop]:true}),false)
    assert.equal(window.dispatchEvent(new Event('beforeunload',{cancelable:true})),false)
    if(prop==='ctrlKey'){
      assert.ok(!wheel.hidden)
      const scroll=Object.assign(new Event('wheel',{cancelable:true}),{ctrlKey:true,deltaY:120})
      assert.equal(window.dispatchEvent(scroll),false)
      assert.equal(window.dispatchEvent(new Event('wheel',{cancelable:true})),true)
      assert.equal(emit('wheel',{ctrlKey:true,deltaY:120}),false)
      assert.ok(!wheel.hidden)
      emit('keydown',{code:'KeyF',ctrlKey:true})
    }
    assert.ok(wheel.hidden)
    for(const key of ['KeyW','KeyA','KeyS','KeyD','KeyR','KeyP','KeyF','Tab','Digit1','Digit8','Space','ArrowLeft']){
      assert.equal(emit('keydown',{code:key,[prop]:true}),false)
      emit('keyup',{code:key,[prop]:true})
    }
    up(code);up('Tab')
    assert.ok(window.dispatchEvent(new Event('beforeunload',{cancelable:true})))
    down('KeyM');render(420);move(100,0)
    emit('keydown',{code,[prop]:true})
    if(prop==='ctrlKey'){
      assert.ok(!ring.hidden)
      emit('keydown',{code:'KeyF',ctrlKey:true})
    }
    press(0);release(0)
    up(code);up('KeyM')
    const c=tick()
    assert.ok(ring.hidden&&wheel.hidden&&!panel.open&&!c.fire&&!c.x&&!c.z&&!c.jump)
    assert.deepEqual(actions(),[])
    down('KeyP')
    assert.ok(panel.open)
    assert.ok(emit('keydown',{code:'KeyP',[prop]:true})&&panel.open)
  }
})

test('P opens and closes the map, Y switches view, M tap requires a second confirmation',async()=>{
  const {down,up,panel,view,render,actions,menu,choices,confirm,dialog,press,move,release}=await session()
  down('KeyP');down('KeyP',true)
  assert.ok(panel.open&&panel.map)
  assert.ok(!view.settings.firstPerson)
  down('KeyY');down('KeyM');up('KeyM')
  assert.ok(panel.map&&!view.settings.firstPerson)
  up('KeyP');down('KeyP')
  assert.ok(!panel.open)
  up('KeyP');down('KeyY');down('KeyY',true);up('KeyY')
  assert.ok(view.settings.firstPerson)
  down('KeyM');render(399);up('KeyM')
  assert.ok(panel.open&&!panel.map)
  assert.ok(confirm.disabled)
  assert.match(dialog(),/特殊載具召喚/)
  for(const model of ['凌雲直升機','飛隼戰機','流螢飛行機車','海風快艇'])assert.ok(dialog().includes(model))
  for(const code of ['KeyP','KeyM','KeyY','Tab','KeyE','KeyJ','Digit3']){down(code);up(code)}
  press(0);move(100,0);release(0)
  assert.deepEqual(actions(),[])
  assert.ok(view.settings.firstPerson&&panel.open&&!panel.map)
  assert.ok(menu.every(row=>row.hidden))
  choices.onclick({target:{closest:()=>({dataset:{choice:'3'}})}})
    choices.onclick({target:{closest:()=>({dataset:{choice:'2'}})}})
  assert.equal(menu[1].hidden,false)
  assert.ok(!menu[1].disabled)
  menu[1].onclick()
  assert.deepEqual(actions(),[])
  assert.equal(confirm.disabled,false)
  confirm.onclick();confirm.onclick()
  assert.deepEqual(actions(),[{type:'act',action:'callCraft',value:'hoverbike'}])
  assert.equal(panel.open,false)
})

for(const locked of [false,true])test('M hold suppresses attacks, look, other panels and repeated input · lock '+locked,async()=>{
  const {down,up,acquire,press,release,render,ring,wheel,panel,move,tick,actions,packets}=await session()
  acquire(locked)
  press(2);press(0)
  const before=tick(),start=packets.length
  down('KeyM');render(399)
  assert.ok(ring.hidden)
  render(1)
  assert.ok(!ring.hidden)
  move(100,0)
  for(const code of ['KeyP','KeyY','KeyM','Tab','KeyE','KeyJ','KeyQ','Digit7']){
    down(code);down(code,true)
    if(code!=='KeyM')up(code)
  }
  press(0);press(2)
  const input=tick()
  assert.ok(input.wheel&&wheel.hidden&&!panel.open)
  assert.deepEqual([input.yaw,input.pitch],[before.yaw,before.pitch])
  assert.deepEqual(actions(),[])
  up('KeyM');up('KeyM')
  assert.ok(ring.hidden&&!panel.open)
  release(0);release(2)
  move(81,0,75)
  assert.equal(tick().yaw,before.yaw)
  assert.deepEqual(actions(),[{type:'act',action:'callCraft',value:'hoverbike'}])
  assert.ok(packets.slice(start).filter(x=>x.type==='input').every(x=>!x.aim&&!x.fire&&!x.heavy))
})

test('M selection cancels at centre, on Esc, focus loss, lock loss, death, vehicle entry or cooldown',async()=>{
  for(const reason of ['centre','Escape','blur','hidden','unlock','death','vehicle','cooldown']){
    const {down,up,acquire,render,ring,move,document,emit,window,panel,actions,change,tick}=await session()
    acquire(true)
    down('KeyM');render(450);move(102,0)
    if(reason==='centre')move(-102,0)
    if(reason==='Escape'){down('Escape');up('Escape')}
    if(reason==='blur')window.dispatchEvent(new Event('blur'))
    if(reason==='hidden'){document.hidden=true;emit('visibilitychange')}
    if(reason==='unlock'){document.pointerLockElement=null;emit('pointerlockchange');up('Escape')}
    if(reason==='death')change({hp:0})
    if(reason==='vehicle')change({vehicle:'v1',seat:0})
    if(reason==='cooldown')change({callCooldown:8})
    up('KeyM')
    assert.ok(ring.hidden&&!panel.open,reason)
    assert.deepEqual(actions(),[],reason)
    assert.ok(!tick().wheel,reason)
  }
})

test('custom bindings keep P, M, Y distinct and Tab blocks both summon paths',async()=>{
  const keys={}
  remap(keys,'KeyM','KeyP')
  remap(keys,'KeyY','KeyJ')
  const {down,up,render,view,panel,actions,wheel,ring,move}=await session(keys)
  down('KeyJ');up('KeyJ')
  assert.ok(view.settings.firstPerson)
  down('KeyM');up('KeyM')
  assert.ok(panel.map)
  down('KeyM');up('KeyM')
  down('Tab');down('KeyP');render(600);up('KeyP')
  assert.ok(!wheel.hidden&&ring.hidden&&!panel.open)
  up('Tab')
  down('KeyP');render(440);move(0,-110);up('KeyP')
  assert.deepEqual(actions(),[{type:'act',action:'callCraft',value:'heli'}])
})

test('all directions request only a model, and delivery navigation follows the server point',async()=>{
  const {down,up,render,move,actions,receive,room,messages,change}=await session()
  for(const [x,y,kind] of [[0,-115,'heli'],[-115,0,'jet'],[115,0,'hoverbike'],[0,115,'boat']]){
    down('KeyM');render(430);move(x,y);up('KeyM')
    assert.deepEqual(actions().at(-1),{type:'act',action:'callCraft',value:kind})
  }
  assert.equal(actions().length,4)
  const point={x:311,y:0,z:-850,name:'測試停機坪'}
  const delivery={type:'craftDelivery',kind:'heli',id:'p1',vehicle:'c30',...point}
  const craft={id:'c30',owner:'p1',kind:'heli',hp:370,seats:[null,null],summoned:true,...point}
  receive({type:'frame',tick:4,craft:[craft],events:[{...delivery,id:'p2'}]})
  assert.ok(!room().pin)
  receive({type:'frame',tick:6,events:[delivery]})
  assert.equal(room().pin.x,point.x)
  assert.equal(room().pin.z,point.z)
  assert.ok(messages.at(-1).includes(point.name))
  change({vehicle:'c30',seat:0})
  assert.equal(room().pin,null)
  change({vehicle:null,seat:-1})
  const original=room().pin={x:-448,y:8,z:288,name:'高架設點'}
  receive({type:'frame',tick:8,events:[delivery]})
  assert.equal(room().pin.delivery,craft.id)
  receive({type:'frame',tick:10,events:[delivery]})
  change({vehicle:'c30',seat:0})
  assert.equal(room().pin,original)
})

test('pointer release during a short menu cannot fire, reopen settings or submit a stale choice',async()=>{
  const {down,up,panel,acquire,document,emit,menu,choices,confirm,change,render,actions,window,tick}=await session()
  acquire(true)
  function selectSpecial(){
    down('KeyM');up('KeyM')
    menu[1].onclick()
    assert.ok(confirm.disabled)
    choices.onclick({target:{closest:()=>({dataset:{choice:'3'}})}})
    choices.onclick({target:{closest:()=>({dataset:{choice:'2'}})}})
    menu[1].onclick()
  }
  selectSpecial()
  document.pointerLockElement=null;emit('pointerlockchange')
  assert.ok(panel.open&&!confirm.disabled)
  change({callCooldown:12});render(500)
  assert.ok(confirm.disabled&&menu.every(button=>button.hidden||button.disabled))
  assert.match(confirm.textContent,/12 秒/)
  change({callCooldown:0});render(500)
  assert.ok(!confirm.disabled)
  down('Escape');up('Escape')
  confirm.onclick()
  assert.ok(!panel.open)
  selectSpecial()
  window.dispatchEvent(new Event('blur'))
  confirm.onclick()
  assert.ok(!panel.open&&!tick().wheel)
  assert.deepEqual(actions(),[])
})

test('guest URL opts out of player storage, normal entry still carries the signed backup',async()=>{
  for(const guest of [true,false]){
    const {packets,storage}=await session({},guest?'?guest=1':'')
    const join=packets.find(p=>p.type==='join')
    assert.equal(join.sync,3)
    assert.equal(join.profile,!guest)
    assert.equal(join.receipt,guest?undefined:'receipt')
    assert.equal(storage.length===0,guest)
  }
})

test('opening Tab mid-sprint emits no stop, permits a change of direction and respects every release',async()=>{
  const {down,up,tick,wheel,packets,world,player,view}=await session()
  down('ShiftLeft');down('KeyW')
  const first=tick()
  assert.deepEqual([first.z,first.sprint,'wheel' in first],[1,true,false])
  const start=packets.length,z=view.pos.z
  assert.equal(down('Tab'),false)
  assert.equal(wheel.hidden,false)
  for(let i=0;i<5;i++){
    const input=tick()
    world.input(player.id,input)
    world.step(1/30)
  }
  for(const p of packets.slice(start).filter(p=>p.type==='input'))
    assert.deepEqual([p.x,p.z,p.sprint,p.wheel],[0,1,true,true])
  assert.ok(view.pos.z>z&&player.z>127)
  down('KeyD');assert.equal(tick().x,-1)
  up('KeyW');up('ShiftLeft')
  const side=tick()
  assert.deepEqual([side.x,side.z,side.sprint],[-1,0,false])
  up('Tab')
  assert.equal('wheel' in packets.at(-1),false)
  assert.equal(tick().x,-1)
  up('KeyD')
  assert.equal(tick().x,0)
})

test('custom wheel and eight shortcut keys use acknowledged categories and accurately select the next model',async()=>{
  const keys={}
  remap(keys,'Digit7','KeyJ')
  remap(keys,'Tab','BracketLeft')
  const {down,up,change,actions,move,emit,player,wheel}=await session(keys)
  const slots=[10,12,13,14,16,18,21,23]
  change({slots})
  for(const [i,k] of slots.entries()){
    const code=i===6?'KeyJ':'Digit'+(i+1)
    down(code);up(code)
    assert.equal(actions().at(-1).value,k)
  }
  assert.equal(actions().length,8)
  down('BracketLeft')
  assert.ok(!wheel.hidden)
  move(-100,0)
  assert.equal(emit('wheel',{deltaY:100}),false)
  assert.equal(actions().length,8)
  up('BracketLeft')
  assert.deepEqual(actions().at(-1),{type:'act',action:'equip',value:19})
  player.inventory[21]=null
  change({inventory:player.inventory})
  down('KeyJ');up('KeyJ')
  assert.equal(actions().at(-1).value,19)
})

test('wheel honors remapped movement keys, including a held crouch, jump and release while running',async()=>{
  const keys={}
  for(const [action,key] of [['KeyW','KeyR'],['KeyC','KeyF'],['Space','KeyJ'],['ShiftLeft','KeyU']])
    assert.ok(remap(keys,action,key))
  const {down,up,tick,view,actions}=await session(keys)
  down('KeyR');down('KeyF');down('Tab')
  const crouched=tick()
  assert.deepEqual([crouched.z,crouched.crouch],[1,true])
  up('KeyF');down('KeyU');down('KeyJ')
  const jump=tick()
  assert.deepEqual([jump.z,jump.crouch,jump.sprint,jump.jump],[1,false,true,true])
  assert.ok(view.pos.airborne&&view.pos.y>0)
  up('KeyJ');up('KeyU');up('KeyR')
  const stopped=tick()
  assert.deepEqual([stopped.z,stopped.jump,stopped.sprint],[0,false,false])
  down('KeyF');assert.equal(tick().crouch,true)
  up('Tab');up('KeyF')
  assert.equal(tick().crouch,false)
  assert.deepEqual(actions(),[])
})

test('directional look keys cannot rotate the camera when running with the wheel',async()=>{
  const {down,up,tick}=await session()
  down('KeyW');down('Tab')
  const before=tick()
  down('ArrowRight');down('ArrowUp')
  const turned=tick()
  assert.deepEqual([turned.yaw,turned.pitch],[before.yaw,before.pitch])
  assert.equal(turned.z,1)
  up('ArrowRight');up('ArrowUp')
  const steady=tick()
  assert.deepEqual([steady.yaw,steady.pitch],[turned.yaw,turned.pitch])
  up('Tab');up('KeyW')
  assert.equal(tick().z,0)
})

for(const locked of [false,true])test('mouse selects only, repeated Tab never duplicates the equip · locked '+locked,async()=>{
  const {down,up,tick,acquire,move,press,release,packets,actions,wheel}=await session()
  acquire(locked)
  down('KeyW')
  const before=tick(),start=packets.length
  down('Tab');move(92,0)
  down('Tab',true);down('Tab')
  press(0);press(2)
  for(const k of ['KeyQ','KeyG','KeyR','Digit4','KeyV']){down(k);up(k)}
  const selected=tick()
  assert.deepEqual([selected.yaw,selected.pitch],[before.yaw,before.pitch])
  assert.equal(actions().length,0)
  assert.equal(up('Tab'),false)
  up('Tab');tick();release(0);release(2);tick()
  assert.ok(wheel.hidden)
  assert.deepEqual(actions(),[{type:'act',action:'equip',value:3}])
  for(const input of packets.slice(start).filter(p=>p.type==='input')){
    assert.equal(input.z,1)
    assert.ok(!input.fire&&!input.aim&&!input.heavy)
  }
  up('KeyW')
  // This event was recorded in the wheel, but delivered after Tab up.
  move(28,0,75)
  assert.equal(tick().yaw,before.yaw)
  if(!locked){
    press(0);move(28,0)
    assert.equal(tick().yaw,before.yaw,'attack cannot drag the sight')
    release(0);press(1)
  }
  move(28,0)
  assert.ok(tick().yaw<before.yaw)
})

test('opening the wheel releases a held trigger and aim without resuming fire on Tab up',async()=>{
  const {down,up,tick,acquire,press,release,packets,change}=await session()
  change({weapon:2})
  acquire(true)
  press(2);press(0)
  const firing=tick()
  assert.ok(firing.aim&&firing.fire)
  const start=packets.length
  down('Tab')
  assert.equal(packets[start].wheel,true)
  tick();up('Tab');tick()
  release(0);release(2);tick()
  for(const p of packets.slice(start).filter(p=>p.type==='input'))assert.ok(!p.fire&&!p.aim)
  press(0)
  assert.equal(tick().fire,true)
})

test('press to local gun feedback precedes the server reply, with no invented hit or second report',async t=>{
  for(const latency of [50,150,320]){
    const {acquire,press,release,change,packets,render,audio,flashes,effects,world,player}=await session()
    world.act(player.id,'equip',2)
    change({weapon:2})
    acquire(true);press(0)
    const fire=packets.at(-1),start=1000
    assert.ok(fire.fire)
    assert.equal(audio.at(-1).name,'pistol')
    const soundMs=audio.at(-1).now-start
    assert.equal(soundMs,0)
    release(0)
    render(1000/60)
    assert.equal(flashes.length,1)
    const flashMs=flashes[0].now-start
    assert.ok(flashMs>0&&flashMs<=16.67)
    assert.equal(effects.length,0)
    world.input(player.id,fire)
    world.step(1/30)
    const shots=world.snapshot().events.filter(e=>e.id===player.id&&e.type==='shot')
    assert.equal(shots.length,1)
    assert.equal(shots[0].trigger,fire.seq)
    render(latency-flashMs)
    const ack={ack:packets.at(-1).seq,inventory:player.inventory}
    change(ack,shots)
    change(ack,shots)
    render(1000/60)
    assert.equal(effects.length,1)
    assert.ok(effects[0].previewed)
    assert.equal(audio.filter(s=>s.name==='pistol').length,1)
    assert.equal(flashes.length,1)
    t.diagnostic('simulated ms · server shot '+latency+' / sound request '+soundMs+' / first 60 Hz frame with flash '+flashMs.toFixed(2))
  }
})

test('short held click previews one fist, separate clicks respect the full cooldown',async()=>{
  const {acquire,press,render,audio,release}=await session()
  const punches=()=>audio.filter(a=>a.name==='punch').length
  acquire(true)
  press(0)
  for(const gap of [36,54,70])render(gap)
  release(0)
  assert.equal(punches(),1)
  press(0)
  release(0)
  assert.equal(punches(),1)
  render(201)
  press(0)
  release(0)
  assert.equal(punches(),2)
  render(361)
  press(0)
  release(0)
  assert.equal(punches(),3)
})
test('late melee confirmation cannot overwrite the next combo or replay its sound',async()=>{
  const {world,player,acquire,press,packets,render,audio,change,release}=await session()
  acquire(true)
  press(0)
  const attack=packets.at(-1)
  const steps=n=>{
    for(let i=0;i<n;i++){
      world.input(player.id,attack)
      world.step(1/30)
    }
    return world.snapshot().events.filter(e=>e.type==='swing'&&e.id===player.id)
  }
  const first=steps(1),second=steps(11)
  assert.equal(first[0].trigger,attack.seq)
  assert.equal(second[0].trigger,attack.seq)
  render(359)
  assert.equal(audio.filter(a=>a.name==='punch').length,1)
  render(1)
  release(0)
  assert.equal(audio.filter(a=>a.name==='punch').length,2)
  render(90)
  change({combo:0},first)
  render(182)
  change({combo:1},second)
  assert.equal(audio.filter(a=>a.name==='punch').length,2)
})

test('wheel release while changing weapons waits for equip, and a stalled connection stops previews',async()=>{
  const {down,up,change,move,packets,acquire,press,tick,audio,flashes}=await session()
  change({weapon:2})
  acquire(true)
  down('Tab');move(90,0);up('Tab')
  const afterEquip=packets.at(-1).seq
  press(0);tick()
  assert.equal(flashes.length,0)
  change({weapon:3,ack:afterEquip})
  for(let i=0;i<20;i++)tick()
  assert.ok(audio.some(s=>s.name==='smg')&&!audio.some(s=>s.name==='pistol'))
  const count=audio.length
  for(let i=0;i<35;i++)tick()
  assert.equal(audio.length,count)
})

test('a click followed by Tab within one server tick cannot become a delayed swing, shot or throw',async()=>{
  for(const weapon of [0,2,7]){
    const {world,player,change,acquire,press,down,up,packets}=await session()
    world.act(player.id,'equip',weapon)
    change({weapon})
    const stock=structuredClone(player.inventory)
    acquire(true);press(0);down('Tab');up('Tab')
    const inputs=packets.filter(p=>p.type==='input')
    assert.ok(inputs.some(p=>p.fire))
    assert.equal(inputs.at(-2).wheel,true)
    assert.ok(!('wheel' in inputs.at(-1)))
    for(const p of inputs)world.input(player.id,p)
    for(let i=0;i<8;i++)world.step(1/30)
    const attacks=world.snapshot().events.filter(e=>e.id===player.id&&['shot','swing'].includes(e.type))
    assert.deepEqual(attacks,[])
    assert.deepEqual(player.inventory,stock)
  }
})

for(const reason of ['Escape','blur','hidden','death','vehicle','unlock'])test('wheel cancels cleanly on '+reason,async()=>{
  const {down,up,tick,window,document,panel,wheel,actions,move,emit,change,acquire}=await session()
  acquire(true)
  down('KeyW');down('ShiftLeft');down('Tab');move(100,0)
  assert.ok(!wheel.hidden)
  if(reason==='Escape'){down('Escape');up('Escape');assert.ok(panel.open)}
  if(reason==='blur')window.dispatchEvent(new Event('blur'))
  if(reason==='hidden'){document.hidden=true;emit('visibilitychange')}
  if(reason==='death')change({hp:0})
  if(reason==='vehicle')change({vehicle:'v1',seat:0})
  if(reason==='unlock'){document.pointerLockElement=null;emit('pointerlockchange')}
  assert.ok(wheel.hidden)
  up('Tab')
  const stop=tick()
  assert.ok(!('wheel' in stop))
  assert.deepEqual([stop.x,stop.z,stop.sprint,stop.fire],[0,0,false,false])
  assert.deepEqual(actions(),[])
  if(panel.open){panel.open=false;panel.dispatchEvent(new Event('close'))}
  if(document.hidden){document.hidden=false;emit('visibilitychange')}
  if(reason==='death')change({hp:100})
  if(reason==='vehicle')change({vehicle:null,seat:null})
  up('KeyW');up('ShiftLeft')
  down('KeyW');assert.equal(tick().z,1)
  down('Tab');move(90,0);up('Tab')
  assert.deepEqual(actions(),[{type:'act',action:'equip',value:3}])
})

test('boarding and exit resume only held movement, with releases, remaps and blur respected',async()=>{
  for(const keys of [{},{KeyW:'KeyI',KeyI:'KeyW'}]){
    const s=await session(keys),w=keys.KeyW??'KeyW'
    s.acquire(true)
    const v={kind:'sedan',id:'v91',hp:100,seats:[s.player.id],x:16,y:0,z:-11,yaw:0}
    const transfer={id:v.id,seat:0,start:0,duration:1}
    s.down('KeyD')
    s.change({transfer})
    s.down(w)
    s.down('KeyF')
    assert.ok(!s.actions().some(m=>m.action==='enter'))
    assert.equal(s.tick().z,0)
    s.up('KeyD')
    s.receive({type:'frame',tick:4,vehicles:[v],events:[],players:[{id:s.player.id,vehicle:v.id,kind:v.kind,seat:0,transfer:null}]})
    assert.equal(s.packets.at(-1).z,1)
    assert.equal(s.packets.at(-1).x,0)
    s.change({transfer:{...transfer,out:true}})
    s.up(w);s.down('KeyA')
    s.change({transfer:null,vehicle:null,kind:null})
    assert.ok(Math.abs(s.packets.at(-1).x)>.9)
    s.change({transfer})
    s.down(w)
    s.window.dispatchEvent(new Event('blur'))
    s.change({transfer:null})
    assert.equal(s.tick().z,0)
    assert.equal(s.tick().x,0)
  }
})

test('closing a panel clears both buttons, and only the control-acquisition click is swallowed',async()=>{
  const {panel,press,release,tick,acquire,change}=await session()
  change({weapon:2})
  acquire(true)
  press(2);press(0)
  assert.ok(tick().fire)
  panel.open=true
  panel.close()
  press(0)
  const first=tick()
  assert.ok(!first.fire&&!first.aim)
  release(0);release(2)
  press(0)
  assert.ok(tick().fire)
})

test('U opens practice on foot and in healthy vehicles, but still rescues swimmers and sinking drivers',async()=>{
  const {down,up,panel,change,actions,receive}=await session()
  const tap=()=>{down('KeyU');up('KeyU')}
  tap()
  assert.equal(panel.open,true)
  panel.spawn('infantry');panel.spawn('vehicle');panel.spawn('ground');panel.clear()
  assert.deepEqual(actions().map(a=>a.action),['spawnBot','spawnBot','spawnBot','clearBots'])
  panel.open=false
  change({swimming:true})
  tap()
  assert.equal(actions().at(-1).action,'rescue')
  change({swimming:false,vehicle:'v',kind:'sedan'})
  tap()
  assert.equal(panel.open,true)
  panel.open=false
  receive({type:'frame',tick:4,vehicles:[{id:'v',kind:'sedan',sinking:1}],events:[]})
  tap()
  assert.equal(actions().filter(a=>a.action==='rescue').length,2)
})

test('U in an outdoor bath requests the local pool bank instead of opening practice',async()=>{
  const {down,up,panel,change,actions}=await session()
  change({x:-866.92,y:36,z:-1694.31,bathing:true,crouch:true})
  down('KeyU');up('KeyU')
  assert.ok(!panel.open)
  assert.equal(actions().at(-1).action,'rescue')
})

test('both wheel directions follow the same three-slot and five-slot weapon order',async()=>{
  const v=await mounted('voidwalker')
  for(const [j,dy] of [120,-120,120,-120,120,-120].entries()){
    v.scroll(dy)
    assert.deepEqual([v.tick().coax,!!v.view.gateMode],[j%3===0,j%3===1])
  }
  const k=await mounted('kraken')
  for(const dy of [120,-120,120,-120,120]){k.scroll(dy);k.tick()}
  assert.deepEqual(k.actions().filter(p=>p.action==='equipment').map(p=>p.value),Array(5).fill('next'))
})

test('the gravity disk fires on primary click only after acquiring control, never Q',async()=>{
  const s=await mounted('invert')
  const fields=()=>s.actions().filter(p=>p.action==='equipment'&&p.value==='mode').length
  s.down('KeyQ');s.tick();s.up('KeyQ')
  assert.equal(fields(),0)
  s.press(0);s.tick();s.release(0)
  assert.equal(fields(),1)
})
