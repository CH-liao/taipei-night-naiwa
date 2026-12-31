import test from 'node:test'
import assert from 'node:assert/strict'
import {terrain,decor,solids} from '../public/world-regions.js'
import {hillsideArt} from '../public/hillside.js'
import {frontierArt} from '../public/frontier-art.js'
import {siteExterior,pressureShell} from '../public/site-exteriors.js'
import {sites} from '../public/exploration.js'

function capture(){
  const rows=[],signs=[],tiles=[]
  const record=(...args)=>rows.push(args)
  return {rows,signs,tiles,box:record,light:record,detail:record,round:record,incline:record,tri(){},
    panel:(...a)=>signs.push(a),bays:{panel:(...a)=>tiles.push(a)}}
}
test('slope footings and four elevations share solid roof height with terrain-relative door thresholds',()=>{
  const houses=decor.filter(a=>a.kind==='ring'&&a.part==='house')
  assert.ok(houses.length>=131)
  const orientations=new Set()
  for(const a of houses){
    const kit=capture()
    hillsideArt(a,kit)
    const {front,sides,base,top}=a.facade,f=sides[front]
    orientations.add(front)
    const body=solids.find(b=>b.style==='outer'&&b.x===a.x&&b.z===a.z)
    assert.equal(body.base,base)
    assert.ok(Math.abs(body.h+body.base-top)<1e-6)
    assert.equal(kit.signs.length,1)
    const [u,y,v,w,h,label,yaw]=kit.signs[0]
    assert.equal(label,a.label)
    assert.equal(yaw,front*Math.PI/2)
    assert.ok(w<=f.span&&h>0&&y+h/2<top&&y-h/2>terrain(u,v)+2)
    assert.ok(kit.rows.every(row=>row.every(Number.isFinite)&&row.slice(3,6).every(n=>n>0)))
    assert.ok(kit.tiles.length>=5)
    for(const [,x,level,z,,,width,height]of kit.tiles){
      assert.ok(level-height/2>terrain(x,z)-.04)
      assert.ok(width>0&&level+height/2<top+.05)
    }
  }
  assert.equal(orientations.size,4)
})
test('lodge lanterns sit under brackets and signage clears eaves',()=>{
  for(const a of decor.filter(a=>a.part==='lodge')){
    const k=capture()
    frontierArt(a,k)
    const [,y,,,h]=k.signs[0]
    assert.ok(y+h/2<a.y+a.h)
    for(const [x,,,,,,c]of k.rows)if(c===0xff8954)assert.ok(Math.abs(a.x-x)<a.w/2)
  }
})
test('pressure shell bands and status lights leave all four real transfer openings clear',()=>{
  for(const [x,y,s,gap] of [[-1530,-19,-1,5],[-1450,-19,-1,5],[-1610,-43,-1,5],[-1450,-43,1,18]]){
    const k=capture()
    pressureShell({x,y,z:90,w:40},k)
    const low=k.rows.filter(([,h,z])=>h<y+4&&s*(z-90)>24)
    assert.ok(low.length>2)
    for(const [u,,,width]of low)assert.ok(Math.abs(u-x)-width/2>=gap/2)
  }
})
test('public destinations have four recognizable elevations and keep the street entrance open',()=>{
  for(const a of sites.filter(a=>!a.existing&&!a.open)){
    const k=capture()
    siteExterior(a,{y:a.base,zone:0},k)
    const {x,z,d,w}=a
    assert.ok(k.rows.some(([u])=>u<x-w/2)&&k.rows.some(([u])=>u>x+w/2),a.id)
    assert.ok(k.rows.some(([,,v])=>v<z-d/2),a.id)
    assert.ok(!k.rows.some(([u,h,v,l])=>v>=z+d/2&&h<a.base+3&&Math.abs(u-x)<3+l/2),a.id)
  }
})
