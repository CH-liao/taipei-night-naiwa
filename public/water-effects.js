import {wetAt} from './world-coast.js'
import {uploadInstances} from './render-buffers.js'
import * as T from 'three'
import {water,marinas} from './map.js'
import {marine} from './rules.js'
import {westLip} from './water-climb.js'

const river=water[0],{abs,sin,cos,min,max,PI}=Math
const edge=river.w/2,limit=river.d/2
const wet=wetAt

// Flush quay facing, fenders, reflector bands and submerged ladder rungs.
// One shared mesh, with the river-side edge matching the climbable lip.
function piers(world){
  const fittings=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.63}),marinas.length*32)
  const mark=new T.Object3D(),color=new T.Color()
  fittings.count=0
  fittings.name='mooring-fenders'
  function piece(x,y,z,w,h,d,c){
    mark.position.set(x,y,z)
    mark.scale.set(w,h,d)
    mark.updateMatrix()
    fittings.setMatrixAt(fittings.count,mark.matrix)
    fittings.setColorAt(fittings.count++,color.setHex(c))
  }
  for(const m of marinas){
    if(m.coast)continue
    const dir=m.west?-1:1,x=m.west?westLip(m.z):river.x+edge
    piece(x+dir*.22,-.39,m.z,.44,.76,9.6,0x50555c)
    piece(x+dir*.18,-.067,m.z,.37,.106,9.6,0x988364)
    for(const side of [-1,1]){
      for(const d of [1.6,3.95]){
        const z=m.z+side*d
        piece(x,-.36,z,.12,.68,.31,0x17242d)
        for(const y of [-.103,-.34])piece(x,-.003+y,z,.131,.068,.323,0xfab34d)
      }
      piece(x-dir*.046,-.69,m.z+side*.275,.066,1.34,.055,0xa6b7bc)
    }
    for(let j=0;j<5;j++)piece(x-dir*.047,-.085-j*.27,m.z,.069,.05,.58,0xe2b05f)
  }
  fittings.visible=false
  world.add(fittings)
  return fittings
}

