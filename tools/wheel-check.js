// Bundled only for tools/pace.js --preview. Exercise the DOM handlers and real WS equip acknowledgements.
if(location.search==='?wheel'){
  nick.value='輪盤驗收';nick.oninput()
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  const key=type=>document.dispatchEvent(new KeyboardEvent(type,{code:'Tab',cancelable:true}))
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  const select=i=>{
    check(!key('keydown')&&wheel.active,'Tab')
    const angle=i*Math.PI/4
    document.dispatchEvent(new MouseEvent('mousemove',{clientX:innerWidth/2+104*Math.sin(angle),clientY:innerHeight/2-104*Math.cos(angle)}))
    check($('loadout').querySelectorAll('.slot')[i].classList.contains('hot'),'sector '+i)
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
    act('drop')
    await wait(350)
    check(!me.inventory[7],'drop')
    select(7)
    await wait(250)
    check(me.weapon===0,'unowned switch')
    key('keydown')
    window.dispatchEvent(new Event('blur'))
    check(!wheel.active,'blur')
    return '通過八方向切換、阻擋誤射、視角、未持有與失焦取消'
  }
  run().catch(e=>'驗收失敗 '+e.message).then(result=>{$('banner').textContent=result})
}
