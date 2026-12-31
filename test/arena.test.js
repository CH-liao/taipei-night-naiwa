import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {arena,districtShops} from '../public/arena.js'
import {ground,interiors,shops} from '../public/map.js'
import {moveBody,traceWall,terrainHit,roadSpecs,useTarget} from '../public/rules.js'
import {movePlayer,supportHeight} from '../public/locomotion.js'
import {blockedByWall,resetDrive} from '../public/driving.js'
import {supplyPoints} from '../public/supply-points.js'
import {stepSupplies} from '../supply-system.js'
import {World} from '../sim.js'

const {x:X,z:Z,y,deck}=arena
const dt=1/30
test('Both 20 m vehicle ramps admit racers, bikes, armour, spiders and the tallest mech in real sweeps',()=>{
  for(const kind of ['apex','bike','tank','railtank','mech','spider'])for(const s of [-1,1]){
    const w=new World(),p=w.add('d','試駕'),v=w.vehicles[0],spec=roadSpecs[kind]
    w.npcs=[];w.actors=[p];w.craft=[];w.vehicles=[v]
    Object.assign(v,{kind,x:X-s*48,y:0,z:Z+s*5.4,yaw:s*Math.PI/2,hp:spec.hp,park:false})
    resetDrive(v)
    w.board(p,v,0,true)
    w.input(p.id,{z:1,sprint:true})
    v.speed=spec.speed*.65
    let low=0
    for(let i=0;i<320&&s*(v.x-X)<48;i++){
      w.carStep(v,dt)
      low=Math.min(low,v.y)
      assert.equal(v.hp,spec.hp,kind)
      assert.equal(v.lift||0,0,kind+' airborne at '+v.x)
      assert.ok(!blockedByWall(v,spec),kind)
    }
    assert.equal(low,y)
    assert.ok((v.x-X)*s>=48,kind)
  }
})

test('Stairs work in both directions and the overlapping road and spectator gallery stay separate',()=>{
  for(const s of [-1,1]){
    for(const d of [-1,1]){
      const a={x:X-s*15.9*d,z:Z-s*21.5,y:d<0?deck:y,hp:100,vy:0}
      for(let i=0;i<118;i++){
        const before=a.y
        movePlayer(a,{x:d*s,sprint:true},dt,[],[],{})
        assert.ok(Math.abs(before-a.y)<=.2)
        assert.ok(!a.airborne)
      }
      assert.ok((a.x-X)*d*s>19)
      assert.equal(a.y,d<0?y:deck)
    }
    for(let i=-27;i<=27;i+=.25){
      for(const a of [{x:X+s*19.5,z:Z+i},{x:X+i*.73,z:Z+s*27}]){
        assert.equal(ground(a.x,a.z,deck),deck)
        assert.equal(supportHeight({...a,y:deck}),deck)
        assert.ok(moveBody({...a,y:deck},0,0,.45))
      }
    }
    assert.equal(ground(X+s*19.5,Z,y),y)
    assert.equal(ground(X+s*19.5,Z,0),y)
    for(let i=0;i<68;i++){
      const x=X+s*(21+i*.25),z=Z+5,h=ground(x,z,0)
      assert.ok(Math.abs(traceWall({x,y:h+1,z},{x:0,y:-1,z:0})-1)<1e-6)
      assert.equal(supportHeight({x,y:h+.6,z}),h)
    }
  }
  const ray={x:0,y:0,z:1}
  assert.ok(Math.abs(traceWall({x:X+10,y:y+1.54,z:Z+5},ray)-4.35)<.01)
  assert.ok(Math.abs(terrainHit({x:X-12,y:1,z:Z-4},{x:0,y:-1,z:0},20)-3.8)<.001)
})

test('Both named stores have live clerks, usable counters, purchases and robbery',()=>{
  for(const shop of districtShops){
    assert.ok(shops.includes(shop)&&interiors[shop.id].length>=8)
    const w=new World(),p=w.add('p','訪客'),s=w.shops.find(q=>q.id===shop.id)
    Object.assign(p,{x:s.x,z:s.z+2,y:0,money:1000,hp:20,armor:0})
    const state={shops:new Map([[s.id,s]]),npcs:new Map([[s.clerk,w.find(s.clerk)]]),items:[]}
    assert.equal(useTarget(p,state).open,true)
    assert.equal(s.name,shop.name)
    const food=s.type==='food'
    w.act(p.id,'buy',food?'med':'armor')
    assert.equal(p.money,food?910:820)
    assert.equal(food?p.hp:p.armor,100)
    w.act(p.id,'rob')
    assert.equal(s.robber,p.id)
  }
})

test('Timer keys preserve all 1,988 positions with former ammo replaced by aid and new pit and balcony caches respawn',()=>{
  const keys=supplyPoints.slice(0,1988).map(q=>q.type+' '+q.id+' '+q.tag).join(';')
  assert.equal(createHash('sha256').update(keys).digest('hex'),'a28285435877eb65a001e009a1469581b52168d310b5a2749aa03eeb4da91f5d')
  const caches=supplyPoints.filter(q=>q.tag==='arena')
  assert.equal(caches.length,8)
  for(const q of caches){
    const w=new World(),p=w.add('p','訪客')
    Object.assign(p,{x:q.x,z:q.z,y:q.y,hp:1})
    if(q.field==='ammo')p.inventory[q.targets[0]].reserve--
    stepSupplies(w)
    assert.equal(w.supplyTimers.get(q.id)?.nextAt,q.seconds,q.id)
    w.time=q.seconds
    stepSupplies(w)
    assert.equal(w.supplyTimers.has(q.id),false)
  }
})
