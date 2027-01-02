import * as T from 'three'
import {walls,ground} from './map.js'
import {bays,bay,atBay} from './fracture.js'
const {abs,sin,cos,floor,min,max,atan2}=Math
const cells=new Map()
for(const w of walls){
  if(w.h<9||w.d<5||w.w<5)continue
  const key=floor(w.x/48)+256*floor(w.z/48)
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push(w)
}
function instances(scene,name,count){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),count)
  mesh.name=name
  mesh.frustumCulled=false
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}
export function buildExterior(scene){
  const shell=instances(scene,'exterior-bays',10000),chips=instances(scene,'falling-masonry',144)
  // Nonuniform granular debris, thin cross sections for glass.
  const vertices=chips.geometry.attributes.position
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i)
    vertices.setXYZ(i,x*(.76-y*.42)+z*.15,y*(.82+z*.37),z*(.83+x*.296))
  }
  chips.geometry.computeVertexNormals()
  const o=new T.Object3D(),rgb=new T.Color(),fragments=[]
  function box(mesh,x,y,z,w,h,d,yaw,color,roll=0,pitch=0){
    if(mesh.count>=mesh.instanceMatrix.count)return
    o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(pitch,yaw,roll,'YXZ')
    o.updateMatrix()
    mesh.setMatrixAt(mesh.count,o.matrix);mesh.setColorAt(mesh.count++,rgb.setHex(color))
  }
  function upload(mesh,first=0){
    // Submit the live prefix of the instance buffers, not their capacity.
    for(const attribute of [mesh.instanceMatrix,mesh.instanceColor]){
      if(!attribute||!mesh.count)continue
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(first*attribute.itemSize,(mesh.count-first)*attribute.itemSize)
      attribute.needsUpdate=true
    }
  }
  function panel(t,stage){
    const {x,y,z,f}=t,{nx,nz,width,rise}=f,yaw=atan2(nx,nz),base=y-rise/2
    const stone=f.glass?0x6b818a:f.index%2?0x9c8775:0xada69a
    const plate=(a,h,b,w,l,d,color,roll=0)=>box(shell,x+nz*a+nx*b,base+h,z-nx*a+nz*b,w,l,d,yaw,color,roll)
    if(stage===2){
      // Recess, blackened concrete fracture, hanging metal anchors and
      // irregular broken returns remain after the outer span pulls away.
      const seed=f.index*.81+t.row*2.063+t.col*1.75
      // Recessed reveal and fractured blockwork. The chase is dark behind
      // the conduit; broken silver edges catch daylight at grazing angles.
      plate(0,1.42,.131,width*.873,2.68,.091,0x1e2021)
      plate(0,1.43,.201,width*.701,2.42,.06,0x10141b)
      plate(-width*.08,1.87,.251,width*.47,.074,.11,0x4d4943,-.121)
      plate(-width*.21,1.13,.258,.068,1.61,.097,0x464d51,.137)
      plate(-width*.16,1.14,.256,.034,1.57,.08,0x75634c,.137)
      for(let i=0;i<10;i++){
        const u=(i-4.5)/10,h=.11+.15*abs(sin(i*2.732+seed))+.57*Math.pow(abs(u*2),3)
        plate(width*u,2.85-h*.5,.287,width*.128,h+.084,.16+i%3*.026,i%2?0x49413d:0x696059,.34*cos(i+seed))
        plate(width*u,.134+h*.23,.265,width*.114,h*.53,.26,i%2?0x827970:0x433e3a,.48*sin(seed+i))
      }
      for(let side of [-1,1]){
        for(let i=0;i<7;i++){
          const offset=cos(seed+side*i*1.735)
          plate(side*width*(.419+.035*offset),.44+i*.324,.296,width*(.151+.05*offset),.412,.228,
            i%3===0?0x554f4c:i%3===1?0x756b61:0x94897b,offset*.713)
        }
        plate(side*width*.416,.27,.34,width*.167,.43,.56,0x534c4a,side*.28)
        plate(side*width*.316,1.92,.334,.038,1.44,.054,0x885e48,side*.29)
        plate(side*width*.263,2.59,.25,.041,.82,.061,0x99806d,side*.096)
      }
      plate(-width*.24,.37,.41,width*.45,.066,.097,0x835b47,.24)
      return
    }
    if(f.fitted&&!stage)return
    if(!f.fitted){
    plate(0,.14,.356,width-.012,.25,.735,stone)
    plate(-width*.5+.078,rise*.5,.175,.136,rise,.35,stone)
    }
    if(stage){
      const side=(f.index+t.col+t.row)%2?1:-1
      plate(-side*width*.074,.51,.41,width*.816,.066,.053,0x656666,-side*.123)
      plate(side*width*.354,.6,.302,.06,.93,.052,0x848785,side*.16)
      for(let j=0;j<5;j++){
        const n=(j-2)*.18,h=.18+.53*abs(n*2)+.12*cos(j+t.col)
        plate(n*width,.227+h*.5,.381,width*.19,h,.089,f.glass?0x385262:0x675f56,sin(j*2.15)*.32)
      }
    }else{
      plate(.05,.681,.386,width-.143,.813,.108,f.glass?0x365263:0x66594e)
      plate(.05,1.09,.39,width-.126,.058,.134,f.glass?0xa0c0c5:0xb2a290)
    }
  }
  function eject(t,stage){
    const {x,y,z,f}=t
    for(let i=0;i<(stage===2?13:7);i++){
      const stone=stage===2&&i%3!==1
      const phase=f.index+i*2.37+t.row*1.73
      const cross=sin(phase)*f.width*.416,spread=cos(phase)*1.5,kick=1.26+sin(phase*7)*.81
      const X=x+f.nx*.56+f.nz*cross,Z=z+f.nz*.56-f.nx*cross
      if(fragments.length===144)fragments.shift()
      fragments.push({x:X,z:Z,y:y-f.rise*.5+.32+(i%4)*.3,vx:f.nx*kick+f.nz*spread,
        vy:.56+cos(phase)*2.13,vz:f.nz*kick-f.nx*spread,spin:phase,age:0,
        base:ground(X,Z,y-1),w:stone?.41+.17*sin(phase):.158,h:stone?.16:.025,
        d:stone?.31:.227,color:stone?i%2?0x847369:0x605856:i%2?0x87b2c1:0xb6d6d9})
    }
  }
  let prev=new Map(),lastX=Infinity,lastZ=Infinity,lastY=Infinity,active=false
  // Reuse the visible tile records while a volley mutates one or two panes.
  // Dirty ranges only touch the tail containing fractured panels.
  const intact=[],seen=new Map()
  let fixed=0
  return (eye,changes,dt)=>{
    if(!eye){
      active=false;chips.count=shell.count=fragments.length=0;prev.clear()
      return
    }
    const {x,y,z}=eye
    const moved=!active||abs(x-lastX)>9||abs(z-lastZ)>9||abs(y-lastY)>9
    let rebuild=moved
    if(changes?.size||prev.size){
      seen.clear()
      for(const item of changes?.values()??[]){
        if(!item.stage)continue
        seen.set(item.id,item.stage)
        if(prev.get(item.id)===item.stage)continue
        const t=atBay(item.id)
        if(active&&t&&abs(t.x-x)<76&&abs(t.z-z)<76)eject(t,item.stage)
        rebuild=true
      }
      if(seen.size!==prev.size)rebuild=true
      if(rebuild)prev=new Map(seen)
    }
    if(moved){
      intact.length=0
      lastX=x;lastY=y;lastZ=z;active=true;shell.count=0
      const cx=floor(x/48),cz=floor(z/48)
      for(let i=cx-2;i<=cx+2;i++)for(let j=cz-2;j<=cz+2;j++){
        const list=cells.get(i+256*j)
        if(!list)continue
        for(const w of list){
          if(abs(x-w.x)>76+w.w/2||abs(z-w.z)>76+w.d/2||w.base>y+52||w.base+w.h<y-52)continue
          const faces=bays(w)
          if(!faces)continue
          for(const f of faces){
            if(f.fitted)continue
            if((x-f.x)*f.nx+(z-f.z)*f.nz< -12)continue
            const lo=max(0,floor((y-f.bottom-48)/f.rise)),hi=min(f.rows,Math.ceil((y-f.bottom+48)/f.rise))
            for(let r=lo;r<hi;r++)for(let k=0;k<f.columns;k++){
              const t=bay(f,r,k)
              if((t.x-x)**2+(t.z-z)**2>76**2)continue
              intact.push(t)
            }
          }
        }
      }
    }
    if(rebuild){
      // Intact layers and stage visuals are disjoint. Keep stable addresses
      // for the old downtown ledges, hiding only the newly broken instances.
      const start=moved?0:fixed
      if(moved){
        shell.count=0
        for(const t of intact){
          t.slot=shell.count
          panel(t,0)
          t.end=shell.count
        }
        fixed=shell.count
      }
      shell.count=fixed
      let dirty=start
      for(const t of intact){
        const stage=prev.get(t.id)
        if(!!stage!==!!t.hidden){
          t.hidden=!!stage
          dirty=min(dirty,t.slot)
          if(stage){
            for(let i=t.slot;i<t.end;i++)shell.instanceMatrix.array.fill(0,i*16,i*16+16)
          }else{
            const n=shell.count
            shell.count=t.slot;panel(t,0);shell.count=n
          }
        }
        if(stage)panel(t,stage)
      }
      // Detailed elevations already supply the undamaged wall. Index
      // only actual breaches instead of rebuilding thousands of empty
      // records every nine metres on a fast crossing.
      for(const [id,stage] of prev){
        const t=atBay(id)
        if(t?.f.fitted&&abs(t.y-y)<50&&(t.x-x)**2+(t.z-z)**2<=76**2)panel(t,stage)
      }
      if(shell.count>dirty)upload(shell,dirty)
    }
    if(!fragments.length){chips.count=0;return}
    chips.count=0
    for(let i=fragments.length-1;i>=0;i--){
      const p=fragments[i]
      p.age+=dt
      if(p.age>6){fragments.splice(i,1);continue}
      p.x+=dt*p.vx;p.z+=dt*p.vz;p.vy-=dt*12;p.y+=p.vy*dt
      if(p.y<=p.base+p.h/2){
        p.y=p.base+p.h/2
        p.vy=p.vy< -2?-p.vy*.22:0;p.vx*=.47;p.vz*=.47
      }
      const u=min(1,6-p.age),angle=p.vy?p.spin*p.age:0
      box(chips,p.x,p.y,p.z,p.w*u,p.h*u,p.d*u,p.spin,p.color,angle,angle*.77)
    }
    upload(chips)
  }
}
