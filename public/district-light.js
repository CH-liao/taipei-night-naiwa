import * as T from 'three'

// One texel per metre, shared by every sector. Pack contact darkening, the
// silhouette cast by the city's key light and two colours of night spill.
// No per-lamp draws, extra scene passes, or work on streamed sector changes.
const size=2048,origin=size/2
const {abs,min,max,ceil,floor}=Math
export function districtLightMap(solids,decor){
  const data=new Uint8Array(size*size*4)
  function wash(x,z,w,d,soft,channel,strength){
    x+=origin-.5;z+=origin-.5
    const a=max(0,ceil(x-w-soft)),b=min(size-1,floor(x+w+soft))
    const c=max(0,ceil(z-d-soft)),e=min(size-1,floor(z+d+soft))
    const inv=1/(soft*soft)
    for(let j=c;j<=e;j++){
      const v=max(0,abs(j-z)-d),offset=j*size*4+channel
      if(v>=soft)continue
      for(let i=a;i<=b;i++){
        const u=max(0,abs(i-x)-w),t=1-(u*u+v*v)*inv,k=offset+i*4
        if(t>0)data[k]=max(data[k],strength*t*t)
      }
    }
  }
  for(const b of solids){
    const {x,z,style,base,h}=b
    if(base>12||base+h<.15||style==='treeTrunk'||style==='deck')continue
    const w=b.w/2,d=b.d/2
    if(style==='streetPole'||style==='yardLamp')wash(x,z,0,0,7,2,202)
    if(style==='parkGuide'||style==='parkLantern')wash(x,z,0,0,5,3,220)
    if(base<.3){
      // Narrow dark seam on the footprint and a wider penumbra on towers.
      const k=min(1.2,min(w,d)*.57)
      wash(x,z,w,d,1.14+k,0,201)
      if(h>6&&k>.7)wash(x,z,w,d,6,0,125)
    }
    if((h<.5&&base<1)||w+d<.4)continue
    const rise=min(h+base,48),steps=ceil((rise-base)/max(1.5,min(w,d)))
    for(let i=0;i<=steps;i++){
      const y=base+(rise-base)*(i/steps)
      wash(x-.6*y,z-.5*y,w,d,1.12+y*.044,1,220)
    }
  }
  for(const a of decor){
    const {kind,part,x,z,scale:s}=a
    if(kind==='tree'){
      wash(x,z,0,0,2.25*s,0,211)
      for(let i=0;i<5;i++){
        const angle=x+z+i*1.257
        wash(x+s*(Math.cos(angle)*1.16-2.68),z+s*(Math.sin(angle)*1.22-2.28),0,0,2.12*s,1,203)
      }
    }else if(kind==='street'){
      if(part==='lamp')wash(x,z,0,0,6,2,235)
      if(['shelter','vending','station','rack'].includes(part))wash(x,z,1,0,3.75,3,168)
    }else if(kind==='plaza'||kind==='parkIndustry'){
      if(['blade','poster','marquee','ledCorner','skywalk','curtain','stall','arch','carousel'].includes(part))
        wash(x,z,0,0,part==='ledCorner'?13:8,a.i%3===1?2:3,247)
      if(part==='cafe'||part==='cart'||part==='tent')wash(x,z,0,0,5,2,220)
      if(part==='fountain')wash(x,z,2,2,9,3,242)
    }else if(kind==='campus'){
      if(part==='palm')wash(x-.6*a.h,z-.5*a.h,0,0,3.55,1,188)
      if(part==='techHall')wash(x,z+a.side*a.d/2,4,0,7,2,202)
      if(part==='flood'||part==='fountain'||part==='gates')wash(x,z,0,0,13,3,213)
    }
  }
  const map=new T.DataTexture(data,size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

// World-space coordinates let the same mask shade adjacent cells, steps,
// street markings and angled furniture without UV seams at the cell edges.
const prelude=`
varying vec3 vDistrict;
uniform sampler2D districtLight;
uniform vec2 districtSky;
vec4 districtAt(vec2 p){
  return texture2D(districtLight,p/2048.+.5);
}
vec3 spill(vec4 shade){
  return vec3(1.,.54,.19)*shade.b*shade.b+vec3(.10,.59,1.)*shade.a*shade.a;
}
`
const paving=`
  vec2 p=vDistrict.xz;
  float night=districtSky.x,rain=districtSky.y;
  vec4 shade=districtAt(p);
  float grade=1.-smoothstep(.18,2.4,abs(vDistrict.y));
  float nearEye=1.-smoothstep(30.,98.,length(vViewPosition));
  float aggregate=texture2D(map,p*.39).r-.84;
  float stain=clamp(texture2D(map,p*.019).r-.84,-.09,.088);
  float grass=smoothstep(.016,.054,vColor.g-max(vColor.r,vColor.b));
  float hard=1.-grass;
  float mottling=(aggregate*.47+stain*.67)*nearEye;
  vec3 pavement=outgoingLight*(1.+mottling*(1.+grass*2.45));
  // Saw cuts only on the pedestrian aprons. Respect paint, sports surfaces,
  // grass and raised platforms. Derivatives keep joints stable in motion.
  vec2 uv=p*vec2(1.25,2.5);
  uv.x+=mod(floor(uv.y),2.)*.5;
  vec2 dist=abs(fract(uv+.5)-.5);
  vec2 aa=clamp(fwidth(p)*vec2(1.25,2.5),.001,.4);
  vec2 joint=1.-smoothstep(vec2(.009),vec2(.01)+aa,dist);
  float apron=hard*nearEye*step(.12,vColor.r)*step(vColor.b,vColor.r*1.22)
             *(1.-smoothstep(.015,.023,vDistrict.y));
  pavement*=1.-apron*.31*max(joint.x,joint.y)/(1.+8.*aa.x);
  pavement*=1.-shade.r*.56;
  float sun=shade.g*(1.-night*.84)*(1.-rain*.58);
  pavement*=mix(vec3(1.),vec3(.39,.49,.61),sun);
  float wet=rain*clamp(.72+stain*1.95+aggregate*1.57,0.,1.)*hard;
  vec2 eye=normalize(cameraPosition.xz-p+vec2(.0001));
  vec3 glow=spill(shade);
  if(rain>.005){
    vec2 mirror=p-eye*(2.5+wet*3.9+aggregate*4.);
    glow+=spill(districtAt(mirror))*wet*(1.1+aggregate*4.);
    vec4 distantLight=districtAt(p-eye*(10.+aggregate*11.));
    glow+=spill(distantLight)*wet*(.65+aggregate*2.5);
  }
  pavement+=glow*(.023+night*.23)*(.74+stain+aggregate)*(.33+hard*.67)*(1.-shade.r*.68);
  pavement+=vec3(.11,.15,.21)*wet*(1.-shade.r)*pow(1.-abs(normalize(vViewPosition).y),3.);
  outgoingLight=mix(outgoingLight,pavement,grade);
`
const solidsPass=`
  float foot=1.-smoothstep(-.2,3.5,vDistrict.y);
  vec4 shade=districtAt(vDistrict.xz);
  vec2 axis=vec2(vDistrict.x+vDistrict.z,vDistrict.y);
  float grain=texture2D(districtGrain,axis*.27).r-.84;
  outgoingLight*=1.+.18*grain-.32*foot;
  outgoingLight+=spill(shade)*foot*.042*districtSky.x;
`
const windows=`
  vec3 eye=normalize(cameraPosition-vDistrict);
  vec3 wall=normalize(cross(dFdx(vDistrict),dFdy(vDistrict)));
  float daylight=1.-districtSky.x;
  float low=1.-smoothstep(.1,8.,vDistrict.y);
  float face=clamp(dot(wall,normalize(vec3(.6,1.,.5))),0.,1.);
  vec3 glass=outgoingLight;
  float blue=smoothstep(.012,.068,glass.b-glass.r);
  float bright=smoothstep(.16,.46,glass.r);
  float pane=blue*(1.-bright);
  float fresnel=pow(clamp(1.-abs(dot(wall,eye)),0.,1.),3.);
  vec3 reflected=reflect(-eye,wall);
  float sky=smoothstep(-.14,.52,reflected.y);
  vec3 env=mix(vec3(.013,.028,.053),vec3(.26,.42,.59),sky)*(.21+.79*daylight);
  glass*=.82+.23*face-.15*low;
  glass+=pane*(.13+.62*fresnel)*env;
  glass+=vec3(.19,.085,.017)*districtSky.x*bright*step(glass.b,glass.r);
  outgoingLight=glass;
`
export function lightDistrict(shared,solids,decor){
  const sky=new T.Vector2(),light=districtLightMap(solids,decor)
  for(const [material,fragment,instanced] of [[shared.street,paving,false],[shared.wall,solidsPass,true],[shared.facades,windows,false]]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.districtLight={value:light}
      shader.uniforms.districtSky={value:sky}
      shader.uniforms.districtGrain={value:shared.street.map}
      const pos=instanced?'(instanceMatrix*vec4(position,1.)).xyz':'position'
      shader.vertexShader='varying vec3 vDistrict;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vDistrict='+pos+';')
      shader.fragmentShader=prelude+'uniform sampler2D districtGrain;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        fragment+'\n#include <opaque_fragment>')
    }
    material.customProgramCacheKey=()=>material===shared.street?'district-paving':instanced?'district-wall':'district-facade'
  }
  return sky
}
