import * as T from 'three'
import {hasAccess,accessAt} from './boarding-access.js'
import {boardingSteps} from './boarding-steps.js'

// Partition a closed shell at the hatch seams. Interpolate every attribute
// at the cut so paint, normals and UVs still meet when the panel closes.
// All triangles remain on the vehicle, either on the frame or on its door.
function split(source,planes){
  const pos=source.attributes.position,index=source.index
  const attributes=Object.values(source.attributes),names=Object.keys(source.attributes)
  const extra=attributes.map(()=>[]),body=[],panel=[]
  const get=(i,k,j)=>i<pos.count?attributes[k].getComponent(i,j):extra[k][(i-pos.count)*attributes[k].itemSize+j]
  const coord=attributes.indexOf(pos)
  const point=(a,b,u)=>{
    const id=pos.count+extra[coord].length/3
    for(let k=0;k<attributes.length;k++)for(let j=0;j<attributes[k].itemSize;j++){
      extra[k].push((1-u)*get(a,k,j)+u*get(b,k,j))
    }
    return id
  }
  function fan(poly,dest){
    for(let i=2;i<poly.length;i++)dest.push(poly[0],poly[i-1],poly[i])
  }
  const start=source.drawRange.start,end=Math.min(index?.count??pos.count,start+source.drawRange.count)
  for(let i=start;i<end;i+=3){
    const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2
    if(planes.lip&&[a,b,c].every(i=>Math.abs(pos.getX(i))>=planes.lip[0]&&pos.getY(i)<=planes.lip[1])){
      body.push(a,b,c)
      continue
    }
    let rejected=false
    for(const [axis,dir,limit] of planes){
      if(dir*pos.getComponent(a,axis)<limit&&dir*pos.getComponent(b,axis)<limit&&dir*pos.getComponent(c,axis)<limit){
        rejected=true
        break
      }
    }
    if(rejected){body.push(a,b,c);continue}
    let face=[a,b,c]
    for(const [axis,dir,limit] of planes){
      if(!face.length)break
      const inside=[],outside=[]
      let prev=face.at(-1),d0=dir*get(prev,coord,axis)-limit
      for(const v of face){
        const d=dir*get(v,coord,axis)-limit
        if((d>=0)!==(d0>=0)){
          const boundary=point(prev,v,d0/(d0-d))
          inside.push(boundary)
          outside.push(boundary)
        }
        ;(d>=0?inside:outside).push(v)
        prev=v
        d0=d
      }
      fan(outside,body)
      face=inside
    }
    fan(face,panel)
  }
  if(!panel.length)return null
  const frame=new T.BufferGeometry(),door=new T.BufferGeometry()
  for(const [k,attr] of attributes.entries()){
    const data=new Float32Array(attr.count*attr.itemSize+extra[k].length)
    if(!attr.normalized&&!attr.isInterleavedBufferAttribute)data.set(attr.array)
    else for(let i=0;i<attr.count;i++)for(let j=0;j<attr.itemSize;j++)data[i*attr.itemSize+j]=attr.getComponent(i,j)
    data.set(extra[k],attr.count*attr.itemSize)
    const shared=new T.BufferAttribute(data,attr.itemSize)
    frame.setAttribute(names[k],shared)
    door.setAttribute(names[k],shared)
  }
  frame.setIndex(body)
  door.setIndex(panel)
  return {frame,door}
}

// Recess into the fairing first on wide wings and low side pods.
const pocketDepth={gt1:-.38,b2:-.61,mirage:-.38,stealth:-.38}
const stepShape=new T.BoxGeometry(),alloy=new T.MeshStandardMaterial({color:0x475463,metalness:.45,roughness:.38})

function aperture(info,m){
  const {kind,side,x,y,z,span,edge,deck,mode}=info
  const cover=mode==='canopy'&&m.name==='glass'
  const inner=side*x>0?Math.min(side*x+.07,edge-.32):side*x-.14
  // Leave the track lip and the wheel skirt on the hull as hand/foot holds.
  const sill=info.climb?.brace&&info.climb.steps.at(-1)
  const bottom=cover?0:sill?sill.y+.012:Math.max(.07,deck-.052)
  const height=y+1.87
  const p=m.position
  const lip=cover?null:info.low
  const rear=lip?lip.back[2]+.035:-span,front=lip?lip.front[2]-.035:span
  const planes=[[1,1,bottom-p.y],[1,-1,p.y-height],[2,1,z+rear-p.z],[2,-1,p.z-z-front]]
  if(!cover)planes.push([0,side,inner-side*p.x])
  if(kind==='tank'||kind==='apc')planes.lip=kind==='tank'?[1.31,1.47]:[1.31,1.21]
  return planes
}

