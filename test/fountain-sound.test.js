import test from 'node:test'
import assert from 'node:assert/strict'
import {startAudio,environment,volume} from '../public/sfx.js'
import {fountainBeat,fountainPhase} from '../public/park-industry.js'

test('fountain chimes share the jet clock, attenuate and respect outdoor volume without catch-up bursts',()=>{
  const notes=[]
  const param=()=>({value:0,setValueAtTime(v){this.value=v},setTargetAtTime(){},cancelScheduledValues(){},exponentialRampToValueAtTime(v){assert.ok(v>0)}})
  const node=()=>({connect(out){this.out=out;return out},gain:param(),pan:param(),frequency:param(),start(){},stop(){}})
  const ctx={currentTime:0,sampleRate:8000,destination:{},createGain:node,createStereoPanner:node,createDelay:node,
    createBuffer:()=>({getChannelData:()=>new Float32Array(8000)}),createBufferSource:node,createBiquadFilter:node,
    createOscillator(){const n=node();notes.push(n);return n}}
  startAudio({volume:70},ctx)
  function step(i,x=50){
    notes.length=0
    ctx.currentTime=i*fountainBeat
    environment({x,y:0,z:-822},ctx.currentTime)
    return notes.length
  }
  assert.equal(step(0),3)
  const gain=notes[0].out.gain.value
  assert.equal(step(0),0)
  assert.equal(step(4,71),3)
  assert.ok(notes[0].out.gain.value<gain)
  assert.equal(step(8,96),0)
  assert.equal(step(80),3)
  assert.equal(step(87.5),0)
  assert.equal(Math.cos(fountainPhase(80*fountainBeat)),1)
  volume({outdoor:0,volume:70})
  assert.equal(step(88),0)
})
