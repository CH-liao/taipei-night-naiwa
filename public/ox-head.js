import * as T from 'three'
import {fibres} from './ox-coat.js'

// Local origin at eye level, +Z towards the muzzle. All units are metres.
const {abs,sin,cos,exp,sqrt,pow,min,max,PI}=Math
const clamp=x=>max(0,min(1,x))
const fall=a=>exp(-a*a)
const mix=(a,b,t)=>a+(b-a)*t
const tau=PI*2
const colors=new Map()
function tone(a,b,t){
  if(!colors.has(a))colors.set(a,new T.Color(a))
  const c=colors.get(a)
  if(b==null)return c
  return c.clone().lerp(tone(b),clamp(t))
}
const features=new T.MeshStandardMaterial({vertexColors:true,roughness:.58})
const channels=['blink','glance','twitch','expression','breath']
let cached

// Separate immutable fur and bare-skin buffers. Only the expression weights
// belong to a particular player. The shell, horns and ears all close at the back.
function surface(){
  const p=[],uv=[],color=[],faces=[],seams=[],motion=channels.map(()=>[])
  function grid(cols,rows,point,reverse=false,wrap=false){
    const start=p.length/3
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const a=i/cols,b=j/rows
      const [x,y,z,c,s=a,t=b,...m]=point(a,b)
      p.push(x,y,z);uv.push(s,t);color.push(c.r,c.g,c.b)
      if(wrap&&i===cols){
        const first=start+j*(cols+1)
        for(let k=0;k<3;k++)p[p.length-3+k]=p[3*first+k]
        seams.push([first,first+cols])
      }
      for(let k=0;k<channels.length;k++){
        const d=m[k]
        if(d)motion[k].push(d[0],d[1],d[2])
        else motion[k].push(0,0,0)
      }
      if(!i||!j)continue
      const r=start+j*(cols+1)+i,l=r-1,h=r-cols-1,g=h-1
      if(reverse)faces.push(g,l,h,l,r,h)
      else faces.push(g,h,l,l,h,r)
    }
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('color',new T.Float32BufferAttribute(color,3))
    g.setIndex(faces)
    g.computeVertexNormals()
    const normals=g.attributes.normal
    const left=new T.Vector3(),right=new T.Vector3()
    for(const [i,j] of seams){
      left.fromBufferAttribute(normals,i).add(right.fromBufferAttribute(normals,j)).normalize()
      normals.setXYZ(i,left.x,left.y,left.z)
      normals.setXYZ(j,left.x,left.y,left.z)
    }
    g.morphTargetsRelative=true
    g.morphAttributes.position=motion.map((v,i)=>{
      const a=new T.Float32BufferAttribute(v,3)
      a.name=channels[i]
      return a
    })
    g.computeBoundingSphere()
    return g
  }
  return {grid,finish}
}

// Smooth cross sections from chin to poll. The bridge emerges from the
// face itself; the brow ridge and eye sockets are sculpted into the same mesh.
const sections=[
  [-.217,0,.087,.087],[-.208,.071,.159,-.027],[-.184,.149,.189,-.103],
  [-.147,.198,.191,-.158],[-.091,.215,.183,-.189],[-.043,.229,.184,-.202],
  [.008,.235,.187,-.207],[.065,.227,.178,-.198],[.122,.201,.154,-.171],
  [.165,.155,.119,-.129],[.194,.091,.072,-.082],[.205,.046,.032,-.043],
  [.207,0,-.005,-.005]
]
function profile(y){
  let i=0
  while(i<sections.length-2&&y>sections[i+1][0])i++
  const b=sections[i],c=sections[i+1],a=sections[max(0,i-1)],d=sections[min(i+2,sections.length-1)]
  const span=c[0]-b[0],u=clamp((y-b[0])/span)
  function value(j){
    const lo=(c[j]-a[j])*span/(c[0]-a[0]),hi=(d[j]-b[j])*span/(d[0]-b[0])
    return mix(b[j],c[j],u*u*(3-2*u))+u*(1-u)*((1-u)*lo-u*hi)
  }
  return [value(1),value(2),value(3)]
}
function relief(x,y){
  const side=abs(x)
  return .065*fall(x/.102)*fall((y+.111)/.083)
    +.011*fall((side-.112)/.058)*fall((y+.057)/.043)
    -.009*fall((side-.098)/.046)*fall(y/.024)
    +.015*fall((side-.102)/.069)*fall((y-.062)/.028)
}
function faceZ(x,y){
  const [w,f,b]=profile(y),q=sqrt(max(0,1-(x/w)**2))
  return (f+b)*.5+(f-b)*.5*q*(1+.19*(1-q*q))+q*relief(x,y)
}

function skull(fur){
  fur.grid(68,44,(u,v)=>{
    const a=(u-.5)*tau,y=-.005+.212*sin((v-.5)*PI)
    const [w,f,b]=profile(y),x=w*sin(a),q=cos(a)
    const z=(f+b)*.5+(f-b)*.5*q*(1+.19*(1-q*q))+max(q,0)*relief(x,y)*clamp(w/.015)
    const shadow=fall((abs(x)-.096)/.065)*fall(y/.033)*max(0,q)
    const c=tone(0xffffff,0x91694e,.54*shadow+.21*clamp(-y/.2))
    return [x,y,z,c,u*1.53,.11+.82*v]
  },false,true)
}

