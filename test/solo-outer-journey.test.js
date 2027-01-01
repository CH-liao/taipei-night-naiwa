import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {stopAt} from '../public/exploration.js'
import {moveBody} from '../public/rules.js'
import {parkedCraft,navigate} from '../public/flight.js'
import {baseGates,baseBoundary} from '../public/songshan-perimeter.js'
import {sailings,passage,boatPose,deckHand,armClearance,diveLimit} from '../public/river-traffic.js'
import {clearAscent} from '../scenic-crew.js'
import {crawl} from '../public/kraken.js'
import {craftTune,seaFloor} from '../public/fleet-craft-physics.js'
import {route} from '../public/navigation.js'
import {outings} from '../public/trail-stops.js'

test('fighting aircraft take 85% of original runway time and build lift progressively',()=>{
  for(const [kind,original] of Object.entries({jet:481,stealth:523,mirage:513,vtol:460})){
    const v=parkedCraft({kind,x:300,z:-940,yaw:Math.PI/2},0)
    let to,lift
    for(let i=1;i<=660;i++){
      navigate(v,{flight:true,jump:true,z:1},1/120,[],()=>{},()=>true)
      if(!to&&v.speed>=200/3.6)to=i
      if(!lift&&!v.grounded){lift=i;assert.ok(v.vy<1)}
      if(i===lift+60)assert.ok(v.y>.9&&v.y<1.5)
    }
    assert.ok(lift&&Math.abs(to-original*.85)<=1,kind+' '+to)
  }
})
test('inverter reaches 145% cruise, and responds to a turn and release',()=>{
  const v=parkedCraft({kind:'invert',x:340,y:30,z:-940,yaw:Math.PI/2},0)
  v.grounded=false
  const run=(frames,x)=>{for(let i=0;i<frames;i++)navigate(v,{flight:true,z:1,x},1/30,[],()=>{},()=>true)}
  run(30,0);assert.ok(v.speed>30)
  run(60,0);assert.ok(Math.abs(v.speed-51*1.45)<1e-5)
  run(9,1);assert.ok(v.spin< -1.6)
  run(9,0);assert.ok(Math.abs(v.spin)<.05)
})
test('base walls block every span, gate centres and armory navigation remain clear',()=>{
  const clear=(x,z)=>moveBody({x,y:0,z},0,0,.48,1.75)
  for(const [x,z,u,v] of baseBoundary){
    const n=Math.ceil(Math.hypot(x-u,z-v))
    for(let i=0;i<=n;i++)assert.ok(!clear(x+(u-x)*i/n,z+(v-z)*i/n))
  }
  for(const {x,z} of baseGates)assert.ok(clear(x,z),x+' '+z)
  for(const goal of [...outings,{x:1600,z:-884,y:0}]){
    const p=route({x:16,z:-8,y:0},goal).at(-1)
    assert.ok(Math.hypot(goal.x-p.x,goal.z-p.z)<.1,goal.label)
  }
})
test('stationary drain swimmer retains position without input, then climbs out',()=>{
  const w=new World(),p=w.add('drain','drain')
  Object.assign(p,{x:1554,z:-1393,y:-8})
  for(let j=0;j<5;j++)w.step(1/30)
  assert.ok(p.swimming&&p.x===1554&&p.z===-1393&&Number.isFinite(p.yaw))
  for(let j=0;j<80;j++){w.input(p.id,{x:-1});w.step(1/30)}
  assert.ok(p.x<1549&&!p.swimming&&p.y===-8)
  const lift={hp:100,x:1560,y:-26,z:-1407}
  assert.notEqual(stopAt(lift).y,-65)
  assert.equal(stopAt({...lift,pass:true}).y,-65)
})
test('a surfacing Kraken waits for the sightseeing boat, carrying its passengers smoothly',()=>{
  for(const index of [0,2,17,29]){
    const lane=sailings[index],q=passage(lane,10),limit=lane.water.y-diveLimit
    const v=parkedCraft({kind:'kraken',x:q.x+.1,z:q.z,y:lane.water.y-11,yaw:0},1)
    let prev,emerged=false
    for(let j=290;j<=425;j++){
      const before={y:v.y}
      if(j>294)crawl(v,{jump:true},1/30,seaFloor(v),craftTune(v),1,()=>false,()=>{})
      const b={...boatPose(lane,j/30,[v],prev),time:j/30,limit}
      clearAscent([b],v,before)
      if(prev)for(const f of [p=>p,p=>deckHand(p,0),p=>deckHand(p,1)]){
        const a=f(b),c=f(prev)
        assert.ok(Math.hypot(a.x-c.x,a.z-c.z)<.51,index+' at '+j)
      }
      if(v.y>limit){
        assert.ok(Math.hypot(v.x-b.x,v.z-b.z)>=armClearance(b.size)-.002)
        emerged=true
      }
      prev=b
    }
    assert.ok(emerged,index+' must surface')
  }
})

