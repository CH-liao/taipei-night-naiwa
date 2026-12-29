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
  return new T.Mesh(geo,fabric.clone())
}
const buffer=n=>new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage)
export function parafoil(root,limbs){
  const group=new T.Group(),wing=wingMesh()
  const cord=new T.BufferGeometry(),lines=buffer((cells+1)*4+4)
  cord.setAttribute('position',lines)
  const rig=new T.LineSegments(cord,braid.clone())
  group.name='parachute'
  wing.name='ram-air';rig.name='risers'
  wing.castShadow=wing.receiveShadow=true
  wing.frustumCulled=rig.frustumCulled=false
  group.add(wing,rig)
  root.add(group)
  const skin=wing.geometry.attributes.position
  const hands=[new T.Vector3(),new T.Vector3()],inverse=new T.Matrix4()
  const up=new T.Vector3(),point=new T.Vector3()
  // All hardware is batched on the same rig. Straps follow the hips and
  // the chest independently, even while the torso is horizontal.
  const belt=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.75}),24)
  belt.name='harness';belt.frustumCulled=false
  belt.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const node=new T.Object3D(),color=new T.Color(),bone=new T.Matrix4()
  const upper=limbs[0].arm.parent,hip=limbs[0].leg.parent
  const pilot=new T.Mesh(new T.SphereGeometry(.23,10,5,0,2*PI,0,PI*.55),fabric.clone())
  pilot.material.vertexColors=false;pilot.material.color.setHex(0xffbb4e)
  pilot.name='pilot-chute'
  const tow=new T.Line(new T.BufferGeometry(),braid.clone())
  tow.geometry.setAttribute('position',buffer(2));tow.frustumCulled=false
  const brake=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffac22}))
  brake.geometry.setAttribute('position',buffer(4));brake.name='brake-lines';brake.frustumCulled=false
  const loops=new T.InstancedMesh(new T.TorusGeometry(.075,.018,5,12),new T.MeshBasicMaterial({color:0xff9414}),2)
  loops.name='toggles';loops.frustumCulled=false
  const anchors=[new T.Vector3(),new T.Vector3()],links=[new T.Vector3(),new T.Vector3()]
  const packTop=new T.Vector3(),axis=new T.Vector3(0,1,0),span=new T.Vector3()
  group.add(belt,pilot,tow,brake,loops)
  let count=0
  function strap(parent,x,y,z,w,h,d,tint,angle=0){
    node.position.set(x,y,z);node.scale.set(w,h,d);node.rotation.set(0,0,angle);node.updateMatrix()
    bone.multiplyMatrices(inverse,parent.matrixWorld).multiply(node.matrix)
    belt.setMatrixAt(count,bone);belt.setColorAt(count++,color.setHex(tint))
  }
  function fittings(t,dive,collapse){
    const web=0x272e37,tape=0xbba675
    count=0
    const flap=dive?0:smoothstep(t,.02,.2)
    strap(upper,0,.026,-.219,.402,.45,.16-.08*flap,0x394656)
    strap(upper,0,.112,-.313,.33,.13,.04,0xbf5926)
    strap(upper,0,.036,.21,.435,.044,.045,web)
    strap(upper,.025,.036,.238,.077,.058,.025,0xe4dabe)
    strap(hip,0,.016,.01,.48,.07,.428,web)
    packTop.set(0,.208,-.29).applyMatrix4(upper.matrixWorld).applyMatrix4(inverse)
    for(let side=0;side<2;side++){
      const {d,hand,leg}=limbs[side]
      strap(upper,d*.195,.02,.153,.058,.48,.089,web,-d*.095)
      strap(upper,d*.178,.235,-.009,.075,.057,.37,tape)
      strap(upper,d*.187,.105,.205,.072,.056,.02,tape)
      strap(leg,0,-.134,.003,.23,.065,.277,web)
      strap(leg,0,-.131,.148,.095,.058,.023,tape)
      const a=anchors[side].set(d*.178,.252,.01).applyMatrix4(upper.matrixWorld).applyMatrix4(inverse)
      hand.getWorldPosition(hands[side]).applyMatrix4(inverse)
      node.position.copy(hands[side]);node.position.y+=.047
      node.scale.set(.76,1,.82);node.rotation.set(0,d*.22,d*.23);node.updateMatrix()
      loops.setMatrixAt(side,node.matrix)
      const b=links[side].copy(a)
      b.y+=.66*(1-collapse);b.x+=d*.19;b.z-=.19+collapse*.48
      if(!dive&&t>.19&&collapse<.8){
        span.subVectors(b,a)
        node.position.lerpVectors(a,b,.5);node.scale.set(.048,span.length(),.033)
        node.quaternion.setFromUnitVectors(axis,span.normalize());node.updateMatrix()
        belt.setMatrixAt(count,node.matrix);belt.setColorAt(count++,color.setHex(tape))
      }
    }
    belt.count=count;belt.instanceMatrix.needsUpdate=belt.instanceColor.needsUpdate=loops.instanceMatrix.needsUpdate=true
    pilot.visible=tow.visible=!dive&&t>.035&&t<.59
    if(pilot.visible){
      const lift=smoothstep(t,.035,.31)
      pilot.position.copy(packTop)
      pilot.position.y+=.14+lift*3.31;pilot.position.z-=.19+.67*sin(PI*lift)
      pilot.scale.setScalar((.1+.9*lift)*(1-smoothstep(t,.39,.59)))
      const attr=tow.geometry.attributes.position
      packTop.toArray(attr.array);pilot.position.toArray(attr.array,3);attr.needsUpdate=true
    }
    return !dive
  }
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
    const landed=s.canopy==='step'||s.canopy==='roll'
    const collapse=landed?smoothstep(t,0,.79):0
    if(landed)t+=1
    root.updateWorldMatrix(true,true)
    inverse.copy(root.matrixWorld).invert()
    const active=fittings(t,s.skydive,collapse)
    wing.visible=rig.visible=active&&t>.19&&collapse<1
    loops.visible=brake.visible=active&&t>.46&&collapse<.64
    if(!wing.visible)return
    const open=smoothstep(t,.19,.62),pull=smoothstep(t,.08,.36)
    const clearance=Number.isFinite(s.y)?s.y-supportHeight(s):12
    const flare=s.flare??(1-smoothstep(clearance,.15,3.5))
    const reef=landed?1-collapse*.65:s.canopy?1:smoothstep(clearance,0,1.18)
    const roll=(s.bankInput==null?bank:-.46*s.bankInput)*open+.021*sin(t*1.88)
    const pitch=(s.trimInput==null?trim:.24*s.trimInput)-.23*flare+.19*Math.exp(-4*Math.max(0,t-.3))*sin(Math.max(0,t-.3)*10)
    const center=2.1+pull*.99+open*1.82+.12*sin(t*10)*Math.exp(-t*1.9)
    wing.rotation.set(pitch*(1-collapse),0,roll*(1-collapse))
    wing.position.set(-1.9*roll,center*(1-collapse)+.12*collapse,-.43+open*.41-.56*trim-2.7*collapse)
    for(const obj of [wing,rig,brake]){
      if(obj.material.transparent!==landed){
        obj.material.transparent=landed;obj.material.depthWrite=!landed;obj.material.needsUpdate=true
      }
      obj.material.opacity=1-collapse*collapse
    }
    wing.updateMatrix()
    for(let i=0;i<cols;i++){
      const u=i/(cols-1)*2-1,tip=abs(u),rib=abs(sin(i*PI/steps))
      const fill=smoothstep(t,.2+tip*.19,.43+tip*.22)*reef
      const x=u*(.24+2.91*fill)
      const arch=-u*u*(.22+.95*fill)+.033*sin(4*t+u*3)*tip
      for(let j=0;j<=chord;j++){
        const v=j/chord,z=(v*2-1)*(.26+fill*(.96-.2*u*u))
        const pressure=(.11+.21*sin(v*2.26))*fill
        const brakeInput=clamp(Math.max(flare,-(s.trimInput||0))+(s.bankInput||0)*u,0,1)
        const y=(arch-.19*z*z+.075*sin(PI*v)-brakeInput*.53*(1-v)**3+.032*sin(12*t+u*4+v*2))*(1-collapse)
        skin.setXYZ(index(0,i,j),x,y+.05+pressure*(.44+.56*rib),z)
        skin.setXYZ(index(1,i,j),x,y-pressure*(.34+.18*rib)*(1-collapse),z)
      }
    }
    skin.needsUpdate=true
    wing.geometry.computeVertexNormals()
    let n=0
    const controls=brake.geometry.attributes.position
    for(let side=0;side<2;side++){
      anchors[side].toArray(lines.array,n++*3)
      links[side].toArray(lines.array,n++*3)
      hands[side].toArray(controls.array,side*6)
      point.fromBufferAttribute(skin,index(1,side?cols-3:2,0)).applyMatrix4(wing.matrix)
      point.toArray(controls.array,side*6+3)
    }
    controls.needsUpdate=true
    for(let i=0;i<=cells;i++)for(const j of [1,7]){
      up.fromBufferAttribute(skin,index(1,i*steps,j)).applyMatrix4(wing.matrix)
      up.toArray(lines.array,n++*3)
      links[i<6?0:1].toArray(lines.array,n++*3)
    }
    lines.needsUpdate=true
  }
  return {group,fly,hide(){group.visible=false},dispose(){
    for(const m of group.children){m.geometry.dispose();m.material.dispose();if(m.isInstancedMesh)m.dispose()}
  }}
}
