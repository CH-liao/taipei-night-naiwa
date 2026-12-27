import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {gunOf} from '../public/gunnery.js'
import {stationStep,mountedInput} from '../mounted-guns.js'
const dt=1/30
for(const [name,base] of Object.entries({tank:1.85,coax:.104,military:.104,apc:.23,jet:.23,gunship:.1,vtol:.1,hoverbike:.78,stealth:.78})){
  test('single station · inherited half cadence and full reload · '+name,()=>{
    const kind=name==='coax'?'tank':name,coax=name==='coax'
    const w=new World(()=>.5),p=w.add('p','測試')
    const v=w.act(p.id,'callCraft',kind)
    Object.assign(v,{x:620,y:0,z:-940,yaw:Math.PI/2,coax,extension:1})
    w.board(p,v,0,true)
    w.actors=[p]
    assert.equal(v.seats[0],p.id)
    const gun=gunOf(v),slot=coax?'belt':'rounds'
    assert.equal(gun.interval,base*.5)
    const fired=[]
    for(let tick=0;tick<600;tick++){
      w.time+=dt
      const state={fire:true,trigger:1}
      mountedInput(p,state,{yaw:v.yaw,coax})
      p._.input=state;p._.last=w.time
      w.events=[]
      stationStep(w,v,[v],dt)
      const shots=w.events.filter(e=>e.type==='mounted')
      assert.ok(shots.length<=1)
      if(!shots.length)continue
      fired.push(tick)
      assert.equal(v[slot],gun.clip-1-(fired.length-1)%gun.clip)
      if(fired.length===gun.clip+1)break
    }
    assert.equal(fired.length,gun.clip+1)
    for(let n=0;n<gun.clip;n++)assert.equal(fired[n],Math.max(0,Math.ceil(n*gun.interval/dt-1e-8)))
    assert.equal(fired.at(-1)-fired.at(-2),Math.ceil(gun.reload/dt-1e-8))
  })
}
