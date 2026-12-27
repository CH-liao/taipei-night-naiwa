import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Raycaster,Vector3} from 'three'
import {gate,rampHeight,fuselage,wing} from '../public/airliner.js'
import {drawAirliner,prepareAirliner} from '../public/airliner-art.js'
import {solids} from '../public/world-regions.js'
import {World} from '../sim.js'
import {ground} from '../public/map.js'
import {moveBody,traceWall} from '../public/rules.js'
import {heliPads,jetStarts} from '../public/summon-sites.js'

const route=[[323,-689],[316,-689],[316,-693.5],[293,-693.5],[316,-693.5],[316,-689],[323,-689],[323,-676]]
const spans=[[323,-689,-1,0,7],[316,-689,0,-1,4.5],[316,-693.5,-1,0,23]]
const fixed=solids.filter(q=>q.airliner)
const gap=(q,p)=>Math.hypot(Math.max(0,Math.abs(q.x-p.x)-q.w/2),Math.max(0,Math.abs(q.z-p.z)-q.d/2))

test('A8 · 航班模型、客艙與空橋實際幾何和步行路徑對位',t=>{
  const group=new Group(),street={xyz:[],rgb:[],groundUV:[],index:[]},signs=[],lights=[]
  const preview=Array.from(prepareAirliner()).at(-1)
  drawAirliner(group,(...args)=>lights.push(args),()=>{},(...args)=>signs.push(args),street)
  group.updateMatrixWorld(true)
  const model=group.getObjectByName('airliner-A8')
  assert.equal(group.children.length,1)
  assert.equal(preview.children[0].geometry,model.geometry)
  assert.equal(model.geometry.userData.permanentGate,true)
  assert.ok(signs.some(row=>row.includes(gate.label)))
  assert.ok(lights.some(row=>row[1]>6))
  for(const a of Object.values(model.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  const {position}=model.geometry.attributes
  assert.ok(model.geometry.index.array.every(n=>n<position.count))
  assert.equal(street.rgb.length,street.xyz.length)
  assert.ok(street.index.every(n=>n<street.xyz.length/3))
  assert.ok(Math.min(...street.rgb)<.3*Math.max(...street.rgb))
  function cast(x,y,z,dx,dy,dz,l){
    const ray=new Raycaster(new Vector3(x,y,z),new Vector3(dx,dy,dz),.01,l)
    return ray.intersectObject(model)
  }
  for(const [x,z,dx,dz,l] of spans){
    for(const h of [.12,.82,1.73]){
      assert.equal(cast(x,4+h,z,dx,0,dz,l).length,0)
      assert.ok(traceWall({x,y:4+h,z},{x:dx,y:0,z:dz})>l)
    }
    for(let j=0;j<l;j+=1.75){
      const hit=cast(x+j*dx,4.6,z+j*dz,0,-1,0,.8)[0]
      assert.ok(hit&&Math.abs(hit.distance-.6)<.05)
    }
  }
  for(let z=-679;z> -689;z-=.375){
    const y=rampHeight(z)
    const hit=cast(323,y+.6,z,0,-1,0,.8)[0]
    assert.ok(hit&&Math.abs(hit.distance-.6)<.07)
    assert.equal(cast(323,y+.1,z,0,1,0,1.75).length,0)
  }
  t.diagnostic(JSON.stringify({length:fuselage.at(-1)[0]-fuselage[0][0],span:wing.at(-1)[0]*2,
    triangles:model.geometry.index.count/3,draws:group.children.length,colliders:fixed.length}))
})

test('A8 · 引擎、起落架、車輛、座位及牆壁阻擋，機腹可通行，保留召喚與滑行道',()=>{
  assert.ok(fixed.length>0)
  for(const q of fixed){
    assert.ok(q.w>0&&q.d>0&&q.h>0)
    assert.ok(heliPads.every(a=>gap(q,a)>10))
    assert.ok(jetStarts.every(a=>Math.abs(q.z-a.z)-q.d/2>10))
    assert.ok(Math.abs(q.z+748)-q.d/2>6.5)
    assert.ok(Math.abs(q.x-260)-q.w/2>7.5)
  }
  for(const [x,z,y] of [[304,-700.55,0],[304,-686.45,0],[314.3,-693.5,0],[299,-691,0],
    [315,-699.6,0],[287,-685,0],[293,-685,0],[302,-692.5,4],[292,-695.5,4],[316,-687.62,4]]){
    assert.ok(!moveBody({x,z,y},0,0,.34,1.83),[x,z,y].join())
  }
  for(const [x,z] of [[302,-693.5],[304,-704],[311,-704],[319,-689]]){
    assert.ok(moveBody({x,z,y:0},0,0,.34,1.83))
    assert.equal(ground(x,z,0),0)
  }
  assert.equal(ground(302,-693.5,4),4)
})

for(const sprint of [false,true])test('A8 · 單人'+(sprint?'衝刺':'步行')+'往返坡道、玻璃空橋、開啟艙門與末排座位',t=>{
  const w=new World(()=>0),p=w.add('p','旅客')
  Object.assign(p,{x:323,y:0,z:-676})
  const points=[],staff=[]
  for(const [x,z] of route){
    let steps=0
    while(Math.hypot(p.x-x,p.z-z)>(sprint?.23:.15)&&steps++<220){
      w.input('p',{x:x-p.x,z:z-p.z,sprint})
      const prev=p.y
      w.step(1/30)
      assert.equal(p.airborne,false)
      assert.ok(Math.abs(p.y-prev)<.14)
      assert.equal(p.hp,100)
      if(!staff.length)for(const n of w.npcs.filter(n=>['nTSA-gate','nTSA-hold'].includes(n.id))){
        assert.ok(n.role==='ped'&&n.job==='airport')
        staff.push({n,x:n.x,z:n.z,dist:0})
      }
      for(const s of staff)s.dist=Math.max(s.dist,Math.hypot(s.n.x-s.x,s.n.z-s.z))
    }
    assert.ok(steps<220,[p.x,p.y,p.z].join())
    assert.equal(p.y,z===-676?0:4)
    points.push([p.x,p.y,p.z].map(u=>+u.toFixed(2)))
  }
  assert.equal(staff.length,2)
  assert.ok(staff.every(s=>s.n.hp>0&&s.dist>1))
  assert.equal(w.craft.filter(v=>v.stand).length,8)
  t.diagnostic(JSON.stringify({sprint,points,hp:p.hp,seconds:+w.time.toFixed(2),crewTravel:staff.map(s=>+s.dist.toFixed(2))}))
})
