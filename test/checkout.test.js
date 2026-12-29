import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {ammoOffer,weapons} from '../public/rules.js'
import {accounts} from '../profiles.js'

for(let weapon=2;weapon<=6;weapon++){
  test('ammo charge matches the actual refill for '+weapons[weapon].name,()=>{
    const w=new World(),p=w.add('a','同名')
    Object.assign(p,{x:31,z:-12.5})
    w.give(p,weapon)
    const slot=p.inventory[weapon],clip=weapons[weapon].clip,limit=60*clip
    for(const gap of [limit,54*clip,6*clip,2*clip,clip,1,0]){
      slot.reserve=limit-gap
      const {count,price,cap}=ammoOffer(p)
      assert.equal(cap,limit)
      assert.equal(count,Math.min(2*clip,gap))
      assert.equal(price,Math.ceil(70*Math.min(1,gap/(2*clip))))
      p.money=price-1
      w.act(p.id,'buy','ammo')
      assert.equal(slot.reserve,limit-gap)
      p.money=price
      w.act(p.id,'buy','ammo')
      assert.equal(slot.reserve,limit-gap+count)
      assert.equal(p.money,0)
    }
  })
}
test('a queued purchase and explicit drop before death survive immediate exit and stale receipts',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const lease=await db.open('buyer'),w=new World(),p=w.add('a','同名')
  Object.assign(p,{x:31,z:-12.5,protect:0,money:1200})
  p.inventory[2]=null
  w.act(p.id,'buy',2)
  const previous=lease.save(p)
  w.act(p.id,'drop')
  w.hurt(p,200,null,0)
  assert.equal(p.inventory[2],null)
  const last=lease.save(w.disconnect(p.id),true)
  const [old,saved]=await Promise.all([previous,last])
  assert.notEqual(old,saved)
  const other=new World(),q=other.add('b','同名')
  const next=await db.open('buyer',old)
  next.restore(q)
  assert.equal(q.money,940)
  assert.equal(q.inventory[2],null)
  await next.release()
})
