import * as T from 'three'
import {reefs} from './world-coast.js'
import {roofs} from './weather.js'
import {buildings,shops,arcades,piers,warehouse,benches,garage,airport,water as waterways,outskirts,venues,busStops,marketRows} from './map.js'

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
  for(const [y,color] of [[0,'#050b14'],[.53,'#101e2e'],[.74,'#2b394a'],[.87,'#595565'],[.94,'#926f66'],[1,'#363f48']])sky.addColorStop(y,color)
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
    // Match the terminal texel at both ends of the cylindrical horizon.
    layer.drawImage(layer.canvas,0,0,1,28,layer.canvas.width-1,0,1,28)
    c.drawImage(layer.canvas,0,132+scale*5,2048,218)
  }
  for(let layer=0;layer<3;layer++){
    c.fillStyle=['#504950','#303a48','#21303f'][layer]
    c.beginPath();c.moveTo(0,512)
    for(let x=0;x<=2048;x+=4){
      const t=x*Math.PI/1024
      c.lineTo(x,372+layer*14+14*Math.sin(t*7+layer)+7*Math.sin(t*27)+2*Math.cos(t*63)+random()*2)
    }
    c.lineTo(2048,512);c.closePath();c.fill()
  }
  // City light spilling into the foothills, baked once with the sky.
  for(let i=0;i<2048;i+=2){
    const t=i*Math.PI/1024,h=410+7*Math.sin(11*t)+4*Math.sin(31*t)
    const level=(Math.sin(i*27.14)+1)/2
    c.fillStyle=level>.72?'#ffba748c':'#a9c9ff45'
    c.fillRect(i,h+level*8,1,1.1)
    if(i%32===0)c.fillRect(i,h+7,1.6,1.6)
  }
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  map.wrapS=T.RepeatWrapping
  const skyMesh=new T.Mesh(new T.SphereGeometry(301,96,32,0,Math.PI*2,0,Math.PI*.63),
    new T.MeshBasicMaterial({map,side:T.BackSide,depthWrite:false,fog:false}))
  skyMesh.name='night-sky'
  skyMesh.renderOrder=-3
  return skyMesh
}

