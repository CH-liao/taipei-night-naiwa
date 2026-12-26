// Bundled only for tools/pace.js --preview. Exercise the DOM handlers and real WS equip acknowledgements.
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
    const start=view.yaw,ammo=me.inventory.map(v=>v.ammo).join()
    for(let i=0;i<8;i++){
      select(i)
      for(let j=0;j<20&&me.weapon!==i;j++)await wait(50)
      check(me.weapon===i,'equip '+i)
    }
    check(start===view.yaw&&ammo===me.inventory.map(v=>v.ammo).join(),'camera or ammo')
    select(7,true)
    await wait(260)
    check(me.weapon===8,'grenade selection')
    act('drop')
    await wait(350)
    check(!me.inventory[8],'drop')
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
  const mouse=(type,buttons)=>canvas.dispatchEvent(new MouseEvent(type,{bubbles:true,button:0,buttons}))
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const key=(type,code)=>document.dispatchEvent(new KeyboardEvent(type,{code,cancelable:true}))
  async function run(){
    while(!me)await wait(40)
    const witness=new WebSocket('ws://'+location.host+'/play'),other={}
    let shots=0,hits=0
    witness.onopen=()=>witness.send(JSON.stringify({type:'join',mode:'join',code:room.code,name:'目擊者'}))
    witness.onmessage=({data})=>{
      const msg=JSON.parse(data)
      if(msg.type!=='frame')return
      unpack(msg,other)
      shots+=msg.events.filter(e=>e.type==='shot'&&e.id===me.id).length
      hits+=msg.events.filter(e=>e.type==='hit'&&e.by===me.id).length
    }
    try{
      canvas.requestPointerLock=()=>Promise.reject(new Error('測試拒絕'))
      act('use')
      await wait(260)
      const clerk=state.shops.get('ximen').clerk
      const clear=()=>check(me.inventory[2]?.ammo===12&&me.wanted===0&&shots===0&&hits===0&&!held('fire')&&other.npcs.get(clerk).hp===100,'誤擊')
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
      mouse('mousedown',1);mouse('mouseup',0);await wait(430)
      check(me.inventory[2].ammo===11&&other.players.get(me.id).inventory[2].ammo===11,'扣彈')
      check(shots===1&&hits===1&&other.npcs.get(clerk).hp===65&&state.npcs.get(clerk).hp===65,'命中 '+shots+' / '+hits)
      return '通過 拒鎖、失焦、Esc、商店、輪盤、長按無誤擊 · 雙端 1 槍 1 命中 11 彈 65 HP'
    }finally{witness.close()}
  }
  run().catch(e=>'驗收失敗 '+e.message).then(result=>{$('banner').textContent=result})
}
