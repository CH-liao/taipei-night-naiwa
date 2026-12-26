import * as T from 'three'
import {buildings,shops,arcades,piers,warehouse,benches} from './map.js'

function surface(w,h) {
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  return canvas.getContext('2d')
}

// The sky is stationary in angle. Bake soft clouds, mountain ridges and a
// moon halo once instead of sampling a noise field across the whole viewport.
export function nightSky(random) {
  const c=surface(2048,512)
  const sky=c.createLinearGradient(0,0,0,440)
  for(const [y,color] of [[0,'#060b23'],[.53,'#101b3c'],[.74,'#283966'],[.87,'#604972'],[.94,'#9c6688'],[1,'#292c50']])sky.addColorStop(y,color)
  c.fillStyle=sky;c.fillRect(0,0,2048,512)
  for(let i=0;i<1100;i++){
    const r=.2+random()*.75
    c.fillStyle=i%4?'#b2dfff69':'#f6e5da8f'
    c.fillRect(random()*2048,random()*368,r,r)
  }
  const moon=c.createRadialGradient(1421,304,0,1421,304,77)
  for(const [r,color] of [[0,'#fff7d8'],[.111,'#fdf4d8'],[.12,'#e1edf3b8'],[.19,'#b2cbfc61'],[.5,'#ccb4fc2a'],[1,'#b6c5f900']])moon.addColorStop(r,color)
  c.fillStyle=moon;c.fillRect(1344,227,154,154)
  for(const scale of [18,8,4]){
    const layer=surface(128/scale*4,28)
    for(let y=0;y<28;y++)for(let x=0;x<layer.canvas.width;x++){
      const n=random()
      layer.fillStyle=n<.47?'#12163626':n<.7?'#b4b2da0c':'#070a2600'
      layer.fillRect(x,y,1,1)
    }
    c.drawImage(layer.canvas,0,132+scale*5,2048,218)
  }
  for(let layer=0;layer<3;layer++){
    c.fillStyle=['#4a4369','#393b62','#29355b'][layer]
    c.beginPath();c.moveTo(0,512)
    for(let x=0;x<=2048;x+=4){
      const t=x*Math.PI/1024
      c.lineTo(x,372+layer*14+14*Math.sin(t*7+layer)+7*Math.sin(t*27)+2*Math.cos(t*63)+random()*2)
    }
    c.lineTo(2048,512);c.closePath();c.fill()
  }
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  const skyMesh=new T.Mesh(new T.SphereGeometry(301,96,32,0,Math.PI*2,0,Math.PI*.63),
    new T.MeshBasicMaterial({map,side:T.BackSide,depthWrite:false,fog:false}))
  skyMesh.name='night-sky'
  skyMesh.renderOrder=-3
  return skyMesh
}

// Ground-level contact and key-light shadows for fixed structures. The same
// surface spans adjacent blocks, so shadows don't stop at a tile boundary.
export function streetShade() {
  const c=surface(1536,1536),k=1536/214
  c.scale(k,k);c.translate(107,107)
  c.shadowColor='#060919'
  function shade(x,z,w,d,reach,blur,alpha) {
    const l=x-w/2,r=x+w/2,b=z-d/2,t=z+d/2
    c.globalAlpha=alpha;c.shadowBlur=blur*k
    c.beginPath()
    c.moveTo(r,t);c.lineTo(l,t);c.lineTo(l-reach,t-reach*.77)
    c.lineTo(l-reach,b-reach*.77);c.lineTo(r-reach,b-reach*.77);c.lineTo(r,b)
    c.closePath();c.fillStyle='#05081d';c.fill()
  }
  for(const {x,z,w,d,h} of buildings){
    shade(x,z,w,d,Math.min(7,h*.36),2.6,.27)
    shade(x,z,w+.36,d+.36,.34,.94,.85)
  }
  for(const {x,z} of shops) {
    shade(x,z-1,10.1,9.1,2,1.65,.34)
    shade(x,z+.85,3.7,.64,.28,.46,.78)
    for(const s of [-1,1])shade(x+s*4.29,z-1.5,.92,6.1,.22,.66,.83)
  }
  for(const {canopy,pillars} of arcades){
    shade(canopy.x,canopy.z,canopy.w,canopy.d,1.05,1.21,.49)
    for(const b of pillars)shade(b.x,b.z,.54,.54,1,.53,.86)
  }
  for(const b of [...piers,...warehouse.crates,...warehouse.shell])shade(b.x,b.z,b.w,b.d,.45,.57,.59)
  for(const b of benches)shade(b.x,b.z,2.1,.65,.3,.3,.68)
  shade(-75,0,11.2,144,3,3,.5)
  shade(54,-31,34,3.4,2.4,2,.31)
  for(let z=-84;z<92;z+=14)for(const x of [-103,-86,-66.5])shade(x,z,2.7,2.3,1.6,1.24,.63)
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(214,214),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  mesh.name='street-shadows'
  mesh.position.y=.005;mesh.rotation.x=-Math.PI/2;mesh.renderOrder=-2
  return mesh
}

