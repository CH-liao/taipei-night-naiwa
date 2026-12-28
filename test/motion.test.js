import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../sim.js'
import { prediction } from '../public/motion.js'
import { delta, unpack } from '../public/sync.js'

const compact=(_,v)=>typeof v==='number'&&!Number.isInteger(v)?Math.round(v*1000)/1000:v

// Replay ordered, uneven input deliveries independently of snapshot deliveries.
// 60 Hz rendering, 30 Hz server, 15 Hz deltas with production rounding.
function replay(rtt,jitter,controls,x=192,z=-220){
  const w=new World(),player=w.add('p','甲'),pos={},model=prediction(pos),state={}
  w.shops=[];w.npcs=[];w.vehicles=[];w.craft=[]
  Object.assign(player,{x,z,yaw:0})
  const packets=[],inputs=[],records=[]
  let previous
  for(let frame=0;frame<=300;frame++){
    const now=frame*(1000/60),input=controls(frame)
    if(frame%2)inputs.push({
      at:Math.max(now+rtt/2+jitter*.68*Math.sin(now/711),(inputs.at(-1)?.at??0)+.001),
      cmd:model.send({...input},now)
    })
    while(inputs[0]?.at<=now){
      const {cmd}=inputs.shift()
      w.input(player.id,cmd)
      player.ack=cmd.seq
    }
    if(frame&&frame%2===0)w.step(1/30)
    if(frame%4===0){
      const data=structuredClone(w.snapshot())
      const wire=JSON.stringify({...delta(data,previous),full:!previous},compact)
      previous=unpack({...data,full:true},{})
      const lag=rtt/2+jitter*(.65*Math.sin(now/427)+.35*Math.sin(now/61))
      packets.push({at:frame?Math.max(now+lag,(packets.at(-1)?.at??0)+.001):0,wire})
    }
    while(packets[0]?.at<=now){
      const packet=JSON.parse(packets.shift().wire)
      unpack(packet,state)
      model.receive(state.players.get(player.id),state,now,packet.full)
    }
    model.frame(1/60,input,state.players.get(player.id),state,now)
    records.push({...pos,yaw:player.yaw,server:player.z})
  }
  return records
}

for(const [rtt,jitter] of [[0,0],[100,20],[305,80],[390,100]]){
  test('steady motion and unchanged yaw over '+rtt+' ms RTT, '+jitter+' ms jitter',()=>{
    for(const speed of [0,4.5,9]){
      const rows=replay(rtt,jitter,()=>({x:0,z:speed?1:0,yaw:0,sprint:speed>5}))
      assert.ok(rows.every(p=>p.yaw===0&&p.x===192&&p.y===0))
      const steps=rows.slice(61).map((p,i)=>(p.z-rows[i+60].z)*60)
      assert.ok(steps.every(v=>Math.abs(v-speed)<=speed*.08))
      assert.ok(Math.abs(steps.reduce((a,v)=>a+v,0)/steps.length-speed)<.1)
    }
  })
}

test('the first frame changes direction immediately and reconciles to a full stop under jitter',()=>{
  const rows=replay(305,80,f=>({x:0,z:f<120?1:f<180?-1:0,sprint:true}))
  assert.ok(rows[119].z>rows[118].z)
  assert.ok(rows[120].z<rows[119].z)
  assert.ok(Math.abs(rows.at(-1).z-rows.at(-1).server)<.002)
})

test('uneven input replay cannot cross a shop counter at sprint speed',()=>{
  const rows=replay(305,80,()=>({x:0,z:-1,sprint:true}),16,-8.1)
  assert.ok(rows.every(p=>p.z>=-13.036))
  assert.ok(rows.at(-1).z< -12.75)
  assert.ok(Math.abs(rows.at(-1).z-rows.at(-1).server)<.002)
})

// Every acknowledged position already represents the server's completed
// tick. Deliver it at different points within a rendered frame. Even with
// a perfectly aligned clock, a second advance would create a speed pulse
// and a lead of one frame's travel (25 cm at 30 Hz).
test('an acknowledged replay advances only once across packet and frame boundaries',()=>{
  for(const hz of [30,60,120])for(const lag of [1,3,9])for(const phase of [0,.25,.5,1]){
    const dt=1/hz,start=-220
    const p={id:'p',x:192,y:0,z:start,hp:100,speed:9,weapon:0,stamina:100,action:'walk'}
    const state={players:[p],npcs:[],vehicles:[]},pos={},m=prediction(pos)
    const held={x:0,z:1,sprint:true}
    m.receive(p,state,0,true)
    const sends=[]
    for(let i=-lag;i<0;i++)sends.push(m.send({...held},i*1000/30))
    for(let i=1;i<=hz;i++){
      const now=i*dt*1000
      if((i-1)%(hz/30)===0)sends.push(m.send({...held},(i-1)*dt*1000))
      if(i%(hz/15)===0){
        p.ack=sends[sends.length-1-lag].seq
        p.z=start+9*(p.ack-lag-.5)/30
        m.receive(p,state,now-(1-phase)*dt*1000)
      }
      m.frame(dt,held,p,state,now)
      assert.ok(Math.abs(pos.z-start-9*i*dt)<1e-8,[hz,lag,phase,i].join('/'))
    }
    // Release after a packet but before the render, with no second advance.
    p.ack=sends.at(-1).seq
    p.z=start+9*(p.ack-lag-.5)/30
    m.receive(p,state,1000+dt*500)
    const stop=m.send({x:0,z:0},1000+dt*750)
    m.frame(dt,stop,p,state,1000+dt*1000)
    assert.ok(Math.abs(pos.z-start-9-9*dt*(1-dt/(2*.068)))<1e-8)
  }
})

test('a frame after an idle acknowledgment accepts a fresh diagonal with the 78ms acceleration ramp',()=>{
  const pos={},m=prediction(pos)
  const p={id:'p',x:192,y:0,z:-220,hp:100,weapon:0,stamina:100,speed:0,action:'idle'}
  const state={players:[p],npcs:[],vehicles:[]}
  m.receive(p,state,0,true)
  p.ack=m.send({x:0,z:0},0).seq
  m.receive(p,state,29)
  const first=m.send({x:1,z:-1,sprint:true},31)
  m.frame(1/30,first,p,state,1000/30)
  assert.ok(Math.abs(Math.hypot(pos.x-p.x,pos.z-p.z)-.30/(30*2*.078))<1e-8)
})
