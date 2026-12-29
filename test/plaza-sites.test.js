import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decor,regionRoads} from '../public/world-regions.js'
import {ground,nearbyWalls} from '../public/map.js'
import {moveBody,rayBox,traceWall} from '../public/rules.js'
import {movePlayer} from '../public/locomotion.js'
import {plazaLabels,verticalLabels} from '../public/plaza-sites.js'
import {drawPlaza} from '../public/plaza-art.js'
import {prints} from '../public/beiping.js'

const sites=decor.filter(a=>a.kind==='plaza')
const select=part=>sites.filter(a=>a.part===part)
const {abs}=Math
const crosswalks=select('skywalk')

test('Xinyi · all eight stairs work both ways at a walk and sprint, with no barrier between adjacent bridges',()=>{
  const stairs=select('stairs')
  assert.equal(stairs.length,8)
  assert.equal(crosswalks.length,4)
  const y=crosswalks[0].backing.base+crosswalks[0].backing.h
  for(const {x,z,steps} of stairs){
    const start=steps[0].z-steps[0].d/2-1
    for(const sprint of [false,true]){
      const p={x,z:start,y:0,hp:100,vy:0}
      for(const dir of [1,-1]){
        let n=0
        while((dir>0?p.z<z:p.z>start)&&n++<256){
          const last=p.y
          movePlayer(p,{x:0,z:dir,sprint},1/30,[],[])
          assert.ok(abs(p.y-last)<.2&&!p.airborne,[x,z,p.z,p.y])
        }
        assert.ok(n<256,[x,z,p.z])
        assert.ok(abs(p.y-(dir>0?y:0))<1e-6)
      }
    }
  }
  const xs=stairs.map(p=>p.x),left=Math.min(...xs),right=Math.max(...xs)
  for(const dir of [-1,1]){
    const z=crosswalks[0].z
    const p={x:dir>0?left:right,z,y,hp:100,vy:0}
    for(let i=0;i<(right-left)/.3;i++){
      movePlayer(p,{x:dir,z:0,sprint:true},1/30,[],[])
      assert.ok(abs(p.y-y)<1e-6&&!p.airborne)
    }
    assert.ok(abs(p.x-(dir>0?right:left))<.5)
    assert.ok(!moveBody({x:p.x,z:z+1.8,y},0,0,.34),'glass rail')
  }
})

test('Xinyi · through traffic and deck stay on separate levels across each road',()=>{
  const roads=new Set()
  for(const {x,z,backing:b} of crosswalks){
    assert.ok(b.base>=6.2)
    const street=regionRoads.find(r=>r.x1===x&&r.x2===x&&z>r.z1&&z<r.z2)
    assert.ok(street)
    roads.add(street)
    for(let u=x-street.w/2;u<=x+street.w/2;u+=.25){
      assert.equal(ground(u,z,0),0)
      assert.equal(ground(u,z,b.base+b.h),b.base+b.h)
      assert.ok(moveBody({x:u,z,y:0},0,0,.47,6.2))
      assert.ok(abs(traceWall({x:u,z,y:1},{x:0,y:1,z:0})+1-b.base)<1e-5)
    }
  }
  assert.equal(roads.size,4)
})

test('Ximen · the Red House is octagonal and each projecting light box has readable panels and physical backing',()=>{
  const [{x,z,backing:b,canopy}]=select('redHouse'),down={x:0,y:-1,z:0}
  assert.equal(b.rim.length,8)
  assert.equal(rayBox({x,y:10,z:z+4},down,b),10-b.h)
  assert.equal(rayBox({x:x+b.w/2-.1,y:10,z:z+b.d/2-.1},down,b),Infinity)
  assert.ok(moveBody({x,y:0,z:canopy.z},0,0,.45))
  assert.ok(abs(traceWall({x,y:1,z:canopy.z},{x:0,y:1,z:0})+1-canopy.base)<1e-6)
  const signs=[...select('blade'),...select('marquee'),...select('poster')]
  assert.ok(new Set(signs.map(a=>a.backing)).size>=80)
  assert.ok(select('poster').length&&select('blade').length&&select('marquee').length)
  for(const a of signs){
    assert.ok(a.x>=-832&&a.x<=-448&&a.z>=-192&&a.z<=288)
    assert.ok(a.backing.base>=3.5)
    const faces=[]
    drawPlaza(a,{box(){},light(){},detail(){},panel:(...p)=>faces.push(p),bays:{panel:(...p)=>faces.push(p)}})
    assert.equal(faces.length,{blade:2,marquee:1,poster:3}[a.part])
    if(a.part==='blade')for(const [x,,,w,h,text,yaw] of faces){
      assert.ok(h>w&&verticalLabels.includes(text))
      assert.ok((x-a.x)*Math.sin(yaw)>a.backing.w/2)
    }
  }
})

test('Beiping · both curbs have continuous flag rows and clear frontage beside the two booths and van',()=>{
  const flags=select('flag')
  for(const side of [-1,1]){
    const row=flags.filter(a=>abs(a.z+480)<10&&(a.z+480)*side>0).sort((a,b)=>a.x-b.x)
    assert.ok(row.filter(a=>a.x>=96&&a.x<=288).length>=12)
    assert.ok(row.at(-1).x>=296)
    for(let i=1;i<row.length;i++)assert.ok(row[i].x-row[i-1].x>=14&&row[i].x-row[i-1].x<=18)
  }
  assert.equal(select('tent').length,2)
  assert.equal(select('van').length,1)
  for(const {desk,posts} of select('tent')){
    assert.equal(posts.length,4)
    assert.ok(!moveBody({x:desk.x,z:desk.z,y:0},0,0,.34))
    assert.ok(moveBody({x:desk.x,z:desk.z+1,y:0},0,0,.48))
  }
  const [{x,z}]=select('van')
  assert.ok(!moveBody({x,z,y:0},0,0,.34))
})

test('plaza · only batched geometry with finite extents, indexed surfaces and registered labels',t=>{
  const labels=new Set([...prints,...verticalLabels,...plazaLabels,'奶蛙茶鋪','鹽酥雞'])
  const valid=(...args)=>assert.ok(args.every(Number.isFinite))
  const block=(x,y,z,w,h,d,c,...rest)=>{
    valid(x,y,z,w,h,d,c,...rest.filter(n=>typeof n!=='boolean'))
    assert.ok(Math.min(w,h,d)>0)
  }
  const batch={box:block,detail:block,round:block,light:block,trackBox:block,arc:block,
    moving:block,incline:block,beam:valid,quad:valid,tri:(a,b,c,t)=>valid(...a,...b,...c,t),
    panel:(x,y,z,w,h,label,yaw)=>{valid(x,y,z,w,h,yaw);assert.ok(labels.has(label),label)},
    bays:{glass:block,panel:valid}}
  for(const a of sites){
    assert.ok(nearbyWalls(a.x,a.z).includes(a.backing),a.part)
    assert.ok(a.backing.hidden)
    drawPlaza(a,batch)
  }
  t.diagnostic(JSON.stringify(Object.fromEntries([...new Set(sites.map(a=>a.part))].map(k=>[k,select(k).length]))))
})
