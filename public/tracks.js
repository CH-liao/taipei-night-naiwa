import {finishes} from './contact-material.js'
import * as T from 'three'
import {roadSpecs as vehicleStats} from './rules.js'
import {ground} from './map.js'

const {abs,sin,cos,hypot,min,atan2}=Math
// Two tyres per interval. One fixed-size draw for rubber and one for the spray.
export function tracks(parent,texture){
  const previous=new Map(),marks=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,color:0xffffff,opacity:.57
  }),1024)
  const points=new Float32Array(96*3),ages=new Float32Array(96)
  const colours=new T.BufferAttribute(new Float32Array(points.length),3),ink=new T.Color()
  const geo=new T.BufferGeometry()
  const pos=new T.BufferAttribute(points,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',pos)
  geo.setAttribute('color',colours)
  const spray=new T.Points(geo,new T.PointsMaterial({size:1.17,vertexColors:true,map:texture,transparent:true,depthWrite:false,opacity:.19}))
  marks.frustumCulled=spray.frustumCulled=false
  marks.instanceMatrix.setUsage(T.DynamicDrawUsage)
  marks.count=0;marks.visible=spray.visible=false
  parent.add(marks,spray)
  const strip=new T.Object3D()
  let cursor=0,next=0,last=0
  return (cars,t,economy=false)=>{
    const cloudDelay=economy?.164:.052
    if(!cars){
      if(previous.size||marks.count){
        marks.count=cursor=0;marks.visible=spray.visible=false
        previous.clear();ages.fill(0)
      }
      return
    }
    let dirty=false,active=false
    for(const v of cars.values()){
      const f=finishes[v.surface]??finishes.asphalt
      const speed=hypot(v.speed,v.lateral||0)
      const wet=v.surface==='wet'||v.surface==='water'||v.surface==='puddle'
      const sprayOnly=wet&&(!(v.slip>.35)||v.surface==='water')
      if(!v.hp||v.roll||v.lift>.08||(!(v.slip>.35)&&!(speed>6&&(wet||f.drag>.45)))||speed<3){
        previous.delete(v.id)
        continue
      }
      const spec=vehicleStats[v.kind],axle=spec.d*.317
      const c=cos(v.yaw),s=sin(v.yaw)
      const x=v.x-axle*s,z=v.z-axle*c
      const p=previous.get(v.id)
      if(p&&t-p.t<.2&&hypot(x-p.x,z-p.z)<6){
        if(hypot(x-p.x,z-p.z)<.13)continue
        const half=v.kind==='bike'?0:spec.w*.407
        for(let side=-1;side<=1;side+=2){
          const offset=half*side
          const bx=x+c*offset,bz=z-s*offset,by=ground(bx,bz,v.y)
          const ax=p.x+p.c*offset,az=p.z-p.s*offset,ay=ground(ax,az,p.y)
          const dx=bx-ax,dz=bz-az,dy=by-ay
          if(abs(dy)>.8)continue
          if(!sprayOnly){
            strip.position.set((ax+bx)/2,(ay+by)/2+.039,(az+bz)/2)
            strip.rotation.set(Math.PI/2-atan2(dy,hypot(dx,dz)),atan2(dx,dz),0,'YXZ')
            strip.rotateY(Math.PI)
            strip.scale.set(half?.222:.107,hypot(dx,dy,dz)+.035,1)
            strip.updateMatrix()
            marks.setColorAt(cursor,ink.setHex(f.mark))
            marks.setMatrixAt(cursor,strip.matrix)
            cursor=(cursor+1)%marks.instanceMatrix.count
            marks.count=min(marks.instanceMatrix.count,marks.count+1);dirty=true
          }
          if(t-p.cloud>cloudDelay){
            ink.setHex(f.dust).toArray(colours.array,next*3)
            colours.needsUpdate=true
            pos.setXYZ(next,bx,by+.11,bz)
            ages[next]=t+(wet?.24:.36)+(v.slip||0)*.27
            next=(next+1)%ages.length
          }
          if(!half)break
        }
        if(t-p.cloud>cloudDelay)p.cloud=t
      }
      const sample=p??{cloud:t-.08}
      sample.x=x;sample.y=v.y;sample.z=z;sample.c=c;sample.s=s;sample.t=t
      previous.set(v.id,sample)
    }
    for(const id of previous.keys())if(!cars.has(id))previous.delete(id)
    if(dirty)marks.instanceMatrix.needsUpdate=marks.instanceColor.needsUpdate=true
    marks.visible=marks.count>0
    for(let i=0;i<ages.length;i++){
      if(ages[i]>t){
        points[i*3+1]+=min(.08,t-last)*.76
        active=true
      }else points[i*3+1]=-200
    }
    last=t;spray.visible=active
    if(active)pos.needsUpdate=true
  }
}
