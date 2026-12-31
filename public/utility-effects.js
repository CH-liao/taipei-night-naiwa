import {uploadInstances} from './render-buffers.js'
import * as T from 'three'
import {cityTime} from './urban.js'
import {cabs} from './utility-data.js'

const {cos,sin,abs,min,max,PI}=Math
const lamps={
  fang:[.806,.668,2.385,.768,.764,-2.45],salvo:[.907,1.34,4.146,1.04,.85,-4.15],mammoth:[1.188,3.255,4.1835,1.341,3.1395,-4.2525],
  // Front and rear marker coordinates. The tractor and box have separate lights.
  amphibian:[.797,.934,2.173,.677,.971,-2.369],
  hovercar:[.647,.568,2.334,.509,.691,-2.437],
  buggy:[.296,.731,1.941,.148,.726,-1.872],
  military:[.895,1.154,2.626,.859,1.051,-2.661],
  tank:[1.442,1.437,2.727,1.164,1.092,-3.367],
  armored:[.921,.798,3.306,.979,.731,-3.239],
  apc:[1.02,1.259,3.715,1.028,1.431,-3.675],
  semi:[1.063,.756,2.942,1.044,.736,-2.942],
  bus:[.987,.784,5.493,.942,.721,-5.449],
  firetruck:[1.039,.748,3.967,1.039,.738,-3.972],
  ambulance:[.972,1.004,3.001,.948,.825,-3.002],
  excavator:[1.353,1.121,1.282,.911,1.863,-2.543],
  superbike:[.199,.921,.969,.113,.781,-1.081],
  naked:[.129,.91,.796,.116,.778,-1.082],
  dirtbike:[.128,1.137,.718,.084,1.018,-1.117],
  cruiser:[.211,.837,.783,.147,.689,-1.095],
  motogp:[.198,.913,.961,.071,.962,-1.076],
  dragster:[.606,.143,4.069,.183,.78,-4.37]
}
const colors=[0xffa716,0xcafeff,0xff171e,0x202126].map(c=>new T.Color(c))
const box=new T.BoxGeometry(),flat=new T.MeshBasicMaterial({toneMapped:false})
const dim=new WeakMap(),bright=new WeakMap()
export function beamFinish(source,level){
  if(level===1||!source.emissiveMap)return source
  const cache=level===2?bright:dim
  if(!cache.has(source)){
    const material=source.clone(),old=source.emissiveMap.image
    const data=old.data.slice()
    if(!level)data.fill(0,20,32)
    else {
      // Emissive maps are shared by several colours. Boost only dipped-white
      // lamp cells and keep dashboard and tail lamps at the normal level.
      material.emissive.setScalar(1.53)
      for(let i=6;i<old.width;i++)for(let c=0;c<3;c++)data[4*i+c]*=.817
    }
    const map=new T.DataTexture(data,old.width,old.height)
    map.colorSpace=source.emissiveMap.colorSpace
    map.needsUpdate=true
    material.emissiveMap=map
    cache.set(source,material)
  }
  return cache.get(source)
}
const disc=new T.TorusGeometry(1,.115,4,28)
const heat=new T.MeshBasicMaterial({transparent:true,opacity:.76,depthWrite:false,blending:T.AdditiveBlending})
let tick=-1,rain=0
function weather(t){
  const now=Math.floor(t*10)
  if(tick!==now){tick=now;rain=cityTime(t).rain}
  return rain
}

