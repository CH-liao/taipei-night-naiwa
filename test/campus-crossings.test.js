import test from 'node:test'
import assert from 'node:assert/strict'
import {drawCampus} from '../public/campus-art.js'
import {sectorLayout} from '../public/world-sectors.js'
import {bridgeY,decor} from '../public/world-regions.js'
import {roadPaint} from '../public/road-markings.js'
import {moveBody} from '../public/rules.js'

const {abs,hypot,ceil}=Math
const roads=sectorLayout().flatMap(s=>s.roads)
const marks=(x,z)=>roads.filter(r=>r.across?r.z===z&&abs(r.x-x)<11:r.x===x&&abs(r.z-z)<11)
const rect=(x,z,w,d,y,color)=>({l:x-w/2,r:x+w/2,t:z-d/2,b:z+d/2,y,color})
const inside=(q,x,z)=>x>=q.l-1e-7&&x<=q.r+1e-7&&z>=q.t-1e-7&&z<=q.b+1e-7
const overlap=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b

// Capture the actual campus quads and exercise the marking clipper on the
// streamed road pieces, including pieces cut across a sector boundary.
function draw(o){
  const faces=[]
  drawCampus(o,{quad:(...args)=>faces.push(rect(...args)),box(){},detail(){},light(){},panel(){}})
  return faces
}
function paint(x,z){
  const faces=[]
  for(const r of marks(x,z)){
    const base=r.type==='bridge'?bridgeY(r.x):0
    const {stripe}=roadPaint(r,(offset,width,y,color,len=r.length,advance=0)=>{
      faces.push(r.across?rect(r.x+advance,r.z+offset,len,width,y+base,color):
        rect(r.x+offset,r.z+advance,width,len,y+base,color))
    },base)
    stripe(0,.16,.041,0xdda349,r.length*.57)
    for(const s of [-1,1])stripe(s*(r.w/2-.52),.11,.035,0xbabbb6)
  }
  return faces
}
const gates=decor.filter(o=>o.part==='rearGate')
const landings=decor.filter(o=>o.part==='bridgeLanding')
test('east gate and bridge routes cross both lanes without cutting through lane or edge paint',()=>{
  const east=draw(gates.find(o=>o.x===166))
  const lane=rect(166,840,9,13)
  for(const c of [0xffda84,0x454746,0x646461,0x585858]){
    const parts=east.filter(p=>p.color===c)
    assert.ok(parts.some(p=>p.b<=lane.t)&&parts.some(p=>p.t>=lane.b))
    assert.ok(parts.every(p=>!overlap(p,lane)))
  }
  for(const [x,z,w,across,parts] of [[166,840,13,true,east],
    [72,564,10,true,draw(landings.find(o=>o.z===564))],
    [56,673,9,false,draw(landings.find(o=>o.z===673))]]){
    const bars=parts.filter(p=>p.color===0xdcd9c8)
    const stops=parts.filter(p=>p.color===0xf7f3df)
    assert.equal(stops.length,2)
    assert.ok(bars.length>=w)
    const spans=bars.map(p=>across?[p.t-z,p.b-z]:[p.l-x,p.r-x]).sort((a,b)=>a[0]-b[0])
    assert.ok(abs(spans[0][0]+w/2)<.25&&abs(spans.at(-1)[1]-w/2)<.25)
    for(let i=1;i<spans.length;i++){
      const gap=spans[i][0]-spans[i-1][1]
      assert.ok(gap>.2&&gap<.5)
    }
    const stripes=paint(x,z)
    for(const c of [0xdda349,0xbabbb6]){
      assert.ok(stripes.some(p=>p.color===c&&(across?p.r<x:p.b<z)))
      assert.ok(stripes.some(p=>p.color===c&&(across?p.l>x:p.t>z)))
    }
    for(const q of [...bars,...stops])assert.ok(!stripes.some(p=>overlap(p,q)),JSON.stringify(q))
  }
})
test('the elevated western carriageway remains painted over the lower service passage',()=>{
  const west=draw(gates.find(o=>o.x===-38))
  assert.equal(west.filter(p=>p.color===0xffda84&&p.t<830&&p.b>850).length,2)
  assert.equal(west.filter(p=>p.color===0xd6cdb8&&p.y<.04).length,7)
  assert.ok(paint(-38,840).some(p=>p.color===0xbabbb6&&p.l< -38&&p.r> -38&&p.y>2))
})

test('both landings join existing walks with unobstructed turns beside the lamp, rails, hall and rack',()=>{
  const paving=landings.flatMap(draw)
  for(const o of decor)if((o.part==='promenade'&&[43,85].includes(o.x))||
    (o.part==='campusGreen'&&o.x===44&&o.z>530&&o.z<560))paving.push(...draw(o))
  const surfaces=paving.filter(q=>[0xb8aa93,0xbab09e,0xb17b66,0xb9a788].includes(q.color))
  const paths=[
    [[72,572],[72,556.16],[66,556.16],[66,533],[61,533]],
    [[72,676],[72,677.8],[66.2,677.8],[66.2,673],[45,673]],
    [[72,676],[72,677.8],[77.8,677.8],[77.8,674],[84,674]]
  ]
  for(const path of paths)for(let j=1;j<path.length;j++){
    const [x,z]=path[j-1],[u,v]=path[j],len=hypot(u-x,v-z),n=ceil(len*8)
    for(let i=0;i<=n;i++)for(const shift of [-.56,0,.56]){
      const a=x+(u-x)*i/n+shift*(v-z)/len,b=z+(v-z)*i/n-shift*(u-x)/len
      const inRoad=abs(a-72)<2.2&&abs(b-564)<=5||abs(b-673)<1.8&&abs(a-56)<=4.5
      assert.ok(inRoad||surfaces.some(q=>inside(q,a,b)),'unpaved '+[a,b])
      assert.ok(moveBody({x:a,z:b,y:0},0,0,.34),'obstruction '+[a,b])
    }
  }
})