import {exhibits,exhibitHint} from '../public/east-post.js'
import {galleryDisplay} from '../public/field-view.js'
test('East Guard: four independent rooms, actual E actions, local animated exhibits and one stamp',()=>{
  const w=new World(),p=w.add('visitor','地堡')
  const tick=n=>{for(let j=0;j<n;j++){w.input(p.id,{yaw:Math.PI});w.step(1/30)}}
  const seen=new Set()
  for(const i of [2,0,3,1]){
    const s=exhibits[i],q={x:s.x,y:-6,z:-714}
    assert.match(exhibitHint(q,0),/北牆/)
    while(q.z>s.z+.1)assert.ok(moveBody(q,0,-.1,.48,1.75))
    Object.assign(p,q,{vy:0,swimming:false,airborne:false})
    tick(18)
    assert.equal(stopAt(p)?.i,i)
    assert.match(exhibitHint(p,w.time),/^E /)
    w.act(p.id,'use')
    assert.equal(p.visit.rig,i)
    assert.ok(p.visit.bunker&(1<<i))
    const render=t=>{
      const a=[],b={add:(...values)=>a.push(values)}
      galleryDisplay(p.visit,t,p,{crates:b,rims:b})
      return a
    }
    const active=render(w.time+1)
    assert.notDeepEqual(active,render(w.time+.1))
    seen.add(JSON.stringify(active.map(row=>row.slice(3))))
    tick(95)
    assert.ok(exhibitHint(p,w.time).includes(s.first))
    w.act(p.id,'use');tick(94)
    assert.ok(exhibitHint(p,w.time).includes(s.second))
  }
  assert.equal(seen.size,4)
  assert.equal(p.stamps,1)
  assert.match(exhibitHint(p,w.time),/四室完成/)
  assert.equal(stopAt({...p,y:0})?.activity,undefined)
})

test('all 16 side displays offer optional clues without claiming a player loadout or blocking the lane',async()=>{
  const {postArt}=await import('../public/east-post-art.js')
  const {galleryRecord}=await import('../public/east-post.js')
  const captions=new Set(),notes=new Set(),profiles=new Set()
  for(const {x,i} of exhibits){
    for(const z of [-736,-753])for(const side of [-1,1]){
      const p={x:x+side*12,z,y:-6,hp:100}
      assert.ok(moveBody(p,0,0,.48,1.75))
      assert.match(exhibitHint(p,0),/展品筆記.*北牆/)
      assert.equal(stopAt(p),undefined)
      const [label,note]=galleryRecord(i,side,z),panels=[],profile=[]
      captions.add(label);notes.add(note)
      assert.ok(exhibitHint(p,0).includes(note))
      assert.ok(exhibitHint(p,0).includes(label))
      const part=(u,h,v,w,height,d)=>{
        assert.ok(Number.isFinite(u+h+v)&&Math.abs(u-x)-w/2>=13.45)
        assert.ok(Math.abs(v-z)+d/2<=5&&h+height/2< -1)
        profile.push([v-z,h,d,height].map(a=>a.toFixed(2)))
      }
      postArt({part:'rack',x:x+side*16,z,y:-6,i,side,label},{box:part,light:part,detail:part,round:part,panel:(...args)=>panels.push(args)})
      profiles.add(JSON.stringify(profile))
      assert.ok(Math.max(...profile.map(a=>+a[0]))-Math.min(...profile.map(a=>+a[0]))>5)
      assert.equal(panels[0][5],label)
      const offset=(panels[0][2]-z)*side,half=panels[0][3]/2
      assert.ok(offset-half>.8&&offset+half<5,'caption clears the centre and stays on the plinth')
      assert.equal(Math.sin(panels[0][6]),-side)
    }
  }
  for(const set of [captions,notes,profiles])assert.equal(set.size,16)
  const p={...exhibits[0]}
  assert.match(exhibitHint(p,0),/切換配裝展示/)
  p.visit={rig:0,bunker:1,activated:0}
  assert.match(exhibitHint(p,1),/切換展示/)
})
