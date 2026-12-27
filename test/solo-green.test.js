import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3,Mesh,Raycaster} from 'three'
import {urbanNature,groveMaterial,treeKind} from '../public/urban-nature.js'
import {sectorLayout} from '../public/world-sectors.js'
import {decor,crossesRoad,terrain} from '../public/world-regions.js'

const cells=sectorLayout(),land=cells.flatMap(c=>c.land).filter(a=>a[4]===0x456446)
const material=groveMaterial()
function geometry(write){
  const n=urbanNature(),group=new Group(),street={xyz:[],rgb:[],index:[],groundUV:[]}
  write(n)
  n.finish(group,material,street)
  return group.children[0]?.geometry??street
}

// Sample the actual two triangles used by makeSector's quad, including
// the northwest sine slope and the cut-off at the lookout platform.
function ground(x,z){
  const [X,Z,w,d]=land.find(([a,b,w,d])=>Math.abs(x-a)<=w/2&&Math.abs(z-b)<=d/2)
  const a=X-w/2,b=Z-d/2,u=(x-a)/w,v=(z-b)/d
  return (1-Math.max(u,v))*terrain(a,b)+Math.min(u,v)*terrain(a+w,b+d)
    +Math.abs(u-v)*(u>v?terrain(a+w,b):terrain(a,b+d))-.054
}

test('Mountain tree roots meet the rendered surface and each whorl has five cutout sprays',t=>{
  let trees=0,oldGaps=0,worst=-Infinity,leafTriangles=0
  for(const o of decor.filter(o=>o.kind==='tree'&&o.y>0)){
    const {x,z,y,scale}=o
    const g=geometry(n=>n.tree(o)),{position:p,uv}=g.attributes
    if(y-.085>ground(x,z))oldGaps++
    let trunk=0,foliage=0
    for(let i=0;i<p.count;i++){
      const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i)
      if(Math.abs(Math.hypot(X-x,Z-z)-.16*scale)<.0001&&Y<y){
        worst=Math.max(worst,Y-ground(X,Z))
        trunk++
      }
      if(uv.getY(i)>.5)foliage++
    }
    const whorls=treeKind(x,z)==='terminalia'?5:6
    assert.equal(trunk,8)
    assert.equal(foliage,whorls*25)
    trees++
    for(let i=0;i<g.index.count;i+=3){
      const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2)
      if(uv.getY(a)>.5){
        assert.ok(uv.getY(b)>.5&&uv.getY(c)>.5)
        leafTriangles++
      }
    }
  }
  assert.ok(worst<0&&trees>=300&&leafTriangles>=36000)
  t.diagnostic(JSON.stringify({trees,oldGaps,highestRootEdge:worst,leafTriangles}))
})

test('Six crown profiles have both leaf cover and sky holes from three bearings',t=>{
  // Deterministic LOD-zero coverage. This samples the atlas itself, not
  // the GPU's distance-dependent mip or a screenshot.
  const atlas=material.map.image.data,ray=new Raycaster(),samples={}
  for(const kind of ['cedar','pine','camphor','terminalia','flame','banyan']){
    const o=decor.find(e=>e.kind==='tree'&&treeKind(e.x,e.z)===kind)
    const tree=new Mesh(geometry(n=>n.tree(o)),material)
    let count=0,covered=0
    for(const bearing of [0,.74,1.53]){
      const x=Math.sin(bearing),z=Math.cos(bearing)
      for(let i=-15;i<=15;i++)for(let j=0;j<22;j++){
        const offset=.17*i*o.scale,y=o.y+(2.2+.18*j)*o.scale
        ray.set(new Vector3(o.x+19*x+offset*z,y,o.z+19*z-offset*x),new Vector3(-x,0,-z))
        const hits=ray.intersectObject(tree)
        if(!hits.some(({uv})=>uv.y>.5))continue
        count++
        if(hits.some(({uv})=>atlas[4*(Math.floor(uv.y*256)*256+Math.floor(uv.x*256))+3]>material.alphaTest*255))covered++
      }
    }
    assert.ok(count>500&&covered/count>.58&&covered/count<.94,kind)
    samples[kind]={count,covered}
  }
  t.diagnostic(JSON.stringify(samples))
})

test('Switchbacks keep broad deposits and irregular wet-bank clusters off crossings and boarding lanes',t=>{
  let groups=0,near=0,far=0,wet=0
  for(const r of cells.flatMap(c=>c.roads)){
    const {type,x,z,phase,across}=r
    if(type==='bank'){
      const {xyz}=geometry(n=>n.bank(r))
      for(let i=0;i<xyz.length;i+=3){
        const X=xyz[i],Z=xyz[i+2]
        if(X> -210){
          assert.ok(X< -204&&Z<425&&!crossesRoad(X,Z,0))
          if(Z> -362)wet++
        }
      }
    }
    if(type!=='hill'||!across||x<656||x>926||phase%2)continue
    const mesh=geometry(n=>{
      for(const dir of [-1,1]){
        const shade=Math.sin(x*.19+z*1.3+dir)
        for(let i=0;i<3;i++)n.verge(x+i*1.27-1.3,z+dir*(8.6+i+shade),i,shade)
      }
    })
    groups+=mesh.index.count/3
    const p=mesh.attributes.position
    for(let i=0;i<p.count;i++){
      const d=Math.abs(p.getZ(i)-z)
      if(d<9)near++
      if(d>14)far++
      assert.ok(d>5&&p.getY(i)-terrain(p.getX(i),p.getZ(i))<1)
    }
  }
  assert.ok(groups>49000&&near>500&&far>2000&&wet>800)
  t.diagnostic(JSON.stringify({slopeTriangles:groups,near,far,wet}))
})
