import test from 'node:test'
import assert from 'node:assert/strict'
import { accounts } from '../profiles.js'
import { randomBytes } from 'node:crypto'
import { World } from '../sim.js'
import { throwCount } from '../public/rules.js'

test('a signed browser receipt restores across process and cache loss, never superseding newer balances',async t=>{
  const secret=randomBytes(32).toString('hex')
  const reopen=async()=>{
    const db=await accounts({file:':memory:',secret})
    t.after(db.close)
    return db
  }
  const db=await reopen(),id='profile-A'
  const w=new World(),p=w.add('p','甲')
  const owner=await db.open(id)
  Object.assign(p,{money:100000,armor:50,garage:['apex']})
  w.give(p,2,{ammo:6,reserve:17})
  p.inventory[8]=null
  w.give(p,8,{ammo:1,reserve:24})
  const full=await owner.save(p,true)
  const reset=await reopen()
  const next=await reset.open(id,full),q=w.add('q','乙')
  next.restore(q)
  assert.deepEqual([q.money,throwCount(q),q.armor,q.garage,q.inventory[2]],[100000,25,50,['apex'],{ammo:6,reserve:17}])
  w.input(q.id,{fire:true,yaw:0,pitch:0})
  w.step(1/30)
  assert.equal(throwCount(q),24)
  await next.save(q,true)
  const stale=await reset.open(id,full)
  stale.restore(q)
  assert.equal(throwCount(q),24)
  const other=await reset.open('profile-B',full),b=w.add('r','乙')
  other.restore(b)
  assert.deepEqual([b.money,throwCount(b,8)],[1_000_000,30])
  const forged=await (await reopen()).open(id,full.slice(0,4)+'x'+full.slice(5))
  forged.restore(b)
  assert.deepEqual([b.money,throwCount(b,8)],[1_000_000,30])
  assert.equal(await reset.open(id),null)
  assert.equal(await next.save(q,true),await next.save(q,true))
})
