import test from 'node:test'
import assert from 'node:assert/strict'
import {guardFrames} from '../public/frame-guard.js'
import {frameLog} from '../public/frame-log.js'

test('diagnostics bound both windows and omit unrelated game data',t=>{
  let now=0
  t.mock.method(performance,'now',()=>now)
  const log=frameLog(5)
  log.incidentAt('context-lost')
  for(let i=0;i<200;i++){
    now+=100
    log.mark('resize',i)
    log.sample(now,now,now,now,now,{name:'hidden profile',textures:11},false)
  }
  const report=log.report()
  assert.equal(report.events.length,128)
  assert.equal(report.frames.length,5)
  assert.equal(report.frames.at(-1)[0],20000)
  assert.equal(report.incident.frames.at(-1)[0],1800)
  assert.ok(!JSON.stringify(report).includes('hidden profile'))
})

test('restore before or after pending frame never forks the loop',()=>{
  const canvas=new EventTarget(),q=[]
  let frames=0,pauses=0,restores=0,message
  guardFrames(canvas,()=>frames++,{request:f=>q.push(f),status:s=>message=s,pause:()=>pauses++,resume:()=>restores++})
  for(const early of [true,false]){
    assert.equal(canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true})),false)
    if(!early)q.shift()(50)
    assert.ok(message)
    canvas.dispatchEvent(new Event('webglcontextrestored'))
    assert.equal(q.length,1)
    q.shift()(60)
    assert.equal(message,'')
  }
  assert.deepEqual([frames,pauses,restores,q.length],[2,2,2,1])
})
test('isolated errors recover and repeated failures stop retrying',t=>{
  const q=[],errors=t.mock.method(console,'error',()=>{})
  let fail=true,status
  guardFrames(new EventTarget(),()=>{if(fail)throw Error('test')},{
    request:f=>q.push(f),status:s=>status=s,pause(){},resume(){}
  })
  q.shift()(0)
  fail=false
  q.shift()(120)
  assert.equal(status,'')
  fail=true
  for(let i=1;i<=4;i++)q.shift()(i*1000)
  assert.equal(errors.mock.callCount(),5)
  assert.equal(q.length,0)
  assert.match(status,/Esc/)
})
