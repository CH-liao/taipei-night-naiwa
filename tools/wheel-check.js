// Bundled only for tools/pace.js --preview. Exercise the DOM handlers and real WS equip acknowledgements.
import {checkStarter} from '../tools/starter.js'

async function waitForPreview(expected,label){
  const until=performance.now()+3000
  while(!expected()){
    if(performance.now()>until)throw Error(label)
    await new Promise(resolve=>setTimeout(resolve,35))
  }
}

if(location.search==='?wheel'){
  nick.value='輪盤驗收';nick.oninput()
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  const key=type=>document.dispatchEvent(new KeyboardEvent(type,{code:'Tab',cancelable:true}))
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const select=(i,scroll=false)=>{
    check(!key('keydown')&&wheel.active,'Tab')
    const angle=i*Math.PI/4
    document.dispatchEvent(new MouseEvent('mousemove',{clientX:innerWidth/2+104*Math.sin(angle),clientY:innerHeight/2-104*Math.cos(angle)}))
    check($('loadout').querySelectorAll('.slot')[i].classList.contains('hot'),'sector '+i)
    if(scroll)document.dispatchEvent(new WheelEvent('wheel',{deltaY:100,cancelable:true}))
    canvas.dispatchEvent(new MouseEvent('mousedown',{button:0}))
    check(!held('fire'),'trigger')
    check(!key('keyup')&&!wheel.active,'release')
  }
  async function run(){
    while(!me)await wait(50)
    checkStarter(me)
    const start=view.yaw,ammo=JSON.stringify(me.inventory)
    for(let i=0;i<8;i++){
      select(i)
      for(let j=0;j<20&&me.weapon!==i;j++)await wait(50)
      check(me.weapon===i,'equip '+i)
    }
    check(start===view.yaw&&ammo===JSON.stringify(me.inventory),'camera or ammo')
    select(7,true)
    await waitForPreview(()=>me.weapon===8,'grenade selection')
    check(ammo===JSON.stringify(me.inventory),'throwable lost while switching')
    act('drop')
    await waitForPreview(()=>!me.inventory[8]&&me.weapon===0,'drop')
    select(7,true)
    await wait(250)
    check(me.weapon===0,'unowned switch')
    key('keydown')
    window.dispatchEvent(new Event('blur'))
    check(!wheel.active,'blur')
    key('keydown')
    for(const type of ['keydown','keyup'])document.dispatchEvent(new KeyboardEvent(type,{code:'Escape',cancelable:true}))
    key('keyup')
    check(!wheel.active&&panel.open&&$('saveExit')&&me.weapon===0,'Tab + Escape')
    $('resume').click()
    await wait(600)
    check(!panel.open&&!wheel.active&&me.weapon===0,'exit reopened')
    return '通過八方向切換、滾輪、阻擋誤射、視角、未持有、失焦與 Tab 中按 Esc'
  }
  run().catch(e=>'驗收失敗 '+e.message).then(result=>{$('banner').textContent=result})
}

if(location.search==='?focus'){
  nick.value='控制驗收';nick.oninput()
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  const mouse=(type,buttons,button=0)=>canvas.dispatchEvent(new MouseEvent(type,{bubbles:true,button,buttons}))
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const key=(type,code)=>document.dispatchEvent(new KeyboardEvent(type,{code,cancelable:true}))
  async function run(){
    while(!me)await wait(40)
    checkStarter(me)
    const witness=new WebSocket('ws://'+location.host+'/play'),other={}
    const shots=[],hits=[],kills=[]
    witness.onopen=()=>witness.send(JSON.stringify({type:'join',mode:'join',code:room.code,name:'目擊者'}))
    witness.onmessage=({data})=>{
      const msg=JSON.parse(data)
      if(msg.type!=='frame')return
      unpack(msg,other)
      for(const e of msg.events){
        if(e.type==='shot'&&e.id===me.id)shots.push(e)
        if(e.type==='hit'&&e.by===me.id)hits.push(e)
        if(e.type==='kill'&&e.by===me.id)kills.push(e)
      }
    }
    try{
      canvas.requestPointerLock=()=>Promise.reject(new Error('測試拒絕'))
      const clerk=state.shops.get('ximen').clerk
      act('equip',2)
      await waitForPreview(()=>me.weapon===2&&other.players?.get(me.id)?.weapon===2,'雙端裝備手槍')
      const clear=()=>check(me.inventory[2]?.ammo===12&&me.inventory[2].reserve===720&&me.wanted===0&&
        !shots.length&&!hits.length&&!kills.length&&!held('fire')&&other.npcs.get(clerk).hp===100&&state.npcs.get(clerk).hp===100,'誤擊')
      async function gesture(){
        mouse('mousedown',1);await wait(300);clear();mouse('mouseup',0)
      }
      await gesture()
      check(me.protect>0,'出生保護')
      window.dispatchEvent(new Event('blur'));await gesture()
      key('keydown','Escape');key('keyup','Escape');$('resume').click()
      await wait(550);check(!panel.open,'暫停');await gesture()
      store(state.shops.get('ximen'),act,me);panel.close();await wait(120)
      key('keydown','Tab');mouse('mousedown',1);key('keyup','Tab');mouse('mouseup',0);clear()
      await gesture()
      // Keep the upper chest centred. Both buttons still drive the actual
      // gameplay handlers and ship ordinary WS inputs to the room.
      view.pitch=-.065
      mouse('mousedown',2,2)
      await waitForPreview(()=>me.aim&&other.players.get(me.id)?.aim,'雙端精準瞄準')
      clear()
      mouse('mousedown',3);mouse('mouseup',2)
      await waitForPreview(()=>kills.length&&state.npcs.get(clerk).hp===0,'雙端擊倒')
      mouse('mouseup',0,2)
      await wait(430)
      for(const p of [me,other.players.get(me.id)]){
        check(p.inventory[2].ammo===11&&p.inventory[2].reserve===720&&p.wanted>0,'扣彈及通緝')
      }
      check(shots.length===1&&shots[0].weapon===2&&shots[0].targetId===clerk,'開火 '+shots.length)
      check(hits.length===1&&hits[0].id===clerk&&hits[0].part==='chest'&&hits[0].hp===0,'上胸命中 '+hits.length)
      check(kills.length===1&&kills[0].id===clerk&&other.npcs.get(clerk).hp===0&&state.npcs.get(clerk).hp===0,'擊倒')
      return '通過 拒鎖、失焦、Esc、商店、輪盤、長按無誤擊 · 雙端 1 槍 1 上胸命中 11 / 720 彈 0 HP'
    }finally{witness.close()}
  }
  run().catch(e=>'驗收失敗 '+e.message).then(result=>{$('banner').textContent=result})
}
