import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { poles } from './map.js'

const half = Math.PI / 2
const up = new T.Vector3(0, 1, 0)

// The UV strip is shared across the two castings. Reserve the right half
// for the diagonal warning wrap, the left for painted and galvanized parts.
function metal() {
  const canvas=document.createElement('canvas')
  canvas.width=256; canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,256,256)
  ctx.fillStyle='#23252a'; ctx.fillRect(128,0,128,256)
  ctx.save()
  ctx.beginPath(); ctx.rect(128,0,128,256); ctx.clip()
  for(let i=0;i<8;i++){
    ctx.fillStyle='#eeb13c'; ctx.beginPath()
    ctx.moveTo(128,i*43);ctx.lineTo(256,i*43-86)
    ctx.lineTo(256,i*43-64);ctx.lineTo(128,i*43+22)
    ctx.closePath();ctx.fill()
  }
  ctx.restore()
  for(let i=0;i<1700;i++){
    ctx.fillStyle=i%2?'#2c293212':'#3e393112'
    ctx.fillRect(i*137%256,Math.floor(83*i*Math.PI)%256,2,1+(i%7))
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshLambertMaterial({map,vertexColors:true})
}

function casting(lamp) {
  const parts=[]
  function add(g,color,x,y,z,angle=0,wrap=false) {
    const uv=g.attributes.uv, colors=[]
    const base=new T.Color(color)
    for(let i=0;i<uv.count;i++){
      const ao=.81+uv.getY(i)*.19
      colors.push(base.r*ao,base.g*ao,base.b*ao)
      uv.setX(i,(wrap?.505:.005)+uv.getX(i)*.49)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    parts.push(g.rotateX(angle).translate(x,y,z))
  }
  const box=(x,y,z,w,h,d,tint,pitch=0)=>add(new T.BoxGeometry(w,h,d),tint,x,y,z,pitch)
  const sleeve=(top,base,y,h,tint,wrap=false,closed=false)=>add(
    new T.CylinderGeometry(top,base,h,10,1,!closed),tint,0,y,0,0,wrap)
  if(lamp) {
    sleeve(.062,.113,2.77,5.54,0x8a9293)
    sleeve(.117,.16,.37,.74,0x48494d,false,true)
    sleeve(.124,.132,.55,.24,0xece2b8,true)
    box(0,.31,.14,.135,.26,.018,0x22272d)
    box(0,.31,.152,.114,.23,.014,0x6c7477)
    add(new T.CylinderGeometry(.04,.06,1.22,8,1,true),0x909ba3,0,5.37,.53,1.34)
    box(0,5.473,1.28,.32,.14,.8,0x33383e)
    box(0,5.546,1.22,.27,.055,.54,0x6a777a)
    box(0,5.389,1.33,.295,.04,.587,0x77746c)
  }else{
    sleeve(.098,.20,3.5,7,0x9a9689,false,true)
    sleeve(.18,.203,.79,1.54,0xffffff,true)
    for(const y of [1.64,3.62,5.32,6.49])sleeve(.22-y*.014,.22-y*.014,y,.078,0x52575a)
    box(0,2.13,.175,.22,.43,.051,0xc5c3b0)
    box(0,2.235,.204,.194,.09,.013,0x27695c)
    box(0,6.5,.02,.12,.14,1.52,0x53545a)
    for(const z of [-.64,0,.64]){
      box(0,6.62,z,.069,.18,.069,0x32373d)
      add(new T.CylinderGeometry(.082,.055,.146,6,1,true),0xa8a697,0,6.78,z)
    }
  }
  const g=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  return g
}

// Fixture, diffuse light pool and glare share the same matrix; remove all
// three from the additive pass as soon as the post breaks.
function lighting(halo) {
  const parts=[]
  function plane(w,h,y,z,yaw,pitch,brightness,solid=false) {
    const g=new T.PlaneGeometry(w,h).rotateX(pitch).rotateY(yaw).translate(0,y,z)
    const uv=g.attributes.uv,colors=[]
    for(let i=0;i<uv.count;i++){
      if(solid)uv.setXY(i,.5,.5)
      colors.push(brightness,brightness,brightness)
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    parts.push(g)
  }
  plane(.287,.566,5.362,1.33,0,-half,7,true)
  for(const yaw of [0,half])plane(2.9,2.9,5.32,1.33,yaw,0,.84)
  plane(12,10,.008,2.1,0,-half,.58)
  plane(6,.8,.009,1.36,0,-half,.37)
  const material=new T.MeshBasicMaterial({map:halo,vertexColors:true,side:T.DoubleSide,
    depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  material.forceSinglePass=true
  const geometry=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  return {geometry,material}
}

// Segments disconnect when either endpoint is broken. No live cable can
// appear floating in the street while a pole is lying on the ground.
function serviceLines(scene,posts) {
  const segments=[]
  for(const a of posts){
    const b=posts.find(p=>p.x===a.x&&p.z===a.z+48)
    if(b)segments.push([a,b])
  }
  const positions=new T.BufferAttribute(new Float32Array(segments.length*3*16*2*3),3)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',positions)
  const lines=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0x1c222a,transparent:true,opacity:.63}))
  lines.name='utility-lines'
  lines.frustumCulled=false
  scene.add(freezeTransform(lines))
  return changes=>{
    let n=0
    for(const [a,b] of segments) {
      if(changes?.has(a.id)||changes?.has(b.id))continue
      for(const z of [-.64,0,.64]) for(let i=0;i<16;i++){
        for(let k=i;k<=i+1;k++){
          const t=k/16
          positions.setXYZ(n++,a.x+z,6.85-(4.6+z*.68)*t*(1-t),a.z+48*t)
        }
      }
    }
    geometry.setDrawRange(0,n)
    positions.needsUpdate=true
  }
}

export function streetlights(scene,halo) {
  const lamp=poles.filter(p=>p.kind==='lamp'),utility=poles.filter(p=>p.kind==='pole')
  const finish=metal(),light=lighting(halo)
  function instances(name,geometry,material,count) {
    const group=new T.InstancedMesh(geometry,material,count)
    group.name=name
    group.instanceMatrix.setUsage(T.DynamicDrawUsage)
    group.frustumCulled=false
    scene.add(freezeTransform(group))
    return group
  }
  const posts=instances('lamp-posts',casting(true),finish,lamp.length)
  const power=instances('utility-poles',casting(false),finish,utility.length)
  const glow=instances('lamp-lights',light.geometry,light.material,lamp.length)
  const shade=instances('pole-shadows',new T.PlaneGeometry(1,1),
    new T.MeshBasicMaterial({map:halo,color:0x070811,transparent:true,depthWrite:false}),poles.length)
  const lines=serviceLines(scene,utility)
  const axis=new T.Vector3(),spin=new T.Quaternion(),dummy=new T.Object3D()
  const color=new T.Color()
  const cached=poles.map(()=>({}))
  let count=-1,previous=0
  return (time,state)=>{
    const changes=state?.poles
    if(count===0&&!changes?.size)return
    const dt=Math.max(0,time-previous)
    previous=time
    count=changes?.size??0
    let l=0,u=0,changed=false,wireChange=false,lightChange=false
    for(let i=0;i<poles.length;i++){
      const p=poles[i],snap=changes?.get(p.id),record=cached[i]
      const isLamp=p.kind==='lamp',index=isLamp?l++:u++
      const angle=snap?.fallYaw??0,target=Math.min(half,Math.max(0,snap?.tilt??0))
      const tilt=record.tilt==null||!snap||target>=half-.003?target:
        Math.min(target,record.tilt+dt*2.8)
      if(record.tilt===tilt&&record.angle===angle&&record.broken===!!snap)continue
      if(record.broken!==!!snap){
        if(isLamp)lightChange=true
        else wireChange=true
      }
      changed=true;record.tilt=tilt;record.angle=angle;record.broken=!!snap
      // Roll the head sideways during impact so its projecting arm settles
      // flat along the pavement, even on a strike directly under the lamp.
      const offset=(angle+half-p.yaw)
      const roll=Math.atan2(Math.sin(2*offset),Math.cos(2*offset))/2
      const radius=isLamp?.16:.2,height=isLamp?5.6:7
      const reach=Math.sin(tilt)
      dummy.position.set(p.x,p.y+radius*reach,p.z)
      dummy.scale.setScalar(1)
      axis.set(Math.cos(angle),0,-Math.sin(angle))
      spin.setFromAxisAngle(up,p.yaw+roll*reach)
      dummy.quaternion.setFromAxisAngle(axis,tilt).multiply(spin)
      dummy.updateMatrix()
      const mesh=isLamp?posts:power
      mesh.setMatrixAt(index,dummy.matrix)
      if(isLamp&&!snap)record.lightMatrix=dummy.matrix.clone()
      const length=height*reach
      dummy.position.set(p.x+Math.sin(angle)*length/2,p.y+.011,p.z+Math.cos(angle)*length/2)
      dummy.rotation.set(-half,angle,0,'YXZ')
      dummy.scale.set(.93,length*1.48+1,1)
      dummy.updateMatrix()
      shade.setMatrixAt(i,dummy.matrix)
    }
    if(changed)posts.instanceMatrix.needsUpdate=power.instanceMatrix.needsUpdate=shade.instanceMatrix.needsUpdate=true
    if(wireChange)lines(changes)
    if(lightChange){
      let n=0
      for(let i=0;i<poles.length;i++){
        const p=poles[i]
        if(p.kind!=='lamp'||cached[i].broken)continue
        glow.setMatrixAt(n,cached[i].lightMatrix)
        glow.setColorAt(n++,color.setHex(p.x<46&&p.z>-48?0xffcd92:0xe1eeff))
      }
      glow.count=n
      glow.instanceMatrix.needsUpdate=true
      if(glow.instanceColor)glow.instanceColor.needsUpdate=true
    }
  }
}
