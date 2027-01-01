import {hatchTravel,dryCabin,floodLevel,leakZone} from './abyss.js'
import {wetAt,depthMargin} from './world-coast.js'
import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {water} from './map.js'
import {seaFloor} from './fleet-craft-physics.js'

const river=water[0],{sin,cos,abs}=Math
function* riverBed(noise,clock){
  const floors=[]
  for(const q of water){
    const ground=new T.PlaneGeometry(q.w,q.d,Math.ceil(q.w/4),Math.ceil(q.d/8))
    yield
    ground.rotateX(-Math.PI/2)
    ground.translate(q.x,0,q.z)
    const xyz=ground.attributes.position
    for(let i=0;i<xyz.count;i++){
      if(i&&i%1024===0)yield
      const x=xyz.getX(i),z=xyz.getZ(i)
      const bank=depthMargin(x,z)<.01
      const ripple=.132*sin(z*.43+x*.32)+.075*cos(x*.74-z*.19)
      xyz.setY(i,bank?river.y+.01:seaFloor({x,z})-.67+ripple)
    }
    yield
    ground.computeVertexNormals()
    floors.push(ground)
  }
  yield
  const uniform={value:new T.Vector3()},direction={value:new T.Vector3(0,-.36,1)}
  const mat=new T.MeshLambertMaterial({color:0x567265,side:T.DoubleSide})
  mat.customProgramCacheKey=()=>'river-bed'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.silt={value:noise}
    shader.uniforms.tide=clock
    shader.uniforms.lamp=uniform
    shader.uniforms.heading=direction
    shader.vertexShader='varying vec3 riverPoint;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\nriverPoint=position;')
    shader.fragmentShader=`
      varying vec3 riverPoint;
      uniform sampler2D silt;
      uniform float tide;
      uniform vec3 lamp;
      uniform vec3 heading;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uv=riverPoint.xz;
      vec3 sand=texture2D(silt,uv*.23).rgb;
      vec3 film=texture2D(silt,uv*.022+vec2(.006,.003)*tide).rgb;
      float pattern=sin(uv.x*1.03+tide*.64+film.g*1.5)+cos(uv.y*.91+tide*.36+film.r*2.);
      float caustic=1.-smoothstep(.0,.17,abs(pattern));
      vec3 ray=riverPoint-lamp;
      float spot=smoothstep(.88,.977,dot(normalize(ray),heading))*(1.-smoothstep(3.,25.,length(ray)));
      outgoingLight*=vec3(.22,.53,.61)*(.57+sand.g*.73+film.r*.4);
      outgoingLight+=vec3(.02,.12,.13)*caustic*(.46+film.b);
      outgoingLight+=vec3(.6,.72,.62)*spot*(.51+sand.g*.57);
      #include <opaque_fragment>
    `)
  }
  const bed=new T.Mesh(floors[0],mat)
  for(const g of floors.slice(1))bed.add(new T.Mesh(g,mat))
  bed.name='tamsui-river-bed'
  bed.userData.lamp=uniform.value
  bed.userData.direction=direction.value
  return freezeTransform(bed)
}

