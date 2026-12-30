import test from 'node:test'
import assert from 'node:assert/strict'
import {drawCampus} from '../public/campus-art.js'
import {decor} from '../public/world-regions.js'
import {movePlayer} from '../public/locomotion.js'
import {traceWall} from '../public/rules.js'
import {walls} from '../public/map.js'
import {techNames,techNotices} from '../public/tech-campus.js'

const {max,abs,hypot,cos,sin}=Math
const halls=decor.filter(o=>o.part==='techHall')
const kiosk=decor.find(o=>o.part==='kiosk')

// Collect the actual render submissions, including transparent glazing,
// signs, end walls and angled flights. Inclines use conservative bounds.
function geometry(o){
  const faces=[],labels=[]
  function box(x,y,z,w,h,d){
    faces.push({x,y,z,w,h,d})
  }
  drawCampus(o,{
    box,detail:box,light:box,round:box,quad(){},
    bays:{
      glass(x,y,z,w,h,d){faces.push({x,y,z,w,h,d,glass:true})},
      panel(tile,x,y,z,a,b,w,h){box(x,y,z,abs(a)*w,h,abs(b)*w)}
    },
    panel(x,y,z,w,h,label,yaw){
      labels.push(label)
      box(x,y,z,abs(cos(yaw))*w,h,abs(sin(yaw))*w)
    },
    incline(x,y,z,w,h,d,color,pitch){
      box(x,y,z,w,abs(h*cos(pitch))+abs(d*sin(pitch)),abs(d*cos(pitch))+abs(h*sin(pitch)))
    },
    beam(x0,y0,x1,y1,z,t){box((x0+x1)/2,(y0+y1)/2,z,abs(x0-x1)+t,abs(y0-y1)+t,t)}
  })
  return {faces,labels}
}
function walk(o,x,side=o.side){
  const elevated=o.id==='ib'||o.id==='ad'
  if(o.cross){
    const edge=o.x+o.cross*o.b.w/2,{faces,labels}=geometry(o)
    const p={x:edge+o.cross*2,z:o.z,y:0,vy:0,hp:100,stamina:100}
    for(let t=0;t<45;t++)movePlayer(p,{x:-o.cross,z:0},1/30,[],[],{})
    assert.ok(abs(p.z-o.z)<.001&&abs((p.x-edge)*o.cross-.34)<.001,o.label)
    for(const dz of [-1.24,1.24]){
      const pane=faces.find(f=>f.glass&&abs(f.z-o.z-dz)<.01)
      assert.ok(pane&&abs(pane.x-edge)<.3,o.label)
      const behind=faces.filter(f=>!f.glass&&abs(pane.z-f.z)<f.d/2&&abs(pane.y-f.y)<f.h/2)
      assert.ok(behind.length&&behind.every(f=>(pane.x-f.x)*o.cross>f.w/2),o.label)
    }
    return labels
  }
  const edge=o.z+side*o.b.d/2
  const p={x,z:edge+side*(elevated?4:2),y:0,vy:0,hp:100,stamina:100}
  const {faces,labels}=geometry(o)
  assert.ok(faces.some(f=>abs(f.x-x)<f.w/2+.1&&f.y<1.8&&abs(f.z-edge)<.6))
  for(let t=0;t<45;t++){
    movePlayer(p,{x:0,z:-side},1/30,[],[],{})
    for(const f of faces){
      if(f.y-f.h/2>=p.y+1.83||f.y+f.h/2<=p.y+1e-6)continue
      const dx=max(0,abs(f.x-p.x)-f.w/2),dz=max(0,abs(f.z-p.z)-f.d/2)
      if(hypot(dx,dz)<.34-1e-6)assert.fail(JSON.stringify({hall:o.id,x,t,p,f}))
    }
  }
  assert.ok(abs(p.x-x)<.001&&abs((p.z-edge)*side-.34)<.001,o.label)
  assert.equal(p.y,elevated?.64:0)
  return labels
}

test('all 22 NTUST vestibules stop a walking player before the glass and handles',()=>{
  const doors=halls.filter(o=>o.id!=='au'&&o.id!=='third')
  assert.equal(doors.length,22)
  for(const o of doors){
    assert.ok(walk(o,o.x).includes(o.label))
    assert.equal(o.b.hidden,true,'The full-size collision box cannot cover the inset entrance')
    const {faces}=geometry(o)
    if(o.cross)continue
    const pane=faces.find(f=>f.glass&&f.x===o.x)
    assert.ok(pane,o.label)
    // Check the eye line through each leaf, away from push bars and jambs.
    for(const x of [o.x-.74,o.x+.74]){
      const opaque=faces.filter(f=>!f.glass&&abs(x-f.x)<f.w/2&&abs(pane.y+.28-f.y)<f.h/2)
      assert.ok(opaque.length&&opaque.every(f=>(pane.z-f.z)*o.side>f.d/2),o.label)
    }
  }
})

test('seven campus counters are reachable without walking into ledges, stock or glass',()=>{
  const names=new Set()
  for(const [id,x,shop] of [['s',154.5,'canteen'],['s',178,'post'],['tr',250.65,'coffee'],
      ['third',-52,'third'],['d3',71.8,'tea'],['d3',52.2,'store']]){
    const labels=walk(halls.find(o=>o.id===id),x)
    assert.ok(labels.includes(techNames[shop]))
    for(const l of labels)names.add(l)
  }
  for(const side of [-1,1]){
    const labels=walk(kiosk,150,side)
    assert.ok(labels.includes(techNames.waffle))
    for(const l of labels)names.add(l)
  }
  for(const label of techNotices.slice(3,12))assert.ok(names.has(label),label)
})

test('ground-floor trim stays inside each solid on all four sides',()=>{
  const buildings=[...halls,kiosk,...decor.filter(o=>o.part==='flight'||o.part==='parking')]
  for(const o of buildings){
    for(const f of geometry(o).faces){
      if(f.y-f.h/2>=1.83)continue
      if(![o.b,...(o.posts??[])].some(b=>
        abs(f.x-b.x)+f.w/2<=b.w/2+.00001&&abs(f.z-b.z)+f.d/2<=b.d/2+.00001)){
        assert.fail(JSON.stringify({name:o.label??o.part,f}))
      }
    }
  }
})

test('rooftop stair exits, condensers and water tanks share their collision heights',()=>{
  const fixtures=decor.filter(o=>['roofExit','roofTank','plant'].includes(o.part)&&o.tech)
  assert.ok(fixtures.some(o=>o.part==='roofTank'))
  assert.equal(fixtures.filter(o=>o.part==='roofTank').length,fixtures.filter(o=>o.part==='roofExit').length)
  for(const o of fixtures){
    const {b}=o
    assert.ok(walls.includes(b))
    const top=b.base+b.h
    const {faces}=geometry(o)
    assert.ok(abs(max(...faces.map(f=>f.y+f.h/2))-top)<.001)
    const start={x:b.x+(o.part==='plant'?b.w/4:0),z:b.z,y:top+1}
    assert.ok(abs(traceWall(start,{x:0,y:-1,z:0})-1)<.001,o.part)
  }
})
