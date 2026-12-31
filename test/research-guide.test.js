import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {guideText} from '../public/research-guide.js'
import {vehicleActionTarget} from '../public/rules.js'

// No goal coordinates or game state read for steering. Use the visible arrow
// and prompt, with a fixed northbound camera and a 200 ms reaction time.
for(const [name,x,y,z,id] of [
  ['east hangar',1718,0,-1444,'cclassified'],['inside north gate',1616,0,-1481,'cclassified'],
  ['north gate',1616,0,-1493,'cclassified'],['platform',-1530,.4,24,'cabyss'],
  ['mine',1516,0,-1444,'cclassified'],['drain',1560,0,-1393,'cclassified'],
  ['maintenance shaft',-1610,-43,78,'cabyss']
])test('Follow only the displayed instructions from '+name,()=>{
  const w=new World(()=>0,()=>.5),p=w.add('player','探索員')
  const yaw=Math.PI,steps=(n,i={})=>{while(n--){w.input(p.id,{yaw,...i});w.step(1/30)}}
  Object.assign(p,{x,y,z})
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
    }else if(arrow){
      const a=yaw-'↑↗→↘↓↙←↖'.indexOf(arrow)*Math.PI/4
      steps(6,{x:Math.sign(Math.round(Math.sin(a))),z:Math.sign(Math.round(Math.cos(a)))})
    }else steps(6)
  }
  assert.equal(p.vehicle,id,JSON.stringify([p.x,p.y,p.z,msg,actions.slice(-3)]))
  assert.ok(p.hp>0)
})
