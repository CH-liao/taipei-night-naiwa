import * as T from 'three'
import {uploadInstances} from './render-buffers.js'
import {isLauncher} from './arsenal.js'

const capacity=96, standardSamples=20, interval=1/40
const shell={life:.24,opacity:.085,width:.031}
// A negative packed alpha selects the emissive ribbon in the same draw call.
const rotary={...shell,width:.186}
const krakenAA={...rotary,width:rotary.width*3}
const abyssMissile={...shell,width:shell.width*4}
const airTracer={life:.095,opacity:-.98,width:.126}
const voidBolt={life:.21,opacity:-.96,width:.2754},riftBolt={life:.31,opacity:-.97,width:.663}
const plasma={life:.16,opacity:-.95,width:.118}
const plume={life:.42,opacity:.145,width:.052}
// Retain 1.25 seconds of the shell's swept path, even after detonation.
const tankShell={life:1.25,opacity:.145,width:.52}
const tankSamples=Math.ceil(tankShell.life/interval)+3
const vehicleRocket={...plume,width:.156}
const salvoRocket={...vehicleRocket,width:.936}
const skyStrike={life:.62,opacity:.24,width:.56}
const gravityOrb={...plume,width:.26}
export const projectileScale=p=>p.skyStrike?3.6:p.tankShell?5:p.salvoRocket?4.5:p.gravityOrb?5:p.vehicleRocket?3:1
// The payload rotates within the group. Widen in its local transverse
// plane, keeping the existing flight-axis length and centre of rotation.
export function sizeProjectile(model,p){
  const length=p.skyStrike?2.8:p.salvoRocket?1.5:p.tankShell?2.5:p.gravityOrb?5:p.vehicleRocket?3:1
  model.scale.setScalar(length)
  const body=model.children[0]
  body.scale.x=body.scale.y=body.scale.z*projectileScale(p)/length
}
export const forceLayers=[[.46,.905],[1,.95],[1.18,1]]

