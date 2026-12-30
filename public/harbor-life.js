import * as T from 'three'
import {waters,left,right,west,mouth,island} from './world-coast.js'

// Background traffic shares the city clock. No extra network bodies or target locks.
export const sailings=[]
for(const [i,w] of waters.entries()){
  const across=w.w>w.d,count=Math.ceil(Math.max(w.w,w.d)/240)
  for(let j=0;j<count;j++){
    const side=(j+.5)/count-.5
    sailings.push({x:w.x+(across?w.w*side:0),z:w.z+(across?0:w.d*side),
      rx:Math.min(88,across?w.w/count*.38:w.w*.22),rz:Math.min(88,across?w.d*.22:w.d/count*.38),
      water:w,phase:i*7+j*2.4,liner:(i+j)%3===1&&i!==0&&w.w>100})
  }
}
export function passage(lane,time){
  const t=lane.phase+time*(lane.liner?.064:.091)
  return {x:lane.x+lane.rx*Math.cos(t),z:lane.z+lane.rz*Math.sin(t),
    yaw:Math.atan2(-lane.rx*Math.sin(t),lane.rz*Math.cos(t))}
}
function batch(scene,n){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),n)
  mesh.frustumCulled=false
  scene.add(mesh)
  const dummy=new T.Object3D(),color=new T.Color()
  let count=0
  return {
    add(x,y,z,w,h,d,tint,yaw=0){
      dummy.position.set(x,y,z);dummy.rotation.y=yaw;dummy.scale.set(w,h,d)
      dummy.updateMatrix()
      mesh.setMatrixAt(count,dummy.matrix)
      mesh.setColorAt(count++,color.setHex(tint))
    },
    flush(){
      mesh.count=count;count=0
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
}
export function harborLife(scene){
  const shore=batch(scene,64),boats=batch(scene,sailings.length*36)
  // Retaining walls extend below the waterline. Keep the coping flush enough
  // for boarding and don't close the river mouth or the island passages.
  function quay(x,z,w,d){
    shore.add(x,-.61,z,w,1.22,d,0x475955)
    shore.add(x,-.32,z,w+.055,.12,d+.055,0x354b48)
    shore.add(x,.063,z,w+.13,.126,d+.13,0xa8a899)
  }
  quay(right+.12,0,.24,3000)
  for(const x of [left-.12,west+.12])quay(x,(mouth-1500)/2,.24,mouth+1500)
  quay((left+west)/2,mouth-.12,left-west,.24)
  for(const side of [-1,1]){
    quay(island.x+side*(island.w/2-.12),island.z,.24,island.d)
    quay(island.x,island.z+side*(island.d/2-.12),island.w,.24)
  }
  shore.flush()
  return (time,camera,state)=>{
    for(const lane of sailings){
      if(Math.abs(lane.x-camera.x)>560||Math.abs(lane.z-camera.z)>560)continue
      let {x,z,yaw}=passage(lane,time)
      const s=Math.sin(yaw),c=Math.cos(yaw),size=lane.liner?1.65:1
      // Give moving craft a berth without scaling the hull or crossing a quay.
      const w=lane.water,margin=6*size
      for(const v of state?.craft?.values()??[]){
        if(Math.abs(v.x-x)>31||Math.abs(v.z-z)>31||v.y>7)continue
        const dx=x-v.x,dz=z-v.z,dist=Math.hypot(dx,dz)
        const push=(v.kind==='frigate'?23:11)+margin-dist
        if(push<=0)continue
        const offset=push/Math.max(.01,dist)
        x=Math.max(w.x-w.w/2+margin,Math.min(w.x+w.w/2-margin,x+dx*offset))
        z=Math.max(w.z-w.d/2+margin,Math.min(w.z+w.d/2-margin,z+dz*offset))
      }
      const k=size,y=waters[0].y+.052*Math.sin(time*1.7+lane.phase)
      const part=(u,h,w,a,b,d,tint,turn=0)=>boats.add(x+k*(c*u+s*w),y+h*k,z+k*(c*w-s*u),a*k,b*k,d*k,tint,yaw+turn)
      const paint=lane.liner?0x0c5372:lane.phase%3>1?0xc95028:0x137467
      part(0,.16,-.3,2.52,.97,6.42,paint)
      part(0,.67,-.3,2.59,.12,6.44,0xf0e0ba)
      for(let i=0;i<4;i++)part(0,.29,3.09+i*.33,2.46-i*.52,.88,.36,paint)
      part(0,1.05,.32,2.03,.73,lane.liner?5:2.5,0xeae8d5)
      part(0,1.59,.34,1.95,.51,lane.liner?4.92:2.42,0x194058)
      part(0,1.94,.3,2.24,.16,lane.liner?5.25:2.76,0xf2f4eb)
      if(lane.liner){
        part(0,2.22,.55,1.54,.48,2.59,0xe8e5d9)
        part(0,2.6,-1.19,.67,1,.74,0xc65325)
      }else{
        part(0,2.53,.23,.073,1.25,.073,0x313633)
        part(.28,3.04,.23,.53,.25,.045,0xff5933)
        for(const a of [-.7,0,.7])part(a,.96,-2.63,.63,.48,.85,0xb6a065)
      }
      for(const side of [-1,1]){
        part(.95*side,1.99,.86,.18,.19,.19,side>0?0x18f29a:0xff3416)
        part(1.57*side,.032,-4.47,.18,.039,4.7,0xb7e6e8,-side*.21)
        for(let j=0;j<4;j++)part(side,1.59,.95-j*(lane.liner?1:.55),.09,.5,.089,0xece8db)
        part(side*.62,1.14,-1.68,.31,.63,.25,side<0?0x343b54:0xfea541)
        part(side*.62,1.56,-1.68,.23,.23,.23,0xdcab80)
      }
    }
    boats.flush()
  }
}
