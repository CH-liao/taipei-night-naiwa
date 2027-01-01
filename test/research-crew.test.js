import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {atVoidBerth,labHint} from '../public/eclipse.js'
import {guideText} from '../public/research-guide.js'

test('B4 second crew member can authenticate in person after pilot boards without restarting release',()=>{
  const w=new World(),a=w.add('a','駕駛'),b=w.add('b','副駕'),c=w.add('c','訪客')
  const step=n=>{for(let i=0;i<n;i++)w.step(1/30)}
  const at=(p,x,z)=>Object.assign(p,{x,z,y:-65,airborne:false,vy:0})
  const enter=p=>{at(p,1628,-1438.6);step(4);w.act(p.id,'enter');step(110)}
  a.pass=true
  at(a,1614,-1444);step(24);w.act(a.id,'use')
  const v=w.craft.find(v=>v.id==='cclassified'),end=v.startEnd
  assert.ok(end>w.time)
  step(245);enter(a)
  assert.deepEqual(v.seats,['a',null])
  assert.ok(atVoidBerth(v))
  enter(b)
  assert.ok(!b.vehicle)
  at(b,1614,-1444);step(25);w.act(b.id,'use')
  assert.ok(!b.voidAccess)
  b.pass=true
  const guide=p=>guideText(p,w.time,new Map([[v.id,v]]),0)
  assert.match(guide(b),/驗證本次登艦權限/)
  assert.match(labHint(b,w.time,v),/驗證本次登艦權限/)
  step(25);w.act(b.id,'use')
  assert.equal(b.voidAccess,v.generation)
  assert.equal(v.startEnd,end)
  enter(b)
  assert.deepEqual(v.seats,['a','b'])
  assert.match(labHint(b,w.time,v),/副駕/)
  assert.doesNotMatch(guide(b),/空間發射門/)
  c.pass=true
  at(c,1614,-1444);step(25);w.act(c.id,'use')
  assert.ok(!c.voidAccess)
  assert.match(guide(c),/滿座/)
  w.act(b.id,'use');step(2);assert.ok(v.y< -50)
  w.act(a.id,'use');step(2)
  assert.ok(v.launchAt>w.time&&a.y<0&&b.y<0)
  step(35)
  assert.ok(v.y>0&&a.y>0&&b.y>0)
  assert.ok(!atVoidBerth({...v,seats:['a',null]}))
  assert.ok(!atVoidBerth({...v,y:-65,z:-1436,seats:['a',null]}))
})
