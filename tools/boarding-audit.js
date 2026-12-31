// Local geometry probe. The model update and raycast run without a renderer.
import {pathToFileURL} from 'node:url'
import * as T from 'three'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {roadSpecs,craftSpecs,seatPose,nearestCar,entrySeat} from '../public/rules.js'
import * as boarding from '../public/boarding.js'
import {World} from '../sim.js'

export const allKinds=[...Object.keys(roadSpecs),...Object.keys(craftSpecs)]
const specFor=kind=>roadSpecs[kind]??craftSpecs[kind]
const round=x=>Math.round(x*100000)/100000
const vector=p=>p.toArray().map(round)
const defaultIntervals=125
const {transferPlan,transferPose}=boarding
const oldDoor=phase=>.17*Math.max(0,Math.min(1,(phase-.18)/.16,(.97-phase)/.13))

// Broad phase over contiguous triangles of rigid shells. The original
// Three.js mesh still does every narrow phase, including face orientation,
// indexed draw ranges, groups, and material side. --direct bypasses this.
const trees=new WeakMap()
function ranges(g){
  const {index,attributes:{position},drawRange:{start,count}}=g
  const old=trees.get(g)
  if(old&&old.position===position&&old.version===position.version&&old.index===index&&old.epoch===index?.version&&
    old.start===start&&old.count===count)return old.root
  const p=new T.Vector3()
  function branch(start,count){
    const box=new T.Box3()
    if(count<=96){
      for(let i=start;i<start+count;i++)box.expandByPoint(p.fromBufferAttribute(position,index?index.getX(i):i))
      return {box,start,count}
    }
    const half=3*Math.floor(count/6)
    const left=branch(start,half),right=branch(start+half,count-half)
    return {box:box.copy(left.box).union(right.box),left,right}
  }
  const root=branch(start,Math.min(count,(index?.count??position.count)-start))
  trees.set(g,{root,index,position,start,count,version:position.version,epoch:index?.version})
  return root
}

function sweep(){
  const inverse=new T.Matrix4(),bounds=new T.Box3(),point=new T.Vector3()
  function visit(node,m,ray,hits){
    if(!bounds.intersectsBox(node.box))return
    if(node.left){
      visit(node.left,m,ray,hits)
      visit(node.right,m,ray,hits)
    }else{
      m.geometry.setDrawRange(node.start,node.count)
      m.raycast(ray,hits)
    }
  }
  return (ray,last,current,meshes,hits)=>{
    for(const m of meshes){
      if(!m.layers.test(ray.layers))continue
      const g=m.geometry,{start,count}=g.drawRange
      if(m.isInstancedMesh||m.isSkinnedMesh||g.morphAttributes.position||start%3||count%3||m.raycast!==T.Mesh.prototype.raycast){
        m.raycast(ray,hits)
        continue
      }
      inverse.copy(m.matrixWorld).invert()
      bounds.makeEmpty().expandByPoint(point.copy(last).applyMatrix4(inverse))
        .expandByPoint(point.copy(current).applyMatrix4(inverse)).expandByScalar(1e-6)
      try{visit(ranges(g),m,ray,hits)}finally{g.setDrawRange(start,count)}
    }
    hits.sort((a,b)=>a.distance-b.distance)
  }
}

function probes(actor,parts){
  const points=[]
  function add(name,node,x=0,y=0,z=0){
    if(name==='head'||parts===true||parts?.includes?.(name))
      points.push([name,node,new T.Vector3(),new T.Vector3(x,y,z)])
  }
  const find=name=>actor.getObjectByName(name)
  add('head',find('head'))
  if(!parts)return points
  const helmet=find('helmet'),face=find('ox-face')
  // The shell crown and horn tips come from the fitted helmet geometry
  // and the endpoints of the ox-head.js parametric horn, respectively.
  add('helmet',helmet,0,.2615,-.019)
  add('visor',helmet,0,.089-.0455*Math.sin(.135),.182+.0455*Math.cos(.135))
  for(const side of ['left','right']){
    const sign=side==='left'?-1:1
    add(side+'Horn',face,sign*.252,.311,-.003)
    add(side+'Elbow',find(side+'Fist').parent)
    for(const name of ['Fist','Knee','Foot'])add(side+name,find(side+name))
    add(side+'Sole',find(side+'Sole'),0,-.5,0)
    // Extremal underside vertices in ox-body.js (normalised sole frame).
    add(side+'Toe',find(side+'Sole'),sign*.12070454,-.5,.49761838)
    add(side+'Heel',find(side+'Sole'),0,-.5,-.5)
  }
  if(Array.isArray(parts))for(const part of parts){
    if(!points.some(([name])=>name===part))throw Error('Unknown probe '+part)
  }
  return points
}

