import assert from 'node:assert/strict'
import test from 'node:test'
import {gzipSync} from 'node:zlib'
import {supportsFrames,frameChannel} from '../public/frame-channel.js'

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
