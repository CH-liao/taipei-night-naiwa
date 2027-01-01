import * as T from 'three'
import {gateSpec,rotate,minus,previewGate,basis,along,dot} from './wormhole.js'
import {sound} from './sfx.js'
import {inTube,tunnelExit,launchDuration} from './eclipse.js'

// Use the displayed hull for the tunnel and the server deadline for the
// stationary launch. Hold the aperture closed over the first exterior frame.
export function launchTransition(){
  let previous,departed=false,emerged=-1,opacity=0
  const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u)
  return (v,clock,now,dt)=>{
    if(!v?.hp||v.id!=='cclassified'){
      previous=null;departed=false;emerged=-1
      return opacity=0
    }
    const tube=v.y< -48&&inTube(v.x,v.z)&&v.z>tunnelExit-39
    if(departed&&v.y>10&&previous< -48)emerged=now
    previous=v.y
    const charging=!!v.launchAt&&v.y< -48
    departed=tube||charging
    if(emerged>=0&&now-emerged<.64)return opacity=1-ease((now-emerged-.09)/.55)
    const target=charging?ease((launchDuration-(v.launchAt-clock)-.32)/.65):
      tube?ease((v.z-tunnelExit+39)/32)*ease(Math.max(0,v.speed)/15):0
    return opacity=Math.max(target,opacity-3*dt)
  }
}