function contact(h,part,i,frame,door){
  const m=h.object,g=m.geometry,face=h.face
  const matrix=m.matrixWorld.clone()
  if(h.instanceId!=null){
    const local=new T.Matrix4()
    m.getMatrixAt(h.instanceId,local)
    matrix.multiply(local)
  }
  // A frame and a door can share vertices. Only referenced triangles
  // contribute to the reported part bounds.
  const box=ranges(g).box.clone().applyMatrix4(matrix)
  const size=box.getSize(new T.Vector3())
  const mat=Array.isArray(m.material)?m.material[face.materialIndex]:m.material
  const path=[]
  for(let o=m;o;o=o.parent)path.unshift(o.name||o.type+'['+(o.parent?.children.indexOf(o)??0)+']')
  return {part,i,phase:round(frame.phase),door:round(door),distance:round(h.distance),at:vector(h.point),
    name:m.name,path:path.join('/'),type:m.type,geometry:g.type,instance:h.instanceId,
    material:mat.type,opacity:mat.opacity,center:vector(box.getCenter(new T.Vector3())),size:vector(size),
    volume:round(size.x*size.y*size.z),face:h.faceIndex,
    triangle:[face.a,face.b,face.c].map(k=>vector(m.getVertexPosition(k,new T.Vector3()).applyMatrix4(matrix))),
    tint:g.attributes.color?vector(new T.Vector3().fromBufferAttribute(g.attributes.color,face.a)):undefined}
}

function direction(v,foot,out,options){
  const steps=options.intervals??defaultIntervals
  if(!Number.isSafeInteger(steps)||steps<1)throw Error('Invalid interval count')
  const plan=transferPlan(v,options.seat??0,foot,out,0)
  if(plan.route&&options.bumper&&plan.route.bumper!==options.bumper)
    boarding.planDetour(plan,v,options.bumper)
  const dt=plan.duration/steps
  const driver={id:'solo',weapon:6,helmet:50,hp:100,age:0,pitch:0,action:out?'exit':'enter'}
  const model=makeCar(v.kind,3),actor=person(driver)
  const points=probes(actor,options.parts),cast=sweep()
  const ray=new T.Raycaster(),hits=[],meshes=[],intersections=[],current=new T.Vector3()
  const addMesh=o=>{if(o.isMesh)meshes.push(o)}
  const side=(plan.side>0?1:0)+(plan.seat>=2?2:0)
  const doorRemaining=options.legacy?oldDoor:boarding.doorRemaining??oldDoor
  let lowest=Infinity,segments=0
  const observed={lift:0,steps:0,hatch:0,hinge:0,ramp:0}
  try{
    for(let i=0;i<=steps;i++){
      const time=i*dt,frame=transferPose(plan,v,time),phase=frame.phase
      const remaining=doorRemaining(phase,v.kind)
      v['door'+side]=remaining
      v['limit'+side]=1.31
      if(!options.legacy)v.boarding={phase,side:plan.side,seat:plan.seat,style:plan.style}
      model.position.copy(v)
      model.rotation.y=v.yaw
      model.userData.update(v,time,dt,3)
      model.updateMatrixWorld(true)
      actor.position.copy(frame)
      actor.rotation.y=frame.yaw
      actor.userData.update({...driver,...frame,transfer:plan,transferPose:frame},time,dt)
      actor.updateMatrixWorld(true)
      meshes.length=0
      model.traverseVisible(addMesh)
      if(!meshes.length)throw Error('Empty model '+v.kind)
      if(meshes.some(m=>m.parent?.name==='boardingLift'))observed.lift++
      if(meshes.some(m=>m.parent?.name==='boardingSteps'))observed.steps++
      if(meshes.some(m=>m.name.endsWith('Hatch')))observed.hatch++
      if(meshes.some(m=>m.parent?.name==='door'+side||m.name==='door'+side))observed.hinge++
      if(meshes.some(m=>m.name==='ramp'))observed.ramp++
      for(const [part,node,last,offset] of points){
        current.copy(offset).applyMatrix4(node.matrixWorld)
        if(!Number.isFinite(current.x+current.y+current.z))throw Error(v.kind+' '+part+' '+i)
        if(/Sole|Toe|Heel/.test(part))lowest=Math.min(lowest,current.y)
        if(i&&current.distanceToSquared(last)>1e-18){
          segments++
          ray.ray.origin.copy(last)
          ray.ray.direction.subVectors(current,last)
          ray.far=ray.ray.direction.length()
          ray.ray.direction.normalize()
          intersections.length=0
          if(options.direct)ray.intersectObjects(meshes,false,intersections)
          else cast(ray,last,current,meshes,intersections)
          for(const h of intersections)hits.push(contact(h,part,i,frame,remaining))
        }
        last.copy(current)
      }
    }
  }finally{
    model.userData.dispose?.()
    actor.userData.dispose()
  }
  return {hits,samples:steps+1,segments,style:plan.style,side:plan.side,observed,
    duration:plan.duration,bumper:plan.route?.bumper,
    parts:points.map(a=>a[0]),lowest:Number.isFinite(lowest)?round(lowest):undefined}
}

