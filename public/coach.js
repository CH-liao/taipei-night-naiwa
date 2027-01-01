import * as T from 'three'

export const enamel=-1, carbon=0x202534, rubber=0x10121b, chrome=0xb2c3d8, dark=0x111521
export const ice=0xe6fbff, cyan=0x4cfaff, amber=0xffb239, red=0xff1539, blue=0x2b72ff
const {sin,cos,PI,abs,min,max,hypot}=Math
const box=new T.BoxGeometry()

// A small, static night skyline in reflection space. The paint, glass and
// machined surfaces share all six faces, with no render-to-texture pass.
function nightSky(){
  const size=128
  const faces=Array.from({length:6},(_,i)=>{
    const pixels=new Uint8Array(size*size*4)
    for(let j=0;j<size;j++)for(let k=0;k<size;k++){
      const u=(k+.5)/size*2-1,v=(j+.5)/size*2-1
      const sky=(i===2?1:i===3?-1:-v)/hypot(1,u,v)
      const tower=Math.floor((k+i*6)/16)
      const facade=i!==2&&i!==3&&sky>-.18&&sky<.31+.14*sin(tower*17+i*3)
      const band=facade&&((k+6*i)%36<2||(j===52&&k>20&&k<92))
      const strip=max(0,1-abs(sky-.56)*13)**2
      const window=facade&&j%6<2&&k%4!==0&&cos(tower*53+Math.floor(k/4)+Math.floor(j/6)*19)>0
      const tint=band?(i%2?[252,87,129]:[66,218,251]):window?(tower%3?[171,197,221]:[242,183,119]):
        sky>.4?[51+158*strip,59+165*strip,109+141*strip]:
        sky>.03?[26,31,72]:sky>-.16?[82,93,161]:[10,11,28]
      pixels.set([...tint,255],(j*size+k)*4)
    }
    const face=new T.DataTexture(pixels,size,size)
    face.colorSpace=T.SRGBColorSpace
    return face
  })
  const cube=new T.CubeTexture(faces)
  cube.colorSpace=T.SRGBColorSpace
  cube.needsUpdate=true
  return cube
}
const reflections=nightSky()
const lights=[ice,cyan,amber,red,blue,0xa065ff,0x79ffdf]
const slots=5+lights.length
export const paintColumn=slot=>Math.round((slot+.5)*255/slots)
// Stock road parts have exactly 12 columns and 5 finishes. Store one
// palette address per vertex. Recreate the original rounded UV bytes
// *before* interpolation. Door updates and repaints retain standard UVs.
const uBytes=Uint8Array.from({length:256},(_,i)=>paintColumn(Math.floor(i/22)))
const vBytes=uBytes.map((_,i)=>Math.round((i%22+.5)*51))
export const paintU=(a,i)=>a.itemSize===1?uBytes[a.array[i]]:a.array[i*2]
export const paintV=(a,i)=>a.itemSize===1?vBytes[a.array[i]]:a.array[i*2+1]
class RoadPaint extends T.MeshPhongMaterial{
  onBeforeCompile(shader){
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      if(uv.y==0.0){
        float code=floor(uv.x*255.0+0.5);
        vec2 cell=vec2(floor(code/22.0),mod(code,22.0));
        vec2 pair=floor((cell+0.5)*vec2(21.25,51.0)+0.5)/255.0;
        #ifdef USE_MAP
          vMapUv=pair;
        #endif
        #ifdef USE_SPECULARMAP
          vSpecularMapUv=pair;
        #endif
        #ifdef USE_EMISSIVEMAP
          vEmissiveMapUv=pair;
        #endif
      }`)
  }
}
const roadPaints=new Map()
export function roadFinish(color){
  if(!roadPaints.has(color))roadPaints.set(color,new RoadPaint().copy(finish(color)))
  return roadPaints.get(color)
}
function table(pixel,srgb=false,rows=1){
  const bytes=new Uint8Array(slots*rows*4)
  for(let i=0;i<slots*rows;i++){
    const c=pixel(i%slots,Math.floor(i/slots))
    bytes.set([c>>16,c>>8&255,c&255,255],i*4)
  }
  const map=new T.DataTexture(bytes,slots,rows)
  if(srgb)map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
}
// U keeps the existing paint and light masks intact. V selects surface
// response within the very same draw, including coarser seat textiles.
const gloss=[0x989898,0xdadada,0x383838,0x101010,0xd8d8d8]
const specular=table((i,row)=>[0x101010,0x424242,gloss[i]??0x292929,0x242424,0x5b5b5b][row],false,5)
const surface=new Map([
  ...[0x383948,0x474857,0x574754,0x672f3d,0xced6db,0x394055].map(c=>[c,0]),
  ...[0x602e25,0x966248,0xc48459,0xb67248,0x222531,0x899ab0,0x47392e].map(c=>[c,1]),
  [dark,3],[carbon,4]
])
const emissive=table(i=>lights[i-5]??0,true)
const stopLight=table(i=>lights[i-5]===red?0xff8c71:lights[i-5]??0,true)
const brakes=new WeakMap()
export function brakingPaint(material){
  if(!brakes.has(material)){
    const brake=material.clone()
    brake.emissiveMap=stopLight
    brakes.set(material,brake)
  }
  return brakes.get(material)
}
const paints=new Map()
export function finish(color){
  if(!paints.has(color)){
    const mat=new T.MeshPhongMaterial({
      vertexColors:true,side:T.DoubleSide,
      map:table(i=>i===1?(color===0xf5f7ff?0xcdd3e1:color):0xffffff,true),specularMap:specular,
      emissive:0xffffff,emissiveMap:emissive,
      specular:color===0xf5f7ff?0xbadaff:0xd6e6ff,shininess:color===0xf5f7ff?49:91,envMap:reflections,
      combine:T.AddOperation,reflectivity:color===0xf5f7ff?.18:.302
    })
    paints.set(color,mat)
  }
  return paints.get(color)
}
export const glassMaterial=new T.MeshPhongMaterial({
  color:0x293c59,transparent:true,opacity:.46,depthWrite:false,side:T.DoubleSide,
  shininess:94,specular:0xd4edff,envMap:reflections,combine:T.AddOperation,reflectivity:.61
})
glassMaterial.forceSinglePass=true
const shades=new Map()
function swatch(c){
  if(!shades.has(c)){
    const lamp=lights.indexOf(c)
    const slot=lamp!==-1?lamp+5:c===enamel?1:c===carbon||c===dark?2:c===rubber?3:c===chrome?4:0
    const rgb=new T.Color(c===enamel?0xffffff:c).multiplyScalar(lamp===-1?255:46)
    shades.set(c,[rgb.r,rgb.g,rgb.b,paintColumn(slot),Math.round(((surface.get(c)??2)+.5)*51)])
  }
  return shades.get(c)
}

// CylinderGeometry repeats a cap centre once per UV wedge. The paint atlas
// assigns one slot to the entire stamp, so those copies have identical
// position, normal and UV. Reuse one vertex per cap, retaining every face.
const templates=new WeakMap()
function template(g){
  if(templates.has(g))return templates.get(g)
  const p=g.attributes.position.array
  const src=g.index?.array
  let points=p,index=src
  if(g.type==='CylinderGeometry'&&g.parameters.radiusTop>0&&g.parameters.radiusBottom>0){
    const out=[],seen=new Map(),remap=[]
    // These stamps use a constant paint slot. Weld the two ends of each
    // full ring, keeping the flat caps independent from the curved skin.
    const {radialSegments:n,heightSegments,thetaLength}=g.parameters
    const sideCount=(n+1)*(heightSegments+1)
    for(let i=0;i<p.length;i+=3){
      const k=i/3
      if(thetaLength===2*PI&&(k<sideCount?k%(n+1)===n:(k-sideCount)%(2*n+1)===2*n)){
        remap.push(remap[k-n])
        continue
      }
      if(p[i]===0&&p[i+2]===0){
        const y=p[i+1]
        if(seen.has(y)){remap.push(seen.get(y));continue}
        seen.set(y,out.length/3)
      }
      remap.push(out.length/3)
      out.push(p[i],p[i+1],p[i+2])
    }
    points=new Float32Array(out)
    index=src?src.map(i=>remap[i]):remap
  }
  const stamp={points,index}
  templates.set(g,stamp)
  return stamp
}

// Append directly to indexed streams. Closed and articulated panels reuse the
// same GPU attributes and indices; only their draw ranges differ.
export function parts(){
  const positions=[],colors=[],uv=[],indices=[]
  function point(c,x,y,z,light=1){
    const tone=swatch(c)
    positions.push(x,y,z)
    colors.push(min(255,tone[0]*light+.5),min(255,tone[1]*light+.5),min(255,tone[2]*light+.5))
    uv.push(tone[3],tone[4])
  }
  function skin(c,rows){
    const n=rows[0].length
    let base=positions.length/3
    for(let i=0;i<rows.length;i++){
      const row=rows[i]
      for(let j=0;j<n;j++){
        const p=row[j]
        point(c,p[0],p[1],p[2],p[3])
        const b=base++
        if(i&&j)indices.push(b-n-1,b-1,b,b-n-1,b,b-n)
      }
    }
  }
  function face(c,points){
    const start=positions.length/3
    for(let i=0;i<points.length;i++){
      const p=points[i]
      point(c,p[0],p[1],p[2],p[3])
      if(i>1)indices.push(start,start+i-1,start+i)
    }
  }
  function stamp(g,c,x,y,z,w,h,d,pitch=0,yaw=0,roll=0){
    const base=positions.length/3,{points:attr,index:ix}=template(g)
    const ca=cos(roll),sa=sin(roll),cb=cos(pitch),sb=sin(pitch),cc=cos(yaw),sc=sin(yaw)
    for(let k=0;k<attr.length;k+=3){
      const a=attr[k]*w,b=attr[k+1]*h,f=attr[k+2]*d
      const ax=a*ca-b*sa,ay=a*sa+b*ca,az=ay*sb+f*cb
      point(c,x+ax*cc+az*sc,y+ay*cb-f*sb,z+az*cc-ax*sc)
    }
    for(let i=0,n=ix?ix.length:attr.length/3;i<n;i++)indices.push(base+(ix?ix[i]:i))
  }
  const add=(...args)=>stamp(box,...args)
  function panel(c,pane){
    const start=positions.length/3
    for(const [x,y,z] of pane.points)point(c,x,y,z)
    for(const i of pane.indices)indices.push(start+i)
  }
  function rail(c,a,b,w,h=w){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    add(c,a[0]+dx*.5,a[1]+dy*.5,a[2]+dz*.5,w,h,hypot(dx,dy,dz),
      -Math.atan2(dy,hypot(dx,dz)),Math.atan2(dx,dz))
  }
  function finishMesh(packed=false){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true))
    // Material slots only need one byte per UV component. Keep positions
    // full precision for the shared ballistic surface and pack unit normals.
    if(packed===true){
      const codes=new Uint8Array(uv.length/2)
      for(let i=0;i<codes.length;i++)codes[i]=22*Math.floor(uv[i*2]/21.25)+Math.floor(uv[i*2+1]/51)
      geometry.setAttribute('uv',new T.BufferAttribute(codes,1,true))
    }else geometry.setAttribute('uv',new T.Uint8BufferAttribute(uv,2,true))
    // Small moving parts fit in byte indices. Reserve 255 for primitive
    // restart, retaining exactly the same vertices, triangles and normals.
    geometry.setIndex(positions.length<=255*3?new T.Uint8BufferAttribute(indices,1):indices)
    geometry.computeVertexNormals()
    const source=geometry.attributes.normal.array
    const normal=new Int16Array(source.length)
    for(let i=0;i<normal.length;i++)normal[i]=Math.round(source[i]*32767)
    geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true))
    return geometry
  }
  function scalePoints(x,y,z){
    for(let i=0;i<positions.length;i+=3){
      positions[i]*=x;positions[i+1]*=y;positions[i+2]*=z
    }
  }
  return {add,stamp,skin,face,rail,panel,finishMesh,scalePoints,count:()=>indices.length}
}
export function section(source,start,end){
  const out=new T.BufferGeometry()
  for(const key in source.attributes)out.setAttribute(key,source.attributes[key])
  out.setIndex(source.index)
  out.setDrawRange(start,end-start)
  return out
}

// Local X is the axle. Scale the unit tyre independently in width and radius.
const rims=new Map()
// Wheel face dimensions in tyre-radius units. Tuning changes the spoke
// design but the hub and disc keep their vehicle-specific dimensions.
const brakeFaces={
  sedan:[.68,.22],taxi:[.735,.272],patrol:[.81,.25],suv:[.72,.29],
  sport:[.83,.21],apex:[.87,.19],rally:[.74,.25],gt:[.79,.23],
  nova:[.76,.18],viper:[.84,.225],bike:[.62,.16],f1:[.76,.185],gt1:[.88,.205]
}
export function wheel(style,kind){
  const key=brakeFaces[kind]?style+'-'+kind:style
  if(rims.has(key))return rims.get(key)
  const m=parts(),{skin,face}=m
  const spokes=kind==='taxi'&&style==='classic'?10:({disc:6,split:5,turbine:7,rally:10,forged:5,offroad:6,classic:8,bike:5,mesh:7,blade:5,f1:10,gt1:9}[style]+(kind==='taxi'?2:0))
  const slick=style==='f1'||style==='gt1'
  const detail=style==='offroad'||style==='rally'
  const lip=slick?style==='f1'?.647:.741:detail?.67:style==='bike'?.74:style==='blade'||style==='disc'?.817:.784
  let outside=1
  const coord=(x,r,a)=>[x*outside,r*cos(a),r*sin(a)]
  const ring=(c,profile,n=32)=>skin(c,Array.from({length:n+1},(_,i)=>profile.map(([x,r])=>coord(x,r,i*PI*2/n))))
  ring(rubber,[[-.49,lip],[-.47,.925],[-.294,1],[.294,1],[.452,.941],[.5,.84],[.488,lip]])
  if(slick){
    ring(style==='f1'?0xd51828:0xe0aa48,[[.508,.83],[.508,.865]],40)
    ring(dark,[[-.48,lip],[-.397,.51],[-.394,.067]],24)
    for(let i=0;i<4;i++){
      const a=i*PI/2
      skin(style==='f1'?0xfd4536:0xf3c664,Array.from({length:9},(_,j)=>[.756,.783]
        .map(r=>coord(.514,r,a+.051*j))))
    }
  }else{
    // Circumferential channels and chevron shoulder cuts, flush with the
    // rubber. Preserve the exact circular contact radius at every angle.
    for(let i=0;i<32;i++){
      const a=i*PI/16
      for(const s of [-1,1])face(detail?0x363948:0x040717,
        [coord(s*.06,1.001,a),coord(s*.294,1.001,a+.075),
          coord(s*.402,.961,a+.108),coord(s*.294,1.001,a+.132)])
    }
  }
  ring(0x363849,[[.495,.859],[.494,.883]],28)
  const fill=style==='rally'?0xf8faff:style==='disc'?0x263044:style==='turbine'?0x222638:
    style==='split'||style==='blade'||slick?0x282a36:style==='mesh'?0xdde6eb:chrome
  // Only the scooter exposes both outer wheel faces. Concentric rings use
  // fewer vertices near the hub, independent of the camera distance.
  for(const side of style==='bike'?[1,-1]:[1]){
    outside=side
    ring(carbon,[[.26,0],[.32,lip],[.473,lip]],20)
    ring(style==='blade'?0x474350:chrome,[[.469,lip+.01],[.515,lip-.018],[.46,lip-.051]])
    // Machined rotor and radial ventilation in the existing ring budget.
    const rotor=slick||style==='blade'?0x313440:0x8993a0
    const [fraction,hub]=brakeFaces[kind]??[1-.142/lip,.217],disc=lip*fraction
    skin(rotor,Array.from({length:29},(_,i)=>{
      const a=i*PI/14
      return [[...coord(.349,.205,a),.36],[...coord(.35,disc,a),i%2?.44:1.19],
        [...coord(.325,disc+.01,a),.42]]
    }))
    ring(0x2b3240,[[.351,.302],[.355,.323]],20)
    ring(dark,[[.458,0],[.516,hub*.78],[.493,hub]],20)
    ring(style==='turbine'?red:style==='disc'?cyan:0x8f99ad,[[.518,.072],[.52,.096]],20)
    ring(chrome,[[.513,.096],[.521,.126]],16)
    ring(style==='disc'?cyan:style==='gt1'?0xd7a94f:style==='rally'?fill:0x596478,[[.516,lip-.038],[.517,lip-.016]])
    for(let i=0;i<spokes;i++){
      const a=i*2*PI/spokes,outer=lip-.023
      const flare=style==='disc'?.415:style==='turbine'?.217:style==='offroad'?.2:style==='blade'?.148:.082
      const turn=kind==='taxi'?-.09:style==='turbine'?.34:style==='disc'?.18:style==='blade'?-.195:0
      // Convex, milled spokes with a dark return on each edge. Split and
      // lattice rims branch away from the hub at different radii.
      const branch=(d,w)=>{
        const row=(r,x,angle,half)=>[coord(x-.055,r,angle-half),coord(x,r,angle-half*.81),
          coord(x+.022,r,angle+half*.53),coord(x-.044,r,angle+half)]
        skin(fill,[row(.186,.488,a+d*.19,.182),row(.407,.481,a+d*.41,w*1.21),row(outer,.51,a+d,w)])
        face(slick?0x52596a:style==='blade'?0x444151:chrome,[coord(.509,.33,a+d*.32+w*.21),coord(.535,outer,a+d+w*.28),
          coord(.535,outer,a+d+w*.7),coord(.509,.33,a+d*.32+w*.68)])
      }
      if(style==='split'||style==='mesh'||style==='blade'){
        for(const s of [-1,1])branch(s*(style==='split'?.16:style==='blade'?.196:.243),style==='split'?.061:style==='blade'?.064:.041)
      }else branch(turn,flare)
      if(detail)face(dark,[coord(.52,.3,a-.062),coord(.53,.55,a-.042),coord(.53,.55,a+.042),coord(.52,.3,a+.062)])
      // Rotor vents, recessed lug heads and a machined spoke edge.
      face(chrome,[coord(.529,.135,a-.113),coord(.529,.168,a-.116),coord(.529,.168,a+.114),coord(.529,.135,a+.109)])
      for(const j of [1,2,3]){
        const arc=a+j*PI/(2*spokes)
        face(dark,[coord(.379,.431,arc-.025),coord(.379,.52,arc),coord(.379,.52,arc+.048),coord(.379,.431,arc+.021)])
      }
    }
  }
  const geo=m.finishMesh(true)
  rims.set(key,geo)
  return geo
}