// Soft volume made from three crossed fans. A whole pair of tracks and
// both exhaust pipes share one draw and the same immutable buffers.
let plume
const mist=new T.MeshBasicMaterial({transparent:true,opacity:.26,vertexColors:true,depthWrite:false,side:T.DoubleSide})
mist.forceSinglePass=true
function tankPlume(group){
  if(!plume){
    const pts=[],rgba=[],indices=[]
    for(let i=0;i<3;i++){
      const a=i*PI/3,n=pts.length/3
      pts.push(0,0,0)
      rgba.push(255,255,255,255)
      for(let j=0;j<8;j++){
        const b=j*PI/4
        pts.push(cos(a)*cos(b),sin(b),sin(a)*cos(b))
        rgba.push(255,255,255,0)
        indices.push(n,n+j+1,n+(j+1)%8+1)
      }
    }
    plume=new T.BufferGeometry()
    plume.setAttribute('position',new T.Float32BufferAttribute(pts,3))
    plume.setAttribute('color',new T.Uint8BufferAttribute(rgba,4,true))
    plume.setIndex(indices)
  }
  const cloud=new T.InstancedMesh(plume,mist,16)
  cloud.name='trackPlumes'
  cloud.frustumCulled=false
  group.add(cloud)
  const pose=new T.Object3D(),earth=new T.Color(0xbfa87c),wet=new T.Color(0xacc6dc),ash=new T.Color(0x5a595d)
  function write(x,y,z,r,h,angle,shade){
    pose.position.set(x,y,z)
    pose.rotation.y=angle
    pose.scale.set(r,h,r)
    pose.updateMatrix()
    cloud.setMatrixAt(cloud.count,pose.matrix)
    cloud.setColorAt(cloud.count++,shade)
  }
  return (v,t,distance,powered)=>{
    cloud.count=0
    if(powered&&distance<61){
      const rain=weather(t),spin=v.spin||0
      for(let j=-1;j<=1;j+=2){
        const speed=(v.speed||0)-j*spin*1.296
        const lift=min(1.14,abs(speed)*.094+abs(spin)*.34)
        if(lift>.075&&!v.lift&&!v.roll)for(let i=0;i<5;i++){
          const phase=(t*2.3+i*.2+(j+1)*.071)%1,r=lift*(.08+.63*sin(PI*phase))
          write(j*(1.41+.36*phase),.13+r*.37,-Math.sign(speed)*(2.6+phase*1.42),
            r,r*(rain>.39?.42:.71),i*1.66+phase,rain>.39?wet:earth)
        }
        if(v.seats?.[0])for(let i=0;i<3;i++){
          const phase=(t*1.71+i/3+(j+1)*.111)%1,r=(.092+.22*sin(PI*phase))*(1-phase*.62)
          write(1.273*j,.858+phase*.54,-3.459-phase*(.38+.677*lift),r,r*1.32,phase+i*2,ash)
        }
      }
    }
    cloud.visible=!!cloud.count
    if(cloud.visible)uploadInstances(cloud)
  }
}

