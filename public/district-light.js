import * as T from 'three'

// Preserve metre resolution downtown and taper the outer area to two metres
// per texel, keeping one shared 16 MiB map across the expanded world. Pack contact darkening, the
// silhouette cast by the city's key light and two colours of night spill.
// No per-lamp draws, extra scene passes, or work on streamed sector changes.
const size=2048,origin=size/2
const {abs,min,max,ceil,floor}=Math
export function districtLightMap(solids,decor){
  const data=new Uint8Array(size*size*4)
  const pack=v=>v-.5*Math.sign(v)*max(0,abs(v)-536)
  const coords=Float32Array.from({length:size},(_,i)=>{
    const v=i-origin+.5
    return v+Math.sign(v)*max(0,abs(v)-536)
  })
  function wash(x,z,w,d,soft,channel,strength){
    const a=max(0,ceil(pack(x-w-soft)+origin-.5)),b=min(size-1,floor(pack(x+w+soft)+origin-.5))
    const c=max(0,ceil(pack(z-d-soft)+origin-.5)),e=min(size-1,floor(pack(z+d+soft)+origin-.5))
    const inv=1/(soft*soft)
    for(let j=c;j<=e;j++){
      const v=max(0,abs(coords[j]-z)-d),offset=j*size*4+channel
      if(v>=soft)continue
      for(let i=a;i<=b;i++){
        const u=max(0,abs(coords[i]-x)-w),t=1-(u*u+v*v)*inv,k=offset+i*4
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
  for(const z of [-864,-480,432,840]){
    wash(-168,z,146,8.5,3.7,1,225)
    wash(-168,z,146,8.5,1.6,0,89)
  }
  for(const a of decor){
    const {kind,part,x,z,scale:s}=a
    if(kind==='tree'){
      wash(x,z,0,0,2.25*s,0,211)
      for(let i=0;i<5;i++){
        const angle=x+z+i*1.257
        wash(x+s*(Math.cos(angle)*1.16-2.68),z+s*(Math.sin(angle)*1.22-2.28),0,0,2.12*s,1,203)
      }
    }else if(kind==='frontier'){
      if(part==='lamp')wash(x,z-4,1,0,10,2,238)
      if(part==='bore')wash(x,z,8,40,5,2,195)
      if(part==='hangar')wash(x,z-16,20,9,9,3,170)
      if(part==='quay'||part==='beacon')wash(x,z,2,4,12,2,218)
      if(part==='lodge'||part==='mill'||part==='terminal'||part==='depot')
        wash(x,z+a.d/2,6,1,9,part==='lodge'||part==='mill'?2:3,213)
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
uniform float districtFinish;
uniform float districtClock;
vec4 districtAt(vec2 p){
  vec2 uv=p-.5*sign(p)*max(abs(p)-536.,vec2(0.));
  return texture2D(districtLight,uv/2048.+.5);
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
  // Individual setts, repaired asphalt and warm patches in the turf.
  vec2 slab=floor(uv);
  float lot=fract(52.982*fract(dot(slab,vec2(.06711,.005837))));
  pavement*=1.+apron*(lot-.5)*.18;
  vec2 slabUV=p*vec2(.18,.29)+.11;
  vec2 edge=abs(fract(slabUV)-.5);
  float repair=step(.885,fract(dot(floor(slabUV),vec2(.641,.351))))*
     (1.-smoothstep(.33,.35,max(edge.x,edge.y)+stain*.43));
  float road=hard*(1.-smoothstep(.085,.18,vColor.r))*nearEye;
  pavement*=1.-road*repair*.22;
  // Tar edges, worn stone aggregate and exposed bands of rock on inclines.
  // Use the shared mip chain so the texture stays still at driving speed.
  float cut=abs(max(edge.x,edge.y)+stain*.43-.34);
  float tar=(1.-smoothstep(.002,.012+aa.x*.08,cut))*step(.885,fract(dot(floor(slabUV),vec2(.641,.351))));
  float seam=sin(vDistrict.y*4.6+stain*9.+dot(p,vec2(.14,.07)));
  float ridge=grass*smoothstep(3.,16.,vDistrict.y)*(1.-smoothstep(.67,.99,abs(normalize(cross(dFdx(vDistrict),dFdy(vDistrict))).y)));
  pavement=mix(pavement,vec3(.116,.114,.097)*(1.+seam*.24+aggregate+stain),ridge*districtFinish*.65);
  pavement*=1.+districtFinish*road*(aggregate*.79+stain*.46-tar*.54);
  pavement+=grass*nearEye*vec3(.078,.034,-.007)*smoothstep(.004,.078,stain+aggregate*.46);
  if(p.x< -204.&&p.x> -1104.&&p.y>1112.&&vDistrict.y<0.){
    float beach=smoothstep(1145.,1160.,p.y+sin(p.x*.34)*.7+stain*9.);
    pavement=outgoingLight*(1.+aggregate*.48+stain*1.55+.045*sin(p.y*6.+sin(p.x)+stain*22.));
    pavement*=mix(vec3(1.),vec3(.57,.69,.79),beach);
  }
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
    float streak=texture2D(map,vec2(dot(p,vec2(eye.y,-eye.x))*1.24,dot(eye,p)*.08)).r;
    glow*=clamp(1.+2.95*wet*(streak-.81),.55,1.55);
  }
  pavement+=glow*(.023+night*.23)*(.74+stain+aggregate)*(.33+hard*.67)*(1.-shade.r*.68);
  pavement+=vec3(.11,.15,.21)*wet*(1.-shade.r)*pow(1.-abs(normalize(vViewPosition).y),3.);
  outgoingLight=mix(outgoingLight,pavement,max(grade,ridge*districtFinish));
  // Only the surface triangles in each basin receive the moving caustics.
  // The surrounding paving, lane buoys and stone lips stay dry.
  bool lake=abs(vDistrict.y+.13)<.001&&all(lessThan(abs(p-vec2(48.,387.)),vec2(36.,35.)));
  if(lake||(vDistrict.y>.44&&vDistrict.y<.73)){
    vec2 q=p-vec2(24.,662.);
    bool pool=abs(vDistrict.y-.449)<.001&&all(lessThan(abs(p-vec2(234.,793.)),vec2(25.01,10.01)));
    bool upper=abs(vDistrict.y-.717)<.001&&distance(p,vec2(50.,-811.))<7.05;
    if(lake||pool||upper||(abs(vDistrict.y-.48)<.002&&length(q/vec2(10.,7.))<.93)){
      float t=districtClock;
      if(upper)q=p-vec2(50.,-811.);
      if(pool)q=p-vec2(234.,793.);
      float crest=pool?dot(q,vec2(.74,.67)):length(q);
      float curl=sin(crest*8.-t*3.+sin(q.x*3.+t))+.64*cos(dot(q,vec2(4.,-7.))+t*2.);
      float ripple=texture2D(map,q*.26+vec2(.025*t,.06*curl)).r;
      float foam=smoothstep(1.29,1.71,curl+(ripple-.83)*2.4);
      float sheen=pow(1.-clamp(abs(normalize(cameraPosition-vDistrict).y),0.,1.),3.);
      outgoingLight*=.86+curl*.126;
      outgoingLight+=vec3(.48,.78,.9)*(.36*foam+.32*sheen+.13*ripple)*(.95-.55*night);
      outgoingLight+=glow*(.06+.28*night)*(.44+.3*curl);
    }
  }
  if(vDistrict.y>.52&&vDistrict.y<3.&&distance(p,vec2(24.,662.))<5.8){
    float phase=distance(p,vec2(24.,662.))*22.+districtClock*13.;
    outgoingLight+=vec3(.4,.72,.89)*(.37+.22*sin(phase));
  }
`
const solidsPass=`
  float foot=1.-smoothstep(-.2,3.5,vDistrict.y);
  vec4 shade=districtAt(vDistrict.xz);
  vec2 axis=vec2(vDistrict.x+vDistrict.z,vDistrict.y);
  float grain=texture2D(districtGrain,axis*.27).r-.84;
  outgoingLight*=1.+.18*grain-.32*foot;
  float closeUp=(1.-smoothstep(16.,76.,length(vViewPosition)))*districtFinish;
  if(closeUp>0.){
    vec3 N=normalize(cross(dFdx(vDistrict),dFdy(vDistrict)));
    float deck=smoothstep(.89,.98,N.y);
    vec2 scale=vDistrict.xz*vec2(.84,1.67);
    vec2 joint=abs(fract(scale+.5)-.5);
    vec2 aa=clamp(fwidth(scale),.001,.4);
    vec2 mortar=1.-smoothstep(vec2(.003),.007+aa,joint);
    float cell=fract(dot(floor(scale),vec2(.572,.267)))-.5;
    float bond=deck*max(mortar.x,mortar.y)/(1.+30.*max(aa.x,aa.y));
    float streak=texture2D(districtGrain,axis*vec2(.63,.037)).r-.84;
    outgoingLight*=1.+closeUp*(grain*.47+mix(streak*.71,.069*cell,deck)-.26*bond);
  }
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
  // Reflected silhouettes shift with the observer. Keep the transmitted
  // office lights visible behind the skyline at oblique angles.
  float az=dot(reflected.xz,vec2(33.,-27.))+dot(vDistrict.xz,vec2(.084,.092));
  float block=floor(az);
  float roof=fract(block*.718)*.29-.16;
  float horizon=1.-smoothstep(roof-.012,roof+.008,reflected.y+vDistrict.y*.004);
  env*=1.-.64*horizon;
  vec2 grid=fract(vec2(az*4.,reflected.y*67.));
  env+=vec3(.45,.29,.115)*horizon*districtSky.x*step(.64,fract(block*.32))*
      step(.39,grid.x)*step(.56,grid.y);
  float edgeLight=1.-smoothstep(24.,115.,distance(cameraPosition,vDistrict));
  vec2 glazing=vec2(vDistrict.x+vDistrict.z,vDistrict.y);
  float runoff=texture2D(districtGrain,glazing*vec2(.48,.053)).r-.84;
  glass*=.82+.23*face-.15*low+districtFinish*edgeLight*runoff*(.39+.38*low);
  env+=districtFinish*edgeLight*sky*vec3(.055,.068,.081)*daylight*(.56+.44*fresnel);
  glass+=pane*(.24+.66*fresnel)*env;
  glass+=vec3(.19,.085,.017)*districtSky.x*bright*step(glass.b,glass.r);
  outgoingLight=glass;
`
const waterMotion=`
  if(position.y>.49&&position.y<3.){
    vec2 r=position.xz-vec2(24.,662.);
    float d=length(r);
    if(d>3.1&&d<5.8){
      float jetPhase=d*7.+districtClock*5.;
      transformed.y+=(position.y-.49)*(.078*sin(jetPhase*.45)+.024*cos(jetPhase));
      transformed.xz+=.044*vec2(sin(jetPhase),cos(jetPhase))*(position.y-.49);
    }
  }
`
export function lightDistrict(shared,solids,decor,clock={value:0}){
  const sky=new T.Vector2(),light=districtLightMap(solids,decor)
  shared.finish={value:1}
  shared.districtLight=light
  for(const [material,fragment,instanced] of [[shared.street,paving,false],[shared.wall,solidsPass,true],[shared.facades,windows,false]]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.districtLight={value:light}
      shader.uniforms.districtSky={value:sky}
      shader.uniforms.districtFinish=shared.finish
      shader.uniforms.districtClock=clock
      shader.uniforms.districtGrain={value:shared.street.map}
      const pos=instanced?'(instanceMatrix*vec4(position,1.)).xyz':'position'
      shader.vertexShader='uniform float districtClock; varying vec3 vDistrict;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vDistrict='+pos+';'+(material===shared.street?waterMotion:''))
      shader.fragmentShader=prelude+'uniform sampler2D districtGrain;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        fragment+'\n#include <opaque_fragment>')
    }
    material.customProgramCacheKey=()=>material===shared.street?'district-paving':instanced?'district-wall':'district-facade'
  }
  return sky
}
