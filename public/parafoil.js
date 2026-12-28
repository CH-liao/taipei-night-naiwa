import * as T from 'three'
import {supportHeight} from './locomotion.js'

const {sin,cos,abs,PI}=Math
const {clamp,smoothstep}=T.MathUtils
const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.81,side:T.DoubleSide})
const braid=new T.LineBasicMaterial({color:0xffeed1})
const cells=11,steps=4,chord=8,cols=cells*steps+1,layer=cols*(chord+1)
const index=(skin,i,j)=>skin*layer+i*(chord+1)+j

// Two curved skins, stitched ribs, dark intake mouths and an inset stripe.
function wingMesh(){
  const colors=[],indices=[],color=new T.Color()
  const quad=(a,b,c,d)=>indices.push(a,b,c,a,c,d)
  for(let skin=0;skin<2;skin++)for(let i=0;i<cols;i++)for(let j=0;j<=chord;j++){
    const k=index(skin,i,j),n=k+chord+1
    const band=abs(i-22)
    const tint=band>18||j===0?0x172f4d:band>15||j===2?0xffefcc:band<3?0xffb129:0xec502b
    color.setHex(tint).multiplyScalar(skin?.79:1)
    colors.push(color.r,color.g,color.b)
    if(i<cols-1&&j<chord){
      if(skin)quad(k,n,n+1,k+1)
      else quad(k,k+1,n+1,n)
    }
    if(!skin&&j<chord&&i%steps===0)quad(k,k+layer,k+layer+1,k+1)
    if(!skin&&i<cols-1&&!j)quad(k,n,n+layer,k+layer)
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('position',buffer(layer*2))
  return new T.Mesh(geo,fabric)
}
const buffer=n=>new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage)
export function parafoil(root,limbs){
  const group=new T.Group(),wing=wingMesh()
  const cord=new T.BufferGeometry(),lines=buffer((cells+1)*4+4)
  cord.setAttribute('position',lines)
  const rig=new T.LineSegments(cord,braid)
  group.name='parachute'
  wing.name='ram-air';rig.name='risers'
  wing.castShadow=wing.receiveShadow=true
  wing.frustumCulled=rig.frustumCulled=false
  group.add(wing,rig)
  root.add(group)
  const skin=wing.geometry.attributes.position
  const hands=[new T.Vector3(),new T.Vector3()],inverse=new T.Matrix4()
  const up=new T.Vector3(),point=new T.Vector3()
  let yaw,lastX,lastZ,bank=0,trim=0
  function fly(s,t,dt){
    const pos=root.position,a=root.rotation.y
    if(!group.visible||yaw==null){
      yaw=a;lastX=pos.x;lastZ=pos.z;bank=trim=0;group.visible=true
    }
    const den=Math.max(.001,dt),dx=(pos.x-lastX)/den,dz=(pos.z-lastZ)/den
    const change=Math.atan2(sin(a-yaw),cos(a-yaw))/den
    const side=dx*cos(a)-dz*sin(a),forward=dx*sin(a)+dz*cos(a)
    const blend=1-Math.exp(-dt*6.8)
    bank+=blend*(clamp(-.04*side-.065*change,-.36,.36)-bank)
    trim+=blend*(clamp(forward*.023,-.15,.15)-trim)
    yaw=a;lastX=pos.x;lastZ=pos.z
    const open=smoothstep(t,0,.48),pull=smoothstep(t,0,.25)
    const clearance=Number.isFinite(s.y)?s.y-supportHeight(s):12
    const flare=1-smoothstep(clearance,.15,2.5)
    const reef=smoothstep(clearance,0,1.18)
    const roll=bank*open+.024*sin(t*1.88)
    const pitch=trim-.23*flare+.092*Math.exp(-3*t)*sin(t*11)
    const center=2.28+pull*.83+open*1.68-.86*(1-reef)+.13*sin(t*10)*Math.exp(-t*1.9)
    wing.rotation.set(pitch,0,roll)
    wing.position.set(-1.9*roll,center,-.43+open*.41-.56*trim-.8*(1-reef))
    wing.updateMatrix()
    for(let i=0;i<cols;i++){
      const u=i/(cols-1)*2-1,tip=abs(u),rib=abs(sin(i*PI/steps))
      const fill=smoothstep(t,.038+tip*.12,.34+tip*.22)*reef
      const x=u*(.24+2.91*fill)
      const arch=-u*u*(.22+.95*fill)+.033*sin(4*t+u*3)*tip
      for(let j=0;j<=chord;j++){
        const v=j/chord,z=(v*2-1)*(.26+fill*(.96-.2*u*u))
        const pressure=(.11+.21*sin(v*2.26))*fill
        const y=arch-.19*z*z+.075*sin(PI*v)-flare*.28*(1-v)**2
        skin.setXYZ(index(0,i,j),x,y+.05+pressure*(.44+.56*rib),z)
        skin.setXYZ(index(1,i,j),x,y-pressure*(.34+.18*rib),z)
      }
    }
    skin.needsUpdate=true
    wing.geometry.computeVertexNormals()
    root.updateWorldMatrix(true,false)
    inverse.copy(root.matrixWorld).invert()
    let n=0
    for(let side=0;side<2;side++){
      const {hand,arm}=limbs[side]
      hand.getWorldPosition(hands[side]).applyMatrix4(inverse).toArray(lines.array,n++*3)
      arm.getWorldPosition(point).applyMatrix4(inverse).toArray(lines.array,n++*3)
    }
    for(let i=0;i<=cells;i++)for(const j of [1,7]){
      up.fromBufferAttribute(skin,index(1,i*steps,j)).applyMatrix4(wing.matrix)
      up.toArray(lines.array,n++*3)
      hands[i<6?0:1].toArray(lines.array,n++*3)
    }
    lines.needsUpdate=true
  }
  return {group,fly,dispose(){wing.geometry.dispose();cord.dispose()}}
}
