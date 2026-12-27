import * as T from 'three'
import {thigh,shin} from './stance.js'
import {oxFur,fibres} from './ox-coat.js'

const {PI,sin,cos,abs,exp}=Math
const {smoothstep}=T.MathUtils
const cream=new T.MeshStandardMaterial({vertexColors:true,roughness:.64})
cream.name='ox-cream'
const shapes=new Map()
function solid(parent,key,make,material){
  if(!shapes.has(key))shapes.set(key,make())
  const m=new T.Mesh(shapes.get(key),material)
  m.name=key
  parent.add(m)
  return m
}

// Cross sections, from the underside towards the nape. The centre line
// arches forward at the belly and recedes between the shoulder blades.
function loft(rows,n,detail,repeat=1){
  const g=new T.BufferGeometry(),xyz=[],uv=[],rgb=[],idx=[]
  const curve=new T.CatmullRomCurve3(rows.map(([y,x,z])=>new T.Vector3(x,y,z)))
  const span=rows.length-1
  for(let j=0;j<=span*3;j++){
    const f=j/(span*3),pt=curve.getPoint(f),q=Math.min(span-1,Math.floor(j/3))
    const lerp=k=>T.MathUtils.lerp(rows[q][k]??0,rows[q+1][k]??0,j/3-q)
    for(let i=0;i<=n;i++){
      const u=i/n,a=(u-.5)*2*PI,x=sin(a),z=cos(a)
      const p=detail(x,z,pt.y,f,a)
      xyz.push(lerp(4)+x*pt.x*p.r,pt.y+(p.dy||0),lerp(3)+z*pt.z*p.r)
      rgb.push(p.t,p.t*(p.g||1),p.t*(p.b||1))
      uv.push(u*repeat,(pt.y-rows[0][0])*1.42)
      if(j&&i){
        const h=xyz.length/3-1,l=h-n-1
        idx.push(l-1,l,h,h,h-1,l-1)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(idx);g.computeVertexNormals()
  const normals=g.attributes.normal
  for(let j=0;j<normals.count;j+=n+1){
    const a=new T.Vector3().fromBufferAttribute(normals,j)
    a.add(new T.Vector3().fromBufferAttribute(normals,j+n)).normalize()
    if(!j||j+n+1===normals.count)a.set(0,j?1:-1,0)
    for(const k of [j,j+n])normals.setXYZ(k,a.x,a.y,a.z)
  }
  return g
}
function nap(a,y){
  return .0042*sin(29*a+4*y)+.006*sin(15*a-8*y)+.004*cos(9*a+y)
}
function figure(seated=false){
  const base=seated?[[-.263,0,0],[-.26,.107,.076,.012],[-.238,.201,.129,.024],
    [-.203,.23,.151,.037],[-.15,.245,.166,.027]]:
    [[-.495,0,0],[-.467,.123,.114],[-.417,.201,.162,.009],
    [-.32,.258,.19,.014],[-.224,.276,.196,.015],[-.151,.27,.184,.013]]
  const g=loft([...base,[-.03,.251,.175,.008],
    [.086,.247,.178,.001],[.17,.268,.181,-.004],[.235,.277,.174,-.013],
    [.293,.244,.162,-.008],[.349,.159,.145,.006],[.405,.138,.129,.01],[.456,0,0,.014]],72,
    (x,z,y,f,a)=>{
      const apron=exp(-((y+.146)**2)*11-x*x*1.93)*Math.max(0,z)
      const relief=nap(a,y),blade=Math.max(0,-z)*exp(-x*x*67)*exp(-((y-.145)**2)*30)
      return {r:1+relief-.035*blade,t:.91+.21*apron-.18*blade+relief*2-.21*exp(-((y-.36)**2)*81)-.27*exp(-f*16),g:.99+.083*apron,b:1+.44*apron}
    },2)
  if(!seated){
    // The coat follows the curve down onto the thighs. Soften the seam
    // without welding meshes that must rotate independently when walking.
    const {position,normal}=g.attributes,v=new T.Vector3()
    for(let i=0;i<normal.count;i++){
      const w=smoothstep(-position.getY(i),.28,.49)
      v.fromBufferAttribute(normal,i)
      v.y*=1-w*.66
      v.normalize().toArray(normal.array,3*i)
    }
  }
  return fibres(g,2600)
}

// Each pair of limb bones shares a continuous skin across the bend.
// Bind in local space before any animation or additional world translation.
function sleeve(leg,d){
  const joint=leg?thigh:.294,length=joint+(leg?shin:.288)
  const rows=leg?[
    [-length-.044,0,0],[-length-.015,.073,.074,.002],[-length+.028,.087,.092,.002],
    [-.64,.094,.096,-.004],[-.55,.101,.11,-.01],[-.46,.108,.109,.001],
    [-joint,.113,.112,.005],[-.306,.123,.122,.008],[-.205,.134,.134,.01],
    [-.108,.137,.13,.014],[-.014,.126,.118,.017],[.066,.061,.057],[.085,0,0]
  ]:[
    [-length+.008,0,0],[-length+.04,.058,.055],[-length+.07,.074,.074],
    [-.45,.081,.083,.005,d*.006],[-.375,.089,.092,.002,d*.013],[-joint,.09,.088,-.005,d*.019],
    [-.211,.096,.098,0,d*.017],[-.113,.102,.105,.004,d*.009],[-.039,.106,.108,0,-d*.01],
    [.019,.099,.098,-.003,-d*.033],[.062,.081,.076,0,-d*.067],[.092,.043,.048,0,-d*.089],
    [.11,0,0,0,-d*.119]
  ]
  const g=loft(rows,48,(x,z,y,f,a)=>{
    const tuft=nap(a,y*1.7),end=exp(-((f-.13)**2)*85)
    return {r:1+tuft*1.63,t:.946+tuft*2-.12*end-.052*exp(-((y+joint)**2)*214),
      dy:tuft*.45*end}
  })
  if(leg){
    const {position,normal,color}=g.attributes,v=new T.Vector3()
    for(let i=0;i<normal.count;i++){
      const w=smoothstep(position.getY(i),-.345,-.155)
      v.fromBufferAttribute(normal,i)
      v.y-=w*.29
      v.x*=1-w*.58
      v.normalize().toArray(normal.array,3*i)
      color.setXYZ(i,color.getX(i)*(1-w*.16),color.getY(i)*(1-w*.18),color.getZ(i)*(1-w*.19))
    }
  }
  fibres(g,leg?950:790)
  const indices=[],weights=[],points=g.attributes.position
  for(let i=0;i<points.count;i++){
    const w=1-smoothstep(points.getY(i)+joint,-.107,.107)
    indices.push(0,1,0,0);weights.push(1-w,w,0,0)
  }
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  return g
}
function link(a,b,leg,d=0){
  const key=leg?'ox-leg':'ox-arm'+d
  if(!shapes.has(key))shapes.set(key,sleeve(leg,d))
  const m=new T.SkinnedMesh(shapes.get(key),oxFur())
  m.name=key
  a.add(m);a.updateWorldMatrix(true,true)
  m.bind(new T.Skeleton([a,b]))
  // The root already participates in distance and frustum culling.
  m.boundingSphere=new T.Sphere(new T.Vector3(),leg?.91:.71)
  return m.skeleton
}
function hoof(foot,d){
  const g=new T.SphereGeometry(1,48,32),p=g.attributes.position,rgb=[]
  const ivory=new T.Color(0xf0b998),sun=new T.Color(0xffdec4),warm=new T.Color(0x945039)
  const c=new T.Color()
  for(let i=0;i<p.count;i++){
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const cleft=exp(-abs(x)*18)*smoothstep(z,-.19,.94)
    c.copy(ivory).lerp(sun,.43*(1+y)).lerp(warm,.89*cleft+.16*smoothstep(-y,.36,.8))
    rgb.push(c.r,c.g,c.b)
    if(foot){
      const width=(1+.06*z+.071*abs(x))*.094
      // Roll from a flat heel to the two toe pads. Both ends must
      // touch the exact support plane used by the footstep solver.
      const low=smoothstep(-y,.27,.635)
      const bed=Math.sign(z)*Math.min(1,abs(z)*1.364)
      const zv=T.MathUtils.lerp(z*.148-.033*cleft,bed*.148-.028*cleft,low)
      const h=T.MathUtils.lerp(.086*y-.012-.026*z-.016*cleft,-.089,low)
      p.setXYZ(i,x*width,Math.max(-.089,h),.063+zv)
    }else{
      const groove=exp(-abs(z)*15)*smoothstep(-y,-.6,1)
      p.setXYZ(i,x*(.55+.037*cos(y*4))+.045*d*y,y*.516+.062*groove,z*.506+.038*y)
      c.copy(ivory).lerp(warm,.79*groove+.15*smoothstep(y,.22,1))
      c.toArray(rgb,i*3)
    }
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.computeVertexNormals()
  return g
}

export function* warmOxBody(){
  for(const [key,create] of [['ox-torso',figure],['ox-seated',()=>figure(true)],['ox-leg',()=>sleeve(true)],
    ['ox-arm-1',()=>sleeve(false,-1)],['ox-arm1',()=>sleeve(false,1)]]){
    if(shapes.has(key))continue
    shapes.set(key,create())
    yield
  }
}

export function oxBody(upper,limbs){
  const bones=[]
  const torso=solid(upper,'ox-torso',figure,oxFur())
  if(!shapes.has('ox-seated'))shapes.set('ox-seated',figure(true))
  for(const {d,leg,knee,arm,elbow,foot,hand} of limbs){
    bones.push(link(leg,knee,true),link(arm,elbow,false,d))
    const sole=foot.children[0]
    solid(sole,'ox-hoof',()=>hoof(true,d).translate(0,.066,-.063)
      .scale(1/.165,1/.046,1/.296),cream)
    solid(hand,'ox-palm'+d,()=>hoof(false,d),cream)
    const thumb=solid(hand,'ox-thumb',()=>{
      const g=new T.SphereGeometry(1,18,14),c=new T.Color(0xf1b587)
      const colors=new Float32Array(g.attributes.position.count*3)
      for(let i=0;i<colors.length;i+=3)c.toArray(colors,i)
      return g.setAttribute('color',new T.BufferAttribute(colors,3))
    },cream)
    thumb.position.set(-d*.33,.013,.283)
    thumb.scale.set(.258,.33,.223);thumb.rotation.x=-.31
  }
  function breathe(s,t,gait){
    torso.geometry=shapes.get(s.vehicle?'ox-seated':'ox-torso')
    const breath=s.hp&&!s.vehicle?.0064*sin(t*2.77):0
    // Secondary motion stays wholly on the cosmetic mesh. Hands, camera,
    // aiming, and the authoritative spine remain independent of the coat.
    const moving=s.hp&&!s.vehicle&&!s.swimming&&!s.parachute
    const pulse=moving?.006*gait.shoulderBeat+.022*gait.cushion:0
    torso.scale.set(1+breath*.49+pulse*.46,1-pulse*.39,1+breath+pulse)
    torso.position.y=-.005*gait.cushion
  }
  return {breathe,dispose:()=>bones.forEach(skeleton=>skeleton.dispose())}
}