export function warmUtilityEffects(group){
  tankPlume(group)
  group.add(new T.InstancedMesh(disc,heat,1))
}
export function roadEffects(group,s,kind,nodes,wheels){
  const tracks=kind==='tank'&&tankPlume(group)
  const [fx,fy,fz,rx,ry,rz]=lamps[kind]??lamps.military
  const pose=new T.Object3D(),blade=new T.Vector3(),pivot=new T.Vector3(),arm=new T.Vector3()
  const matrix=new T.Matrix4(),color=new T.Color()
  const compact=s.bike||kind==='dragster',side=compact?.062:.135
  const screen=cabs[kind]||(kind==='amphibian'?[0,.917,1.768,0,1.019,.324,.889]:null)
  let batch,count=0,rotors,temperature=0
  function emit(x,y,z,w,h,d,c,angle=0){
    pose.position.set(x,y,z)
    pose.rotation.set(0,angle,0)
    pose.scale.set(w,h,d)
    push(c)
  }
  function push(c){
    if(!batch){
      batch=new T.InstancedMesh(box,flat,24)
      batch.name='roadSignals'
      batch.frustumCulled=false
      group.add(batch)
    }
    pose.updateMatrix()
    batch.setMatrixAt(count,pose.matrix)
    batch.setColorAt(count++,colors[c])
  }
  function segment(a,b,width){
    pose.position.lerpVectors(a,b,.5)
    pose.lookAt(b)
    pose.scale.set(width,.013,a.distanceTo(b))
    push(3)
  }
  function onGlass(out,x,t){
    const [offset,r,h,,base,top,taper]=screen
    const bow=kind==='amphibian'?.134:.062
    out.set(offset+x*r*(1+t*(taper-1)),s.belt+t*(h-s.belt)+.012,
      base+t*(top-base)+bow*(1-x*x)+.023)
  }
  function stroke(t){
    const a=.04+.819*(1-cos(t*(rain>.51?7:4)))
    for(let i=0;i<2;i++){
      const x=i-.817
      onGlass(pivot,x,.047)
      onGlass(arm,x+.314*cos(a),.062+.376*sin(a))
      onGlass(blade,x+.717*cos(a),.063+.824*sin(a))
      segment(pivot,arm,.013)
      segment(arm,blade,.024)
    }
  }
  const radius=kind==='dirtbike'?.302:s.bike?.632:.391
  function brakeHeat(v,dt,distance){
    if(!wheels)return
    const active=v.hp>0&&!v.sinking&&distance<19
    temperature=max(0,min(1,temperature+dt*(active?(v.braking||0)*min(1,abs(v.speed||0)/24)*.78-.09:-.23)))
    if(!active||temperature<.34){
      if(rotors)rotors.visible=false
      return
    }
    if(!rotors){
      rotors=new T.InstancedMesh(disc,heat,s.axles.length*(s.bike?2:1))
      rotors.name='brakeHeat'
      rotors.frustumCulled=false
      group.add(rotors)
    }
    rotors.visible=true
    let n=0
    const q=(temperature-.34)/.66
    color.setRGB(.83*q,.16*q*q,.028*q*q)
    for(let i=0;i<s.axles.length;i++){
      wheels.getMatrixAt(i,matrix)
      const side=s.axles[i][0]<0?-1:1
      for(let j=0;j<(s.bike?2:1);j++){
        pose.position.set((j?-side:side)*(s.bike?.391:.427),0,0)
        pose.rotation.set(0,PI/2,0)
        pose.scale.setScalar(radius)
        pose.updateMatrix()
        pose.matrix.premultiply(matrix)
        rotors.setMatrixAt(n,pose.matrix)
        rotors.setColorAt(n++,color)
      }
    }
    uploadInstances(rotors)
  }
  return (v,time,dt,distance,powered)=>{
    count=0
    if(v.hp>0&&!v.sinking&&distance<83){
      if(screen&&powered&&v.seats?.[0]&&!(v.broken&1)&&distance<18&&weather(time)>.07)stroke(time)
      const blink=time%.78<.39?v.blink:0
      for(let j=-1;j<=1;j+=2){
        const bit=j<0?1:2,signal=blink&bit
        if(signal&&!(v.lightsBroken&bit))emit(fx*j,fy,fz,side,.044,.029,0)
        if(v.lightsBroken&(bit<<2))continue
        if(signal)emit(rx*j,ry+.049,rz,side,.051,.032,0)
        if(powered&&v.speed<-.25&&!s.bike)emit(rx*j,ry-.061,rz,side,.043,.027,1)
        if(powered&&v.braking>.1)emit(rx*j,ry,rz,side*1.23,.065,.034,2)
        if(nodes.trailer&&!v.mode){
          const a=v.hitch||0,x=.926*j,z=-7.602
          const u=cos(a)*x+sin(a)*z,b=s.trailer.pin+cos(a)*z-sin(a)*x
          if(signal)emit(u,1.059,b,.238,.051,.043,0,a)
          if(powered&&v.speed<-.25)emit(u,.911,b,.201,.052,.043,1,a)
          if(powered&&v.braking>.1)emit(u,.984,b,.302,.068,.046,2,a)
        }
      }
    }
    if(batch){
      batch.visible=!!count
      batch.count=count
      if(count)uploadInstances(batch)
    }
    brakeHeat(v,dt,distance)
    if(tracks)tracks(v,time,distance,powered)
  }
}
