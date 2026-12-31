import test from 'node:test'
import assert from 'node:assert/strict'
import {decor,blocks,solids,terrain,bridgeY,expressY,basement,regionRoads} from '../public/world-regions.js'
import {ground,walls,nearbyWalls,expressRoads,marinas} from '../public/map.js'
import {viaductY,spurY,cutY} from '../public/frontier.js'
import {moveBody} from '../public/rules.js'
import {foundation,cornerDistance} from '../public/sky-collision.js'
import {stuntSurface} from '../public/stunts.js'
import {drawCampaign,prints} from '../public/beiping.js'

const {abs,min,max}=Math
const name=b=>`${b.style??b.kind??'wall'}(${b.x},${b.z})`
const top=b=>b.base+b.h
const epsilon=1e-6

// Check every separating plane of a clipped slab in addition to the four
// box faces. A prop in a bevel's empty corner does not penetrate its wall.
function separated(a,b){
  if(!a.cuts)return false
  return a.cuts.some(({nx,nz,k})=>{
    const nearest=b.rim
      ?min(...b.rim.map(([x,z])=>x*nx+z*nz))
      :b.x*nx+b.z*nz-(b.w*abs(nx)+b.d*abs(nz))/2
    return nearest>=k-epsilon
  })
}
function footprint(a,b,gap=0){
  return abs(a.x-b.x)<(a.w+b.w)/2+gap-epsilon&&abs(a.z-b.z)<(a.d+b.d)/2+gap-epsilon
}

const aircraft=decor.filter(o=>o.kind==='frontier'&&['plane','liner'].includes(o.part))
const rockFaces=decor.filter(o=>o.kind==='frontier'&&o.part==='outcrop')
const onRock=b=>rockFaces.some(o=>o.x===b.x&&o.z===b.z&&o.w===b.w&&o.d===b.d)
const atStairs=b=>abs(b.x-323)<2&&abs(b.z+679.6)<2
// These joints deliberately share material. E.g. a guide is bolted to the
// shaft, a flue enters its pad and the two exterior hall walls share a jamb.
function joint(a,b){
  if(a.site&&a.site===b.site&&[a,b].some(p=>p.style==='deck'))return true
  if(a.style>b.style)return joint(b,a)
  const pair=a.style+'/'+b.style
  switch(pair){
    case 'perimeter/perimeter':return (a.w===.24)!==(b.w===.24)
    case 'airliner/perimeter':return atStairs(a)&&a.airliner
    case 'airliner/outer':return atStairs(a)&&atStairs(b)&&a.airliner
    case 'outer/step':return atStairs(a)&&atStairs(b)&&b.airliner
    case 'outer/perimeter':return atStairs(a)||a.w===.43||a.w===.67
    case 'outer/outer':{
      if(atStairs(a)&&atStairs(b))return true
      if(a.w>b.w)return jointOuter(b,a)
      return jointOuter(a,b)
    }
    case 'signalHead/signalPost': return a.signal===b.signal
    case 'factory/factory':case 'station/station': return min(a.w,a.d,b.w,b.d)<=.61
    case 'flue/worksBase':return a.x===b.x&&abs(a.z-b.z)===2
    case 'cistern/leafRoof':return a.x===b.x&&a.z===b.z
    case 'leafRoof/roofBracket':return a.z===b.z
    case 'canopy/pole':return abs(a.z-b.z)<1&&top(b)-a.base<.05
    case 'airliner/airliner':case 'airliner/step':return a.airliner&&b.airliner
    case 'arena/step':return a.d<=.16
    case 'lightTrack/lightTrack':return a.track&&b.track
    case 'lightTrack/railPillar':return a.x===b.x&&a.z===b.z
    case 'dropGuide/dropShaft':return abs(a.x-b.x)<2&&abs(a.z-b.z)<2
    default:return false
  }
}

function jointOuter(a,b){
  // Gate bollard and foot, hangar corner, two adjoining pieces of island rock.
  if(a.w===.43&&b.w===.67&&a.x===b.x)return true
  if(a.w===1.2&&b.w===56&&abs(a.x-b.x)===28&&b.z-a.z===23)return true
  if(a.w===3&&b.w===5&&abs(a.x-b.x)===3&&a.z-b.z===3)return true
  if(onRock(a)&&onRock(b))return true
  return a.hidden&&b.hidden&&aircraft.some(o=>[a,b].every(c=>c.x===o.x&&abs(c.z-o.z)<=2))
}

