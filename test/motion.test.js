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
    for(const speed of [0,4.5,7.5]){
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
