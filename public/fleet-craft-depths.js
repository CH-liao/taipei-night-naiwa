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
export function diveLighting(scene,sky,waterMesh,noise){
  const shallows=new T.Color(0x207b87),deep=new T.Color(0x072844),tone=new T.Color()
  let bed
  let job
  function* prepare(){
    job??=riverBed(noise,waterMesh.material.uniforms.clock)
    while(!bed){
      const next=job.next()
      if(!next.done){yield;continue}
      bed=next.value
      bed.visible=false
      scene.add(bed)
    }
    return bed
  }
  function update(camera,state){
    const {x,y,z}=camera.position
    const inside=y<river.y&&wetAt(x,z)
    if(!inside){
      if(bed)bed.visible=false
      sky.visible=true
      return
    }
    if(!bed)for(const _ of prepare()){}
    sky.visible=false
    bed.visible=true
    const range=T.MathUtils.smoothstep(river.y-y,0,river.depth)
    tone.copy(shallows).lerp(deep,range)
    scene.fog.color.copy(tone)
    scene.background.copy(tone)
    scene.fog.density=.029+.012*range
    const {lamp,direction}=bed.userData
    let distance=Infinity
    lamp.set(0,1e4,0)
    if(state?.craft)for(const sub of state.craft.values()){
      if(sub.kind!=='sub'||!sub.hp||!sub.rpm)continue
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
