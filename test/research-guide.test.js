import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {guideText,researchLiftHint} from '../public/research-guide.js'
import {vehicleActionTarget} from '../public/rules.js'
import {labHint} from '../public/eclipse.js'

// No goal coordinates or game state read for steering. Use the visible arrow
// and prompt, with a fixed northbound camera and a 200 ms reaction time.
for(const [name,x,y,z,id] of [
  ['east hangar',1718,0,-1444,'cclassified'],['inside north gate',1616,0,-1481,'cclassified'],
  ['north gate',1616,0,-1493,'cclassified'],['platform',-1530,.4,24,'cabyss'],
  ['mine',1516,0,-1444,'cclassified'],['drain',1560,0,-1393,'cclassified'],
  ['maintenance shaft',-1610,-43,78,'cabyss'],['roof',1550,22,-1421,'cclassified'],
  ['swim ladder',-1530,-1,15,'cabyss'],['dive',-1610,-1,53,'cabyss']
])test('Follow only the displayed instructions from '+name,()=>{
  const w=new World(()=>0,()=>.5),p=w.add('player','探索員')
  const yaw=Math.PI,steps=(n,i={})=>{while(n--){w.input(p.id,{yaw,...i});w.step(1/30)}}
  Object.assign(p,{x,y,z,swimming:y===-1})
  steps(4)
  let msg,actions=[]
  for(let i=0;i<720&&!p.vehicle;i++){
    const craft=new Map(w.craft.map(v=>[v.id,v]))
    const target=vehicleActionTarget(p,w.vehicles,w.craft,w.players)
    msg=guideText(p,w.time,craft,yaw,target||false)
    const key=msg.match(/　([EF])　/)?.[1]
    const arrow=msg.match(/[↑↗→↘↓↙←↖]/)?.[0]
    if(key){
      actions.push(msg)
      w.act(p.id,key==='F'?'enter':'use')
      steps(23)
    }else if(msg.includes('按住 W'))steps(6,{z:1})
    else if(arrow){
      const a=yaw-'↑↗→↘↓↙←↖'.indexOf(arrow)*Math.PI/4
      steps(6,{x:Math.sign(Math.round(Math.sin(a))),z:Math.sign(Math.round(Math.cos(a)))})
    }else steps(6)
  }
  assert.equal(p.vehicle,id,JSON.stringify([p.x,p.y,p.z,msg,actions.slice(-3)]))
  const v=w.craft.find(v=>v.id===id)
  if(id==='cabyss'){
    steps(150,{z:1})
    assert.ok(v.z>155)
  }else{
    w.act(p.id,'use')
    steps(37)
    assert.ok(v.y>0)
  }
  assert.equal(p.vehicle,id)
  assert.ok(p.hp>0)
})

test('early boarding while unlocking shows the countdown instead of rejecting credentials',()=>{
  for(const [x,y,z,bx,bz,expected] of [[1614,-65,-1444,1628,-1438.6,/解纜 · 8 秒/],[-1530,-43,94,-1461,125,/八臂解鎖 · 7 秒/]]){
    const w=new World(()=>0,()=>.5),p=w.add('player','探索員')
    Object.assign(p,{x,y,z,pass:true})
    w.step(1/30)
    w.act(p.id,'use')
    if(x<0)assert.match(w.events.at(-1).text,/等八臂解鎖/)
    Object.assign(p,{x:bx,z:bz})
    w.act(p.id,'enter')
    assert.ok(!p.vehicle)
    assert.match(w.events.at(-1).text,expected)
  }
})

test('expired badge, pod and closed gate each identify the next usable action',()=>{
  assert.match(labHint({hp:100,x:1586,y:7,z:-1437,nextLab:'badge',taskEnd:7},8),/讀取主管行程/)
  const p={hp:100,x:-1450,y:-43,z:135,kind:'kraken',vehicle:'cabyss',seat:0}
  const craft=new Map([['cabyss',{hatch:10}]])
  assert.match(guideText(p,9,craft,0),/W 前進/)
  assert.match(guideText(p,11,craft,0),/E　申請開啟/)
  for(const type of ['podReady','afloat'])assert.match(guideText({hp:100,transit:{type}},0),/逃生艙　E/)
})

test('returning to the director after gaining access cannot restart the timed badge run',()=>{
  const w=new World(()=>0,()=>.5),p=w.add('player','探索員')
  Object.assign(p,{x:1572,y:7,z:-1418,pass:true})
  w.step(1/30)
  w.act(p.id,'use')
  assert.ok(!p.nextLab&&p.pass)
  assert.match(w.events.at(-1).text,/已有 B4 權限/)
})

test('arrival hints distinguish leaving a lift from riding through the target floor',()=>{
  const lift={x:1560,z:-1407,y:14}
  assert.match(researchLiftHint({y:7},lift),/離梯.*續乘至 3F/)
  assert.equal(researchLiftHint({y:7,pass:true},lift),undefined)
  assert.match(researchLiftHint({y:-65,pass:true},{...lift,y:22}),/離梯.*屋頂/)
  assert.match(researchLiftHint({y:-43},null,['floor']),/離梯.*返回 B1/)
  assert.equal(researchLiftHint({y:-31},null,['floor']),undefined)
})

test('the moving turn marker never reports its look-ahead as the distance to the dock',()=>{
  const craft=new Map([['cabyss',{generation:1,hp:2400,x:-1455,y:-43,z:125}]])
  const p={x:-1530,z:94,y:-43,hp:100,clearance:1}
  for(const x of [-1530,-1525,-1515,-1490]){
    Object.assign(p,{x,z:x===-1530?94:100})
    const msg=guideText(p,2,craft,Math.PI,false)
    assert.ok(msg.endsWith(Math.ceil(Math.hypot(x+1461,p.z-125))+' m'),msg)
  }
  craft.get('cabyss').drain=5
  Object.assign(p,{vehicle:'cabyss',kind:'kraken',x:-1455,z:125})
  assert.match(guideText(p,3,craft,0),/排水離艇中/)
  assert.match(guideText(p,6,craft,0),/W 駛向南側船閘/)
})
