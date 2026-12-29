import test from 'node:test'
import assert from 'node:assert/strict'
import {solids,blocks,crossesRoad,supplySites} from '../public/world-regions.js'
import {walls,nearbyWalls} from '../public/map.js'
import {identity} from '../public/architecture.js'
import {blockedByWall} from '../public/driving.js'
import {rayBox,traceWall,moveBody,craftSpecs} from '../public/rules.js'
import {indexLot} from '../public/sky-collision.js'
import {cityDisplays,facilities,sectorDisplays} from '../public/city-services.js'
const added=name=>solids.filter(b=>b.style===name)
const ray=(rows,o,d)=>Math.min(...rows.map(b=>rayBox(o,d,b)))
const abs=Math.abs

test('both ends of the district sky halls meet solid rendered storeys, leaving the road clear',()=>{
  const links=added('skyhall')
  assert.equal(links.length,35)
  for(const b of links){
    assert.ok(b.base>8&&nearbyWalls(b.x,b.z).includes(b))
    for(const s of [-1,1]){
      const lot=blocks.find(l=>l.x===b.x+s*b.w/2&&l.z===b.z)
      const a=[]
      indexLot(lot,a)
      assert.ok(ray(a,{x:b.x,y:b.base+b.h/2,z:b.z},{x:s,y:0,z:0})<b.w/2)
    }
    const o={x:b.x,z:b.z,y:b.base-1}
    assert.ok(abs(traceWall(o,{x:0,y:1,z:0})-1)<1e-6)
    assert.ok(moveBody({...o,y:b.base-2.5},0,0,.34,1.83))
  }
  const parks=added('cistern')
  assert.ok(parks.length>=8)
  for(const b of parks){
    assert.ok(!crossesRoad(b.x,b.z,11))
    assert.equal(added('leafRoof').filter(q=>b.z===q.z).length,7)
    assert.ok(moveBody({x:b.x+2.8,y:0,z:b.z},0,0,.34,1.83))
  }
  const lifts=added('trunkLine')
  assert.ok(lifts.length>50)
  for(const b of lifts){
    assert.ok(b.base>=6.4)
    for(const s of [-1,1])assert.ok(solids.some(p=>p!==b&&abs(p.z-b.z)<.01&&
      abs(p.x-b.x-s*18.15)<.01&&p.base+p.h>=b.base-1e-5))
  }
})
test('twin caves and apertures admit a central ray and block both returns, including the internal link',t=>{
  let slots=0,flight=0
  for(const b of blocks.filter(b=>b.style==='glass')){
    const {profile,roof,front}=identity(b)
    if(profile!==1&&profile!==4)continue
    const u=front%2,v=1-u,{x,z,h}=b
    const podium=5.1+Math.min((h-5.1)*.34,4.5+roof*1.47)
    const y=podium+(h-podium)*(profile===1?.28:.735)
    const rows=[]
    indexLot(b,rows)
    for(const sign of [-1,1]){
      assert.equal(ray(rows,{x,y,z},{x:u*sign,y:0,z:v*sign}),Infinity)
      assert.ok(ray(rows,{x,y,z},{x:v*sign,y:0,z:u*sign})<Math.max(b.w,b.d)/2)
    }
    if(profile===1){
      const link=podium+(h-podium)*(.44+roof*.04)
      assert.ok(abs(ray(rows,{x,y,z},{x:0,y:1,z:0})-(link-y))<1e-6)
      if(link-y>2&&moveBody({x,y,z},0,0,.34,1.83)){
        const craft={x,y,z,kind:'maglev',yaw:u*Math.PI*.5}
        assert.equal(blockedByWall(craft,craftSpecs.maglev),null)
        flight++
      }
    }
    slots++
  }
  assert.equal(slots,56)
  assert.ok(flight>12)
  t.diagnostic('clear vehicle samples '+flight)
})
test('cut corners and recessed levels leave air outside the actual facade',()=>{
  // Sloped track sections have a different top plane at every contact,
  // verified at both ends of each segment in rides.test.js.
  const parts=walls.filter(b=>b.cuts&&!b.track)
  assert.ok(parts.length>1300)
  for(const b of parts){
    const top={x:b.x+b.w/2-.002,y:b.base+b.h+1,z:b.z+b.d/2-.002}
    const d={x:0,y:-1,z:0}
    assert.equal(rayBox(top,d,b),Infinity)
    assert.ok(abs(rayBox({...top,x:b.x,z:b.z},d,b)-1)<1e-6)
  }
})
test('public cabinets, port and industrial loads have support and respect the pickup approaches',()=>{
  const machines=added('kiosk')
  // Count each service family to catch local losses even when another
  // neighbourhood gains a kiosk after a parcel reassignment.
  const uses={}
  for(const b of machines)uses[b.use]=(uses[b.use]||0)+1
  assert.deepEqual(uses,{hills:6,cinema:13,home:17,park:7,port:9,industry:13})
  for(const b of machines){
    assert.ok(!crossesRoad(b.x,b.z,6.55))
    assert.ok(!supplySites.some(p=>abs(p.x-b.x)<8&&abs(p.z-b.z)<6))
    assert.ok(walls.includes(b))
    assert.ok(added('kioskCover').some(q=>q.x===b.x&&q.z===b.z&&abs(q.base-b.base-b.h)<1e-6))
  }
  for(const b of [...added('picker'),...added('thermal'),...added('powerHall')]){
    assert.ok(solids.some(p=>abs(b.x-p.x)<=p.w/2&&abs(b.z-p.z)<=p.d/2&&p.base+p.h===b.base))
  }
  assert.equal(added('gateVault').length,45)
  assert.equal(added('railLight').length,13)
  assert.equal(added('sail').length,114)
})
test('public signs have valid local-time glyphs, room for all notices and a different rain cycle',()=>{
  const old=global.document
  global.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}
  try{
    const display=cityDisplays(),noop=()=>{}
    const records=[]
    const svc=sectorDisplays({}, {services:{add:(group,faces)=>records.push(...faces)}},noop,noop)
    for(let i=0;i<7;i++)svc.board(0,2,0,7,i+12)
    svc.finish()
    const texts=records.map(()=>new Set())
    for(let second=0;second<720;second++){
      const lines=facilities(second)
      lines.forEach((label,i)=>{
        assert.deepEqual(display.missing(label),[])
        assert.ok(label.length<=records[i].cells,label)
        texts[i].add(label)
      })
    }
    assert.ok(texts.every(set=>set.size>3))
  }finally{global.document=old}
})