// Tie the moving glass to two fixed points on the rear frame. Choose
// endpoints on the cut triangles, not on the untrimmed geometry bounds.
function stays(panel){
  const g=panel.geometry,pos=g.attributes.position
  const aft=new T.Vector3(),up=new T.Vector3(0,1,0)
  let lowest=Infinity
  for(const i of g.index.array)lowest=Math.min(lowest,pos.getZ(i))
  return [-1,1].map(d=>{
    let best=-Infinity
    const anchor=new T.Vector3()
    for(const i of g.index.array){
      aft.fromBufferAttribute(pos,i)
      const score=d*aft.x-.52*aft.y-2.7*(aft.z-lowest)
      if(score>best){best=score;anchor.copy(aft)}
    }
    const bar=new T.Mesh(stepShape,alloy)
    bar.name='canopyStay'
    panel.add(bar)
    const vector=new T.Vector3()
    return open=>{
      vector.set(0,-1.28*open,.47*open)
      bar.position.copy(anchor).addScaledVector(vector,.5)
      bar.scale.set(.034,vector.length()+.03,.034)
      bar.quaternion.setFromUnitVectors(up,vector.normalize())
    }
  })
}

// Created only while an actual occupant is boarding. Each vehicle owns a
// short-lived copy of the cut indices. Cached closed shells are untouched.
export function equipAccess(root,kind){
  if(!hasAccess(kind))return root
  const {update,dispose}=root.userData
  const panels=new Map(),parts=[]
  const group=new T.Group()
  group.name='boardingEquipment'
  let moveEquipment,last
  function reset(){
    for(const data of panels.values())if(data){
      data.m.geometry=data.original
      data.mesh.removeFromParent()
      data.frame.dispose()
      data.door.dispose()
    }
    panels.clear()
    parts.length=0
    group.clear()
    moveEquipment=null
    group.removeFromParent()
    last=null
  }
  function panel(m,info){
    const original=m.geometry
    let data=panels.get(original)
    if(data===undefined){
      const pair=split(original,aperture(info,m))
      if(pair){
        const mesh=new T.Mesh(pair.door,m.material)
        mesh.name=m.name+'Hatch'
        mesh.castShadow=m.castShadow
        mesh.receiveShadow=m.receiveShadow
        data={...pair,m,mesh,original}
        m.parent.add(mesh)
      }else data=null
      panels.set(original,data)
    }
    if(!data)return
    const {mesh}=data
    m.geometry=data.frame
    mesh.visible=m.visible
    mesh.material=m.material
    mesh.position.copy(m.position)
    mesh.quaternion.copy(m.quaternion)
    mesh.scale.copy(m.scale)
    const slide=info.open
    if(info.mode==='canopy'&&m.name==='glass'){
      mesh.position.y+=(info.kind==='invert'||info.kind==='kraken'?2.16:1.28)*slide
      mesh.position.z-=.47*slide
      data.stays??=stays(mesh)
      for(const brace of data.stays)brace(slide)
    }else{
      const open=info.mode==='canopy'&&!['mirage','stealth','b2'].includes(info.kind)?slide*slide:slide
      mesh.position.x+=info.side*(pocketDepth[info.kind]??(info.mode==='canopy'?.048:.113))*Math.min(1,open*3)
      mesh.position.z+=(info.kind==='tank'||info.z<-.55?1:-1)*open*(2*info.span+.15)
    }
  }
  root.userData.update=(v,...args)=>{
    for(const data of panels.values())if(data){
      data.m.geometry=data.original
      data.mesh.visible=false
    }
    update(v,...args)
    const boarding=v.boarding
    if(!boarding||boarding.style==='ramp'||v.destroyed){
      if(last)reset()
      return
    }
    const {seat,side,phase}=boarding
    const info=accessAt(kind,seat,side,phase,v)
    const key=seat+':'+side+':'+(v.broken||0)+':'+(v.kit||0)
    if(last!==key){
      reset()
      last=key
      if(!info.low&&info.climb?.type!=='sill'){
        root.add(group)
        moveEquipment=boardingSteps(group,info)
      }
      for(const m of root.children)if(m.isMesh&&(
        m.name==='coachwork'||m.name==='glass'||kind==='railtank'&&m.name==='turret'
      ))parts.push(m)
    }
    group.visible=!!moveEquipment&&info.reach>.001
    if(group.visible)moveEquipment(info)
    if(kind==='skycar')for(const m of root.children){
      if(m.name==='foldWing'&&side*m.position.x>0)m.position.z-=.61*info.open
    }
    if(kind==='spider'){
      for(const m of root.children)if(m.name==='limb'&&side*m.position.x>0){
        m.position.z+=Math.sign(m.position.z)*info.open*(Math.abs(m.position.z)>2?.41:1.03)
      }
    }
    if(!info.open||info.mode==='open'||info.hinged)return
    for(const m of parts)if(m.visible)panel(m,info)
  }
  root.userData.dispose=()=>{reset();dispose?.()}
  return root
}
