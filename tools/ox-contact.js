// Offline rig replay. Use --base with an unmodified checkout under evidence/baseline.
// Coordinates in metres, slide in mm per rendered frame. Do not select a
// different toe halfway through a pair or omit the transition onto/off a pad.
import {Vector3} from 'three'
import {writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const base=process.argv.includes('--base')
const source=base?'../evidence/baseline/public/':'../public/'
const {person}=await import(source+'people.js')
const {advanceStride,heldClip,supportPoint}=await import(source+'stance.js')
const {ground}=await import(source+'map.js')
const {weapons}=await import(source+'arsenal.js')

const routes={
  walk:[0,4.5],reverse:[0,-4.5],left:[-4.5,0],right:[4.5,0],diagonal:[3.182,3.182],
  aim:[0,2.7],sprint:[0,7.5],crouch:[0,2.2],turn:[0,4.5],brake:[0,7.5],
  airport:[0,-2.7,323,-679],hill:[2.7,0,605,601],parking:[0,-4.5,720,-206],underpass:[0,4.5,96,-567]
}
const pads=[[-.0825,-.085],[.0825,-.085],[-.0825,.211],[.0825,.211]]
function percentile(a,q){
  return a[Math.floor((a.length-1)*q)]
}
export function replay(route,hz=60,record){
  const [u,v,x=0,z=120]=routes[route],dt=1/hz
  const s={id:'solo',x,y:ground(x,z,0),z,hp:100,yaw:0,pitch:0,action:'walk',weapon:5,age:0}
  const model=person(s),node=name=>model.getObjectByName(name)
  const feet=['leftFoot','rightFoot'].map(node),slips=[]
  let last,penetration=0,peakLift=0,strikes=0,grip=0,maxHip=0,minHip=2
  const frames=Math.round((route==='airport'?2.9:4)*hz)
  for(let i=0;i<frames;i++){
    const t=i*dt
    s.yaw=route==='turn'?t*1.2:0
    const speed=route==='brake'?(t<1.5?1:t<2?0:t<3.5?-1:0):1
    s.x+=(u*Math.cos(s.yaw)+v*Math.sin(s.yaw))*speed*dt
    s.z+=(v*Math.cos(s.yaw)-u*Math.sin(s.yaw))*speed*dt
    s.y=ground(s.x,s.z,s.y)
    s.speed=Math.hypot(u,v)*Math.abs(speed)
    s.aim=route==='aim'
    s.crouch=route==='crouch'
    s.action=t<1?'walk':t<2?'shoot':'reload'
    s.reload=t<2?0:Math.max(0,weapons[s.weapon].reload-(t-2))
    s.age=t<1?t:t<2?(t-1)%weapons[s.weapon].rate:t-2
    advanceStride(s,dt)
    model.position.copy(s);model.rotation.y=s.yaw
    const {step}=model.userData.update(s,t,dt)
    model.updateMatrixWorld(true)
    const points=feet.flatMap(b=>pads.map(([x,z])=>{
      const p=new Vector3(x,-.089,z).applyMatrix4(b.matrixWorld)
      p.gap=p.y-ground(p.x,p.z,s.y)
      return p
    }))
    const tool=node('held'),palm=tool.worldToLocal(node('rightFist').getWorldPosition(new Vector3()))
    grip=Math.max(grip,palm.distanceTo(supportPoint(heldClip(s))),tool.worldToLocal(node('leftFist').getWorldPosition(new Vector3())).length())
    const hip=node('hips').position.y
    const low=Math.min(...points.map(p=>p.gap))
    let slip=Infinity
    if(last&&s.speed)for(const [j,q] of points.entries()){
      const p=last[j]
      if(p.gap<.001&&q.gap<.001)slip=Math.min(slip,1000*Math.hypot(q.x-p.x,q.z-p.z))
    }
    if(t>=.5){
      if(Number.isFinite(slip))slips.push(slip)
      maxHip=Math.max(hip,maxHip);minHip=Math.min(hip,minHip)
    }
    penetration=Math.max(penetration,-low)
    peakLift=Math.max(peakLift,low)
    if(step)strikes++
    record?.push([route,hz,i,t,s.x,s.y,s.z,s.yaw,s.gaitPhase,hip,step,Number.isFinite(slip)?slip:'',...points.flatMap(p=>[p.x,p.y,p.z,p.gap])])
    last=points
  }
  model.userData.dispose()
  slips.sort((a,b)=>a-b)
  return {route,hz,frames,strikes,pairs:slips.length,p50:percentile(slips,.5),p95:percentile(slips,.95),
    max:slips.at(-1),penetration,peakLift,grip,hipRange:maxHip-minHip}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dest='evidence/ox/'+(base?'before':'after')
  mkdirSync('evidence/ox',{recursive:true})
  const rows=[['route','hz','frame','seconds','x','y','z','yaw','phase','pelvis','strike','slipMm',
    ...Array.from({length:8},(_,i)=>['x','y','z','gap'].map(c=>'pad'+i+c)).flat()]]
  const summary=[]
  for(const route of Object.keys(routes))for(const hz of [15,24,30,60,90,120])summary.push(replay(route,hz,rows))
  writeFileSync(dest+'.json',JSON.stringify(summary,null,2)+'\n')
  writeFileSync(dest+'.csv',rows.map(r=>r.map(n=>typeof n==='number'?+n.toFixed(7):n).join(',')).join('\n')+'\n')
  console.table(summary.filter(r=>r.hz===60).map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(4):v]))))
}