// A camera-local ribbon of moving wavelets, bright foam against the quay
// and broken gold/teal reflections below the lamps at the nearest piers.
function frontage(world){
  const clock={value:0},east={value:0},west={value:0}
  const edgeHardware=piers(world)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock,east,west},
    vertexShader:`varying vec3 pos;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pos=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`uniform float clock,east,west;
      varying vec3 pos;
      void main(){
        vec2 v=pos.xz;
        float side=v.x-(${river.x.toFixed(2)});
        float t=clock;
        float bank=${edge.toFixed(2)}-abs(side);
        float a=sin(v.x*4.9+sin(v.y*.86+t)+t*1.4);
        float b=sin(v.y*5.7+v.x*1.7-t*2.1+sin(v.x*1.4+t*.55));
        float chop=.5*a+.5*b;
        float curl=1.-smoothstep(.015,.13,abs(bank-.17-.10*chop));
        float line=max(0.,1.-bank*.7)*(.14+.2*chop);
        float lamp=abs(abs(v.y-(side>0.?east:west)+.37*a)-4.3);
        float glint=exp(-lamp*lamp/(.15+bank*.31)-bank*.15)*smoothstep(-.42,.91,chop);
        float foam=curl*.5+line+.085*smoothstep(.67,1.,chop);
        vec3 tint=mix(vec3(.23,.59,.65),vec3(1.,.63,.19),smoothstep(.02,.4,glint));
        float alpha=(foam+.71*glint)*(1.-smoothstep(47.,95.,distance(cameraPosition,pos)));
        gl_FragColor=vec4(tint,clamp(alpha,0.,.82));
        #include <colorspace_fragment>
      }`
  })
  const sheen=new T.Mesh(new T.PlaneGeometry(river.w,200),material)
  sheen.name='quay-reflections'
  sheen.rotation.x=-PI/2
  sheen.visible=false
  world.add(sheen)
  return (time,camera)=>{
    sheen.visible=!!camera&&abs(camera.x-river.x)<edge+95&&camera.y<95
    edgeHardware.visible=sheen.visible
    if(!sheen.visible)return
    clock.value=time
    sheen.position.set(river.x,river.y+.009,max(-limit+100,min(limit-100,camera.z)))
    east.value=west.value=5000
    for(const pier of marinas){
      const lamp=pier.west?west:east
      if(abs(pier.z-camera.z)<abs(lamp.value-camera.z))lamp.value=pier.z
    }
  }
}

export function waterEffects(world){
  const sheen=frontage(world),stamp=new T.Object3D(),tint=new T.Color()
  const drops=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),
    new T.MeshBasicMaterial({color:0xbde7ef,transparent:true,opacity:.54,depthWrite:false}),320)
  const rings=new T.InstancedMesh(new T.RingGeometry(.959,1,40),
    new T.MeshBasicMaterial({transparent:true,opacity:.64,depthWrite:false,blending:T.AdditiveBlending}),112)
  drops.name='water-spray';rings.name='surface-ripples'
  const batches=[rings,drops]
  for(const mesh of batches){
    mesh.visible=mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    world.add(mesh)
  }
  const bursts=Array.from({length:12},()=>({age:2}))
  let cursor=0,last
  function splash(e){
    if(!Number.isFinite(e.x+e.z)||!wet(e.x,e.z))return
    const b=bursts[cursor++%bursts.length]
    b.age=0;b.x=e.x;b.z=e.z;b.size=min(3.6,max(.5,e.force||1))
  }
  function ring(x,z,r,stretch,yaw,light){
    if(rings.count>=112||light<=0||!wet(x,z))return
    stamp.position.set(x,river.y+.023,z)
    stamp.rotation.set(-PI/2,yaw,0,'YXZ')
    stamp.scale.set(r,r*stretch,1)
    stamp.updateMatrix()
    rings.setColorAt(rings.count,tint.setRGB(light*.26,light*.62,light*.7))
    rings.setMatrixAt(rings.count++,stamp.matrix)
  }
  function spray(b,economy){
    const t=b.age,s=b.size
    for(let j=0;j<3;j++){
      const d=t-j*.135
      if(d>=0)ring(b.x,b.z,(.28+d*1.63)*s,.85,j*.4,max(0,1-d*.85))
    }
    if(t>1)return
    for(let i=0;i<34+s*17&&drops.count<320;i+=economy?3:1){
      const a=i*2.4,k=sin(i*9.2)*.38+.62,h=1.7+k*1.36+s*.5
      const y=h*t-4.905*t*t
      if(y<0)continue
      const r=(.23+t*(1.2+.87*k))*s
      const x=b.x+r*sin(a),z=b.z+r*cos(a)
      if(!wet(x,z))continue
      stamp.position.set(x,river.y+y,z)
      stamp.rotation.set(h*.25-t*1.54,a,0,'YXZ')
      const w=(.006+.009*k)*Math.sqrt(s)
      stamp.scale.set(w,w*(1.6+2.2*Math.abs(h-9.81*t)/h),w)
      stamp.updateMatrix()
      drops.setMatrixAt(drops.count++,stamp.matrix)
    }
  }
  function reset(){
    sheen(0,null);last=undefined
    for(const b of bursts)b.age=2
    for(const mesh of batches){mesh.count=0;mesh.visible=false}
  }
  function update(t,camera,state,me,pos,economy=false){
    sheen(t,camera)
    const dt=last==null?0:max(0,t-last)
    last=t
    for(const mesh of batches)mesh.count=0
    for(const b of bursts)if(b.age<1.55){
      b.age+=dt
      if(abs(b.x-camera.x)<65&&abs(b.z-camera.z)<65)spray(b,economy)
    }
    if(camera.x<river.x+edge+82){
      if(me?.swimming&&!me.climb){
        const a=pos??me
        for(let i=0;i<3;i++){
          const phase=(t*(me.speed?.96:.46)+i/3)%1
          ring(a.x,a.z,.33+.93*phase,1.16,me.yaw,.55*(1-phase))
        }
      }
      for(const group of [state.vehicles,state.craft])if(group)for(const v of group.values()){
        if(!v.hp||abs(v.z-camera.z)>68||abs(v.x-camera.x)>68||abs(v.y-river.y)>2.2)continue
        if(!v.sinking&&v.kind!=='amphibian'&&!marine(v.kind))continue
        const speed=abs(v.speed||0)
        if(!v.sinking&&speed<.28)continue
        for(let i=0;i<4;i++){
          const phase=(t*.71+i/4)%1
          const trail=-phase*min(8,speed)*Math.sign(v.speed)
          ring(v.x+trail*sin(v.yaw),v.z+trail*cos(v.yaw),.9+phase*1.93,1.42,v.yaw,.52*(1-phase))
        }
      }
    }
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      uploadInstances(mesh)
    }
  }
  function prepare(){
    rings.setColorAt(0,tint)
    return [rings,drops,world.getObjectByName('quay-reflections'),world.getObjectByName('mooring-fenders')]
  }
  return {update,reset,splash,prepare}
}
