import {Color,MathUtils} from 'three'
import {parts,carbon,enamel,chrome,paintColumn,paintU,paintV} from './coach.js'

const {abs,min,max}=Math
const paints=new WeakMap(),tints=new WeakMap()

// Stock palettes stay immutable. All cars wearing the same paint share
// the same specular settings, including brake-on and ignition-off clones.
export function sportFinish(base,kit){
  const mode=kit&1?1:kit&2?2:0
  if(!mode)return base
  if(!paints.has(base))paints.set(base,[])
  const options=paints.get(base)
  if(!options[mode]){
    const paint=base.clone(),pearl=mode===1
    paint.specular.setHex(pearl?0xffd7ef:0x636977)
    paint.shininess=pearl?159:9
    paint.reflectivity=pearl?.55:.032
    options[mode]=paint
  }
  return options[mode]
}
export function sportGlass(base,kit){
  if(!(kit&128))return base
  if(!tints.has(base)){
    const glass=base.clone()
    glass.color.setHex(0x0d1b2b)
    glass.opacity=.69
    glass.reflectivity=.37
    glass.forceSinglePass=true
    tints.set(base,glass)
  }
  return tints.get(base)
}

// Only classify the original vertices once. The same indices are used by
// the fixed body, open doors, and damaged panels, even after a repair.
const regions=new WeakMap()
const plain=paintColumn(0),bodyPaint=paintColumn(1),darkTrim=paintColumn(2)
function classify(geometry,shell,seatZ,seatY){
  const {position,uv}=geometry.attributes
  const {front,rear,r,tire,x,cTop,aTop,cap,aBase,nose}=shell
  const groups={top:[],calipers:[],bolsters:[],inserts:[],dash:[]}
  const brake=x-tire*.139
  const hood=new Map()
  for(let i=0;i<position.count;i++){
    const u=abs(position.getX(i)),y=position.getY(i),z=position.getZ(i)
    const slot=paintU(uv,i),row=paintV(uv,i),offset=3*i
    if(row<102&&abs(z-seatZ)<.767&&u<.88&&y<seatY+.96){
      const center=y<seatY+.054||u>.288&&u<.692&&y<seatY+.54
      groups[center?'inserts':'bolsters'].push(offset)
      continue
    }
    const q=z-seatZ
    const dash=q>.443&&q<.76&&y>seatY+.342&&y<seatY+.486
    if((slot===darkTrim||slot===plain)&&(dash||q>.60&&q<.83&&y>seatY+.426&&y<seatY+.66)&&u<.95){
      groups.dash.push(offset)
      continue
    }
    if(slot===plain&&u>brake-.03&&u<brake+.001&&abs(y-r)<.28*r){
      const dz=(z>0?front:-rear)-z
      if(dz>.29*r&&dz<.58*r)groups.calipers.push(offset)
      continue
    }
    if((slot===bodyPaint||slot===plain)&&z>=cTop-.001&&z<=aTop+.001&&u<x*cap+.001&&
        abs(y-shell.topY(z,u/(x*cap)))<.03){
      groups.top.push(offset)
    }else if(slot===bodyPaint&&z>=aBase-.001&&z<=nose+.001){
      if(!hood.has(z))hood.set(z,shell.lid(z))
      if(hood.get(z).some(([a,b])=>abs(u-a)<.00001&&abs(y-b)<.00001))groups.top.push(offset)
    }
  }
  return groups
}
const swatch=hex=>new Color(hex).multiplyScalar(255).toArray().map(Math.round)
const silver=swatch(0xdce3ee),black=swatch(0x171d30),scarlet=swatch(0xff1a0b)
const cognac=swatch(0x9d4826),tan=swatch(0xe5a368),saddle=swatch(0x813e26)
const personalColours=4|8|256,darkRoof=512
export function sportColours(src,dst,kit,shell,spec){
  if(!regions.has(src))regions.set(src,classify(src,shell,spec.seatZ,spec.seatY))
  const g=regions.get(src)
  const c=dst.attributes.color.array,uv=dst.attributes.uv.array
  function coat(group,rgb,row=128){
    for(const j of group){
      const index=j/3*2
      const shade=min(1.08,c[j]/max(1,src.attributes.color.array[j]))
      uv[index]=plain
      uv[index+1]=row
      for(let k=0;k<3;k++)c[j+k]=min(255,Math.round(rgb[k]*shade))
    }
  }
  if(kit&4)coat(g.top,kit&darkRoof?black:silver)
  if(kit&8)coat(g.calipers,scarlet)
  if(kit&256){
    coat(g.bolsters,cognac,77)
    coat(g.inserts,tan,77)
    coat(g.dash,saddle,77)
  }
}

