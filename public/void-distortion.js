import * as T from 'three'
import {stations} from './gunnery.js'

// Draw the tears over the existing depth buffer, before the cockpit and HUD.
// One colour copy for all visible rifts. Pulse-only frames need no copy.
export function voidDistortion(){
  const size=new T.Vector2(),centre=new T.Vector3(),lens=new T.Vector3()
  const frame={value:null},clock={value:0},strength={value:1}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{frame,clock,strength,resolution:{value:size}},
    vertexShader:`
      varying vec2 pos;
      varying vec2 state;
      void main(){
        pos=position.xy;
        state=instanceMatrix[1].xy;
        vec4 centre=viewMatrix*vec4(instanceMatrix[0].xyz,1.);
        centre.xy+=pos*instanceMatrix[0].w;
        centre.z+=min(.025,-centre.z*.002);
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      uniform vec2 resolution;
      uniform float clock,strength;
      varying vec2 pos,state;
      float ring(float d,float r,float w){return 1.-smoothstep(0.,w,abs(d-r));}
      void main(){
        float d=length(pos);
        if(d>1.)discard;
        float u=clamp(state.x,0.,1.);
        float a=atan(pos.y,pos.x+.00001);
        vec2 n=pos/max(.001,d);
        float taper=1.-smoothstep(.78,1.,d);
        if(state.y<.5){
          float core=.075+.18*sin(3.14159*u);
          float helix=sin(4.*a+12.*d+u*13.);
          float thread=pow(max(0.,helix),14.)*taper;
          float rim=ring(d,.965,.034);
          float collapse=ring(d,1.-u,.065);
          float shock=ring(d,sqrt(u),.052)*(1.-u);
          float glow=.58*thread+.85*collapse+.53*rim+.8*shock;
          vec3 c=mix(vec3(.09,.015,.22),vec3(.44,.12,.96),thread);
          c*=smoothstep(core*.62,core,d);
          c+=vec3(.26,.78,1.)*(ring(d,core,.058)+glow*.68);
          gl_FragColor=vec4(c,min(.86,glow+.17*taper+.43*(1.-smoothstep(.0,core,d))));
          return;
        }
        bool flying=state.y<1.5;
        float wave=flying?.65+.07*sin(clock*14.):1.-pow(1.-u,3.);
        float life=flying?1.:1.-smoothstep(.45,1.,u);
        // Angular sectors slide against one another on irregular fault lines.
        float split=sin(a*5.+d*2.3+.34*sin(d*29.+a*3.)+u*.65);
        float fissure=(1.-smoothstep(0.,.038+.13*(1.-d),abs(split)))*taper;
        float echo=ring(d,wave*.74+.04*sin(a*6.+clock*5.),.028);
        float arc=ring(d,wave,.04+.045*u)+.65*echo;
        float shear=sign(split)*(.38+.62*abs(sin(a*7.+d*6.)));
        vec2 uv=gl_FragCoord.xy/resolution;
        vec2 delta=(n*(.48+.72*arc)+vec2(-n.y,n.x)*shear)
          *strength*life*taper*(flying?10.:26.)/resolution;
        vec3 color=texture2D(frame,uv+delta).rgb;
        color.r=texture2D(frame,uv+delta*1.36).r;
        color.b=texture2D(frame,uv+delta*.68).b;
        color=mix(color,vec3(.045,.006,.13),taper*.57);
        float core=ring(d,.14+.04*sin(clock*16.),.06);
        color+=vec3(.46,.13,.88)*(arc+.23*taper)+vec3(.56,.87,1.)*(fissure+core);
        gl_FragColor=vec4(color,life*(1.-smoothstep(.91,1.,d)));
      }`
  })
  const batch=new T.InstancedMesh(new T.PlaneGeometry(2,2),material,64)
  batch.frustumCulled=false
  batch.name='void-refraction'
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const impacts=Array.from({length:10},()=>({age:1}))
  let slot=0,shots
  function hit(e){
    if(e.voidShot!==2)return
    const p=impacts[slot++%impacts.length]
    p.x=e.x;p.y=e.y;p.z=e.z;p.radius=e.radius;p.age=0
  }
  function update(dt,projectiles){
    shots=projectiles
    for(const p of impacts)if(p.age<1)p.age=shots?p.age+dt/.92:1
  }
  function draw(renderer,camera,t,steady){
    if(!shots)return
    batch.count=0
    let copy=false
    function add(p,r,age,mode){
      if(batch.count>=64)return
      centre.copy(p)
      lens.copy(centre).applyMatrix4(camera.matrixWorldInverse)
      const depth=-lens.z
      if(depth<.15||depth>520||Math.abs(lens.x)>depth/camera.projectionMatrix.elements[0]+r||
        Math.abs(lens.y)>depth/camera.projectionMatrix.elements[5]+r)return
      const offset=batch.count++*16,data=batch.instanceMatrix.array
      data[offset]=p.x;data[offset+1]=p.y;data[offset+2]=p.z
      data[offset+3]=Math.min(r,depth*.64)
      data[offset+4]=age;data[offset+5]=mode
      if(mode)copy=true
    }
    for(const g of shots.values()){
      if(g.field==='void')add(g,g.fieldRadius,1-g.fuse/stations.voidwalker.gun.linger,0)
      else if(g.voidShot===2)add(g,4.505,.5,1)
      else if(g.voidShot===1)add(g,1.12,.5+.26*Math.sin(12*t),0)
    }
    for(const p of impacts)if(p.age<1)add(p,p.radius,p.age,2)
    if(!batch.count)return
    if(copy){
      renderer.getDrawingBufferSize(size)
      if(frame.value?.image.width!==size.x||frame.value.image.height!==size.y){
        frame.value?.dispose()
        frame.value=new T.FramebufferTexture(size.x,size.y)
      }
      renderer.copyFramebufferToTexture(frame.value)
    }
    clock.value=t;strength.value=steady?.22:1
    batch.instanceMatrix.needsUpdate=true
    const clear=renderer.autoClear
    try{renderer.autoClear=false;renderer.render(batch,camera)}
    finally{renderer.autoClear=clear}
  }
  return {update,hit,draw}
}
