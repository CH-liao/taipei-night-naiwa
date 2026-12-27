import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {gunPreview,cadence} from '../public/gun-preview.js'
import {shotCue} from '../public/feedback.js'
import {stepSeconds,ticksPerPacket} from '../public/sync.js'

// Simulate the real 30 Hz authority, 15 Hz snapshots and a delayed delivery
// queue. A delayed snapshot must not observe mutations to newer inventory.
for(const [weapon,ticks] of [[2,3.6],[3,1.35],[4,12],[5,3.5],[6,19.5]]){
  test('held weapon '+weapon+' · one local report per server round, even for delayed batches',()=>{
    const w=new World(),p=w.add('p1','連射'),gun=gunPreview()
    w.vehicles=[];w.craft=[];w.npcs=[]
    Object.assign(p,{x:0,z:127,yaw:0})
    w.act(p.id,'equip',weapon)
    const initial=p.inventory[weapon].ammo
    let me=structuredClone(w.snapshot().players[0])
    const delay=8,frames=[],local=[],first=[],ids=new Set()
    const rounds=weapon===3?initial:4
    const at=i=>Math.ceil(i*ticks-1e-8)||0
    const end=at(rounds-1)+1
    function receive(){
      const {events,actor,time}=frames.shift()
      me=actor
      for(const e of events){
        if(e.type!=='shot'||e.id!==p.id)continue
        assert.equal(gun.accept(e),true)
        assert.equal(gun.accept({...e}),false)
        assert.ok(Number.isSafeInteger(e.seq)&&!ids.has(e.seq))
        ids.add(e.seq)
        if(!e.first){assert.equal(shotCue(e),null);continue}
        assert.equal(e.trigger,1)
        first.push(e)
        assert.ok(gun.confirm(e,time))
      }
      gun.reconcile(me)
    }
    for(let i=0;i<end+delay+4;i++){
      const now=i*stepSeconds*1000
      const command={seq:i+1,fire:i<end,yaw:0,pitch:.15}
      gun.command(command)
      const ammo=me.inventory[weapon].ammo
      const cue=gun.preview(me,now)
      if(cue)local.push(i)
      assert.equal(me.inventory[weapon].ammo,ammo)
      assert.equal(gun.preview(me,now+.01),undefined)
      w.input(p.id,command)
      p.ack=command.seq
      w.step(stepSeconds)
      if((i+1)%ticksPerPacket===0){
        const snap=w.snapshot()
        frames.push({actor:structuredClone(snap.players[0]),events:snap.events,time:now})
      }
      if(i%4===3)while(frames[0]?.time<=(i-delay)*stepSeconds*1000+.01)receive()
    }
    while(frames.length)receive()
    assert.deepEqual(local,Array.from({length:rounds},(_,i)=>at(i)))
    assert.equal(first.length,rounds)
    assert.equal(ids.size,rounds*(weapon===4?7:1))
    assert.equal(p.inventory[weapon].ammo,initial-rounds)
  })
}

const actor=(extra={})=>({hp:100,weapon:3,inventory:{3:{ammo:2},5:{ammo:6}},...extra})
test('a preview cannot spend ammo or bypass reload, incapacitation, an action change or an empty magazine',()=>{
  const g=gunPreview(),p=actor()
  g.command({fire:true,seq:1})
  for(const change of [{hp:0},{weapon:0},{weapon:7},{reload:1},{swimming:true},{parachute:true},{bail:1},
    {action:'dodge'},{action:'hurt'},{vehicle:'v1'},{inventory:{3:{ammo:0}}}])
    assert.equal(g.preview(actor(change),0),undefined)
  const first=g.preview(p,1)
  assert.ok(first)
  assert.equal(g.preview(p,45),undefined)
  assert.ok(g.preview(p,46))
  assert.equal(g.preview(p,210),undefined)
  assert.equal(p.inventory[3].ammo,2)
  g.command({fire:false,seq:2})
  g.reconcile({...p,ack:2})
  assert.ok(first.cancelled)
  g.wait()
  g.command({fire:true,seq:3})
  assert.equal(g.preview(p,310),undefined)
  g.reconcile({...p,ack:3,weapon:5})
  assert.equal(g.preview({...p,weapon:5},320).weapon,5)
  g.clear()
  assert.equal(g.preview(p,1000),undefined)
})

test('acknowledged rejection stops repeated cues and a later trigger does not consume the wrong preview',()=>{
  const g=gunPreview(),p=actor()
  g.command({fire:true,seq:1})
  const first=g.preview(p,0)
  g.reconcile({...p,ack:1})
  assert.equal(g.preview(p,200),undefined)
  g.command({fire:false,seq:2})
  g.command({fire:true,seq:3})
  const next=g.preview(p,300)
  assert.ok(g.confirm({weapon:3,trigger:3},310))
  g.reconcile({...p,ack:3})
  assert.ok(first.cancelled&&!next.cancelled)
  assert.equal(g.confirm({weapon:3,trigger:1},350),false)
  assert.equal(g.preview(p,350+cadence(3)-1),undefined)
})

test('a brief press released before the server step keeps its trigger on the actual shot',()=>{
  const w=new World(),p=w.add('p1','甲')
  w.act(p.id,'equip',3)
  w.input(p.id,{seq:10,fire:true})
  w.input(p.id,{seq:11,fire:false})
  w.step(stepSeconds)
  const shot=w.events.find(e=>e.type==='shot'&&e.id===p.id)
  assert.equal(shot.trigger,10)
  for(let seq=12;seq<=14;seq++){
    w.input(p.id,{seq,fire:true})
    w.step(stepSeconds)
  }
  assert.deepEqual(w.events.filter(e=>e.type==='shot'&&e.id===p.id).map(e=>e.trigger),[10,12,12])
})

test('non-integer display rates produce no extra rounds and a long frame causes no burst of missed reports',()=>{
  for(const hz of [30,60,75,120,144,165]){
    const g=gunPreview(),p=actor({inventory:{3:{ammo:30}}})
    g.command({seq:1,fire:true})
    const times=[]
    for(let i=0;i<3*hz;i++){
      const now=1000+i*1000/hz
      if(!g.preview(p,now))continue
      times.push(now)
      assert.ok(g.confirm({trigger:1,weapon:3},now))
    }
    assert.equal(times.length,Math.floor((3000-1000/hz)/45+1e-8)+1)
    times.forEach((t,i)=>assert.ok(Math.abs(t-1000-i*45)<=1000/hz+.001))
    assert.ok(g.preview(p,4420))
    assert.ok(!g.preview(p,4430))
  }
})

test('cancelled scope cue rolls back its long cooldown and a new room can reuse sequence numbers',()=>{
  const p=actor({weapon:6,inventory:{6:{ammo:5}}}),g=gunPreview()
  const shot={type:'shot',weapon:6,seq:1,trigger:3}
  g.command({seq:1,fire:true})
  const cancelled=g.preview(p,0)
  g.command({seq:2,wheel:true,fire:false})
  g.reconcile({...p,ack:2})
  assert.equal(cancelled.cancelled,true)
  g.command({seq:3,fire:true})
  assert.ok(g.preview(p,125))
  assert.ok(g.accept(shot)&&g.confirm(shot,220))
  assert.ok(!g.accept(shot))
  g.clear()
  assert.ok(g.accept(shot))
  assert.ok(!g.preview(p,230))
  g.command({seq:4,fire:true})
  assert.ok(g.preview(p,240))
})