test('every sector volume is resident in the wall index, with valid extents and cut planes',()=>{
  const catalog=new Set(walls)
  for(const b of solids)assert.ok(catalog.has(foundation(b)),name(b))
  for(const b of walls){
    assert.ok([b.x,b.z,b.base,b.w,b.h,b.d].every(Number.isFinite)&&min(b.w,b.h,b.d)>0,name(b))
    assert.ok(nearbyWalls(b.x,b.z).includes(b),name(b))
    if(!b.cuts)continue
    for(const [x,z] of b.rim)assert.ok(cornerDistance(b,x,z)<epsilon,name(b))
  }
})

test('no freestanding obstacle intersects a ground-floor wall, beveled lot or adjacent prop',()=>{
  for(const b of walls){
    if(!b.style)continue
    const y=terrain(b.x,b.z)
    if(b.base>y+3.5||top(b)<=y+.01)continue
    for(const c of nearbyWalls(b.x,b.z,max(b.w,b.d)/2)){
      if(b===c||!footprint(b,c)||min(top(b),top(c),y+3.5)<=max(b.base,c.base,y)+epsilon)continue
      if(separated(b,c)||separated(c,b)||joint(b,c))continue
      assert.fail(name(b)+' overlaps '+name(c))
    }
  }
})

test('terrain, decks and actual structural joints support walls and suspended fixtures',()=>{
  // Roof flashing and recessed facade trim have a maximum 9 cm offset.
  // Grow outwards from ground contact, including linked supports and
  // cantilevers. Two disconnected pieces cannot vouch for each other.
  const attached=new Set(walls.filter(b=>b.base<=terrain(b.x,b.z)+.08||
    b.style==='rail'&&b.x<0&&b.base<=bridgeY(b.x)||
    b.style==='outer'&&b.d===.34&&abs(b.z)===10.83&&b.base<=viaductY(b.x)||
    b.style==='outer'&&b.w===.33&&b.base<=spurY(b.z)||
    b.style==='acoustic'&&b.base<=expressY(b.z)))
  let rest=walls.filter(b=>!attached.has(b))
  while(rest.length){
    const count=rest.length
    for(const b of rest){
      const support=nearbyWalls(b.x,b.z,max(b.w,b.d)/2+.1).some(c=>
        attached.has(c)&&footprint(b,c,.09)&&c.base<top(b)+.09&&top(c)>b.base-.09)
      if(support)attached.add(b)
    }
    rest=rest.filter(b=>!attached.has(b))
    if(count===rest.length)break
  }
  assert.deepEqual(rest.map(name),[])
  const rooted=new Set(['treeTrunk','kiosk','streetPole','trailLamp','cistern','crate','stool','table'])
  for(const b of [...blocks,...solids.filter(b=>rooted.has(b.style)||b.style==='rail'&&b.x>0)]){
    for(const s of [-1,1])for(const t of [-1,1]){
      const y=terrain(b.x+s*b.w/2,b.z+t*b.d/2)
      assert.ok(b.base<=y+.081&&top(b)>y,name(b))
    }
  }
})

