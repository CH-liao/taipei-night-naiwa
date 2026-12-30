import test from 'node:test'
import assert from 'node:assert/strict'
import {decor,solids,stationBed} from '../public/world-regions.js'
import {interiors} from '../public/map.js'
import {drawArena} from '../public/arena-art.js'
import {drawCorridor} from '../public/campus-corridor.js'
import {cutDeck,cutWall} from '../public/station-cut-art.js'

// Collect the actual batches without opening a renderer or loading a city.
function inspect(draw,a){
  const rows={},kit={}
  for(const name of ['box','detail','light','tri','quad','panel','bay']){
    rows[name]=[]
    kit[name]=(...args)=>rows[name].push(args)
  }
  kit.bays={panel:kit.bay}
  draw(a,kit)
  return rows
}
const close=(a,b)=>Math.abs(a-b)<1e-6

test('Gongguan campus shop keeps its entrance and counter, identifies the north and both side elevations',()=>{
  const shop=decor.find(a=>a.shop?.id==='gongguan')
  assert.deepEqual([shop.x,shop.z],[43,649])
  const counter=interiors.gongguan[5]
  assert.deepEqual([counter.x,counter.z,counter.w],[43,649.85,3.5])
  const {panel,light,box,detail,bay}=inspect(drawArena,shop)
  const signs=panel.filter(p=>p[5]===shop.shop.name)
  for(const yaw of [0,Math.PI,-Math.PI/2,Math.PI/2]){
    const sign=signs.find(p=>p[6]===yaw)
    assert.ok(sign&&sign[1]-sign[4]/2>2.8)
    const outward=Math.sin(yaw)*(sign[0]-43)+Math.cos(yaw)*(sign[2]-648)
    assert.ok(outward>4.5)
  }
  assert.ok(bay.some(([,x,,z,u])=>z<643.5&&u===-1))
  for(const k of [-1,1]){
    assert.ok(bay.some(([,x,,,,v])=>(x-43)*k>5&&v===-k))
    assert.ok(light.some(([x,y])=>(x-43)*k>5&&y>6))
  }
  for(const [x,y,z,w,h,d] of [...light,...box,...detail]){
    if(y-h/2>=2.8)continue
    assert.ok(z+d/2<=643.5||Math.abs(x-43)-w/2>=5,'store interior and door remain open')
  }
})

test('Opposed sprint straights have upright 1, 2, 3 paint, a clear start and a checked finish',()=>{
  const field=decor.find(a=>a.part==='athletics')
  const {x,z}=field,{quad,tri,box}=inspect(drawCorridor,field)
  for(const s of [-1,1]){
    function colour(u,v){
      const a=x-s*(25+v)*.6,b=z+s*u*.6
      return quad.filter(([cx,cz,w,d])=>Math.abs(cx-a)<=w/2&&Math.abs(cz-b)<=d/2)
        .sort((a,b)=>b[4]-a[4])[0]?.[5]
    }
    const chalk=colour(-30,0)
    assert.equal(chalk,colour(30,0))
    assert.notEqual(chalk,colour(0,0))
    for(const v of [-1.7,0,1.7]){
      assert.equal(colour(-30,v),chalk)
      assert.equal(colour(30,v),chalk)
      assert.notEqual(colour(30.28,v-.7),colour(30.28,v-.42))
    }
    assert.equal(colour(-31.3,-1.7),chalk)
    assert.equal(colour(-31.3,-.38),chalk)
    assert.notEqual(colour(-31.3,.38),chalk)
    assert.notEqual(colour(-31.3,1.7-.38),chalk)
    assert.equal(colour(-31.3,1.7+.38),chalk)
    assert.equal(tri.filter(([a,b,c])=>(x-a[0])*s>13&&a[1]===.027&&(c[2]-a[2])*s>0).length,3)
    const goal=solids.filter(b=>b.z===z+19.2*s&&Math.abs(b.x-x)<5)
    assert.equal(goal.filter(b=>b.h===2.46&&b.base===0).length,2)
    assert.equal(goal.filter(b=>b.base===2.46&&b.w===9.06*.6).length,1)
  }
  assert.ok(box.length>0)
  for(const [u,,,w] of box)assert.ok(Math.abs(u-x)-w/2>2.34,'no fill across the goal mouth')
})

test('Station cut lights and panels stay inside the original 16 m wide, 5.32 m high clear span',()=>{
  const walls=solids.filter(b=>b.style==='tile'&&b.z===-480&&b.d===174)
  assert.equal(walls.length,2)
  for(const wall of walls){
    const side=Math.sign(wall.x-96),{box,light,tri}=inspect(cutWall,wall)
    assert.ok(light.some(([,y,z])=>y<-5&&z<-491))
    assert.ok(light.some(([,y,z])=>y<-5&&z>-469))
    for(const [x,,,w] of [...box,...light])assert.ok((x-96)*side-w/2>=8-1e-6)
    for(const [a,b,c] of tri){
      for(const [x,y,z] of [a,b,c]){
        assert.ok((x-96)*side>=8)
        assert.ok(y>=stationBed(z)-.002&&y<0)
      }
      const normal=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1])
      assert.ok(normal*side<0,'panel faces traffic')
    }
  }
  const deck=solids.find(b=>b.style==='deck'&&b.x===96&&b.z===-480)
  const {box,light}=inspect(cutDeck,deck)
  assert.ok(close(deck.base-stationBed(deck.z),5.32))
  for(const k of [-1,1])assert.ok(light.some(([x,y,z])=>(x-96)*k>3&&Math.abs(z+480)<1))
  for(const [x,y,z,w,h,d] of [...box,...light]){
    assert.ok(y-h/2>=deck.base-1e-6&&y+h/2<=1e-6)
    assert.ok(Math.abs(z+480)+d/2<=deck.d/2+1e-6)
    assert.ok(Math.abs(x-96)+w/2<=deck.w/2+1e-6)
  }
})