// Build in the lobby, with a synchronous fallback for standalone viewers. The
// weather updater restores the exact surface light/fog before each call.
function reefLife(scene){
  const shoal=new T.Group(),pose=new T.Object3D(),color=new T.Color()
  shoal.name='river-habitat'
  scene.add(shoal)
  function school(cap,geometry){
    const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),cap)
    mesh.count=0
    mesh.frustumCulled=false
    shoal.add(mesh)
    return mesh
  }
  const reef=school(450,new T.IcosahedronGeometry(1,0))
  const fish=school(240,new T.SphereGeometry(1,7,5))
  const frond=school(560,new T.ConeGeometry(1,2,5))
  function put(m,c,x,y,z,w,h,d,angle=0,lean=0){
    if(m.count===m.instanceMatrix.count)return
    pose.position.set(x,y,z)
    pose.scale.set(w,h,d)
    pose.rotation.set(0,angle,lean,'YXZ')
    pose.updateMatrix()
    m.setMatrixAt(m.count,pose.matrix)
    m.setColorAt(m.count++,color.set(c))
  }
  let last=-Infinity,cellX,cellZ,schools=[]
  const rand=n=>{const x=sin(n*17.539+2.3)*46478;return x-Math.floor(x)}
  function update(pos,t){
    const u=Math.round(pos.x/16),v=Math.round(pos.z/16)
    if(u!==cellX||v!==cellZ){
      cellX=u;cellZ=v
      reef.count=frond.count=0
      schools=[]
      for(let i=u-4;i<=u+4;i++)for(let j=v-4;j<=v+4;j++){
        const seed=i*473+j,x=i*16+rand(seed)*12,z=j*16+rand(seed+17)*12
        if(!wetAt(x,z)||depthMargin(x,z)<5)continue
      // A shoal spans up to six metres from its cell centre.
      if(Math.abs(x+1530)<108&&z>57&&z<123||Math.abs(x+1450)<22&&z>=123&&z<145)continue
        const y=seaFloor({x,z})-.52
        const offshore=x< -1104||z>1160
        for(let n=0;n<5;n++){
          const a=n*2.4,r=rand(seed+n)
          put(reef,offshore?0x647881:0x536c65,x+sin(a)*n,y,z+cos(a)*n,1+r,.47+r*.51,.91+r,a)
        }
        for(let n=0;n<7;n++){
          const a=n*2.4,r=rand(seed+n*2)
          put(frond,offshore&&n%3===0?0xcf7655:n%2?0x47896c:0x76994d,x+cos(a)*3,y+.44,z+sin(a)*3,.24,.77+r,.13,a,(r-.5)*.7)
        }
        if(rand(seed)>.63&&depthMargin(x,z)>12)schools.push({x,y:y+3.2,z,seed})
      }
      for(const m of [reef,frond])if(m.count)m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true
      last=-Infinity
    }
    if(t-last<.033&&t>=last)return
    last=t
    fish.count=0
    for(const s of schools)for(let i=0;i<5;i++){
      const a=s.seed+t*.32+i*.23,r=3.6+i*.44
      const x=s.x+sin(a)*r,y=s.y+.46*sin(i*8+t*1.77),z=s.z+cos(a)*r
      put(fish,i%3===0?0xe8b951:0x91cbcc,x,y,z,.31,.105,.083,a)
      put(fish,0x44758b,x-.3*cos(a),y,z+.3*sin(a),.12,.137,.03,a+.52*sin(t*11+i))
    }
    if(fish.count)fish.instanceMatrix.needsUpdate=fish.instanceColor.needsUpdate=true
  }
  shoal.visible=false
  return {shoal,update}
}

export function cabinFog(p,state,t,seaDensity){
  if(!dryCabin(p))return seaDensity
  const dock=state?.craft?.get?.('cabyss')
  let water=-Infinity
  if(leakZone(p)&&dock?.repairAt>t)water=-31+1.32*floodLevel(dock.repairAt-t)
  if(p.z>115){
    const drain=Math.max(dock?.drain||0,state?.craft?.get?.('cdeep')?.drain||0)-t
    if(drain>0)water=-43+Math.min(3,drain)
    else if(dock?.hatch>t)water=-43+9*hatchTravel(dock,t)
  }
  return T.MathUtils.lerp(seaDensity,.008,T.MathUtils.smoothstep(p.y-water,-.12,.18))
}
export function diveLighting(scene,sky,waterMesh,noise){
  const shallows=new T.Color(0x207b87),deep=new T.Color(0x072844),tone=new T.Color()
  let bed,habitat
  let job
  function* prepare(){
    job??=riverBed(noise,waterMesh.material.uniforms.clock)
    while(!bed){
      const next=job.next()
      if(!next.done){yield;continue}
      bed=next.value
      bed.visible=false
      scene.add(bed)
      habitat=reefLife(bed)
    }
    return bed
  }
  function update(camera,state,t=0){
    const {x,y,z}=camera.position
    const inside=y<river.y&&wetAt(x,z)
    if(habitat)habitat.shoal.visible=inside
    if(!inside){
      if(bed)bed.visible=false
      sky.visible=true
      return
    }
    if(!bed)for(const _ of prepare()){}
    habitat.shoal.visible=true
    habitat.update(camera.position,waterMesh.material.uniforms.clock?.value??0)
    sky.visible=false
    bed.visible=true
    const range=T.MathUtils.smoothstep(river.y-y,0,river.depth)
    tone.copy(shallows).lerp(deep,range)
    scene.fog.color.copy(tone)
    scene.background.copy(tone)
    scene.fog.density=cabinFog(camera.position,state,t,.029+.012*range)
    const {lamp,direction}=bed.userData
    let distance=Infinity
    lamp.set(0,1e4,0)
    if(state?.craft)for(const sub of state.craft.values()){
      if(sub.kind!=='sub'&&sub.kind!=='kraken'||!sub.hp||!sub.rpm)continue
      const r=camera.position.distanceToSquared(sub)
      if(r>=distance)continue
      distance=r
      const pitch=(sub.pitch||0)-.3
      direction.set(sin(sub.yaw)*cos(pitch),sin(pitch),cos(sub.yaw)*cos(pitch))
      lamp.copy(sub).addScaledVector(direction,1.8)
      lamp.y+=1.3
    }
  }
  update.prepare=prepare
  return update
}
