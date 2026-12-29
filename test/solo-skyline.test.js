import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {blocks,solids} from '../public/world-regions.js'
import {walls} from '../public/map.js'
import {traceWall} from '../public/rules.js'
import {districtBays} from '../public/district-bays.js'
import {identity} from '../public/architecture.js'

const offices=blocks.filter(b=>b.style==='glass')
const shared={facades:new MeshBasicMaterial()}
function scene(rows){
  const group=new Group(),boxes=[],details=[],noop=()=>{}
  const bays=districtBays({group,shared,box:(...b)=>boxes.push(b),detail:(...b)=>details.push(b),
    light:noop,brace:noop,quad:noop,sign:noop})
  for(const b of rows)bays.draw(b)
  bays.finish()
  assert.equal(group.children.length,1,'one atlas draw per batch')
  const mesh=group.children[0]
  function ray(x,y,z,dx,dz){
    return new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz)).intersectObject(mesh)[0]?.distance
  }
  return {boxes,details,mesh,ray,meta:group.userData.bays}
}
const touches=(a,b)=>[0,1,2].every(i=>2*Math.abs(a[i]-b[i])<=a[i+3]+b[i+3]+1e-7)

test('each green screen is seated on a bracket penetrating the actual recessed wall on both ends',t=>{
  let trays=0,leaves=0
  for(const b of offices){
    const {boxes,details,meta,ray}=scene([b])
    const pots=boxes.filter(v=>v[6]===0x334140)
    const panels=boxes.filter(v=>v[6]===0x41634d||v[6]===0x325c49)
    const crowns=details.filter(v=>v[6]===0x64855a)
    assert.equal(pots.length,meta.planters)
    assert.equal(panels.length,pots.length)
    assert.equal(crowns.length,pots.length*2)
    for(const tray of pots){
      const [x,y,z,w,,d]=tray
      const dx=w<d?Math.sign(b.x-x):0,dz=w>d?Math.sign(b.z-z):0
      for(const s of [-.45,0,.45]){
        const hit=ray(x+dz*s*w,y,z+dx*s*d,dx,dz)
        assert.ok(hit>.18&&hit<Math.min(w,d)/2,'bracket must enter glass at '+[x,y,z])
      }
      assert.ok(panels.some(p=>touches(p,tray)))
      assert.ok(Math.abs(b.x-x)+w/2<=b.w/2&&Math.abs(b.z-z)+d/2<=b.d/2)
      trays++
    }
    for(const c of crowns){
      assert.ok(panels.some(p=>touches(c,p)))
      leaves++
    }
  }
  assert.ok(trays>170)
  t.diagnostic(JSON.stringify({trays,leaves}))
})

test('six massing profiles change solid geometry, including real two-sided sky openings and joined bridge ends',t=>{
  const unique=new Set(),profiles=new Set(),saved=JSON.stringify(offices)
  let slots=0,bridges=0,faces=0
  for(const b of offices){
    const {mesh,boxes,ray}=scene([b])
    const {x,z,w,d,h}=b,{profile,front,roof}=identity(b)
    const podium=5.1+Math.min((h-5.1)*.34,4.5+roof*1.47)
    const signature=[]
    for(const f of [.24,.52,.79,.963]){
      const y=podium+f*(h-podium)
      for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const hit=ray(x+u*w,y,z+v*d,-u,-v)
        signature.push(hit===undefined?'gap':Math.round(100*hit/(u?w:d)))
      }
    }
    profiles.add(profile)
    unique.add(signature.join('/'))
    if(profile===1||profile===4){
      const u=front%2,v=1-u
      const y=podium+(h-podium)*(profile===1?.28:.735)
      for(const s of [-1,1]){
        assert.equal(ray(x+s*u*w,y,z+s*v*d,-s*u,-s*v),undefined)
        assert.ok(ray(x,y,z,s*v,s*u)>1,'two side returns')
      }
      slots++
      if(profile===1){
        const bridge=boxes.find(box=>box[6]===0x26485c)
        const half=(u?bridge[5]:bridge[3])/2
        for(const s of [-1,1])assert.ok(ray(x,bridge[1],z,s*v,s*u)<half)
        bridges++
      }
    }
    assert.ok(walls.some(l=>l.style===b.style&&l.base===b.base&&l.x===x&&l.z===z&&l.w===w&&l.d===d&&l.h===5.1))
    const wall=traceWall({x,y:1.33,z:z+d/2+.7},{x:0,y:0,z:-1})
    assert.ok(Math.abs(wall-.7)<1e-5,'original street collision')
    faces+=mesh.geometry.index.count/3
  }
  assert.equal(JSON.stringify(offices),saved)
  assert.equal(profiles.size,6)
  assert.ok(unique.size>=12&&bridges>20&&slots>45)
  t.diagnostic(JSON.stringify({lots:offices.length,silhouettes:unique.size,slots,bridges,faces}))
})

test('apartment, lodge, shop and factory details stay in existing batches and retain the roof solids',t=>{
  const homes=blocks.filter(b=>['home','hills'].includes(b.style))
  const shops=blocks.filter(b=>['cinema','station'].includes(b.style))
  const roofs=solids.filter(b=>b.style==='factory'&&b.base===8)
  const {meta:home,boxes}=scene(homes)
  const {meta:shop}=scene(shops)
  const {meta:factory,boxes:beams}=scene(roofs)
  const pitched=homes.filter(b=>b.style==='hills'||identity(b).profile!==0)
  assert.equal(home.pitched,pitched.length)
  assert.ok(home.pitched>=homes.length*.8&&home.dormers>=2*homes.length&&home.screens>200)
  assert.equal(shop.portals,shops.length)
  assert.ok(shop.scallops>65)
  assert.equal(factory.hoods,roofs.length*2)
  for(const b of homes){
    const first=solids.find(s=>s.x===b.x&&s.z===b.z&&s.base===b.base+b.h+.07)
    assert.ok(walls.includes(first))
    assert.ok(boxes.some(([x,y,z,,height])=>x===b.x&&z===b.z&&y<first.base&&y+height/2>=first.base))
  }
  for(const hood of beams.filter(b=>b[6]===0x265a66)){
    assert.ok(beams.some(b=>b[6]===0x98a4a5&&touches(hood,b)))
    assert.ok(hood[1]-hood[4]/2>7)
  }
  t.diagnostic(JSON.stringify({hips:home.pitched,dormers:home.dormers,screens:home.screens,
    portals:shop.portals,curves:shop.scallops,hoods:factory.hoods}))
})
