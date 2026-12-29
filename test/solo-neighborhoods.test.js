import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {district,ground} from '../public/map.js'
import {districts} from '../public/world-regions.js'
import {maxHealth,bodyRadius} from '../public/rules.js'

const sites=[[-512,-447],[340,736],[720,288],[-245,216],[-832,-720],[672,-192],[443,-718],
  [-640,48],[659,578],[43,-485],[-217,746],[-448,2],[96,496],[96,732],[146,-498],[400,245.4],[42,-779]]
test('solo survey · all regional sites wake local frog actors on the correct level',t=>{
  const w=new World(()=>0),p=w.add('s','踏查')
  const names=[]
  for(const [x,z] of sites){
    Object.assign(p,{x,y:ground(x,z,100),z,swimming:false})
    for(let tick=0;tick<25;tick++)w.step(1/30)
    const local=w.npcs.filter(n=>!n._.asleep&&Math.hypot(n.x-x,n.z-z)<90)
    const name=district(x,z)
    assert.ok(local.length>0,name)
    assert.ok(local.every(n=>n.role&&maxHealth(n)>0&&bodyRadius(n)>0))
    assert.ok(p.hp&&!p.swimming&&Math.abs(p.y-ground(x,z,100))<.35)
    names.push(name)
    t.diagnostic(JSON.stringify({name,x,z,residents:local.length,roles:[...new Set(local.map(n=>n.role))]}))
  }
  assert.deepEqual(names.sort(),districts.map(r=>r.name).sort())
})
