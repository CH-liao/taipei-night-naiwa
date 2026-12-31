import assert from 'node:assert/strict'
import test from 'node:test'
import {navigate,parkedCraft,flightFloor,craftBlocked} from '../public/flight.js'
import {craftSpecs} from '../public/rules.js'
import {flies} from '../public/flight-input.js'
import {postImpact} from '../public/road-step.js'
import {dashLimit} from '../public/dash-speed.js'
import {taipei101,podium101,signalPosts,spawns,walls,breakawayPost} from '../public/map.js'
globalThis.Path2D=class {rect(){}}
const {summonedPins,mapPlayers}=await import('../public/atlas.js')
delete globalThis.Path2D

const craft=(kind,data={})=>Object.assign(parkedCraft({kind,x:360,z:-1445,yaw:0},1),
  {grounded:false,y:14,vy:-1,rpm:1,spoolActive:true,ignition:true,gear:1},data)
const dt=1/30
for(const kind of Object.keys(craftSpecs).filter(flies)){
  test(kind+' lands once on a flat rooftop, retaining landing severity',()=>{
    const v=craft(kind),hits=[]
    assert.equal(flightFloor(v),12)
    for(let i=0;i<90&&!v.grounded;i++)
      navigate(v,{x:0,z:0,flight:true,crouch:true},dt,[],(a,b,t)=>hits.push(t),()=>true)
    assert.ok(v.grounded&&!craftBlocked(v,[]))
    assert.equal(v.y,12)
    assert.equal(hits.length,1)
    assert.ok(hits[0]?.landing)
    if(kind==='jet')assert.ok(hits[0].damage>0)
    if(kind==='gunship')assert.equal(hits[0].damage,0)
  })
}
test('multi-level support, unsupported eaves, aerials, hard touchdown and takeoff',()=>{
  const v=craft('gunship',{x:64.5,z:31.5,y:30.745})
  assert.ok(Math.abs(flightFloor(v)-28.745)<1e-6)
  assert.ok(craftBlocked({...v,x:78,z:-30,y:64.745},[]))
  assert.equal(flightFloor(craft('gunship',{y:8})),0)
  assert.equal(flightFloor(craft('gunship',{x:403.8})),0)
  const impact=craft('gunship',{y:12.2,vy:-26}),hits=[]
  navigate(impact,{crouch:true},dt,[],(a,b,t)=>hits.push(t),()=>true)
  assert.equal(hits[0].landing,'crash')
  assert.equal(impact.y,12)
  const parked=craft('heli',{y:12,vy:0,grounded:true})
  for(let i=0;i<25;i++)navigate(parked,{jump:true},dt,[],()=>assert.fail(),()=>true)
  assert.ok(!parked.grounded&&parked.y>14)
  const side=craft('heli',{x:313.24,y:8,vy:0,yaw:Math.PI/2,speed:34})
  navigate(side,{z:1,flight:true},dt,[],()=>{},()=>true)
  assert.ok(side.speed<0&&side.x<=313.3&&side.y<9)
})
test('Songshan fence blocks aircraft below 26.8 but leaves clear air, gates and the stair gap',()=>{
  for(const [x,z] of [[400,-982],[250,-802],[1464,-900],[988,-710],[700,-679.6]]){
    const pack=craft('jetpack',{x,z,y:26.7})
    assert.ok(craftBlocked(pack,[]))
    assert.ok(!craftBlocked({...pack,y:26.9},[]))
  }
  for(const x of [260,323,950])assert.ok(!craftBlocked(craft('jetpack',{x,z:-679.6,y:2}),[]))
})
test('101 podium supports the tower without blocking the crossing, signals or spawns',()=>{
  const {x,z,base,roof,tip,width}=taipei101
  assert.deepEqual([x,z,base,roof,tip,width],[528,-131,22,214,236,23.6])
  const tower=walls.filter(w=>w.x===x&&w.z===z)
  assert.equal(tower.filter(w=>w.base>=base&&w.w===width&&w.d===width).length,8)
  assert.equal(podium101[0].w,width)
  let level=0,prev=width
  for(const tier of podium101){
    assert.ok(walls.filter(w=>w.facade===tier).length===4&&tier.noLanding)
    assert.equal(tier.base,level)
    assert.equal(tier.w,tier.d)
    assert.ok(tier.w<=prev&&tier.w>=width*.91)
    level+=tier.h;prev=tier.w
  }
  assert.equal(level,base)
  assert.ok(z+width/2<=-96-6.5-1.5)
  for(const a of [...signalPosts,...spawns])
    assert.ok(Math.max(Math.abs(a.x-x),Math.abs(a.z-z))>width/2+1)
  for(const a of walls)if(!tower.includes(a)&&a.facade?.x!==x&&a.site!=='tower'&&a.base<base)
    assert.ok(Math.abs(a.x-x)>=(width+a.w)/2||Math.abs(a.z-z)>=(width+a.d)/2)
  assert.equal(Math.max(...tower.map(w=>w.base+w.h)),tip)
  const pad=craft('jetpack',{x:x+10,z,y:roof+2})
  assert.equal(flightFloor(pad),roof)
  assert.ok(!craftBlocked({...pad,y:roof},[]))
})
for(const [kind,km,peak] of [['heli',180,260],['gunship',225.5,313.5],['jetpack',120,200]]){
  test(kind+' absolute horizontal limit, stock, tuned, nitro and lateral input',()=>{
    for(const mod of [0,2]){
      const v=craft(kind,{y:80,mod,kit:mod?2048:0,vy:0})
      for(let n=0;n<250;n++){
        const boost=n>=180
        Object.assign(v,{x:360,z:-1445})
        navigate(v,{z:1,x:boost?.72:0,flight:true,sprint:boost,nitro:boost,jump:boost,crouch:boost},dt,[],()=>assert.fail(),()=>true)
        const cap=km+(peak-km)*(v.boost?1:(v.boostFade||0)/.38)
        const actual=Math.hypot(v.speed,v.lateral)*3.6
        assert.ok(actual<=cap+1e-6)
        assert.ok(Math.abs(dashLimit(v,true)*3.6-cap)<1e-6)
        if(n===198)assert.ok(Math.abs(actual-peak)<.01)
        if(n===179)assert.ok(Math.abs(v.speed*3.6-km)<.001)
      }
      assert.equal(Math.round(dashLimit(v,true)*3.6),Math.round(km))
    }
  })
}
test('low aircraft break the actual signal, with no second contact or wall on replay',()=>{
  const p=breakawayPost('s0')
  for(const kind of ['ufo','ufo2','hive','heli','gunship','hoverbike','jetpack']){
    const v=craft(kind,{x:p.x,z:p.z-craftSpecs[kind].d/2-.32,y:1,speed:15,vy:0})
    const poles=new Map(),events=[]
    const post=h=>postImpact(v,poles,(_,b,vel)=>{events.push(b.id);poles.set(b.id,true);assert.ok(vel.z>0)},h)
    for(let i=0;i<3;i++)navigate(v,{z:1,flight:true},dt,[],()=>assert.fail(kind),()=>!post(),poles,post)
    // The rounded nose reaches the near post first, not both corners of the bounding box.
    assert.deepEqual(events,['s0'])
    assert.ok(!craftBlocked(v,[],poles))
    const h={signal:'s0',nx:0,nz:-1,depth:.01}
    for(const o of [{speed:0},{speed:0,lateral:20},{y:8}]){
      postImpact({...v,...o},new Map(),()=>assert.fail('no inward contact'),h)
    }
  }
})
test('map pin follows my two active slots and drops a destroyed, replaced or recalled hull',()=>{
  const me={id:'p'},v={kind:'gt1',id:'a',owner:'p',hp:10,summoned:true,x:1,z:2}
  const plane={...v,id:'b',kind:'jet',x:800}
  const state={vehicles:new Map([['a',v],['public',{...v,summoned:false}]]),
    craft:new Map([['b',plane],['other',{...plane,owner:'q'}]])}
  const pins=()=>summonedPins(state,me)
  assert.deepEqual(pins().map(p=>p.icon),['✈','車'])
  plane.x=990;plane.seats=[]
  assert.equal(pins()[0].x,990)
  plane.destroyed=true
  assert.deepEqual(pins().map(p=>p.id),['a'])
  state.vehicles.clear()
  state.craft.set('c',{...v,id:'c',kind:'ufo'})
  assert.deepEqual(pins().map(p=>p.icon),['碟'])
  state.craft.clear()
  assert.equal(pins().length,0)
})

test('both maps track distant strangers and occupied land and air vehicles, excluding dead and offline peers',()=>{
  const players=new Map(['self','far','dead','away','pilot','driver'].map(id=>[id,{id,hp:id==='dead'?0:100,x:600,z:-920}]))
  players.get('pilot').vehicle='air'
  players.get('driver').vehicle='car'
  const state={players,vehicles:new Map([['car',{x:25,z:30}]]),craft:new Map([['air',{x:41,z:80}]])}
  const room={online:['self','far','dead','driver','pilot']}
  assert.deepEqual(mapPlayers(players.get('self'),room,state).map(p=>[p.id,p.x,p.z]),[
    ['far',600,-920],['pilot',41,80],['driver',25,30]])
})