test('road envelopes, including taxiways, ramps and lower crossings, stay clear up to 3.5 m',()=>{
  const roads=[...regionRoads,...expressRoads]
  for(const b of walls)if(b.style)for(const r of roads){
    const x=min(r.x2,max(r.x1,b.x)),z=min(r.z2,max(r.z1,b.z))
    if(abs(x-b.x)>=(r.w+b.w)/2-epsilon||abs(z-b.z)>=(r.w+b.d)/2-epsilon)continue
    const y=r.type==='flyover'?viaductY(x):r.type==='slip'?spurY(z):r.type==='underpass'?cutY(z):
      r.type==='bridge'?bridgeY(x):r.type==='express'?expressY(z):
      r.type==='parking'?(basement(x,z)??0):r.z1===-480&&r.z2===-480?0:terrain(x,z)
    if(b.base>=y+3.5||top(b)<=y+.015)continue
    // Structural rails stand on the outside curb, never inside the
    // driving channel. The lower street still checks those same rails.
    if(r.type==='ridge'&&b.style==='rail'&&abs(b.z-z)-b.d/2>=5)continue
    if(r.type==='flyover'&&b.style==='outer'&&abs(b.z-z)-b.d/2>=10.5)continue
    if(r.type==='slip'&&b.style==='outer'&&abs(b.x-x)-b.w/2>=6.7)continue
    if(r.type==='bridge'&&['pylon','rail'].includes(b.style)&&abs(b.z-z)-b.d/2>=8)continue
    if(r.type==='express'&&['acoustic','railFoot'].includes(b.style)&&abs(b.x-x)-b.w/2>=9.7)continue
    assert.fail(name(b)+' at '+JSON.stringify(r))
  }
  for(const m of marinas){
    const end=m.coast?-1092:m.west?-217:-96
    // Each gangway must have a continuous 2 m approach including the
    // marked boarding point. At Dadaocheng the signal is north of it.
    function clear(side){
      for(let j=0;j<=32;j++)for(let i=0;i<=8;i++){
        const x=m.x+(end-m.x)*j/32,z=m.z+side*i/4
        if(!moveBody({x,z,y:ground(x,z)},0,0,.45))return false
      }
      return true
    }
    assert.ok(clear(1)||clear(-1),m.name)
  }
})

test('district artwork references indexed geometry or a marked surface',()=>{
  const catalog=new Set(walls)
  const lampIds=new Set()
  for(const b of solids)if(b.style==='streetPole'){
    assert.ok(b.post&&b.post===b.signal&&!lampIds.has(b.post),name(b))
    lampIds.add(b.post)
    assert.ok(!moveBody({x:b.x,z:b.z,y:b.base},0,0,.34),name(b))
  }
  for(const o of decor){
    assert.ok([o.x,o.y,o.z].every(Number.isFinite),name(o))
    const local=nearbyWalls(o.x,o.z)
    if(o.backing)assert.ok(catalog.has(o.backing),name(o))
    if(o.b?.campus)assert.ok(catalog.has(o.b),name(o))
    if(o.kind==='tree'){
      const trunk=local.find(b=>b.style==='treeTrunk'&&b.x===o.x&&b.z===o.z)
      assert.ok(trunk&&trunk.base===o.y&&trunk.w===.32*o.scale&&trunk.h===2.5*o.scale,name(o))
    }
    if(o.kind==='stunts'&&o.part==='road')assert.equal(ground(o.x,o.z),stuntSurface(o.x,o.z))
    if(o.kind==='crane')assert.ok(local.some(b=>b.style==='crane'&&b.x===o.x&&b.z===o.z),name(o))
    if(o.kind==='stand'||o.kind==='campaign')assert.ok(o.backing,name(o))
    if(o.kind==='bus')for(const style of ['bench','pole','canopy'])assert.ok(local.some(b=>b.style===style),name(o))
    if(o.kind==='sign'&&o.y<=5)assert.ok(o.backing,name(o))
  }
})

test('freestanding station and cinema signs face both ways and stand on the actual roof tier',()=>{
  const posts=blocks.flatMap(b=>b.signMounts??[])
  assert.equal(posts.length,6)
  for(const b of posts){
    const below=nearbyWalls(b.x,b.z).filter(c=>c!==b&&footprint(b,c)&&!separated(c,b))
    assert.ok(below.some(c=>abs(top(c)-b.base)<epsilon),name(b))
    assert.ok(below.some(c=>abs(c.base-top(b))<epsilon&&c.style==='campaign'),name(b))
    assert.ok(!below.some(c=>min(top(c),top(b))>max(c.base,b.base)+epsilon),name(b))
  }
  const signs=decor.filter(b=>b.kind==='campaign'&&b.freestanding)
  assert.ok(signs.length>=6)
  for(const a of signs){
    const faces=[]
    drawCampaign(a,{panel:(...p)=>faces.push(p),light(){},beam(){}})
    assert.equal(faces.length,2)
    for(const [x,y,z,w,h,label,yaw] of faces){
      assert.equal(label,prints[a.id])
      assert.equal(w,a.backing.w)
      assert.equal(h,a.backing.h)
      assert.ok(Math.cos(yaw)*(z-a.z)>a.backing.d/2)
    }
    assert.ok((faces[0][2]-a.z)*(faces[1][2]-a.z)<0)
  }
})
