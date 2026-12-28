import test from 'node:test'
import assert from 'node:assert/strict'
import {trial} from '../tools/solo-release.mjs'
import {World} from '../sim.js'
import {prediction} from '../public/motion.js'

for(const kind of ['walk','sprint','left','right','diagonal','jump','tap','reverse','wall','slope']){
  test('clocked release · '+kind+' · reconcile the real endpoint including sub-tick taps',t=>{
    let pull=0,late=0,px=0,settled=0
    for(const hz of [24,60,120])for(const [rtt,jitter] of [[10,0],[105,0],[132,14],[210,34]])for(const phase of [3,16,29]){
      const r=trial({kind,hz,rtt,jitter,phase})
      assert.ok(r.error<.0011&&r.pull<.002&&r.overshoot<.002,JSON.stringify(r))
      if(kind==='tap')assert.ok(Math.abs(r.end-.02381)<.0001)
      if(kind==='sprint')assert.ok(Math.abs(r.end-9*(1.089-.039+.034))<.0001)
      if(kind==='wall')assert.ok(r.end<4.036&&r.end>3.8)
      pull=Math.max(pull,r.pull);late=Math.max(late,r.overshoot)
      px=Math.max(px,r.drift);settled=Math.max(settled,r.settled)
    }
    t.diagnostic(JSON.stringify({kind,pull,late,px,settled}))
  })
}

test('input timing cannot grant extra travel, resurrect movement or inject a client position',()=>{
  const w=new World(),p=w.add('p','計時')
  Object.assign(p,{x:192,y:0,z:-220})
  w.actors=[p];w.mobile=[]
  const input=(z,walkAt)=>w.input(p.id,{type:'input',z,sprint:true,walkAt})
  for(const at of [1,1e20,-2,NaN,120,120,45,151,345,90000]){
    const start=p.z
    for(let i=0;i<30;i++)input(1,at+i*3)
    w.playerStep(p,1/30)
    assert.ok(p.z-start<=.300001)
  }
  input(0,90324)
  for(let i=0;i<6;i++)w.playerStep(p,1/30)
  const end=p.z
  for(let i=0;i<20;i++)w.playerStep(p,1/30)
  assert.equal(p.z,end)
  input(1,90500)
  w.disconnect(p.id)
  assert.equal(p._.walkPhase,null)
})

test('authoritative outside forces still correct a stopped body',()=>{
  const s={players:[],npcs:[],vehicles:[],craft:[]}
  const p={id:'p',x:192,y:0,z:-220,hp:100,ack:0,speed:0,stamina:100,weapon:0}
  const pos={},m=prediction(pos)
  m.receive(p,s,0,true,0)
  p.x-=.56
  for(let i=1;i<=65;i++){
    const input=m.send({type:'input',x:0,z:0},i*1000/60)
    p.ack=input.seq
    if(i%2===0)m.receive(p,s,i*1000/60,false,i/2)
    m.frame(1/60,input,p,s,i*1000/60)
  }
  assert.ok(Math.abs(pos.x-p.x)<.001)
})