function ears(fur,skin,side){
  function pinna(u,v,inner,back){
    const a=inner?.156+.756*u:u,k=inner?.72*pow(max(0,sin(PI*u)),.31):1
    const q=(2*v-1)*k,spread=pow(max(0,sin(PI*a)),.596)
    const x=.182+.187*a,y=.032+.057*a-.012*sin(a*PI)+q*spread*(.061-.018*a)
    const scoop=sqrt(max(0,1-q*q))*spread
    const rim=.023*fall((abs(q)-.77)/.24)*spread*clamp(6*(1-abs(q)))
    const z=-.022+.029*a+(back?-.041*scoop:.013*scoop+rim-.016*fall(q/.47)*scoop)
    const pink=tone(0xeea083,0xb35745,(1-v)*.58+.34*(1-u))
    const c=inner?pink:tone(0xfffdf6,0xb9784d,(!back?.58:.21)*(1-q*q))
    return [side*x,y,z+(inner?.002:0),c,a*.29,.4+q*.094,
      null,null,[0,side*.032*a*a,.017*a*a],[0,-.048*a*a,-.026*a],null]
  }
  fur.grid(23,16,(u,v)=>pinna(u,v,false,false),side<0)
  fur.grid(23,10,(u,v)=>pinna(u,v,false,true),side>0)
  skin.grid(19,12,(u,v)=>pinna(u,v,true,false),side<0)
}

function horn(skin,side){
  skin.grid(25,48,(u,v)=>{
    const a=tau*u,d=.242-.294*v,h=.110+.158*v,n=Math.hypot(d,h)
    const x=.157+.242*v-.147*v*v,y=.122+.11*v+.079*v*v
    const band=v*5.14,delta=band-Math.round(band)
    const groove=fall(delta/.064),lip=fall((delta-.097)/.071)
    const grain=.028*cos(17*a+v*5)+.019*cos(9*a+v*12)
    const r=.052*pow(1-v,.54)*(1-.039*groove+.021*lip+grain)
    const color=tone(0x51362c,0xa37a56,.12+.31*v+.15*lip+grain*2)
    color.multiplyScalar(1-.54*groove+.14*lip)
    return [side*(x+r*h*sin(a)/n),y-r*d*sin(a)/n,
      -.019-.041*sin(PI*v)+.016*v+r*cos(a),color]
  },side<0,true)
}

// The smooth nose surface is dented on both sides, with thin raised rims,
// a central septum and an inset lip crease. Sampling is denser on the front.
function muzzle(skin){
  function snout(u,v){
    const a=(u-.5)*2,b=a*(1.34+1.801592654*a*a),phi=(v-.5)*PI
    const r=cos(phi),y=-.143+.09*sin(phi),q=cos(b)
    const x=.133*sin(b)*pow(max(0,r),.89)*(1-.09*sin(phi))
    let z=.205+.094*q*pow(max(0,r),.69)
    const line=-.152-.006*(x/.12)**2,edge=fall((y-line)/.006)
    const dx=(abs(x)-.046)/.027,dy=(y+.101+.005*dx)/.014
    const hole=sqrt(dx*dx+dy*dy),front=clamp(q*2),rim=fall((hole-1.25)/.34)
    const opening=fall(hole*hole*.96)*front
    z+=front*(.0064*rim-.032*opening-.004*edge+.0024*fall((y-line+.013)/.008))
    const c=tone(0xf0b29f,0xbe796e,.48*edge*front+.21*clamp(-sin(phi)))
    c.lerp(tone(0xffcfb8),.46*rim*front).lerp(tone(0x472128),clamp(opening*1.36))
    return [x,y,z,c,u,v,null,null,null,[0,-.006*front,.002*front],
      [x*.025*front,-.0015*front,.0034*front]]
  }
  skin.grid(84,42,snout,false,true)
  skin.grid(44,5,(u,v)=>{
    const a=(u-.5)*2,x=a*.124,t=sqrt(max(0,1-a*a))
    const y=-.152-.006*(x/.12)**2+.0038*(2*v-1)*t
    const r=sqrt(1-((y+.143)/.09)**2)
    const b=Math.asin(x/(.133*pow(r,.89)*(1-.09*(y+.143)/.09)))
    const z=.205+.094*cos(b)*pow(r,.69)-.0018+.0016*abs(v-.5)
    return [x,y,z,tone(0x552329,0x9c4d4d,abs(v-.5)*1.2),u,v,null,null,null,
      [0,-.006+.006*a*a,.002],[x*.025,-.0015,.0034]]
  })
}

