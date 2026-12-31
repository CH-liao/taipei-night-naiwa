import * as T from 'three'
import {gunPose} from './gunnery.js'
import {roadSpecs} from './rules.js'

const {PI,sin,cos,min,max}=Math
const tau=2*PI
const cyan=0x50faff,violet=0x9351ff,ice=0xebffff,amber=0xffbb45,pink=0xff538e
// One shared set of batches for all visible emitters, including other drivers.
// Only confirmed shots start a wave. The live tether follows the interpolated cars.
export function tractorBeams(){
  const group=new T.Group(),waves=new Map()
  const cylinder=new T.CylinderGeometry(1,1,1,6).rotateX(PI/2)
  const unit=new T.Vector3(0,0,1),up=new T.Vector3(0,1,0)
  const matrix=new T.Matrix4(),rotation=new T.Quaternion(),color=new T.Color()
  const axis=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3()
  const start=new T.Vector3(),end=new T.Vector3(),point=new T.Vector3()
  const a=new T.Vector3(),b=new T.Vector3(),mid=new T.Vector3(),scale=new T.Vector3()
  function pool(geo,capacity,opacity){
    const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({
      transparent:true,depthWrite:false,opacity,toneMapped:false
    }),capacity)
    m.count=0;m.visible=false;m.frustumCulled=false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.renderOrder=opacity<.5?1:2
    group.add(m)
    return m
  }
  const lines=pool(cylinder,8*144,.92)
  const haze=pool(cylinder,8*6,.16)
  const rings=pool(new T.TorusGeometry(1,.043,5,40),8*10,.88)
  function place(mesh,center,dir,r,z,tint){
    if(mesh.count>=mesh.instanceMatrix.count||r<.001)return
    rotation.setFromUnitVectors(unit,dir)
    matrix.compose(center,rotation,scale.set(r,r,z))
    mesh.setMatrixAt(mesh.count,matrix)
    mesh.setColorAt(mesh.count++,color.setHex(tint))
  }
  const ray=new T.Vector3()
  function stroke(p,q,r,tint,mesh=lines){
    const len=ray.subVectors(q,p).length()
    if(len>.001)place(mesh,mid.lerpVectors(p,q,.5),ray.normalize(),r,len+r*.4,tint)
  }
  function spiral(p,u,angle,r){
    return p.lerpVectors(start,end,u).addScaledVector(side,cos(angle)*r).addScaledVector(normal,sin(angle)*r)
  }
  function draw(t,held,wave){
    const length=axis.subVectors(end,start).length()
    if(!(length>.08&&length<39))return
    axis.normalize()
    side.crossVectors(axis,Math.abs(axis.y)>.98?unit:up).normalize()
    normal.crossVectors(side,axis)
    const push=wave?.push,phase=wave?min(1,wave.age/wave.life):1
    const pulse=1-phase,r=held?.036+.006*sin(t*16):pulse*.075
    const accent=push?amber:cyan,outer=push?pink:violet
    stroke(start,end,r*6,outer,haze)
    stroke(start,end,r*2.8,accent,haze)
    stroke(start,end,r,ice)
    if(held){
      // Counterwound field lines flare out into a rotating cradle at the load.
      const steps=min(40,Math.ceil(length*1.6)+15)
      for(let strand=0;strand<3;strand++){
        const sign=strand===2?-1:1
        for(let j=0;j<=steps;j++){
          const u=j/steps,angle=strand*2.094+sign*(6*t+u*9)
          spiral(b,u,angle,.17+.23*sin(PI*u)+u**4*.83)
          if(j)stroke(a,b,.024,strand===2?cyan:violet)
          a.copy(b)
        }
      }
      for(let i=0;i<3;i++){
        const u=1-(t*1.34+i/3)%1
        place(rings,point.lerpVectors(start,end,u),axis,.26+.67*u,.55,i===1?ice:cyan)
      }
      for(let i=0;i<2;i++){
        point.copy(end);point.y+=i?.38:-.33
        place(rings,point,up,held+i*.18+.1*sin(5*t+i),1,i?cyan:violet)
      }
      place(rings,start,axis,.34+.03*sin(t*12),1,cyan)
    }
    if(wave){
      // An outbound probe contracts on capture. Release reverses the palette
      // and opens a shock front from the actual carried vehicle.
      place(rings,start,axis,.28+pulse*.39,pulse,accent)
      for(let i=0;i<3;i++){
        const u=min(1,max(0,phase*1.8-i*.21))
        point.lerpVectors(start,end,u)
        place(rings,point,axis,(.34+u*(push?1.54:.52))*min(1,pulse*4),pulse,i===1?outer:accent)
      }
      if(phase>.45){
        const f=(phase-.45)/.55
        for(let i=0;i<14;i++){
          const angle=tau*i/14+f*.48
          const radius=push?.6+f*2.3:1.45-f*1.24
          spiral(a,1,angle,radius)
          spiral(b,1,angle,radius+(push?-.68:.46)*pulse*2)
          stroke(a,b,.044*(1-f),i%2?accent:ice)
        }
      }
    }
  }
  function fire(e){
    if(e.preview||!e.source)return
    waves.set(e.source,{age:0,life:e.push?.46:.34,push:e.push,
      from:new T.Vector3(e.x,e.y,e.z),to:new T.Vector3(e.tx,e.ty,e.tz)})
  }
  function update(t,dt,cars,camera){
    for(const m of group.children)m.count=0
    if(!cars)waves.clear()
    else{
      for(const car of cars.values()){
        if(car.kind!=='tractor'||!car.hp||camera.distanceToSquared(car)>125**2)continue
        const wave=waves.get(car.id),load=cars.get(car.towing)
        if(!wave&&!load)continue
        start.copy(gunPose(car).muzzle)
        if(load){
          const spec=roadSpecs[load.kind]
          end.copy(load);end.y+=spec.height*.5
          draw(t,min(2.1,spec.w*.72+.22),wave)
        }else{
          if(start.distanceToSquared(wave.from)>16)start.copy(wave.from)
          end.copy(wave.to)
          draw(t,0,wave)
        }
      }
      for(const [id,w] of waves)if((w.age+=dt)>=w.life)waves.delete(id)
    }
    for(const m of group.children){
      m.visible=m.count>0
      if(!m.visible)continue
      for(const attr of [m.instanceMatrix,m.instanceColor]){
        attr.clearUpdateRanges()
        attr.addUpdateRange(0,m.count*attr.itemSize)
        attr.needsUpdate=true
      }
    }
  }
  return {group,fire,update}
}