const blue=0x389dff,orange=0xff9732,violet=0xb376ff
const vec=p=>new T.Vector3(p.x,p.y,p.z)
export function betweenPilot(gate,camera,v){
  const focus={x:v.x,y:v.y+2.76,z:v.z}
  const from=minus(camera,gate),to=minus(focus,gate)
  const a=dot(from,gate.n),b=dot(to,gate.n)
  if(a*b>0||a===b)return false
  const hit=along(from,minus(to,from),a/(a-b))
  return dot(hit,hit)<=gateSpec.radius**2
}
export function portalCaption(v,preview,t){
  const pair=v.portals
  const next=pair?.b?'雙向連線 · 重放藍門':pair?'B 橘門':'A 藍門'
  const hint=v.portalWait?'冷卻 '+v.portalWait+' 秒':preview?.error||
    (preview?.range?Math.round(preview.range)+' m':'')
  return next+'　'+hint+(pair?' '+Math.max(0,pair.end-t).toFixed(1)+' 秒'+(pair.b?'':' · '+Math.ceil(pair.hp)+' HP'):'')+'　Q '+(v.jumpWait?v.jumpWait+' 秒':'躍遷就緒')
}
export function mapPortals(c,v,t,pixel){
  const g=v?.portals
  if(!g)return
  c.save()
  c.globalAlpha=g.end-t<3?.7+.3*Math.sin(t*15):1
  c.lineWidth=2*pixel
  if(g.b){
    c.strokeStyle='#f2ddff';c.setLineDash([5*pixel,5*pixel])
    c.beginPath();c.moveTo(g.a.x,g.a.z);c.lineTo(g.b.x,g.b.z);c.stroke();c.setLineDash([])
  }
  for(const a of [g.a,g.b]){
    if(!a)continue
    c.strokeStyle=a===g.a?'#48bfff':'#ff9729'
    c.beginPath();c.arc(a.x,a.z,6*pixel,0,2*Math.PI)
    c.moveTo(a.x,a.z);c.lineTo(a.x+a.n.x*14*pixel,a.z+a.n.z*14*pixel);c.stroke()
  }
  c.restore()
}
// Reuse one off-screen lens. The world and its render targets are never cloned.
export function portalView(scene,camera,renderer){
  const group=new T.Group(),slots=[],lens=new T.PerspectiveCamera()
  const frustum=new T.Frustum(),projection=new T.Matrix4(),sphere=new T.Sphere()
  const disc=new T.CircleGeometry(gateSpec.radius,120),rim=new T.TorusGeometry(gateSpec.radius,.32,6,128)
  const fragments=new T.BufferGeometry(),vertices=[]
  for(let i=0;i<116;i++){
    const a=i*2.4,r=gateSpec.radius+.25+.93*Math.sin(i*7.3)**2
    vertices.push(r*Math.sin(a),r*Math.cos(a),.34*Math.sin(i))
  }
  fragments.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  let target,lastPortal,updated=-1,lastHum=-1,sequence,flash=-1
  group.name='wormholes';scene.add(group)
  function make(){
    const node=new T.Group()
    const edge=new T.Mesh(rim,new T.MeshBasicMaterial({transparent:true,depthWrite:false}))
    const dust=new T.Points(fragments,new T.PointsMaterial({size:.12,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    const face=new T.Mesh(disc,new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
      uniforms:{picture:{value:null},connected:{value:false},t:{value:0},tone:{value:new T.Color()},opacity:{value:1}},
      vertexShader:`varying vec2 xy; varying vec4 clipPos;
        void main(){xy=position.xy/${gateSpec.radius.toFixed(1)};clipPos=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=clipPos;}`,
      fragmentShader:`varying vec2 xy; varying vec4 clipPos;
        uniform sampler2D picture;uniform bool connected;uniform vec3 tone;uniform float opacity,t;
        void main(){
          float r=length(xy),wave=sin(5.*atan(xy.y,xy.x)-15.*r+t*3.);
          vec2 uv=.5+.5*clipPos.xy/clipPos.w+xy*.004*wave;
          vec3 base=connected?texture2D(picture,uv).rgb:tone*(.07+.12*wave);
          gl_FragColor=vec4(base+tone*(.42+.31*wave)*pow(r,5.),opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }))
    node.add(edge,dust,face);group.add(node)
    return {node,edge,dust,face,u:face.material.uniforms}
  }
  function aim(v,state,view){
    if(!v||v.kind!=='voidwalker'||!view.gateMode||v.portalWait)return
    return previewGate(v,basis(view.yaw,view.pitch).n,state.poles,v.portals?.b?null:v.portals?.a)
  }
  function draw(state,me,t,preview,steady=false){
    let used=0,nearest=Infinity,chosen
    group.visible=!!me
    if(!me)return
    const pilot=state.craft.get(me.vehicle)
    if(sequence!==me.warpSeq){
      if(me.warpSeq){flash=t;sound('warp',.34)}
      sequence=me.warpSeq
    }
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    function show(a,b,color,scale,ghost=false){
      sphere.center.copy(a);sphere.radius=gateSpec.radius+1.4
      if(!frustum.intersectsSphere(sphere))return
      const d=sphere.center.distanceTo(camera.position)
      const slot=slots[used++]??(slots[used-1]=make())
      const {node,edge,dust,u,face}=slot
      node.visible=true;node.position.copy(a)
      node.quaternion.setFromRotationMatrix(projection.makeBasis(vec(a.r),vec(a.up),vec(a.n)))
      node.scale.setScalar(scale)
      dust.rotation.z=t*1.1;dust.visible=d<=120
      edge.material.color.setHex(color);dust.material.color.setHex(color)
      edge.material.opacity=ghost?.6:.95
      u.tone.value.setHex(color);u.t.value=t;u.connected.value=false
      u.opacity.value=ghost?.18:b?.96:.54
      // The follow camera can still be on the other side after a crossing.
      // Keep the rim but never cover the pilot with the reverse view.
      face.visible=d<300&&!(b&&pilot&&betweenPilot(a,camera.position,pilot))
      if(face.visible&&b&&d<120&&d<nearest){nearest=d;chosen={a,b,u}}
      slot.at=t;slot.scale=scale
    }
    for(const v of state.craft.values()){
      const g=v.portals
      if(!g)continue
      const linked=g.b&&t>=g.open&&g.hp>0
      const size=g.b?T.MathUtils.clamp((t-g.open+gateSpec.link-.15)/.3,.05,1):1
      show(g.a,linked&&g.b,blue,size)
      if(g.b)show(g.b,linked&&g.a,orange,size)
    }
    if(preview?.gate)show(preview.gate,null,preview.error?0xf13962:violet,1,true)
    for(let i=used;i<slots.length;i++){
      const s=slots[i],age=t-s.at
      s.node.visible=age>=0&&age<.22
      if(s.node.visible){s.node.scale.setScalar(s.scale*(1-age/.22));s.u.connected.value=false}
    }
    if((nearest<36||pilot?.jumpCharge)&&t-lastHum>.6){sound('gateHum',.14);lastHum=t}
    // Ease the optical pulse in as well as out. Never kick the camera
    // five degrees in the first frame after the position discontinuity.
    if(!steady&&t>=flash&&t-flash<.24){
      camera.fov+=2.5*Math.sin(Math.PI*(t-flash)/.24)**2
      camera.updateProjectionMatrix()
    }
    // Allocate the exit view during placement instead of on the approach
    // frame which first has to render both ends.
    if(!target&&(chosen||pilot?.portals||preview?.gate)){
      target=new T.WebGLRenderTarget(768,512)
      renderer.initRenderTarget?.(target)
    }
    if(!chosen)return
    const {a,b,u}=chosen
    if(!lastPortal||lastPortal.x!==a.x||lastPortal.z!==a.z||nearest<=40||t-updated>=.12){
      const rel=minus(camera.position,a)
      lens.copy(camera,false)
      lens.position.copy(along(b,rotate(a,b,rel),1))
      lens.up.copy(rotate(a,b,new T.Vector3(0,1,0).applyQuaternion(camera.quaternion)))
      lens.lookAt(vec(rotate(a,b,camera.getWorldDirection(new T.Vector3()))).add(lens.position))
      lens.near=Math.max(.04,Math.abs(dot(rel,a.n))*.52);lens.updateProjectionMatrix()
      const prior=renderer.getRenderTarget()
      group.visible=false
      try{renderer.setRenderTarget(target);renderer.render(scene,lens)}
      finally{renderer.setRenderTarget(prior);group.visible=true}
      lastPortal=a;updated=t
    }
    u.picture.value=target.texture;u.connected.value=true
  }
  return {aim,draw}
}
