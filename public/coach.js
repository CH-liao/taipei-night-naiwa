import * as T from 'three'

export const enamel=-1, carbon=0x202534, rubber=0x10121b, chrome=0xb2c3d8, dark=0x111521
export const ice=0xe6fbff, cyan=0x4cfaff, amber=0xffb239, red=0xff1539, blue=0x2b72ff
const {sin,cos,PI,abs,min,max,hypot}=Math
const box=new T.BoxGeometry()

// A small, static night skyline in reflection space. The paint, glass and
// machined surfaces share all six faces, with no render-to-texture pass.
function nightSky(){
  const size=32
  const faces=Array.from({length:6},(_,i)=>{
    const pixels=new Uint8Array(size*size*4)
    for(let j=0;j<size;j++)for(let k=0;k<size;k++){
      const u=(k+.5)/size*2-1,v=(j+.5)/size*2-1
      const sky=(i===2?1:i===3?-1:-v)/hypot(1,u,v)
      const neon=i!==2&&i!==3&&sky>-.21&&sky<.43
      const band=neon&&((k+i*3)%9===0||(j===13&&k>5&&k<23))
      const tint=band?(i%2?[252,87,129]:[66,218,251]):
        abs(sky-.55)<.056?[195,216,255]:sky>.46?[53,62,127]:
        sky>0?[26,31,72]:sky>-.16?[82,93,161]:[10,11,28]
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
const lights=[ice,cyan,amber,red,blue]
const slots=5+lights.length
function table(pixel,srgb=false){
  const bytes=new Uint8Array(slots*4)
  for(let i=0;i<slots;i++){
    const c=pixel(i)
    bytes.set([c>>16,c>>8&255,c&255,255],i*4)
  }
  const map=new T.DataTexture(bytes,slots,1)
  if(srgb)map.colorSpace=T.SRGBColorSpace
  map.needsUpdate=true
  return map
}
const specular=table(i=>[0x989898,0xe2e2e2,0x333333,0x101010,0xc8c8c8][i]??0x292929)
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
      map:table(i=>i===1?color:0xffffff,true),specularMap:specular,
      emissive:0xffffff,emissiveMap:emissive,
      specular:0xb1c8e4,shininess:67,envMap:reflections,
      combine:T.AddOperation,reflectivity:.33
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
    shades.set(c,[rgb.r,rgb.g,rgb.b,(slot+.5)/slots])
  }
  return shades.get(c)
}

// Append directly to indexed streams. Closed and articulated panels reuse the
// same GPU attributes and indices; only their draw ranges differ.
export function parts(){
  const positions=[],colors=[],uv=[],indices=[]
  function point(c,x,y,z,light=1){
    const tone=swatch(c)
    positions.push(x,y,z)
    colors.push(min(255,tone[0]*light+.5),min(255,tone[1]*light+.5),min(255,tone[2]*light+.5))
    uv.push(tone[3],.5)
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
    const base=positions.length/3,attr=g.attributes.position.array
    const ca=cos(roll),sa=sin(roll),cb=cos(pitch),sb=sin(pitch),cc=cos(yaw),sc=sin(yaw)
    for(let k=0;k<attr.length;k+=3){
      const a=attr[k]*w,b=attr[k+1]*h,f=attr[k+2]*d
      const ax=a*ca-b*sa,ay=a*sa+b*ca,az=ay*sb+f*cb
      point(c,x+ax*cc+az*sc,y+ay*cb-f*sb,z+az*cc-ax*sc)
    }
    const ix=g.index?.array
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
  function finishMesh(){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return geometry
  }
  return {add,stamp,skin,face,rail,panel,finishMesh,count:()=>indices.length}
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
export function wheel(style){
  if(rims.has(style))return rims.get(style)
  const m=parts(),{skin,face}=m
  const spokes={disc:6,split:5,turbine:7,rally:10,forged:5,offroad:6,classic:8,bike:5}[style]
  const detail=style==='offroad'||style==='rally'
  const lip=detail?.64:style==='bike'?.74:.765
  let outside=1
  const coord=(x,r,a)=>[x*outside,r*cos(a),r*sin(a)]
  const ring=(c,profile,n=32)=>skin(c,Array.from({length:n+1},(_,i)=>profile.map(([x,r])=>coord(x,r,i*PI*2/n))))
  ring(rubber,[[-.49,lip],[-.47,.925],[-.294,1],[.294,1],[.452,.941],[.5,.84],[.488,lip]])
  ring(0x363849,[[.495,.859],[.494,.883]],28)
  const fill=style==='rally'?0xffbf54:style==='disc'?0x536780:style==='turbine'?0x48536d:chrome
  // Only the scooter exposes both outer wheel faces. Concentric rings use
  // fewer vertices near the hub, independent of the camera distance.
  for(const side of style==='bike'?[1,-1]:[1]){
    outside=side
    ring(carbon,[[.26,0],[.32,lip],[.473,lip]],20)
    ring(chrome,[[.469,lip+.01],[.515,lip-.018],[.46,lip-.051]])
    ring(0x485365,[[.349,.205],[.35,lip-.142]],24)
    ring(dark,[[.458,0],[.516,.17],[.493,.217]],16)
    ring(chrome,[[.513,.096],[.521,.126]],16)
    for(let i=0;i<spokes;i++){
      const a=i*2*PI/spokes,outer=lip-.023
      const flare=style==='disc'?.36:style==='turbine'?.24:style==='offroad'?.2:.082
      const turn=style==='turbine'?.27:style==='disc'?.18:0
      const line=(d,w)=>[coord(.5,.18,a+d*.42-.22),coord(.525,outer,a+d-w),coord(.525,outer,a+d+w),coord(.5,.18,a+d*.42+.22)]
      if(style==='split'){
        for(const s of [-1,1])face(fill,line(s*.122,.048))
      }else face(fill,line(turn,flare))
      if(style==='turbine'||style==='disc')face(chrome,line(turn+flare-.026,.022))
      if(detail)face(dark,[coord(.52,.3,a-.062),coord(.53,.55,a-.042),coord(.53,.55,a+.042),coord(.52,.3,a+.062)])
      // Rotor vents, recessed lug heads and a machined spoke edge.
      face(chrome,[coord(.529,.135,a-.113),coord(.529,.168,a-.116),coord(.529,.168,a+.114),coord(.529,.135,a+.109)])
      for(const j of [1,2,3]){
        const arc=a+j*PI/(2*spokes)
        face(dark,[coord(.379,.431,arc-.025),coord(.379,.52,arc),coord(.379,.52,arc+.048),coord(.379,.431,arc+.021)])
      }
    }
  }
  const geo=m.finishMesh()
  rims.set(style,geo)
  return geo
}
