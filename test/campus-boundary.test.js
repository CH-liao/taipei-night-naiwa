import test from 'node:test'
import assert from 'node:assert/strict'
import {district,ground} from '../public/map.js'
import {regionAt} from '../public/world-regions.js'
import {movePlayer} from '../public/locomotion.js'
import {campusSurface,campusPOIs,techHalls} from '../public/campus.js'

const ntu='國立臺灣大學',tech='國立臺灣科技大學'
const names=z=>z<=608?ntu:tech

test('Gongguan bridge and gate frontage never use the villa label',()=>{
  for(const x of [-96,25,72,288]){
    for(const z of [384,608,608.001,613,623.999,624,840]){
      assert.equal(district(x,z),names(z))
      assert.equal(regionAt(x,z).tag,z<=608?'ntu':'ntust')
    }
  }
  for(const [x,z] of [[288.01,613],[340,736],[72,840.01]])assert.equal(district(x,z),'松庭別墅')
  assert.equal(regionAt(-96.01,613).tag,'park')
  for(const p of campusPOIs)assert.equal(district(p.x,p.z),p.id?tech:ntu,p.name)
  for(const hall of techHalls)assert.equal(district(hall.x,hall.z),tech,hall.id)
})

test('walk over the bridge and underneath it in both directions with continuous district names',()=>{
  for(const dir of [-1,1]){
    const start=624-52*dir
    let y=0
    for(let i=0;i<=208;i++){
      const z=start+dir*i*.5
      y=campusSurface(72,z,y)
      assert.equal(district(72,z),names(z))
      if(z===624)assert.equal(y,6)
    }
    const a={x:72,z:start,y:0,vy:0,hp:100,stamina:100}
    const labels=[]
    for(let i=0;i<695;i++){
      movePlayer(a,{z:dir},1/30,[],[])
      const label=district(a.x,a.z)
      if(labels.at(-1)!==label)labels.push(label)
      if(Math.abs(a.z-624)<12)assert.equal(a.y,6)
    }
    assert.ok((a.z-start)*dir>=104&&a.y===0)
    assert.deepEqual(labels,dir===1?[ntu,tech]:[tech,ntu])
    const b={x:72-dir*24,z:624,y:0,vy:0,hp:100,stamina:100}
    for(let i=0;i<322;i++){
      movePlayer(b,{x:dir},1/30,[],[])
      assert.equal(district(b.x,b.z),tech)
      assert.equal(ground(b.x,b.z,0),0)
      assert.equal(b.y,0)
    }
    assert.ok((b.x-72)*dir>=24)
  }
})