// Project virtual signs below y=0 onto the actual road. Rescale clip coordinates
// to keep the texture perspective of the mirrored sign, but test depth at the
// road so vehicles and the player naturally occlude it. No second scene pass.
export function rainReflections(positions,uvs,labels,noise) {
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
  const corners=new Float32Array(uvs.length)
  for(let i=0;i<corners.length;i+=12)corners.set([0,1,1,1,1,0,0,1,1,0,0,0],i)
  geometry.setAttribute('corner',new T.BufferAttribute(corners,2))
  const material=new T.ShaderMaterial({
    uniforms:{labels:{value:labels},noise:{value:noise}},
    side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 corner;
      varying vec3 vSource;
      varying vec2 vUv;
      varying vec2 vCorner;
      void main(){
        vSource=position;
        vUv=uv;
        vCorner=corner;
        float height=max(0.05,cameraPosition.y);
        float k=height/(height+position.y);
        vec3 projected=vec3(mix(cameraPosition.xz,position.xz,k),-0.003).xzy;
        gl_Position=projectionMatrix*viewMatrix*vec4(projected,1.)/k;
      }`,
    fragmentShader:`
      uniform sampler2D labels;
      uniform sampler2D noise;
      varying vec3 vSource;
      varying vec2 vUv;
      varying vec2 vCorner;
      void main(){
        float h=max(0.05,cameraPosition.y);
        vec2 p=mix(cameraPosition.xz,vSource.xz,h/(h+vSource.y));
        vec2 edge=min(vCorner,1.-vCorner);
        float fade=smoothstep(0.,.15,edge.x)*smoothstep(0.,.28,edge.y);
        fade*=1.-smoothstep(6.,19.,distance(p,vSource.xz));
        fade*=1.-smoothstep(4.,9.,h);
        if(fade<=0.)discard;
        vec3 grain=texture2D(noise,p/9.).rgb;
        vec2 ripple=(grain.rg-.5)*vec2(.009,.022);
        vec3 light=texture2D(labels,vUv+ripple,1.25).rgb;
        gl_FragColor=vec4(light,fade*(.12+.51*grain.b));
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  mesh.renderOrder=-1
  mesh.name='wet-sign-reflections'
  return mesh
}

export function wetNoise(random) {
  const size=256,data=new Uint8Array(size*size*4)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const offset=4*(i+j*size),x=Math.PI*i/128,z=Math.PI*j/128
    const wet=.5+.22*Math.sin(3*x+Math.sin(2*z))+.18*Math.sin(5*z+2*x)+.1*Math.cos(z*13+x*8)
    data[offset]=random()*255
    data[offset+1]=random()*255
    data[offset+2]=wet*(80+random()*175)
    data[offset+3]=255
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Reproject the far bank through the river's moving surface normal. This
// texture uses the same building heights and positions as the western shore.
export function riverside(bank,noise,random) {
  const c=surface(2048,384)
  const sky=c.createLinearGradient(0,0,0,384)
  sky.addColorStop(0,'#1d2949');sky.addColorStop(1,'#755a89')
  c.fillStyle=sky;c.fillRect(0,0,2048,384)
  for(const {z,h} of bank){
    const x=(z+128)*8
    c.fillStyle='#101b32';c.fillRect(x-48,384-h*8,96,h*8)
    for(let i=0;i<6;i++)for(let j=1;j<h/2.3;j++){
      c.fillStyle=random()<.45?'#273765':random()<.5?'#6bcbfb':'#ffad6d'
      c.fillRect(x-43+i*15,384-j*18,9,8)
    }
    c.fillStyle=random()<.5?'#ff8c59':'#a3e1ff'
    c.fillRect(x-13,364,26,13)
  }
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.ShaderMaterial({
    uniforms:{bank:{value:map},noise:{value:noise},clock:{value:0}},
    vertexShader:`
      varying vec3 vWorld;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        vWorld=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec3 vWorld;
      uniform sampler2D bank;
      uniform sampler2D noise;
      uniform float clock;
      void main(){
        vec2 uv=vWorld.xz;
        vec2 d=texture2D(noise,uv/vec2(9.,28.)+vec2(clock*.008,clock*.004)).rg-.5;
        d+=texture2D(noise,uv/vec2(17.,65.)-vec2(clock*.005,clock*.003)).rg-.5;
        vec3 look=normalize(vWorld-cameraPosition);
        vec3 ray=reflect(look,normalize(vec3(.135*d.x,1.,.04*d.y)));
        vec3 farBank=vWorld+ray*((-151.-uv.x)/min(-.01,ray.x));
        vec3 color=texture2D(bank,vec2((farBank.z+128.)/256.,farBank.y/48.)).rgb;
        float t=(-19.-uv.y)/(abs(ray.z)<.001?.001:ray.z);
        vec3 bridge=vWorld+t*ray;
        if(t>0.&&bridge.x>-154.&&bridge.x< -108.){
          float arch=4.2+10.*sin((bridge.x+154.)*3.14159/46.);
          float shape=min(abs(bridge.y-arch),abs(bridge.y-4.2));
          color+=vec3(.83,.091,.047)*(1.-smoothstep(.2,1.4,shape));
        }
        float grazing=pow(max(.0,1.+look.y),2.);
        gl_FragColor=vec4(mix(vec3(.005,.022,.05),color,.16+.51*grazing),1.);
        #include <colorspace_fragment>
      }`
  })
  const water=new T.Mesh(new T.PlaneGeometry(49,240),material)
  water.name='riverside-water'
  water.rotation.x=-Math.PI/2
  water.position.set(-131,-.52,0)
  return water
}
