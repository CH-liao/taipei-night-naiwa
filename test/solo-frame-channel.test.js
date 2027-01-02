import assert from 'node:assert/strict'
import test from 'node:test'
import {gzipSync} from 'node:zlib'
import {supportsFrames,frameChannel} from '../public/frame-channel.js'
import {packInput,unpackInput} from '../public/input-wire.js'
import {flightKeys} from '../public/flight-input.js'

test('ordered snapshot decompression keeps the exact text and drains before socket close',async()=>{
  assert.ok(supportsFrames())
  const received=[]
  const socket={onclose:()=>received.push('close')}
  frameChannel(socket,text=>received.push(text),()=>assert.fail('invalid frame'))
  const frames=['welcome','{"type":"frame","full":true,"name":"夜線","x":0.123}','delta','pong','left']
  for(const [i,frame] of frames.entries()){
    socket.onmessage({data:[1,2].includes(i)?new Blob([gzipSync(frame)]):frame})
  }
  await socket.onclose()
  assert.deepEqual(received,[...frames,'close'])
})

test('a damaged compressed baseline must never feed later deltas into the game',async()=>{
  const events=[]
  const socket={onclose:()=>events.push('end'),close:()=>events.push('close')}
  frameChannel(socket,text=>events.push(text),()=>events.push('fallback'))
  socket.onmessage({data:new Blob(['truncated'])})
  socket.onmessage({data:'delta'})
  await socket.onclose()
  assert.deepEqual(events,['fallback','close','end'])
})

test('a burst starts four independent decodes, preserving order across pong and close',async()=>{
  const socket={onclose:()=>received.push('end')},received=[],started=[]
  const gates=Array.from({length:8},()=>Promise.withResolvers())
  frameChannel(socket,text=>received.push(text),()=>assert.fail('decode'),i=>{
    started.push(i)
    return gates[i].promise
  })
  assert.equal(socket.binaryType,'arraybuffer')
  for(let i=0;i<8;i++){
    socket.onmessage({data:i})
    if(i===2)socket.onmessage({data:'pong'})
  }
  const done=socket.onclose()
  await new Promise(setImmediate)
  assert.deepEqual(started,[0,1,2,3])
  for(let i=7;i>0;i--)gates[i].resolve(String(i))
  await new Promise(setImmediate)
  assert.deepEqual(received,[])
  gates[0].resolve('0')
  await done
  assert.deepEqual(received,['0','1','2','pong','3','4','5','6','7','end'])
})

test('arraybuffer gzip snapshots decode exactly across a burst',async()=>{
  const received=[],socket={onclose(){}}
  frameChannel(socket,text=>received.push(text),()=>assert.fail('decode'))
  const packets=Array.from({length:15},(_,i)=>JSON.stringify({type:'frame',note:'臺北',tick:i}))
  for(const s of packets)socket.onmessage({data:Uint8Array.from(gzipSync(s)).buffer})
  await socket.onclose()
  assert.deepEqual(received,packets)
})

test('input packing is independent and preserves full precision, flags and edges',()=>{
  const p={type:'input',seq:37,yaw:Math.PI,pitch:-.1353415623,x:Math.sin(.358),z:-1}
  for(const kind of [undefined,'gt1','jet','heli','kraken','voidwalker']){
    for(const down of [[],['KeyW','KeyX'],['KeyS','KeyW','ShiftLeft','fire','Space','ControlLeft']]){
      const sample={...p,...flightKeys(kind,k=>down.includes(k)),safe:false,aim:true,heavy:false,
        ...(kind?{coax:false,footBrake:true}:{walkAt:3745.123})}
      const wire=JSON.stringify(packInput(sample))
      assert.ok(wire.length<JSON.stringify(sample).length)
      assert.deepEqual(unpackInput(JSON.parse(wire).v),sample)
    }
  }
  for(const extra of [{zero:[.02,-.04]},{glideZ:1},{deckYaw:.6},{aimOffset:[1,2]},{future:false}]){
    const sample={...p,...extra}
    assert.equal(packInput(sample),sample)
  }
  for(const v of [null,{},[],[0,0,0,0,0,0,0],[1,0,0,0,0,1,2],[2,0,0,0,0,65536,0],
    [2,0,0,0,0,0,0,NaN],[2,0,0,0,0,0,0,'1'],[2,0,0,0,0,-1,0],[2,0,0,0,0,0,0,1,2]]){
    assert.equal(unpackInput(v),null)
  }
})
