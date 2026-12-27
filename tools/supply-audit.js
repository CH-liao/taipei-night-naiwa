// Offline audit. No renderer, player accounts, sockets or running game required.
import fs from 'node:fs'
import { World } from '../sim.js'
import { stepSupplies } from '../supply-system.js'
import { supplyPoints, validSupplySite } from '../public/supply-points.js'
import { canReachSupply } from '../public/supply-access.js'
import { ground } from '../public/map.js'
import { movePlayer, supportHeight } from '../public/locomotion.js'
import { moveBody, vehicleContact } from '../public/rules.js'
import { stepSeconds } from '../public/sync.js'
import { streets, gap, project } from '../public/contracts.js'

const world=new World(),person=world.add('probe','勘查')
const cars=[...world.vehicles,...world.craft]
const failures=[],routes=[]
function *approaches(q) {
  if(q.tag==='roof'){
    yield [{x:514,z:-96,y:0},{x:514,z:-68,y:0}]
    return
  }
  if(q.access)yield [q.access]
  const sorted=streets.map(r=>({r,d:gap(project(q,r),q)}))
    .filter(a=>a.d<65).sort((a,b)=>a.d-b.d)
  for(const {r} of sorted.slice(0,10)){
    const near=project(q,r)
    for(const offset of [0,-4,4,-8,8,-16,16,-24,24]){
      const a=project({x:near.x+offset,z:near.z+offset},r)
      if(gap(q,a)<2)continue
      const y=ground(a.x,a.z,r.type==='bridge'||r.type==='express'?8:q.y)
      yield [{...a,y}]
    }
  }
}

// Use the same stride, step height, corner, vehicle and overhead collision
// as a walking player. Test a static scene with the initial parked fleet.
function walk(q,path){
  const p={...path[0],id:'probe',stamina:100,vy:0,hp:100}
  if(!moveBody(p,0,0,.34,1.83)||cars.some(v=>Math.abs(v.y-p.y)<1.5&&vehicleContact(v,p,.34)))return
  let metres=0,steps=0
  for(const goal of [...path.slice(1),q]){
    let d=gap(p,goal)
    for(let i=0;d>.16&&i<700;i++){
      const x=p.x,z=p.z
      movePlayer(p,{x:goal.x-p.x,z:goal.z-p.z},stepSeconds,[],cars)
      const distance=Math.hypot(x-p.x,z-p.z)
      if(distance<.002||p.airborne)return
      metres+=distance
      steps++
      d=gap(p,goal)
    }
    if(d>.16||Math.abs(p.y-goal.y)>.15)return
  }
  return {p,metres,steps}
}

function check(q){
  if(!validSupplySite(q)||Math.abs(supportHeight(q)-q.y)>.02)return '底面或空間'
  if(!canReachSupply({...q,hp:100},q,world))return '起始遮蔽'
  let result,path
  for(const candidates of approaches(q)){
    result=walk(q,candidates)
    if(result){path=candidates;break}
  }
  if(!result)return '步行'
  const {p,metres,steps}=result
  const a=person
  Object.assign(a,{x:p.x,y:p.y,z:p.z,hp:1,armor:0,helmet:0,weapon:2})
  a._.lastSupply=null
  a.inventory[2].reserve=0
  world.time+=31
  world.events.length=0
  stepSupplies(world)
  if(q.field==='ammo')world.act(a.id,'use')
  const event=world.events.filter(e=>e.type==='supply')
  if(event.length!==1||event[0].point!==q.id||!world.supplyTimers.has(q.id))return '拾取'
  routes.push({id:q.id,path,metres:+metres.toFixed(3),steps,gain:event[0].amount})
}
for(const q of supplyPoints){
  const error=check(q)
  if(error)failures.push({error,id:q.id,x:q.x,z:q.z,y:q.y,tag:q.tag})
}
const by=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,p=>p[key])).map(([id,a])=>[id,a.length]))
function distribution(data){
  data.sort((a,b)=>a-b)
  const at=q=>+data[Math.ceil(data.length*q)-1].toFixed(2)
  return {samples:data.length,median:at(.5),p90:at(.9),p95:at(.95),max:at(1)}
}
// Evaluate the true spacing along normal city streets from a fixed sampling
// interval. Distances here are 3D straight lines, not navigation estimates.
const roads=streets.filter(r=>!['hill','runway','express','taxiway','trail','bridge','apron','tunnel'].includes(r.type))
const samples=[]
for(const r of roads){
  const n=Math.max(1,Math.ceil(Math.hypot(r.x2-r.x1,r.z2-r.z1)/15))
  for(let i=0;i<n;i++){
    const x=r.x1+(i+.5)/n*(r.x2-r.x1),z=r.z1+(i+.5)/n*(r.z2-r.z1)
    const p={x,y:ground(x,z),z}
    if(!moveBody(p,0,0,.34,1.83))continue
    let hp=Infinity,armor=Infinity
    for(const q of supplyPoints){
      const d2=(p.x-q.x)**2+(p.z-q.z)**2+(p.y-q.y)**2
      if(q.field==='hp')hp=Math.min(d2,hp)
      if(q.field==='armor')armor=Math.min(d2,armor)
    }
    samples.push({hp:Math.sqrt(hp),armor:Math.sqrt(armor)})
  }
}
const summary={points:supplyPoints.length,byKind:by(supplyPoints,'type'),byDistrict:by(supplyPoints,'region'),
  byLocation:by(supplyPoints,'tag'),passes:routes.length,failures,
  testedWalkMetres:distribution(routes.map(r=>r.metres)),
  nearest3DMetres:{hp:distribution(samples.map(s=>s.hp)),armor:distribution(samples.map(s=>s.armor)),
    either:distribution(samples.map(s=>Math.min(s.hp,s.armor)))}}
console.log(JSON.stringify(summary,null,2))
if(process.argv.includes('--save')){
  const folder=process.env.ROUND_O?'evidence/review-o':'evidence/world-expansion'
  fs.mkdirSync(folder,{recursive:true})
  for(const [name,rows] of Object.entries({summary,points:supplyPoints,routes})){
    fs.writeFileSync(folder+'/supply-'+name+'.json',JSON.stringify(rows,null,2)+'\n')
  }
}
if(failures.length)process.exitCode=1