// Two end positions and two tangents share one instance buffer. Expand
// perpendicular to the projected path in each camera, including mirrors.
// Clamp the width on screen so a close pass never fills the sight.
function ribbon(){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),minWidth:{value:.0015}},
    vertexShader:`
      #include <fog_pars_vertex>
      uniform float minWidth;
      varying float energy;
      varying float sky;
      varying float phase;
      varying float hot;
      varying float opacity;
      varying float across;
      varying vec3 world;
      void main(){
        vec4 p=mix(instanceMatrix[0],instanceMatrix[1],uv.x);
        vec4 tangent=mix(instanceMatrix[2],instanceMatrix[3],uv.x);
        world=p.xyz;
        vec4 mvPosition=modelViewMatrix*vec4(world,1.);
        vec3 direction=mat3(modelViewMatrix)*tangent.xyz;
        vec2 heading=mvPosition.xy*direction.z-mvPosition.z*direction.xy;
        vec2 normal=vec2(-heading.y,heading.x)/max(.00001,length(heading));
        float depth=max(.01,-mvPosition.z);
        float scale=depth/projectionMatrix[1][1];
        across=uv.y*2.-1.;
        // Negative widths mark gravity or tank trails. Opacity above one packs tank heat.
        // Scale both pixel clamps as well as physical width at every depth.
        phase=step(p.w,-3.);
        p.w+=4.*phase;
        sky=step(p.w,-1.);
        p.w+=2.*sky;
        energy=step(p.w,0.);
        float missile=step(4.,p.w);
        p.w-=4.*missile;
        float chain=step(2.,p.w);
        p.w-=2.*chain;
        float haze=step(1.,p.w);
        p.w-=haze;
        hot=haze*smoothstep(.106,.143,p.w);
        float ratio=missile>.5?4.:sky>.5?3.6:energy>.5?2.5:tangent.w<0.?(haze>.5?10.:5.):
          tangent.w>.4?9.:(chain>.5||tangent.w>.13)?3.:1.;
        mvPosition.xy+=normal*across*clamp(abs(tangent.w),minWidth*scale*ratio,.0038*scale*ratio*(1.+haze*(1.-hot)*.55));
        float oblique=length(heading)/max(.00001,depth*length(direction));
        opacity=abs(p.w)*smoothstep(.8,3.8,depth)*mix(.25,1.,smoothstep(.01,.2,oblique));
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying float energy;
      varying float sky;
      varying float phase;
      varying float hot;
      varying float opacity;
      varying float across;
      varying vec3 world;
      void main(){
        float edge=max(0.,1.-across*across);
        float wisp=.83+.11*sin(dot(world,vec3(1.32,.91,-1.14)))+.06*cos(dot(world,vec3(-2.3,1.71,.83)));
        vec3 glow=mix(vec3(.02,.22,1.),vec3(.52,1.,1.),edge*edge*edge);
        glow=mix(glow,mix(vec3(.15,.56,1.),vec3(.65,.94,1.),edge),sky);
        glow=mix(glow,mix(vec3(.36,.015,1.),vec3(.77,.94,1.),edge*edge*edge),phase);
        if(phase>.5){
        float bands=1.-smoothstep(.025,.16,abs(abs(across)-.64));
        glow+=bands*vec3(.38,.72,1.)*(.9+.4*sin(dot(world,vec3(4.,3.,5.))));
      }
      gl_FragColor=vec4(mix(vec3(.65,.70,.72),glow,energy),opacity*mix(wisp*edge*edge,edge,energy));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.65,.16)+vec3(.1,.31,.58)*edge*edge,hot);
        gl_FragColor.a+=hot*3.6*gl_FragColor.a;
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,capacity*(tankSamples-1))
  mesh.name='projectile-smoke'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  // The packed attributes are not object transforms. Never use them to
  // infer a bounding sphere for sorting or frustum tests.
  mesh.frustumCulled=false
  mesh.boundingSphere=new T.Sphere(new T.Vector3(),0)
  mesh.visible=false
  mesh.count=0
  return mesh
}

export function projectileTrails(options={}){
  const mesh=ribbon(),paths=new Map(),free=[]
  const data=mesh.instanceMatrix.array
  let time=0
  function sample(id,p,style,pin=false){
    if(!id||!Number.isFinite(p.x+p.y+p.z))return
    let path=paths.get(id)
    if(!path){
      if(!style||paths.size>=capacity)return
      path=free.pop()??{points:Array.from({length:standardSamples},()=>({}))}
      if(style===tankShell)while(path.points.length<tankSamples)path.points.push({})
      path.warpSeq=0
      path.style=style
      path.first=path.count=0
      path.impact=false
      path.bore=null
      paths.set(id,path)
    }
    if(p.warpSeq&&p.warpSeq!==path.warpSeq){
      path.first=path.count=0
      path.warpSeq=p.warpSeq
      path.bore=null
    }
    const {points,first,count}=path,samples=points.length
    if(count){
      // Do not stitch an older interpolated sample backwards through the
      // firing platform. Keep the real world-space path after it passes the tip.
      if(path.bore){
        const d=path.bore,m=points[first]
        if((p.x-m.x)*d.x+(p.y-m.y)*d.y+(p.z-m.z)*d.z<=0){
          if(pin)path.count=0
          return
        }
        path.bore=null
      }
      if(style===tankShell&&path.impact)return
      const last=points[(first+count-1)%samples]
      const d2=(p.x-last.x)**2+(p.y-last.y)**2+(p.z-last.z)**2
      if(d2<.0001)return // resting shells and repeated packets do not renew the smoke
      // Do not bridge a teleport or a stalled stream. Leave room for
      // the initial swept distance of a lag-compensated rail shot.
      if(time-last.t>.22||d2>(39+210*(time-last.t))**2)path.count=0
      else if(count>1&&!last.pin&&last.t-points[(first+count-2)%samples].t<interval){
        // Keep the live head attached between fixed-rate samples.
        path.count--
      }
    }
    const q=points[(first+path.count)%samples]
    q.x=p.x;q.y=p.y;q.z=p.z;q.t=time;q.pin=pin
    if(path.count===samples)path.first=(first+1)%samples
    else path.count++
  }
  // Preserve the two ends even on a close impact between snapshots.
  // Ignore hitscan flashes, local previews, web/venom and hand throws.
  function trail(p,fast){
    if(p.voidShot)return p.voidShot===2?riftBolt:voidBolt
    if(p.airCannon)return airTracer
    if(p.krakenAA)return krakenAA
    if(p.abyssMissile)return abyssMissile
    if(p.chain||p.voice==='chain')return rotary
    if(p.plasma)return plasma
    if(p.skyStrike)return skyStrike
    if(p.tankShell)return tankShell
    if(p.gravityOrb)return gravityOrb
    if(p.salvoRocket)return salvoRocket
    if(p.vehicleRocket)return vehicleRocket
    return fast?shell:plume
  }
  function event(e,pose){
    if(!e.projectile||e.preview)return
    const start=pose?.muzzle??e
    if(e.type==='launch'||e.type==='shot'&&isLauncher(e.weapon))sample(e.projectile,start,plume,true)
    else if(e.type==='mounted'&&e.voice!=='webShot'){
      sample(e.projectile,start,trail(e,e.voice==='chain'||e.voice==='autocannon'),true)
    }else if(e.type==='boom'||e.type==='burst'||e.type==='bounce'||e.type==='airImpact'){
      sample(e.projectile,e,null,true)
      const path=paths.get(e.projectile)
      if(e.type!=='bounce'&&path?.style===tankShell)path.impact=true
    }
    if(pose&&paths.has(e.projectile))paths.get(e.projectile).bore=pose.dir
  }
  function update(dt,projectiles,steady=false){
    mesh.count=0
    mesh.visible=false
    if(!projectiles||!Number.isFinite(dt)||dt<0||dt>plume.life){
      for(const path of paths.values())free.push(path)
      paths.clear()
      time=0
      return
    }
    // Keep the subpixel ribbon readable at 0.5–0.55 scale, including in the rear lens.
    mesh.material.uniforms.minWidth.value=options.quality==='ultraLow'?.00255:.0015
    time+=dt
    for(const [id,p] of projectiles){
      if(p.web||p.venom||p.kind!=='bolt'&&p.kind!=='rocket'&&!isLauncher(p.weapon))continue
      const fast=p.kind==='rocket'&&p.vx*p.vx+p.vy*p.vy+p.vz*p.vz>110**2
      sample(id,p,p.rest||p.field?null:trail(p,fast))
    }
    for(const [id,path] of paths){
      const {points,style}=path,samples=points.length
      while(path.count&&time-points[path.first].t>=style.life){
        path.first=(path.first+1)%samples
        path.count--
      }
      if(!path.count){
        paths.delete(id)
        free.push(path)
        continue
      }
      const width=style===gravityOrb||style===tankShell?-style.width:style.width
      const mark=style===voidBolt||style===riftBolt?-4:style===airTracer?-2:style===tankShell?1:style===abyssMissile?4:style===rotary||style===krakenAA?2:0
      const alpha=style.opacity*(steady?.68:1)
      for(let i=1;i<path.count;i++){
        const k=path.first+i
        const a=points[(k-1)%samples],b=points[k%samples]
        const prev=i>1?points[(k-2)%samples]:a,next=i+1<path.count?points[(k+1)%samples]:b
        const u=(time-a.t)/style.life,v=(time-b.t)/style.life
        let j=16*mesh.count++
        data[j++]=a.x;data[j++]=a.y;data[j++]=a.z;data[j++]=mark+alpha*(1-u)**1.6
        data[j++]=b.x;data[j++]=b.y;data[j++]=b.z;data[j++]=mark+alpha*(1-v)**1.6
        data[j++]=b.x-prev.x;data[j++]=b.y-prev.y;data[j++]=b.z-prev.z;data[j++]=width*(1+u)
        data[j++]=next.x-a.x;data[j++]=next.y-a.y;data[j++]=next.z-a.z;data[j++]=width*(1+v)
      }
    }
    mesh.visible=!!mesh.count
    uploadInstances(mesh)
  }
  return {mesh,event,update}
}
