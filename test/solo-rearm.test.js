import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {weapons} from '../public/rules.js'
test('ten actual deaths restore every slot once without changing property or minting items',()=>{
  const w=new World(),p=w.add('test','單人')
  w.npcs=[];w.items=[];w.vehicles=[];w.craft=[]
  const full=structuredClone(p.inventory)
  assert.equal(full.length,24)
  assert.deepEqual([p.armor,p.helmet],[100,50])
  p.money=2871;p.garage=['sedan']
  for(let i=0;i<10;i++){
    if(i===5)w.markGuestKit(p)
    p.inventory[1]=null;p.inventory[2].reserve=5
    p.inventory[19].ammo=2;p.inventory[8]=null;p.weapon=19
    p.protect=p.armor=p.helmet=0
    w.hurt(p,400,null,0);w.hurt(p,400,null,0)
    assert.equal(p.hp,0)
    assert.equal(p.inventory[2].reserve,5)
    for(let j=0;j<125;j++)w.step(1/30)
    assert.deepEqual([p.hp,p.armor,p.helmet],[100,100,50])
    assert.deepEqual(p.inventory,full)
    assert.equal(p.money,2871)
    assert.deepEqual(p.garage,['sedan'])
    assert.ok(!w.items.some(q=>q._?.expires))
    p.inventory[2].reserve=1
    w.restore(w.disconnect(p.id))
    w.step(1/30)
    assert.equal(p.inventory[2].reserve,1)
    assert.equal(w.events.filter(e=>e.type==='notice'&&e.text.includes('已重生')).length,i+1)
  }
  assert.equal(weapons.length,24)
})
