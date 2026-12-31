import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Group,PerspectiveCamera} from 'three'
import {createSectors} from '../public/world-sectors.js'

// Inspect the actual indexed road triangles in the streamed scene. No
// renderer, DOM implementation, network or local server is required.
const colours=new Map([[0xdda349,'centre'],[0xbabbb6,'edge'],[0xfff1de,'lane'],
  [0xdcd9c8,'zebra'],[0xf7f3df,'stop']])
function probe(t){
  const doc=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},createLinearGradient(){return {addColorStop(){}}}
  })})}
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  const root=new Group(),camera=new PerspectiveCamera(60,16/9,.1,330),cache=createSectors(root)
  return (x,z,radius=24)=>{
    camera.position.set(x,2,z)
    let n=0
    do{
      cache.update(camera,null,600)
      assert.ok(++n<600,'sector preload')
    }while(cache.pending)
    const marks=[],tint=new Color()
    for(const cell of root.children){
      const p=cell.userData.sector
      if(Math.abs(p.x-x)>80+radius||Math.abs(p.z-z)>80+radius)continue
      for(const mesh of cell.children){
        if(!mesh.material?.isMeshPhongMaterial)continue
        const {position,color}=mesh.geometry.attributes,index=mesh.geometry.index.array
        for(let i=0;i<index.length;i+=3){
          const a=index[i]
          if(Math.abs(position.getX(a)-x)>radius+10||Math.abs(position.getZ(a)-z)>radius+10)continue
          const kind=colours.get(tint.fromBufferAttribute(color,a).getHex())
          if(!kind)continue
          const ids=[a,index[i+1],index[i+2]]
          const xs=ids.map(j=>position.getX(j)),zs=ids.map(j=>position.getZ(j))
          marks.push({kind,x1:Math.min(...xs),x2:Math.max(...xs),z1:Math.min(...zs),z2:Math.max(...zs),y:position.getY(a)})
        }
      }
    }
    return marks
  }
}
const within=(x,z,w,d)=>p=>p.x1<x+w/2&&p.x2>x-w/2&&p.z1<z+d/2&&p.z2>z-d/2
const longitudinal=p=>p.kind!=='zebra'&&p.kind!=='stop'

test('NTU and Taiwan Tech · lines end at the real junction widths on both axes',t=>{
  const marks=probe(t)(96,624,180)
  for(const [x,z,w,d] of [[96,516,12,16],[96,564,12,10],[56,705,9,8]]){
    assert.deepEqual(marks.filter(within(x,z,w,d)),[])
    for(const sign of [-1,1]){
      for(const box of [within(x+sign*(w/2+5),z,10,d),within(x,z+sign*(d/2+5),w,10)]){
        const approach=marks.filter(box)
        assert.ok(approach.some(p=>p.kind==='centre'))
        assert.ok(approach.some(p=>p.kind==='edge'))
      }
    }
  }
})

test('Xinyi · preserve zebra stripes and stop bars with no through paint on either approach',t=>{
  const marks=probe(t)(624,-96,172)
  for(const x of [480,576,672,768]){
    assert.deepEqual(marks.filter(within(x,-96,13,13)),[])
    for(const zone of [within(x+13.6,-96,3.65,13),within(x,-96+13.6,13,3.65)]){
      const crossing=marks.filter(zone)
      assert.equal(crossing.filter(p=>p.kind==='zebra').length,22)
      assert.equal(crossing.filter(p=>p.kind==='stop').length,2)
      assert.deepEqual(crossing.filter(longitudinal),[])
    }
    assert.ok(marks.filter(within(x,-112,1,4)).some(p=>p.kind==='centre'))
  }
})

test('Grade separation · keep both sets of edge lines at an expressway, river bridge and tunnel',t=>{
  const read=probe(t)
  for(const [x,z,w,d,lower,upper] of [[-448,0,20,13,0,8],[-256,432,13,18,0,13.2],[96,-480,13,13,-6,0]]){
    const marks=read(x,z).filter(within(x,z,w,d))
    for(const y of [lower,upper]){
      const edges=marks.filter(p=>p.kind==='edge'&&Math.abs(p.y-y)<.1)
      assert.ok(edges.length>=4,[x,z,y])
    }
  }
})
