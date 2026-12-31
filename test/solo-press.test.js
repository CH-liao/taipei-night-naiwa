import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {isPressVan} from '../public/beiping.js'

test('Beiping · two frog-driven vans cruise opposing lanes, deferring occupied spawns',()=>{
  const w=new World(),p=w.add('p','solo')
  const step=n=>{for(let i=0;i<n;i++)w.step(1/30)}
  const vans=s=>s.vehicles.filter(v=>isPressVan(v.id)).sort((a,b)=>a.id.localeCompare(b.id))
  Object.assign(p,{x:170.4,y:0,z:-485.65})
  step(5)
  assert.deepEqual(vans(w).map(v=>v.id),['vPress2'])
  Object.assign(p,{x:146,z:-489})
  step(25)
  const start=vans(w.snapshot())
  assert.deepEqual(start.map(v=>v.id),['vPress1','vPress2'])
  step(150)
  const s=w.snapshot(),moving=vans(s)
  assert.equal(moving.length,2)
  assert.ok(moving[0].x<start[0].x-20&&moving[1].x>start[1].x+20)
  assert.ok(moving[1].z-moving[0].z>8)
  for(const v of moving){
    const driver=s.npcs.find(n=>n.id===v.seats[0])
    assert.equal(driver.job,'pressDriver')
    assert.equal(driver.vehicle,v.id)
    assert.ok(!driver.form||driver.form==='pink'||driver.form==='frog')
  }
})
