import {World} from '../sim.js'
import {gunPose,gunOf,hasSecondary,stations} from '../public/gunnery.js'
import {craftSpecs,roadSpecs} from '../public/rules.js'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const result=[]
const dt=1/30
for(const kind of Object.keys(stations))for(const coax of hasSecondary(kind)?[false,true]:[false]){
  const source=coax?kind+'-mg':kind
  for(const target of ['sedan','sport','semi','armored','tank']){
    const w=new World(),p=w.add('local','測試')
    const v=w.act(p.id,'callCraft',kind)
    Object.assign(v,{x:300,y:0,z:-940,yaw:Math.PI/2,coax,extension:1})
    w.board(p,v,0,true)
    const u=w.loanVehicle(target,{x:330,z:-940,y:0,yaw:0})
    assert.ok(u)
    w.vehicles=craftSpecs[kind]?[u]:[v,u]
    w.craft=craftSpecs[kind]?[v]:[]
    w.npcs=[]
    const gun=gunOf(v)
    let counts=0,losses=0,first=null,booms=0,frames=0
    for(let i=0;i<1800&&!u.destroyed;i++){
      const {joint}=gunPose(v)
      const yaw=Math.atan2(u.x-joint.x,u.z-joint.z)
      const pitch=Math.atan2(u.y+Math.min(.71,roadSpecs[target].height*.48)-joint.y,Math.hypot(u.x-joint.x,u.z-joint.z))
      w.input(p.id,{yaw,pitch,coax,fire:i>=24,seq:i+1})
      w.events=[];w.step(dt)
      for(const e of w.events){
        if(e.type==='mounted'){counts++;first??=i}
        if(e.type==='plate'&&e.target===u.id)losses++
        if(e.wreck===u.id)booms++
      }
      frames=i
    }
    const row={source,target,interval:gun.interval,clip:gun.interval?gun.clip:'unlimited',reload:gun.reload,shots:counts,hits:losses,explosions:booms,seconds:u.destroyed?+((frames-first)*dt).toFixed(3):null}
    result.push(row)
  }
}
mkdirSync('evidence/fleet-menu',{recursive:true})
writeFileSync('evidence/fleet-menu/fire.csv',[Object.keys(result[0]).join(','),...result.map(a=>Object.values(a).join(','))].join('\n')+'\n')
console.table(result.filter(a=>a.explosions!==1))
assert.ok(result.every(r=>r.explosions===1))