// A shared, low-frequency light field for the *fixed* shop windows and
// covered arcades. It adds bounced light to both the pavement and geometry
// at the same coordinate. Dynamic lamp pools stay out of this texture.
export function streetLighting(noise) {
  const c=surface(768,969)
  c.scale(768/214,969/270);c.translate(107,107)
  c.fillStyle='#0a1018';c.fillRect(-107,-107,214,270)
  c.globalCompositeOperation='lighter'
  function glow(x,z,w,d,color,a) {
    c.save();c.translate(x,z);c.scale(w,d)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    for(const [p,alpha] of [[0,a],[.42,a*.68],[.82,a*.12],[1,0]])g.addColorStop(p,'rgba('+color+','+alpha+')')
    c.fillStyle=g;c.fillRect(-1,-1,2,2)
    c.restore()
  }
  for(const {x,z,w,d,h} of buildings){
    const s=Math.sign(48*Math.round(x/48)-x),t=Math.sign(48*Math.round(z/48)-z)
    const tone=h<14?'249,156,76':h>27?'160,207,231':'233,204,176'
    glow(x+t,z+(d*.5+1)*t,w*.67,6,tone,.6)
    glow(x+(w*.5+1)*s,z-s,6,d*.71,tone,.52)
    glow(x-s*w/2,z,3,3,'150,170,190',.28)
    glow(x,z-t*d/2,3,3,'150,170,190',.28)
  }
  for(const {x,z,type} of shops){
    if(type==='garage'){
      glow(x,z+4,17,15,'208,215,221',.55)
      for(const car of garage.displays)glow(car.x,car.z,5.3,3.8,'229,232,238',.79)
      continue
    }
    const tone=type==='food'?'255,251,229':'245,198,147'
    glow(x,z-.6,8,6,tone,.97)
    glow(x,z+4,7,7,tone,.84)
  }
  for(const {canopy} of arcades)for(let i=-2;i<=2;i++){
    glow(canopy.x+i*5,canopy.z,4,5,'245,187,116',.52)
  }
  glow(warehouse.x,warehouse.z,9,7,'234,149,84',.91)
  for(const {x,z} of marketRows)glow(x,z,3.71,5.22,'255,182,101',.77)
  for(const {x,z,back} of busStops)glow(x-back*.8,z,2.76,4.12,'184,213,220',.53)
  glow(62,-31,18,7,'177,210,232',.53)
  for(const b of [airport.terminal,...airport.hangars]){
    for(const sign of [-1,1])glow(b.x,b.z+sign*b.d/2,b.w*.78,8,'194,211,217',.65)
  }
  // The RGB channels carry shop light. Reserve alpha for exposure to rain,
  // so pavement beneath covered stalls and shelters stays free of drops.
  c.globalCompositeOperation='destination-out'
  c.fillStyle='rgba(0,0,0,.84)'
  for(const {x,z,w,d} of roofs)c.fillRect(x-w/2,z-d/2,w,d)
  const field=new T.CanvasTexture(c.canvas)
  field.name='fixed-window-light'
  const rainfall={value:0},ambient={value:0}
  function apply(material,kind){
    material.customProgramCacheKey=()=>kind
    material.onBeforeCompile=shader=>{
      shader.uniforms.cityField={value:field}
      shader.uniforms.cityGrain={value:noise}
      shader.uniforms.rainfall=rainfall
      shader.uniforms.skyLight=ambient
      shader.uniforms.cityClock=apply.clock
      shader.uniforms.cityDetail=apply.detail
      shader.vertexShader='varying vec3 vCityPoint;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 cityVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          cityVertex=instanceMatrix*cityVertex;
        #endif
        vCityPoint=(modelMatrix*cityVertex).xyz;
      `)
      shader.fragmentShader=`
        uniform sampler2D cityField;
        uniform sampler2D cityGrain;
        uniform float rainfall;
        uniform float skyLight;
        uniform float cityClock;
        uniform float cityDetail;
        varying vec3 vCityPoint;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 p=vCityPoint;
        if(cityDetail>=2.){
          // No shop field, wet specular, grain or ripple samples on the two
          // performance presets. Still communicate how wet the road is.
          ${kind==='pavement'?'outgoingLight*=.85-.19*rainfall;':
            kind==='walls'?'outgoingLight*=.76*(.52+.48*smoothstep(0.,.7,p.y));':'outgoingLight*=.91;'}
        }else{
        vec2 groundUV=vec2(p.x+107.,163.-p.z)/vec2(214.,270.);
        vec4 fieldSample=texture2D(cityField,groundUV);
        vec3 shopLight=fieldSample.rgb;
        float inset=min(min(groundUV.x,groundUV.y),min(1.-groundUV.x,1.-groundUV.y));
        shopLight*=smoothstep(-.016,.0,inset)*(1.-.49*skyLight);
        vec2 surfaceUV=p.xz+vec2(.471,1.)*p.y;
        vec3 grit=texture2D(cityGrain,surfaceUV*.435).rgb;
        vec3 stain=texture2D(cityGrain,surfaceUV*.069).rgb;
        float scatter=.82+.26*grit.r+.14*stain.g-.21*stain.b;
        ${kind==='pavement'?`
          float damp=smoothstep(.12,.7,stain.b+.27*grit.b+.23*rainfall)*(1.-.57*skyLight*(1.-rainfall));
          float camDist=distance(cameraPosition,p);
          float graze=1.-clamp((cameraPosition.y-p.y)/max(.1,camDist),0.,1.);
          outgoingLight*=scatter*(vec3(.81)-.34*damp+1.19*shopLight);
          outgoingLight+=shopLight*shopLight*(.053+.19*damp)*graze*graze;
          // Anchor rings to the pavement. Fade before a ripple shrinks
          // below one pixel to avoid shimmer on the far side of a street.
          if(cityDetail<.5 && rainfall>.04 && damp>.38 && camDist<17.){
            float exposed=max(step(5.,p.y),fieldSample.a);
            if(exposed>.35){
              vec2 cell=p.xz*1.33;
              vec3 rnd=texture2D(cityGrain,(floor(cell)+.5)/256.).rgb;
              float t=fract(cityClock*(.74+rnd.r)+rnd.g*9.);
              float radial=length(fract(cell)-.5-(rnd.rg-.5)*.51);
              float ring=1.-smoothstep(.0,.019,abs(radial-.223*t));
              outgoingLight+=(vec3(.068,.082,.093)+shopLight*.18)*ring*(1.-t)*damp*rainfall*
                (1.-smoothstep(7.,17.,camDist));
            }
          }
        `:kind==='walls'?`
          float bounce=1.-smoothstep(2.,7.5,p.y);
          float foot=.52+.48*smoothstep(0.,.7,p.y);
          outgoingLight*=scatter*foot*(vec3(.75)+.98*shopLight*bounce);
        `:`
          outgoingLight*=scatter*(vec3(.91)+shopLight*.37*(1.-smoothstep(1.7,6.,p.y)));
        `}
        }
        #include <opaque_fragment>
      `)
    }
    return material
  }
  apply.rain=rainfall
  apply.ambient=ambient
  apply.clock={value:0}
  apply.detail={value:0}
  return apply
}

// Ground-level contact and key-light shadows for fixed structures. The same
// surface spans adjacent blocks, so shadows don't stop at a tile boundary.
export function streetShade() {
  const c=surface(2048,2048),k=1536/214
  c.save()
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
    shade(x,z,w,d,Math.min(7,h*.36),2.6,.33)
    shade(x,z,w+.36,d+.36,.34,.94,.85)
  }
  for(const {x,z,type} of shops) {
    if(type==='garage'){
      for(const car of garage.displays)shade(car.x,car.z,4.25,1.91,.17,.61,.93)
      shade(x,z+.85,3.7,.64,.28,.46,.78)
      continue
    }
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
  for(const stop of [...busStops,...marketRows]){
    const r=stop.roof
    shade(r.x,r.z,r.w,r.d,.97,.83,.58)
    for(const b of stop.counters||[stop.seat,stop.screen])shade(b.x,b.z,b.w,b.d,.31,.39,.77)
  }
  for(const b of [airport.terminal,airport.tower[0],...airport.hangars]){
    shade(b.x,b.z,b.w,b.d,b.h*.49,1.78,.48)
    shade(b.x,b.z,b.w+.23,b.d+.23,.38,.67,.69)
  }
  shade(-75,0,11.2,144,3,3,.5)
  shade(54,-31,34,3.4,2.4,2,.31)
  for(let z=-84;z<92;z+=14)for(const x of [-103,-86,-66.5])shade(x,z,2.7,2.3,1.6,1.24,.63)
  c.restore()
  // The original high-resolution street atlas occupies the left side.
  // Use the free strip on the right for the airport hinterland and halls.
  c.save()
  c.translate(1564,994)
  c.scale(1.12,3.14)
  c.translate(107,0)
  for(const b of outskirts)if(b.x>=-106){
    shade(b.x,b.z,b.w,b.d,Math.min(13,b.h*.63),.91,.53)
    shade(b.x,b.z,b.w+.61,b.d+.61,.63,.35,.85)
  }
  for(const v of venues){
    shade(v.x,v.z,20,16,2,.74,.31)
    for(const b of [...v.fixtures,...v.shell])if(!b.base)shade(b.x,b.z,b.w,b.d,.43,.23,.78)
  }
  c.restore()
  const xyz=[],uv=[]
  function tile(left,top,right,bottom,core=false){
    for(const [x,z] of [[left,top],[left,bottom],[right,bottom],[left,top],[right,bottom],[right,top]]){
      xyz.push(x,.005,z)
      const u=core?(x+107)*k:1564+(x+107)*1.12
      const v=core?(z+107)*k:994+z*3.14
      uv.push(u/2048,1-v/2048)
    }
  }
  tile(-107,-107,107,163,true)
  tile(-107,-302,107,-107)
  tile(-107,163,107,310)
  tile(107,-302,302,310)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  mesh.name='street-shadows'
  mesh.renderOrder=-2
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
      uniform float rainfall;
      uniform float skyLight;
      uniform float clock;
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
        ripple.y+=sin(p.x*9.1+p.y*6.37+clock*3.4)*.0047*rainfall;
        vec3 light=texture2D(labels,vUv+ripple,1.25).rgb;
        float wet=(.37+.93*rainfall)*(1.-.66*skyLight);
        gl_FragColor=vec4(light,fade*wet*(.062+.48*grain.b));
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
  sky.addColorStop(0,'#1b2d3e');sky.addColorStop(1,'#755851')
  c.fillStyle=sky;c.fillRect(0,0,2048,384)
  for(const {z,h} of bank){
    const x=(z+335)*2048/696
    c.fillStyle='#101b32';c.fillRect(x-27,384-h*8,54,h*8)
    for(let i=0;i<6;i++)for(let j=1;j<h/2.3;j++){
      c.fillStyle=random()<.45?'#27364a':random()<.5?'#96b4c3':'#e8b990'
      c.fillRect(x-23+i*8,384-j*18,5,8)
    }
    c.fillStyle=random()<.5?'#ff8c59':'#a3e1ff'
    c.fillRect(x-13,364,26,13)
  }
  const map=new T.CanvasTexture(c.canvas)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.ShaderMaterial({
    fog:true,
    side:T.DoubleSide,
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),
      bank:{value:map},noise:{value:noise},clock:{value:0},rainfall:{value:0},skyLight:{value:0}},
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 vWorld;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        vWorld=world.xyz;
        vec4 mvPosition=viewMatrix*world;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 vWorld;
      uniform sampler2D bank;
      uniform sampler2D noise;
      uniform float clock;
      uniform float rainfall;
      uniform float skyLight;
      void main(){
        vec2 uv=vWorld.xz;
        vec2 d=texture2D(noise,uv/vec2(9.,28.)+vec2(clock*.008,clock*.004)).rg-.5;
        d+=texture2D(noise,uv/vec2(17.,65.)-vec2(clock*.005,clock*.003)).rg-.5;
        vec3 look=normalize(vWorld-cameraPosition);
        vec3 ray=reflect(look,normalize(vec3((.135+.12*rainfall)*d.x,1.,(.04+.08*rainfall)*d.y)));
        vec3 farBank=vWorld+ray*((-206.-uv.x)/min(-.01,ray.x));
        vec3 color=texture2D(bank,vec2((farBank.z+335.)/696.,farBank.y/48.)).rgb;
        float t=(-19.-uv.y)/(abs(ray.z)<.001?.001:ray.z);
        vec3 bridge=vWorld+t*ray;
        if(t>0.&&bridge.x>-206.&&bridge.x< -108.){
          float arch=13.2+10.*sin((bridge.x+206.)*3.14159/98.);
          float shape=min(abs(bridge.y-arch),abs(bridge.y-13.2));
          color+=vec3(.83,.091,.047)*(1.-smoothstep(.2,1.4,shape));
        }
        if(uv.x< -204.||uv.y>1160.){
          float crest=smoothstep(.42,.75,d.x+d.y+.12*sin(uv.y*.61+uv.x*.18+clock));
          color=vec3(.018,.126,.185)+vec3(.21,.31,.33)*crest*(.3+skyLight);
          float shore=uv.y-1160.+d.x*1.8+sin(uv.x*.14+clock)*.6;
          if(uv.x> -1104.&&uv.x< -204.&&shore<18.){
            color+=vec3(.04,.42,.39)*(1.-smoothstep(1.,18.,shore));
            color+=vec3(.7,.92,1.)*(1.-smoothstep(.2,.88,abs(shore-1.6-sin(clock*1.6))));
          }
        }
        // Break up reflections at two scales, with narrow wind crests and rain rings.
        vec2 wind=uv*vec2(.49,.73)+d*.35;
        float chop=sin(wind.x+clock*1.04)*cos(wind.y-clock*.76);
        float cap=smoothstep(.77,1.13,chop+.46*d.x);
        vec2 drops=uv*2.7;
        float phase=fract(clock*1.85+texture2D(noise,(floor(drops)+.5)/256.).r);
        float rings=1.-smoothstep(.012,.056,abs(length(fract(drops)-.5)-.45*phase));
        color+=vec3(.32,.54,.59)*(cap*.33+rainfall*rings*(1.-phase));
        float grazing=pow(max(.0,1.+look.y),2.);
        float ripples=sin(.94*uv.x+.33*uv.y+clock*1.21)+sin(1.46*uv.y-.41*uv.x-clock*.78);
        float bankGap=uv.x>=-204.?min(-107.5-uv.x,uv.y>1160.?100.:uv.x+204.):
          uv.x< -1104.?-1104.-uv.x:uv.y-1160.;
        if(uv.x< -1104.){
          // The reef is under the navigable water. Keep the working
          // channel alongside the eastern landing deep and unobstructed.
          vec2 local=uv-vec2(-1392.,850.);
          vec2 isle=abs(local)-vec2(48.,72.);
          float gap=length(max(isle,vec2(0.)));
          float row=floor((local.y+72.)/12.);
          if(local.x>0.)row=11.-row;
          float reach=0.;
          ${reefs.map((r,i)=>r?'if(row=='+i+'.)reach='+r+'.;':'').join('')}
          gap=length(max(isle-vec2(reach,0.),vec2(0.)));
          float shelf=clamp(6.+2.1*sin(uv.x*.28+uv.y*.21)+1.9*cos(uv.y*.5)+d.x*2.,1.,11.);
          shelf*=.16+.84*smoothstep(8.,29.,abs(local.y));
          bankGap=min(bankGap,gap);
          float shoal=1.-smoothstep(shelf,shelf+7.,gap);
          color+=shoal*vec3(.035,.44,.34)*(.73+.21*ripples);
          float crest=abs(gap-shelf-.41*ripples);
          color+=vec3(.43,.71,.7)*(1.-smoothstep(.08,1.,crest))*smoothstep(-.25,.43,d.x+ripples*.28);
        }
        float surge=.22+.14*ripples+d.x*.17;
        float foam=(1.-smoothstep(.06,.64,abs(bankGap-surge)))*smoothstep(-.31,.41,d.y+surge);
        float sparkle=pow(max(0.,dot(ray,normalize(vec3(.33,.76,.54)))),48.);
        color+=vec3(.07,.14,.17)*(.46+.21*ripples)+vec3(.45,.84,.88)*foam+
          vec3(.95,.83,.62)*sparkle*(.25+skyLight);
        color=mix(color,vec3(.035,.195,.218),.27*(1.-grazing));
        gl_FragColor=vec4(mix(vec3(.005,.022,.05),color,.16+.51*grazing)+skyLight*vec3(.055,.112,.146),1.);
        if(!gl_FrontFacing){
          float shafts=pow(max(0.,look.y),4.);
          float ripple=1.-smoothstep(.0,.08,abs(d.x+d.y));
          gl_FragColor=vec4(vec3(.014,.134,.19)+vec3(.066,.245,.31)*(shafts+.44*ripple)*(.47+skyLight),1.);
        }
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  })
  const channel=waterways[0]
  const water=new T.Mesh(new T.PlaneGeometry(channel.w,channel.d),material)
  water.name='riverside-water'
  water.rotation.x=-Math.PI/2
  water.position.set(channel.x,channel.y,channel.z)
  for(const q of waterways.slice(1)){
    const sea=new T.Mesh(new T.PlaneGeometry(q.w,q.d),material)
    sea.position.set(q.x-channel.x,channel.z-q.z,0)
    water.add(sea)
  }
  return water
}