function delivered(kind){
  const w=new World(),p=w.add('solo','試駕')
  const v=w.act(p.id,'callCraft',kind),event=w.events.findLast(e=>e.type==='craftDelivery')
  if(!event||!v)throw Error('No delivery '+kind)
  const {x,y,z}=event,foot={x,y,z,yaw:Math.atan2(v.x-x,v.z-z)}
  Object.assign(p,foot)
  if(!w.free(p,foot)||nearestCar(p,w.vehicles,w.craft,w.players)!==v)throw Error('Unreachable marker '+kind)
  w.act(p.id,'enter')
  if(p.transfer?.id!==v.id||p.transfer.seat!==0)throw Error('No driver transfer at marker '+kind)
  return {foot,place:{x:v.x,y:v.y,z:v.z,yaw:v.yaw},bumper:p.transfer.route?.bumper}
}

export function auditBoarding(kind,options={}){
  const spec=specFor(kind)
  if(!spec)throw Error('Unknown vehicle '+kind)
  const seat=options.seat??(options.ramp?6:0)
  if(!Number.isInteger(seat)||seat<0||seat>=spec.seats)throw Error('Unknown seat '+kind+' '+seat)
  const site=options.reachable?delivered(kind):null
  if(site&&seat===0)options={...options,bumper:site.bumper}
  const v={kind,id:'v1',x:0,y:0,z:144,yaw:0,hp:spec.hp,mode:false,deploy:0,grounded:true,
    speed:0,spin:0,steer:0,lateral:0,vy:0,rpm:0,pitch:0,bank:0,turret:0,elevation:0,seats:[],
    ...site?.place,...options.vehicle}
  if(options.ramp){
    if(kind!=='apc'||seat<2||site||options.foot||options.vehicle)throw Error('Ramp requires APC rear seats at the test site')
    Object.assign(v,{mode:true,deploy:1,seats:Array.from({length:spec.seats},(_,j)=>j>seat?'npc'+j:null)})
  }
  const end=seatPose(v,seat),side=options.side??Math.sign(end.x||1)
  if(side!==1&&side!==-1)throw Error('Unknown side '+side)
  let foot=options.foot??site?.foot??{x:side*((kind==='frigate'||kind==='hive'||kind==='skyfort')?spec.w/2+1.25:Math.min(3.8,spec.w/2+1.25)),y:0,z:end.z,yaw:-side*Math.PI/2}
  if(options.ramp){
    foot={x:side*.46,y:0,z:v.z-spec.d/2-.88,yaw:0}
    const players=new Map()
    if(nearestCar(foot,[v],[],players,'passenger')!==v||entrySeat(foot,v,players,'passenger')!==seat)
      throw Error('Unreachable ramp seat '+seat)
  }
  const exitFoot=options.ramp?{...foot,z:v.z-spec.d/2-2.16}:foot
  const lateral=(foot.x-v.x)*Math.cos(v.yaw)-(foot.z-v.z)*Math.sin(v.yaw)
  const approach=Math.abs(lateral)>.12?Math.sign(lateral):0
  return {kind,seat,approach,foot,exitFoot,end,enter:direction({...v},foot,false,options),exit:direction({...v},exitFoot,true,options)}
}

// Roll up repeated contacts without dropping a mesh, direction or probe.
export function contactSummary({enter,exit}){
  const groups=new Map()
  for(const [direction,d] of Object.entries({enter,exit}))for(const {part,path,phase} of d.hits){
    const key=part+' '+path
    if(!groups.has(key))groups.set(key,{part,path,enter:0,exit:0,first:phase,last:phase})
    const group=groups.get(key)
    group[direction]++
    group.first=Math.min(group.first,phase)
    group.last=Math.max(group.last,phase)
  }
  return [...groups.values()]
}

