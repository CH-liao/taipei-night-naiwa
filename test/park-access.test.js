import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {decor} from '../public/world-regions.js'
import {movePlayer} from '../public/locomotion.js'
import {moveBody} from '../public/rules.js'
import {drawParkIndustry} from '../public/park-industry-art.js'
import {parkIndustryLabels,parkPrints} from '../public/park-industry.js'

const all=decor.filter(a=>a.kind==='parkIndustry')
const select=part=>all.filter(a=>a.part===part)
const attractions=[select('carousel')[0],select('fountain')[0]]
function render(site){
  const group=new T.Group(),faces=[],quads=[],signs=[]
  let tick
  const shared={cube:new T.BoxGeometry(),wall:new T.MeshLambertMaterial(),glow:new T.MeshBasicMaterial()}
  const noop=()=>{}
  drawParkIndustry(site,{shared,group,animate:fn=>{tick=fn},quad:(...q)=>quads.push(q),
    tri:(a,b,c)=>faces.push(a,b,c),round:noop,box:noop,arc:noop,trackBox:noop,
    panel:(...args)=>{assert.ok(parkIndustryLabels.includes(args[5]));signs.push(args)},
    light:noop,detail:noop,beam:noop,incline:noop,brace:noop,moving:noop})
  return {tick,mesh:group.children[0],faces,quads,signs}
}

test('consecutive jumps cannot use the deck lip to enter the carousel or the fountain',()=>{
  // The first approach starts at (83, -863) and sprints along +Z.
  for(const {x,z,b,rails} of attractions)for(const sprint of [true,false]){
    assert.equal(rails.length,12)
    const inset=b.w/2*Math.cos(Math.PI/12)
    for(let i=0;i<72;i++){
      const angle=i*Math.PI/36,u=Math.sin(angle),v=Math.cos(angle)
      const r=inset/Math.cos((i%6-3)*Math.PI/36)
      assert.equal(moveBody({x:x-u*r,z:z-v*r,y:b.h+1.19},0,0,.34,1.83),false)
      const a={x:x-u*10,z:z-v*10,y:0,weapon:0}
      for(let f=0;f<110;f++){
        movePlayer(a,{x:u,z:v,sprint,jump:true},1/30,[],[],{jump:f===6||f===75})
        assert.ok(Math.hypot(a.x-x,a.z-z)>inset+.33,b.style+' approach '+i+' frame '+f)
      }
      assert.equal(a.y,0)
    }
  }
})

test('every moving corner stays inside the closed rail during a full rotation',()=>{
  const m=new T.Matrix4(),v=new T.Vector3()
  for(const site of attractions){
    const {x,z,b}=site,{tick,mesh,faces}=render(site)
    const inset=(b.w/2-.19)*Math.cos(Math.PI/12)
    if(site.part==='fountain'){
      assert.equal(faces.length,84*3)
      for(const [u,y,w] of faces){
        assert.equal(y,.717)
        assert.ok(Math.hypot(u-x,w-z)<=7.04001)
      }
    }
    for(let frame=0;frame<=88;frame++){
      tick(frame*.25)
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m)
        for(let corner=0;corner<8;corner++){
          v.set((corner&1)-.5,((corner>>1)&1)-.5,((corner>>2)&1)-.5).applyMatrix4(m)
          assert.ok(Math.hypot(v.x-x,v.z-z)+.34<inset)
          assert.ok(v.y>=b.h-.001)
          if(site.part==='carousel')assert.ok(v.y<=4.891)
        }
      }
    }
  }
})

test('ticket shadows and queue markings do not overlap the star pavement at equal depth',()=>{
  const quads=['ticket','paving','queue'].flatMap(part=>select(part).flatMap(a=>render(a).quads))
  for(const x of [-21.25,-2.75])for(const z of [-692.61,-694.57]){
    const layers=quads.filter(([u,v,w,d,y])=>y===-.016&&Math.abs(x-u)<w/2&&Math.abs(z-v)<d/2)
    assert.equal(layers.length,1)
  }
  for(const [i,[x,z,w,d,y]] of quads.entries()){
    for(const [u,v,a,b,h] of quads.slice(i+1))if(y===h){
      assert.ok(Math.abs(x-u)>=(w+a)/2-1e-6||Math.abs(z-v)>=(d+b)/2-1e-6)
    }
  }
})

test('yard vehicles and service desks have solid contacts and unique cargo markings',()=>{
  const ids=select('container').map(a=>a.serial)
  assert.equal(new Set(ids).size,88)
  assert.ok(ids.every(n=>n>=1&&n<100))
  for(const site of select('container')){
    const [, ,z,,,label,yaw]=render(site).signs[0]
    assert.equal(label,parkPrints.cargo)
    const gantry=select('gantry').find(({x,z})=>site.x===x&&Math.abs(site.z-z)<3)
    assert.ok((z-gantry.z)*Math.cos(yaw)>3.98)
  }
  for(const [part,label] of [['server','power'],['oilTank','fuel'],['gasTank','gas'],['gantry','loading']]){
    assert.ok(render(select(part)[0]).signs.some(s=>s[5]===parkPrints[label]))
  }
  for(const [part,count] of Object.entries({forklift:8,queue:2,guideMap:2,heightSign:3,shelter:3})){
    assert.equal(select(part).length,count)
    for(const a of select(part)){
      render(a)
      for(const p of [a.b,...a.rig??[],...a.feet??[],...a.rails??[]]){
        assert.equal(moveBody({x:p.x,y:p.base,z:p.z},0,0,.34,1.83),false)
      }
    }
  }
})
