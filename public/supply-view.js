import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { objectModel } from './people.js'
import { supplyPoints, supplyTypes, visitPoints } from './supply-points.js'

const cache=new Map(), paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.65})
const steel=0x364354, edge=0x142335, paper=0xfffbec, warning=0xffbf48
function geometry(type) {
  if(cache.has(type))return cache.get(type)
  const parts=[],{field,color,amount}=supplyTypes[type]
  function add(g,c,x,y,z) {
    const tint=new T.Color(c),n=g.attributes.position.count,a=new Float32Array(n*3)
    for(let i=0;i<n;i++)tint.toArray(a,3*i)
    parts.push(g.translate(x,y,z).setAttribute('color',new T.BufferAttribute(a,3)))
  }
  function box(c,x,y,z,w,h,d) {add(new T.BoxGeometry(w,h,d),c,x,y,z)}
  if(field==='hp'){
    const red=0xe33447
    // Compression straps, a folding handle, and solid crosses on both faces.
    box(red,0,0,0,.48,.315,.235)
    box(paper,0,.045,0,.485,.036,.239)
    for(const side of [-1,1]){
      box(edge,.08*side,.185,0,.026,.065,.058)
      box(steel,.188*side,0,0,.032,.336,.245)
      box(paper,0,-.012,side*.12,.066,.204,.02)
      box(paper,0,-.012,side*.12,.205,.064,.022)
      if(amount>25)box(color,.239*side,-.017,0,.046,.25,.215)
      if(amount===100)box(paper,.188*side,-.074,0,.05,.053,.264)
    }
    box(edge,0,.22,0,.189,.028,.056)
  }else if(field==='ammo'){
    box(0x446449,0,-.02,0,.53,.266,.282)
    box(0x79906e,0,.12,0,.554,.049,.299)
    box(edge,0,-.143,0,.537,.035,.287)
    for(const side of [-1,1]){
      box(edge,side*.18,.016,0,.045,.304,.305)
      box(steel,side*.18,.086,0,.064,.075,.322)
      for(let i=-1;i<=1;i++)box(warning,i*.055,-.016,side*.145,.028,.114,.01)
      box(edge,.09*side,.16,0,.028,.059,.045)
    }
    box(edge,0,.19,0,.197,.029,.05)
  }else if(type==='plate'){
    box(steel,0,0,0,.34,.359,.09)
    box(edge,0,.193,0,.244,.06,.09)
    for(const side of [-1,1]){
      box(color,0,.117,side*.05,.254,.032,.012)
      for(let i=0;i<4;i++)box(edge,0,.034-i*.05,side*.05,.254,.021,.012)
    }
  }else{
    // The visible pickups and the equipped vest/helmet use the same shell.
    const mesh=objectModel(field).children[0]
    parts.push(mesh.geometry.clone())
    if(type==='suit')for(const s of [-1,1]){
      box(steel,s*.303,.156,0,.137,.115,.355)
      box(color,s*.303,.19,0,.142,.025,.363)
      box(steel,s*.117,-.181,0,.205,.092,.35)
    }
  }
  const g=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  if(type==='patch')g.scale(.82,.82,.82)
  if(type==='aid')g.scale(1.22,1.22,1.22)
  g.center()
  cache.set(type,g)
  return g
}

// A small radial texture replaces per-pickup lights. The bright rim
// remains readable head-on, with a soft falloff over the contact shadow.
function haloTexture(){
  const n=64,rgba=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(x+y*n),r=Math.hypot(x+.5-n/2,y+.5-n/2)/(n/2)
    const strength=.8*Math.max(0,1-Math.abs(r-.67)/.065)+.2*Math.max(0,1-Math.abs(r-.67)/.32)
    rgba[i]=rgba[i+1]=rgba[i+2]=255
    rgba[i+3]=Math.round(255*strength)
  }
  const tex=new T.DataTexture(rgba,n,n)
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
export function supplyView(world,soft) {
  const batches=[],models={},colors={},stamp=new T.Object3D(),bounds=new T.Sphere(undefined,.91)
  const shape=new T.PlaneGeometry()
  function batch(g,m,n) {
    const b=new T.InstancedMesh(g,m,n)
    b.visible=false
    b.frustumCulled=false // Individual points are culled before packing.
    b.instanceMatrix.setUsage(T.DynamicDrawUsage)
    b.count=0
    world.add(b)
    batches.push(b)
    return b
  }
  for(const [type,s] of Object.entries(supplyTypes)){
    const count=supplyPoints.filter(p=>p.type===type).length
    models[type]=batch(geometry(type),paint,Math.max(1,count))
    colors[type]=new T.Color(s.color)
  }
  const n=supplyPoints.length,axis=new T.Vector3(0,0,1),normal=new T.Vector3()
  const shade=batch(shape,new T.MeshBasicMaterial({map:soft,color:0x10182a,transparent:true,opacity:.76,depthWrite:false}),n)
  const ring=batch(shape,new T.MeshBasicMaterial({map:haloTexture(),
    transparent:true,opacity:.66,depthWrite:false,side:T.DoubleSide}),n)
  ring.setColorAt(0,colors.patch)
  ring.instanceColor.setUsage(T.DynamicDrawUsage)
  function put(b) {
    stamp.updateMatrix()
    b.setMatrixAt(b.count++,stamp.matrix)
  }
  let camera,limit,frustum,rear,timers,time
  function draw(q) {
    if(timers?.has(q.id))return
    const dx=camera.x-q.x,dz=camera.z-q.z,dy=camera.y-q.y
    const d2=dx*dx+dz*dz+dy*dy
    if(d2>=limit*limit)return
    bounds.center.set(q.x,q.y+.34,q.z)
    if(!frustum.intersectsSphere(bounds)&&!rear?.intersectsSphere(bounds))return
    const size=Math.min(1,(limit-Math.sqrt(d2))/8)
    const phase=time*2.1+q.z
    stamp.position.set(q.x,q.y+.405+.042*Math.sin(phase),q.z)
    stamp.rotation.set(0,time*.77+q.x,0)
    stamp.scale.setScalar(size)
    put(models[q.type])
    stamp.quaternion.setFromUnitVectors(axis,normal.set(q.tiltX,1,q.tiltZ).normalize())
    stamp.position.y=q.y+.032
    stamp.scale.set(size*.99,size*.78,1)
    put(shade)
    ring.setColorAt(ring.count,colors[q.type])
    stamp.scale.setScalar(size*(1.38+.065*Math.sin(phase)))
    put(ring)
  }
  return {batches,update(t,pos,range,volume,cooldowns,mirror){
    rear=mirror
    time=t;camera=pos;limit=range+8;frustum=volume;timers=cooldowns
    for(const b of batches)b.count=0
    visitPoints(camera.x,camera.z,limit,draw)
    for(const b of batches){
      b.visible=b.count>0
      if(!b.visible)continue
      b.instanceMatrix.clearUpdateRanges()
      b.instanceMatrix.addUpdateRange(0,b.count*16)
      b.instanceMatrix.needsUpdate=true
      if(b.instanceColor){
        b.instanceColor.clearUpdateRanges()
        b.instanceColor.addUpdateRange(0,b.count*3)
        b.instanceColor.needsUpdate=true
      }
    }
  }}
}
