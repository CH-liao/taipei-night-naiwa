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
