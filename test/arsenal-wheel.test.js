import test from 'node:test'
import assert from 'node:assert/strict'
import {groups,groupNames,defaultSlots,weapons} from '../public/arsenal.js'
import {cycleWeapon,slotWeapon,sector,wheelSteps,weaponWheel} from '../public/wheel.js'
import {keyHint} from '../public/controls.js'
import {World} from '../sim.js'

const fixture=()=>{
  const w=new World(),p=w.add('tester','武器輪盤')
  const node=()=>({setAttribute(k,v){this[k]=v},classList:{toggle(){}}})
  const make=()=>{
    const span=node(),path=node()
    return {...node(),lastChild:node(),querySelector:k=>k==='span'?span:path}
  }
  const slots=groups.map(make),paths=groups.map(node),chips=groups[0].map(node),hub={}
  const root={hidden:true,ownerDocument:new EventTarget(),firstChild:{getBoundingClientRect:()=>({width:400})},
    querySelector:k=>hub[k]??=node(),querySelectorAll:k=>({'.slot':slots,'.ring path':paths,'.wheel-guide span':chips})[k]}
  const wheel=weaponWheel(root,text=>keyHint({Digit7:'KeyJ',Tab:'KeyI',KeyP:'KeyM'},text))
  function scroll(deltaY=100){
    const e=Object.assign(new Event('wheel',{cancelable:true}),{deltaY})
    root.ownerDocument.dispatchEvent(e)
    return e.defaultPrevented
  }
  const move=i=>wheel.move({movementX:90*Math.sin(i*Math.PI/4),movementY:-90*Math.cos(i*Math.PI/4)},p,true)
  return {wheel,w,p,slots,paths,chips,hub,scroll,move,root}
}

test('24 weapons in eight clockwise categories preview unique icons and stats without changing a single server preference',()=>{
  const {wheel,w,p,slots,paths,hub,scroll,move,root}=fixture()
  assert.deepEqual(groups,[[0,1,9,10],[2,11,12],[3,13],[4,14],[5,15,16],[6,17,18],[19,20,21],[8,7,22,23]])
  const icons=new Set(),before=structuredClone(p.inventory)
  assert.match(root.innerHTML,/aria-live="polite"/)
  for(const [i,ids] of groups.entries()){
    wheel.open(p)
    move(i)
    assert.match(paths[i].class,/hot/)
    for(const [offset,k] of ids.entries()){
      const item=weapons[k]
      assert.equal(hub['.hub small'].textContent,groupNames[i]+' · '+(offset+1)+' / '+ids.length)
      assert.equal(hub['.hub b'].textContent,item.name)
      assert.match(hub['.hub em'].textContent,/m/)
      assert.equal(slots[i].querySelector('path').d,hub['.hub path'].d)
      icons.add(hub['.hub path'].d)
      if(k===19){
        assert.equal(slots[i].querySelector('span').textContent,'J 重型武器')
        assert.equal(hub['.hub strong'].textContent,'300 / 6000')
        assert.equal(hub['.hub span'].textContent,'放開 I 確認')
      }
      assert.equal(p.weapon,0)
      assert.deepEqual(p.slots,defaultSlots)
      assert.deepEqual(p.inventory,before)
      assert.ok(scroll())
    }
    assert.equal(hub['.hub b'].textContent,weapons[ids[0]].name)
    assert.ok(scroll(-100))
    assert.equal(hub['.hub b'].textContent,weapons[ids.at(-1)].name)
    assert.equal(wheel.close(),null)
  }
  assert.equal(icons.size,24)
  assert.deepEqual(p.slots,defaultSlots)
  for(let n=0;n<120;n++){
    const i=n%8,from=slotWeapon(p,i)
    wheel.open(p);move(i);scroll()
    const k=wheel.close(p)
    assert.equal(k,cycleWeapon(p,i,from,1))
    assert.equal(wheel.close(p),null)
    w.act(p.id,'equip',k)
    assert.equal(p.weapon,k)
    assert.equal(slotWeapon(p,i),k)
    assert.equal(p.slots[i],k)
  }
})

test('skip absent variants including last-grenade consumption, label drops, and never equip from an empty sector or centre',()=>{
  const {p,wheel,hub,move,scroll,slots,chips}=fixture()
  p.inventory[20]=null
  p.slots[6]=20
  assert.equal(slotWeapon(p,6),19)
  wheel.open(p,[{weapon:20}]);move(6)
  assert.equal(chips[1].textContent,'火箭筒 · M 定位拾回')
  scroll()
  assert.equal(hub['.hub b'].textContent,'榴彈發射器')
  p.inventory[21]=null
  assert.equal(wheel.close(p),null)
  p.inventory[19]=null
  wheel.open(p,[{weapon:20}]);move(6)
  assert.match(slots[6].className,/locked/)
  assert.equal(hub['.hub strong'].textContent,'未持有')
  assert.equal(hub['.hub span'].textContent,'M 定位拾回')
  scroll()
  assert.equal(wheel.close(p),null)
  assert.equal(slotWeapon(p,6,[{weapon:20}]),20)
  p.inventory[8]={ammo:0,reserve:0}
  assert.equal(slotWeapon(p,7),7)
  wheel.open(p);move(4);scroll();move(0)
  assert.equal(wheel.close(p),null)
  wheel.open(p);move(4)
  assert.equal(wheel.close({...p,hp:0}),null)
  wheel.open(p);move(4)
  assert.equal(wheel.close({...p,vehicle:'v1'}),null)
  assert.equal(slotWeapon(p,-1),null)
})

test('trackpad events accumulate deliberately, mouse detents stay discrete, and seams have hysteresis',()=>{
  const step=wheelSteps()
  assert.deepEqual([0,7,14,21,35,49,90,110,120].map(timeStamp=>step({deltaY:12,timeStamp})),[0,0,1,0,0,0,0,0,0])
  assert.equal(step({deltaY:14,timeStamp:125}),1)
  assert.equal(step({deltaY:-1,timeStamp:130,deltaMode:1}),-1)
  assert.equal(step({deltaY:100,timeStamp:131}),1)
  assert.equal(step({deltaY:100,timeStamp:132}),1)
  for(const i of [0,1,2,3,4,5,6,7]){
    const near=(d,prior)=>sector(80*Math.sin((i+d)*Math.PI/4),-80*Math.cos((i+d)*Math.PI/4),140,prior)
    assert.equal(near(.52,i),i)
    assert.equal(near(.63,i),(i+1)%8)
    assert.equal(near(.48,(i+1)%8),(i+1)%8)
    assert.equal(near(.36,(i+1)%8),i)
  }
  assert.equal(sector(22,0,100),-1)
  assert.equal(sector(22,0,100,2),2)
  assert.equal(sector(18,0,100,2),-1)
})