function eyes(fur,skin,side){
  // Keep the white and iris between the eyelid edges even during a blink.
  function pupil(u,v,layer){
    const q=2*u-1,t=sqrt(max(0,1-q*q))
    const width=[.048,.019,.0128,.0032][layer]
    const x=.099+q*width-(layer?.0034:0)-(layer===3?.0044*side:0)
    const axis=(x-.099)/.048,span=sqrt(max(0,1-axis*axis))
    const seam=.0024-.0035*axis
    const radius=[.04,.017,.013,.003][layer]
    const lo=layer===3?.003-t*radius:-min(.012*span,t*radius)
    const hi=layer===3?.003+t*radius:min(.0085*span,t*radius)
    const h=mix(lo,hi,v),y=seam+h
    const z=faceZ(x,y)+.0062+.009*span+.00125*layer-.001*(v-.5)**2
    const c=layer===0?tone(0xfff4dc,0x9c7160,.35*abs(q)+.49*v*v):
      layer===1?tone(0x6b4125,0x241512,.36+.53*v):tone(layer===2?0x110f14:0xfffff3)
    return [side*x,y,z,c,u,v,[0,-h,-.0031*span],layer?[.0065,0,-side*.0029]:null,
      null,[0,0,0]]
  }
  for(let i=0;i<4;i++)skin.grid(i?15:24,i===3?3:5,(u,v)=>pupil(u,v,i),side<0)
  for(const k of [-1,1]){
    function lid(u,v,edge){
      const q=2*u-1,x=.099+.048*q,span=sqrt(max(0,1-q*q))
      const seam=.0024-.0035*q,h=k*(k>0?.0085:.012)*span
      const height=k>0?.027:.014
      const y=seam+h+k*(edge?(v-.44)*.0038*span:v*height*span)
      const skirt=edge?1:1-v
      const z=faceZ(x,y)+(.009+.010*span)*skirt+(edge?.0018:.003*sin(v*PI))
      return [side*x,y,z,edge?tone(k>0?0x4d2b19:0x815235):tone(0xfff9e5,0x97653b,.63*skirt),
        x/.75,(y+.28)/.75,[0,-h*skirt,-.0021*skirt],null,null,null]
    }
    fur.grid(22,5,(u,v)=>lid(u,v,false),side*k<0)
    skin.grid(22,2,(u,v)=>lid(u,v,true),side*k<0)
  }
  skin.grid(26,10,(u,v)=>{
    const x=.036+.124*v,a=tau*u
    const y=.067+.009*sin(v*PI)-.011*v*v
    const thick=.0105*(.89+.17*sin(v*PI))*min(1,(1-v)*2.55)*min(1,v*18)
    const py=y+cos(a)*thick
    const z=faceZ(x,py)+.006+sin(a)*thick*.82
    return [x*side,py,z,tone(0x28160e,0x50321f,v*.79),u,v,
      [0,-.002,0],null,null,[0,(.016+.01*side)*(1-v)-.003*v,-.003*(1-v)]]
  },side<0,true)
}

export function* warmOxHead(){
  if(cached)return
  const fur=surface(),skin=surface()
  skull(fur);yield
  muzzle(skin);yield
  for(const side of [-1,1]){
    ears(fur,skin,side)
    horn(skin,side)
    eyes(fur,skin,side);yield
  }
  const coat=fibres(fur.finish(),865,true);yield
  cached??=[coat,skin.finish()]
}

export function buildOxHead(head,fur){
  if(!cached)for(const _ of warmOxHead()){ /* non-rendered rigs */ }
  const coat=new T.Mesh(cached[0],fur),face=new T.Mesh(cached[1],features)
  coat.name='ox-coat'
  face.name='ox-face'
  head.add(coat,face)
  let lastId,phase=0
  const weights=coat.morphTargetInfluences
  face.morphTargetInfluences=weights
  return (s,t,dt)=>{
    if(lastId!==s.id){
      lastId=s.id;phase=0
      for(const c of String(s.id??''))phase=(phase*31+c.charCodeAt(0))%103
      phase*=.091
    }
    const dead=s.hp===0,clock=t+phase,cycle=(clock+1.2)%4.34
    const hit=clamp((s.hit||0)/.34),pain=s.action==='hurt'?clamp(1-(s.age||0)*4):hit
    const blink=fall((cycle-.61)/.061)+.85*fall((cycle-1)/.052)*clamp(-sin(clock*.67))
    const passenger=s.vehicle&&s.seat>0
    const idle=passenger?((s.age||0)+phase)%9.3:0
    const wave=s.gesture||s.action==='wave'||s.action==='gesture'||s.emote||idle>5.4&&idle<7.7
    const alarm=s.action==='scared'||s.action==='dodge'
    const gaze=wave?-.79:idle>1.2&&idle<3.5?.9:s.aim?0:.58*sin(clock*.83)+.26*sin(clock*1.71)
    const blend=1-exp(-min(.15,max(.001,dt||1/60))*19)
    weights[0]=dead?1:clamp(blink+pain*.93)
    weights[1]+=((dead?0:gaze*(1-weights[0]))-weights[1])*blend
    weights[2]=dead?0:sin(clock*2.69)*.102+sin(clock*31)*.76*fall(((clock+.4)%3.65-.62)/.142)
    weights[3]+=((dead?.75:clamp(max(pain,hit,wave?.83:0,alarm?1:0)))-weights[3])*blend
    weights[4]=dead?0:sin(clock*2.77)*.76+.19*sin(clock*5.54)
  }
}
