import test from 'node:test'
import assert from 'node:assert/strict'
import {pingLevel,showPing} from '../public/ping.js'
import {controlStream,readControl} from '../public/input-wire.js'
import {compactDelta,expandDelta} from '../public/world-wire.js'
import {frameChannel} from '../public/frame-channel.js'
import {gzipSync} from 'node:zlib'
import {World} from '../sim.js'
import {prediction} from '../public/motion.js'
import {delta,wireNumber,unpack,indexFrame} from '../public/sync.js'
function walkTrial({rtt=150,stall=0,run=true,turn=false}={}){
  const w=new World(()=>0),p=w.add('p','A')
  w.shops=[];w.npcs=[];w.vehicles=[];w.craft=[]
  Object.assign(p,{x:192,z:-220,y:0,yaw:0,ack:0})
  w.actors=[p];w.mobile=[]
  const pos={},m=prediction(pos),state={},up=[],down=[],step=1000/30
  let tick=0,prev,me,back=0,pull=0,stuck=0,peak=0,dropped=0,stop=0
  const block=(t,offset)=>stall&&t>=offset&&t<offset+stall?offset+stall-t:0
  const packet=()=>{
    const snap=w.snapshot(),index=indexFrame(snap)
    const msg={...(prev?delta(snap,prev,1,true,index,true):snap),steps:1,full:!prev,tick}
    prev=index
    return JSON.parse(JSON.stringify(msg,wireNumber))
  }
  unpack(packet(),state);me=state.players.get('p');m.receive(me,state,0,true,0)
  for(let frame=1;frame<=414;frame++){
    const now=frame*step/2,moving=frame>=24&&frame<264
    const angle=turn&&frame>=132?.45:0
    const c={type:'input',x:moving?Math.sin(angle):0,z:moving?Math.cos(angle):0,yaw:angle,pitch:0,sprint:run}
    if(!(frame%2)){
      const lag=rtt/2+Math.sin(frame*1.27)*22+block(now,1000)+block(now,3940)
      up.push({at:Math.max(up.at(-1)?.at??0,now+lag),c:m.send({...c},now)})
      while(up[0]?.at<=now){
        const {c}=up.shift()
        w.input(p.id,c);p.ack=c.seq
      }
      const phase=p._.walkPhase,prior=phase?.at
      w.time=++tick/30;w.playerStep(p,1/30)
      if(phase&&phase.at-prior>step+.01)dropped+=phase.at-prior-step
      const wait=rtt/2+Math.cos(frame*.92)*21+block(now,2040)+block(now,4100)
      down.push({at:Math.max(down.at(-1)?.at??0,now+wait),msg:packet()})
    }
    const x=pos.x,z=pos.z
    while(down[0]?.at<=now){
      const {msg,at}=down.shift()
      unpack(msg,state);me=state.players.get('p')
      m.receive(me,state,at,false,msg.tick)
    }
    m.frame(1/60,c,me,state,now)
    const d=pos.z-z
    if(frame>38&&frame<264&&d<.001)stuck++
    if(frame>38&&d<-.001){pull+=-d;back++}
    if(frame===269)stop=pos.z
    peak=Math.max(peak,Math.hypot(pos.x-x,pos.z-z))
  }
  return {rtt,stall,run,turn,back,pull,peak,stuck,dropped,stopPull:stop-pos.z,error:Math.hypot(p.x-pos.x,p.z-pos.z)}
}

test('ordinary street input history survives 100–200 ms RTT, turning and stalled delivery',()=>{
  for(const rtt of [100,150,200])for(const run of [false,true])for(const turn of [false,true]){
    for(const stall of [0,180,270,410,580]){
      const r=walkTrial({rtt,stall,run,turn})
      assert.ok(r.error<.002&&r.peak<.23,JSON.stringify(r))
      if(stall<=270)assert.ok(!r.back&&!r.stuck&&r.stopPull<.002,JSON.stringify(r))
    }
  }
})

test('ping boundaries and reconnect clear the previous warning',()=>{
  const el={setAttribute(k,v){this[k]=v}}
  for(const [v,c] of [[undefined,'waiting'],[0,'green'],[49,'green'],[50,'yellow'],[79,'yellow'],
    [80,'orange'],[100,'orange'],[101,'red'],[200,'red'],[201,'red'],[25,'green']]){
    showPing(el,v)
    assert.equal(pingLevel(v),c)
    assert.equal(el['data-level'],c)
    assert.equal(el.textContent.includes('⚠'),v>200)
  }
  showPing(el,undefined,'重連中')
  assert.equal(el.textContent,'重連中')
  assert.equal(el['data-level'],'waiting')
})

test('input deltas carry clock and sequence, preserve firing edges, reset per socket',()=>{
  const send=controlStream(),socket={}
  let i=0
  for(const extra of [{},{},{fire:true,zero:[.000123,-.111111]},{fire:true},{fire:true},
    {aimOffset:[1,2,3]},{},{},{brake:true},{brake:true},{footBrake:true}]){
    const input={type:'input',seq:++i,x:0,z:1,yaw:.123456789,pitch:0,walkAt:i*33,fire:false,...extra}
    const msg=JSON.parse(JSON.stringify(send(input)))
    if(i===2)assert.equal(msg.type,'r')
    assert.deepEqual(readControl(socket,msg),input)
  }
  assert.equal(readControl(socket,{type:'r',seq:17,walkAt:440}),null)
  assert.equal(readControl({},{type:'r',seq:1,walkAt:0}),null)
})

test('compact snapshots preserve mixed patches, events, extremes, ordering and buffer lifetime',async()=>{
  const scratch=new Uint8Array(512),encoder=new TextEncoder(),out=[]
  const frame={type:'frame',steps:1,syncHz:30,tick:32,now:3999,
    events:[{type:'shot',seq:1},{type:'damage',amount:18},{type:'crash',id:'車'}],
    players:[['p',8192,462,{kit:[1,5,3]}]],npcs:[[4,1,20],{id:'n2',removed:true},[6,10,50,-89],[8,3,6,1,{action:'走'}]],
    vehicles:[[1,3,-2147483648,2147483647],['vr260',1,5],['nr24-7',3,-9,-22],
      ['nWalk99-0',2,5],['vr003',1,7],[14,15,-55,3,125,77]],craft:[]}
  const bytes=compactDelta(frame,scratch,encoder).slice()
  assert.deepEqual(expandDelta(bytes),frame)
  assert.equal(compactDelta({...frame,events:[{text:'臺'.repeat(500)}]},scratch,encoder),undefined)
  assert.deepEqual(expandDelta(bytes),frame)
  const socket={onclose(){}}
  frameChannel(socket,x=>out.push(x),()=>assert.fail('bad frame'))
  socket.onmessage({data:Uint8Array.from(gzipSync('full')).buffer})
  socket.onmessage({data:bytes.buffer})
  socket.onmessage({data:'receipt'})
  await socket.onclose()
  assert.deepEqual(out,['full',frame,'receipt'])
})