// Local colour selection, independent of the server's performance bits.
export function sportPalette(kit,coat){
  const dark=(kit&4)&&(coat===0xf5f7ff||coat===0xfbefe4||coat===0xff963a||coat===0xff6f0b)
  return (kit&personalColours)|(dark?darkRoof:0)
}

// Dented trim follows the same local crease field as the parent bumper.
// Restore the unmodified vertices on repair. The mesh belongs to one car.
export function trimDamage(geometry,damage,spec){
  const front=damage?.front||0,left=damage?.left||0,right=damage?.right||0
  const key=Math.round(front*32)+Math.round(left*32)*64+Math.round(right*32)*4096
  const state=geometry.userData
  if((state.damage||0)===key)return
  state.damage=key
  const position=geometry.attributes.position
  const original=state.original??=position.array.slice()
  if(!key){
    position.array.set(original)
    position.needsUpdate=true
    delete state.original
    return
  }
  for(let i=0;i<original.length;i+=3){
    const x=original[i],y=original[i+1],z=original[i+2]
    const a=MathUtils.smoothstep(z/spec.d,.29,.5)*front
    const b=MathUtils.smoothstep(abs(x)/spec.w,.33,.5)*(x<0?left:right)
    const crease=Math.sin(19*x+12*z+7*y)
    position.array[i]=x-Math.sign(x)*b*(.079+.023*crease)
    position.array[i+1]=y+max(a,b)*(.032+.047*crease)
    position.array[i+2]=z-a*(.156+.038*crease)
  }
  position.needsUpdate=true
}

// The splitter wraps under the nose. Tapered side blades stop at the arch
// openings so neither end crosses the steering envelope. One draw together.
export function touringTrim(shell,mask){
  const {x,z,base,front,rear,rc,nose,at}=shell
  const width=at(nose).u*.942
  const {skin,face,rail,finishMesh}=parts()
  for(const side of [-1,1]){
    if(mask&32){
      const lip=[[0,.043,0],[.315,.042,0],[.71,.033,.002],[.89,.018,.006],
        [1.029,-.008,.012],[1.107,-.075,.02],[1.16,-.203,.037],[1.163,-.323,.055]]
      const path=lip.map(([f,a,b])=>[side*width*f,base+b,z+a])
      skin(carbon,path.map(([u,h,v])=>[[u*.9,h+.009,v-.166],[u,h+.004,v],
        [u,h-.023,v],[u*.9,h-.024,v-.166]]))
      skin(enamel,path.map(([u,h,v])=>[[u,h+.005,v+.001],[u,h-.006,v+.001]]))
      const [a,b,c]=path.slice(-3)
      face(carbon,[a,b,c,[c[0],c[1]+.152,c[2]],[b[0],b[1]+.057,b[2]]])
      rail(chrome,[side*width*.637,base+.016,z+.01],[side*width*.691,base+.168,z-.047],.013)
    }
    if(mask&64){
      const start=-rear+rc+.043,span=front-rc-.043-start
      const edge=[[0,.021,.165],[.083,.068,.101],[.216,.076,.067],[.715,.057,.054],
        [.925,.061,.073],[1,.008,.107]]
      const path=edge.map(([f,w,h])=>[side*(x+w),base+h,start+span*f])
      skin(carbon,path.map(([u,h,t])=>[[side*(x-.12),h,t],[u,h-.044,t],
        [u,base-.017,t],[side*(x-.12),base-.018,t],[side*(x-.12),h,t]]))
      skin(enamel,path.map(([u,h,t])=>[[u+side*.002,h-.045,t],[u+side*.002,h-.061,t]]))
      for(const j of [0,1,2]){
        const t=start+.112+.042*j
        rail(chrome,[side*(x+.073),base+.007,t],[side*(x+.073),base+.051,t-.021],.01)
      }
    }
  }
  return finishMesh()
}