// Print both data tables from docs/boarding-verification.md. Run every
// case in this process so edits during a sweep cannot mix model revisions.
function reportTable(kinds){
  const totals=()=>({cases:0,hits:[0,0,0,0]})
  const sides=totals(),deliveries=totals(),ramp=totals(),rows=[]
  function count(kind,options,total,model){
    const {enter,exit}=auditBoarding(kind,{...options,parts:true})
    for(const row of [total,model]){
      if(!row)continue
      row.cases++
      for(const d of [enter,exit])for(const {part} of d.hits){
        const key=/head|helmet|visor|Horn/.test(part)?0:/Fist|Elbow/.test(part)?1:/Knee|Foot/.test(part)?2:3
        row.hits[key]++
      }
    }
  }
  for(const kind of kinds){
    const model=totals(),marker=totals()
    count(kind,{reachable:true},deliveries,marker)
    for(let seat=0;seat<specFor(kind).seats;seat++){
      for(const side of [-1,1])count(kind,{seat,side},sides,model)
      if(kind==='apc'&&seat>=2)count(kind,{seat,ramp:true},ramp)
    }
    rows.push([kind,model.cases,...model.hits,marker.hits.join(' / ')])
  }
  const print=row=>console.log('| '+row.join(' | ')+' |')
  print(['測試','組數','頭部五點','肘與拳','膝與踝','鞋底、趾、跟'])
  print(['---','---:','---:','---:','---:','---:'])
  for(const [name,row] of [['逐座兩側',sides],['駕駛座交付點',deliveries],['APC 尾門',ramp]])
    if(row.cases)print([name,row.cases,...row.hits])
  console.log()
  print(['車款','兩側組數','頭部五點','肘與拳','膝與踝','鞋底、趾、跟','交付點四組'])
  print(['---','---:','---:','---:','---:','---:','---:'])
  for(const row of rows)print(row)
}

function run(args){
  const selected=args.filter(a=>!a.startsWith('--'))
  if(args.includes('--table')&&args.length===selected.length+1)
    return reportTable(selected.length?selected:allKinds)
  const flags=['--parts','--reachable','--legacy','--direct','--ramp','--all-seats','--both-sides','--strict','--summary','--json','--details','--contacts']
  for(const arg of args)if(arg.startsWith('--')&&!flags.includes(arg)&&!/^--(seat|side|parts|intervals)=.+/.test(arg))
    throw Error('Unknown option '+arg)
  const ramp=args.includes('--ramp')
  const kinds=selected.length?selected:ramp?['apc']:allKinds
  for(const kind of kinds)if(!allKinds.includes(kind))throw Error('Unknown vehicle '+kind)
  const options={parts:args.includes('--parts')||args.find(a=>a.startsWith('--parts='))?.slice(8).split(','),
    intervals:Number(args.find(a=>a.startsWith('--intervals='))?.slice(12)??defaultIntervals),
    reachable:args.includes('--reachable'),legacy:args.includes('--legacy'),direct:args.includes('--direct'),ramp}
  const seat=Number(args.find(a=>a.startsWith('--seat='))?.slice(7)??(ramp?6:0))
  const summary=args.includes('--contacts')
  const details=args.includes('--details')||selected.length===1&&!args.includes('--summary')&&!summary
  const touched=[]
  const sides=args.includes('--both-sides')?[-1,1]:[args.find(a=>a.startsWith('--side='))?.slice(7)]
  if(sides[0]!=null&&options.reachable)throw Error('A delivery marker determines the approach side')
  const jobs=kinds.flatMap(k=>args.includes('--all-seats')?Array.from({length:specFor(k).seats},(_,j)=>[k,j]).slice(ramp?2:0):[[k,seat]])
  for(const [kind,i] of jobs)for(const side of sides){
    const result=auditBoarding(kind,{...options,seat:i,side:side==null?undefined:Number(side)})
    const a=result.enter.hits,b=result.exit.hits
    const label=kind+(i?'#'+i:'')+(side==null?'':side>0?'+':'-')
    if(a.length+b.length)touched.push(label)
    if(!args.includes('--json'))console.log(label,a.length,b.length,[...new Set([...a,...b].map(h=>h.part))].join(','))
    if(summary)console.log(JSON.stringify({label,contacts:contactSummary(result)}))
    else if(details||args.includes('--json'))console.log(JSON.stringify(result))
  }
  if(!args.includes('--json'))console.log('Crossings',touched.length+'/'+(jobs.length*sides.length),touched.join(','))
  if(args.includes('--strict')&&touched.length)process.exitCode=1
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run(process.argv.slice(2))
