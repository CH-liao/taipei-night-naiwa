import test from 'node:test'
import assert from 'node:assert/strict'
import {posterPlan} from '../public/research-walls.js'
import {buildSites,structureWalls} from '../public/site-layout.js'

test('44 distinct room-specific plates all have solid support clear of the door openings',()=>{
  const decor=[]
  buildSites(decor)
  const p=decor.flatMap(posterPlan)
  assert.equal(p.length,88)
  assert.equal(new Set(p.map(q=>q.spec[2])).size,44)
  for(const {x,y,z,face,w,label} of p){
    const dx=Math.sin(face),dz=Math.cos(face)
    for(const offset of [-.49,0,.49]){
      const u=x+offset*w*dz-.16*dx,v=z-offset*w*dx-.16*dz
      assert.ok(structureWalls.some(b=>Math.abs(b.x-u)<=b.w*.5&&Math.abs(b.z-v)<=b.d*.5&&
        b.base<=y&&b.base+b.h>=y),JSON.stringify({label,u,y,v}))
    }
  }
})

test('optics diagram clears cabinet handles and side walls fit between columns',()=>{
  const plan=posterPlan({id:'lab',x:1560,y:7,z:-1444})
  const screen=plan.find(q=>q.label==='光學實驗室'&&!q.face)
  assert.ok(screen.z> -1477.15&&screen.y-7-screen.w*272/1344>2.86)
  for(const q of plan.filter(q=>Math.abs(q.face)===Math.PI/2)){
    for(let i=-3;i<=3;i++)assert.ok(Math.abs(q.z-(-1444+i*10))>q.w/2+.2)
  }
})

test('a standing visitor can read both ends of the lobby and optical diagrams over the cabinets',()=>{
  for(const [floor,name,eyeX,aisle] of [[0,'接待大廳',1540,-1412.32],[7,'光學實驗室',1581,-1470]]){
    const screen=posterPlan({id:'lab',x:1560,y:floor,z:-1444}).find(q=>q.label===name&&Math.abs(Math.cos(q.face))>.9)
    for(const z of [aisle,aisle+4*Math.cos(screen.face)])for(const edge of [-.47,.47])for(const v of [.13,.84]){
      const tx=screen.x+screen.w*edge,ty=screen.y+screen.w*272/672*(.5-v)
      for(let i=0;i<200;i++){
        const x=eyeX+(tx-eyeX)*i/200,h=floor+1.48+(ty-floor-1.48)*i/200,d=z+(screen.z-z)*i/200
        assert.ok(!structureWalls.some(b=>Math.abs(b.x-x)<b.w/2&&Math.abs(b.z-d)<b.d/2&&h>b.base&&h<b.base+b.h),
          JSON.stringify({name,z,x,h,d}))
      }
    }
  }
})

test('valve wheel clears the flood diagram from the approach and each room has a complementary log',()=>{
  const decor=[]
  buildSites(decor)
  const plates=decor.flatMap(posterPlan)
  for(const label of new Set(plates.map(p=>p.label))){
    assert.deepEqual(plates.filter(q=>q.label===label).map(q=>q.log),[true,false])
  }
  const q=plates.find(q=>q.label==='故障分艙'&&q.z<92)
  const foot=q.y-q.w*272/1344
  const t=(86.91-84.798)/(q.z-84.798)
  assert.ok(-29.52+(foot+29.52)*t> -29.58+.48+.195)
})
