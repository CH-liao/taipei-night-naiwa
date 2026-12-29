import test from 'node:test'
import assert from 'node:assert/strict'
import {decor} from '../public/world-regions.js'
import {drawCampus} from '../public/campus-art.js'
import {track} from '../public/campus.js'

const campus=decor.filter(o=>o.kind==='campus'&&o.tech)
const courts=campus.filter(o=>o.part==='court')
const stadium=campus.find(o=>o.part==='track')
const pool=campus.find(o=>o.part==='pool')
const epsilon=1e-7
const skip=()=>{}

// Collect the same faces and winding as the sector ground buffer. A change
// in camera range, light or depth precision must not reveal a second fill.
function geometry(o){
  const faces=[]
  drawCampus(o,{
    light:skip,panel:skip,box:skip,detail:skip,round:skip,arc:skip,beam:skip,
    bays:{glass:skip,panel:skip},moving:skip,incline:skip,
    quad(x,z,w,d,y,color){
      assert.ok(w>0&&d>0)
      const points=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([a,b])=>[x+a*w/2,z+b*d/2])
      faces.push({points,y,color,area:w*d})
    },
    tri([x,y,z],[a,,b],[c,,d],color){
      const points=[[x,z],[a,b],[c,d]]
      faces.push({points,y,color,area:side(...points)/2})
    }
  })
  return faces
}

function side([x,z],[u,v],[a,b]){
  return (v-z)*(a-x)-(u-x)*(b-z)
}
// Convex faces may share edges and vertices, never positive projected area.
function separates(a,b){
  return a.some((p,i)=>b.every(q=>side(p,a[(i+1)%a.length],q)<=epsilon))
}
function verify(faces,x,z,w,d,colors){
  const areas=new Map()
  for(const [i,{points,area,color}] of faces.entries()){
    assert.ok(area>epsilon,'zero-area or downward face')
    assert.ok(points.every(([u,v])=>Math.abs(u-x)<=w/2+epsilon&&Math.abs(v-z)<=d/2+epsilon))
    for(let j=0;j<i;j++){
      const other=faces[j].points
      if(!separates(points,other)&&!separates(other,points))
        assert.fail(JSON.stringify({x,z,points,other}))
    }
    areas.set(color,(areas.get(color)??0)+area)
  }
  assert.ok(Math.abs(faces.reduce((n,f)=>n+f.area,0)-w*d)<epsilon,'gap in playing surface')
  for(const [color,area] of colors)assert.ok(Math.abs(areas.get(color)-area)<epsilon,color.toString(16))
}

test('all seven courts have one fill under each line, including both painted basketball keys',()=>{
  assert.equal(courts.length,7)
  for(const o of courts){
    const {x,z,w,d,id}=o,tennis=id==='tennis'
    const inside=(w-.86)*(d-.86),paint=id==='basketball'?2*4.75*5.8:0
    const colors=[[tennis?0x2d877f:0xb95747,w*d-inside],[tennis?0x3269a2:0x307390,inside-paint]]
    if(paint)colors.push([0xaa594b,paint])
    const all=geometry(o),fills=all.filter(f=>f.color!==0xe1ece5)
    assert.ok(all.some(f=>f.color===0xe1ece5&&f.y>fills[0].y))
    assert.equal(new Set(fills.map(f=>f.y)).size,1)
    verify(fills,x,z,w,d,colors)
  }
})

test('both bends and straights surround the grass without a clay disc underneath',()=>{
  const {x,z,r,straight}=track
  const oval=radius=>straight*2*radius+32*radius**2*Math.sin(Math.PI/32)
  const grass=oval(r-8),clay=oval(r)-grass
  const fills=geometry(stadium).filter(f=>[0x468457,0xaf4d37,0x45664c].includes(f.color))
  assert.equal(new Set(fills.map(f=>f.y)).size,1)
  verify(fills,x,z,straight+2*r,2*r,[[0x468457,grass],[0xaf4d37,clay]])
})

test('the pool deck ends at the pool rim',()=>{
  const {x,z,w,d}=pool
  const fills=geometry(pool).filter(f=>[0xccb897,0x237da3].includes(f.color))
  verify(fills,x,z,w+4,d+3,[[0x237da3,w*d],[0xccb897,(w+4)*(d+3)-w*d]])
})

test('no lawn, plaza or footpath extends underneath a playing surface',()=>{
  const areas=[...courts,{...stadium,w:track.straight+2*track.r,d:2*track.r},
    {...pool,w:pool.w+4,d:pool.d+3}]
  for(const o of campus.filter(o=>['lawn','promenade','plaza'].includes(o.part))){
    const faces=geometry(o)
    assert.ok(faces.length>0)
    for(const {points} of faces)for(const {x,z,w,d} of areas){
      const [[l,t],,[r,b]]=points
      if(l<x+w/2-epsilon&&r>x-w/2+epsilon&&t<z+d/2-epsilon&&b>z-d/2+epsilon)
        assert.fail(JSON.stringify({part:o.part,x,z,points}))
    }
  }
})
