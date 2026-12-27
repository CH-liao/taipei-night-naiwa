import * as T from 'three'
import {parts,finish} from './coach.js'
import {curbHeight,tyreRadius} from './roadside.js'
import {PI,Y,abs,min,max,sin,cos,steps,disc,sides,steel,gold,chrome,carbon,dark,rubber} from './utility-kit.js'

const tyres=new Map()
// One unit-radius, unit-width wheel per rim family. The tire may stretch
// axially without increasing its contact radius. Discs stay inside the rim.
export function runningGeometry(kind,s){
  const rough=['buggy','apc','military','amphibian','dirtbike'].includes(kind)
  const key=s.bike||rough||kind==='dragster'?kind:'fleet'
  if(tyres.has(key))return tyres.get(key)
  const m=parts(),wire=kind==='dirtbike',slick=kind==='dragster'||kind==='motogp'
  const rim=slick?.711:wire?.763:rough?.548:s.bike?.736:.632
  const edge=kind==='naked'?0x83de2b:kind==='superbike'?0x962835:kind==='motogp'?0x42558a:steel
  const cast=kind==='military'||kind==='apc'?0x535837:key==='fleet'||kind==='cruiser'?chrome:0x363849
  const revolve=(c,profile,n=32)=>m.skin(c,steps(n,t=>profile.map(([x,r])=>[x,r*cos(2*PI*t),r*sin(2*PI*t)])))
  const crown=rough?.956:1
  revolve(rubber,[[-.486,rim],[-.493,rough?.887:.851],[-.373,crown-.041],[-.231,crown-.006],[0,crown],
    [.231,crown-.006],[.373,crown-.041],[.493,rough?.887:.851],[.486,rim]])
  if(rough||!slick&&!s.bike)for(let i=0;i<24;i++)for(const side of sides){
    const a=2*PI*(i+(side<0?.375:0))/24
    m.add(rough?0x202027:0x17181c,side*.242,cos(a)*(rough?.946:.979),sin(a)*(rough?.946:.979),
      .463,rough?.098:.046,rough?.184:.052,a,.184*side)
  }
  revolve(dark,[[-.485,rim],[.485,rim]])
  for(const side of sides){
    const skin=(c,p,n)=>revolve(c,p.map(([x,r])=>[x*side,r]),n)
    skin(edge,[[.465,rim-.04],[.512,rim-.024],[.486,rim+.009]])
    const rotor=wire?.338:kind==='dragster'?.278:rim*.729
    skin(steel,[[.291,.138],[.286,rotor],[.238,rotor+.01],[.232,.138]],24)
    skin(cast,[[.266,.138],[.465,.163],[.531,.115],[.531,0]],18)
    if(rough&&!wire||key==='fleet')skin(cast,[[.356,.102],[.322,rim-.093],[.466,rim-.039]],20)
    const n=wire?28:slick?6:kind==='cruiser'?9:rough?7:8
    for(let j=0;j<n;j++){
      const a=2*PI*j/n,b=a+(wire?(j%2?.379:-.379):.167)
      const p=(x,r,t)=>[x*side,r*cos(t),r*sin(t)]
      if(rough&&!wire||key==='fleet'){
        disc(m,dark,...p(.404,.375,a),.127,.021,.127,0,0,Y)
        disc(m,chrome,...p(.485,.184,a),.043,.037,.043,0,0,Y)
      }else m.rail(wire?chrome:cast,p(wire&&j%2?.214:.464,.13,a),p(.444,rim-.021,b),wire?.015:.098,wire?.014:.069)
      if(!rough&&s.bike)for(let k=0;k<3;k++){
        const theta=a+k*2*PI/(3*n)
        m.face(dark,[p(.298,.425,theta),p(.298,.498,theta+.027),p(.298,.495,theta+.098),p(.298,.422,theta+.07)])
      }
    }
  }
  const geo=m.finishMesh()
  tyres.set(key,geo)
  return geo
}
export function roadWheels(group,geometry,axles,bike=false){
  const wheels=new T.InstancedMesh(geometry,finish(0xffffff),axles.length)
  wheels.name='wheels'
  group.add(wheels)
  const pose=new T.Object3D(),grade=new T.Quaternion(),inverse=new T.Quaternion(),orientation=new T.Euler(0,0,0,'YXZ')
  const spin=new Float64Array(axles.length)
  let lastAngle,lastPitch,lastLean,lastHeight,lastPressure,lastX,lastZ
  function update(v,dt,angle,pitch,lean,slopePitch=0,slopeLean=0){
    const speed=v.speed||0,heading=v.yaw||0,height=v.spring||0
    const pressure=v.punctures?v.pressure?.reduce((a,b)=>a+b,0):0
    if(!speed&&lastAngle===angle&&lastPitch===pitch&&lastLean===lean&&lastHeight===height&&lastPressure===pressure&&lastX===v.x&&lastZ===v.z)return
    lastAngle=angle;lastPitch=pitch;lastLean=lean;lastHeight=height;lastPressure=pressure;lastX=v.x;lastZ=v.z
    inverse.setFromEuler(orientation.set(pitch,0,lean)).invert()
    grade.setFromEuler(orientation.set(slopePitch+(v.flightPitch||0),0,bike?lean:slopeLean))
    inverse.multiply(grade)
    const c=cos(heading),sn=sin(heading)
    for(let i=0;i<axles.length;i++){
      const [x,r,z,w]=axles[i],radius=tyreRadius(v,i,r)
      const lift=!v.roll&&v.y<=.3&&v.x!=null&&v.z!=null?curbHeight(v.x+c*x+sn*z,v.z-sn*x+c*z):0
      const steer=z>0?angle*(axles.length===8&&z<1?.61:1):0
      const ds=speed-(v.spin||0)*x
      spin[i]=(spin[i]+ds*dt/radius*(z>0?1:1-(v.slip||0)*(v.braking||0)))%(2*PI)
      pose.position.set(x,radius+lift-height,z)
      pose.rotation.set(spin[i],steer,0,'YXZ')
      if(!v.roll&&!v.sinking){
        pose.position.applyQuaternion(inverse)
        pose.quaternion.premultiply(inverse)
      }
      pose.scale.set(w*(1+.52*(1-radius/r)),radius,radius)
      pose.updateMatrix()
      wheels.setMatrixAt(i,pose.matrix)
    }
    wheels.instanceMatrix.needsUpdate=true
  }
  return {wheels,update}
}

export function trackGeometry(s){
  const roller=parts(),link=parts(),x=s.axles[1][0],r=s.axles[0][1],w=s.axles[0][3]
  const run=s.d-.96-2*r,span=2*run+2*PI*r,count=Math.ceil(span/.213),n=Math.ceil(run/(2*r)),pitch=span/count
  disc(roller,rubber,0,0,0,1.85,.654,1.85,0,0,Y)
  for(const side of sides){
    disc(roller,0x5b5b42,.343*side,0,0,1.58,.157,1.58,0,0,Y)
    disc(roller,steel,.427*side,0,0,.631,.095,.631,0,0,Y)
    for(let i=0;i<7;i++)disc(roller,dark,.427*side,.58*cos(2*PI*i/7),.58*sin(2*PI*i/7),.136,.052,.136,0,0,Y)
  }
  link.add(carbon,0,0,0,w,.067,pitch*.959)
  link.add(steel,0,-.038,0,w*.805,.021,pitch*.258)
  link.add(dark,0,-.038,0,w*.606,.012,pitch*.772)
  return {roller:roller.finishMesh(),link:link.finishMesh(),x:abs(x),r,w,run,span,count,n,pitch}
}
export function tracked(group,{roller,link,x,r,w,run,span,count,n,pitch}){
  const pose=new T.Object3D(),rollers=new T.InstancedMesh(roller,finish(0xffffff),2*(n+1))
  const links=new T.InstancedMesh(link,finish(0xffffff),2*count)
  rollers.name='bogies';links.name='tracks'
  group.add(rollers,links)
  let left=0,right=0
  return (v,dt)=>{
    const speed=v.speed||0,spin=v.spin||0
    if(!speed&&!spin&&links.instanceMatrix.version)return
    left=(left+(speed-spin*x)*dt)%span
    right=(right+(speed+spin*x)*dt)%span
    for(const j of sides){
      const dist=j<0?right:left
      pose.scale.set(w,r,r)
      for(let i=0;i<=n;i++){
        pose.position.set(j*x,r+.048,run*(i/n-.5))
        pose.rotation.x=dist/r
        pose.updateMatrix()
        rollers.setMatrixAt(i+(j>0?n+1:0),pose.matrix)
      }
      pose.scale.set(1,1,1)
      for(let i=0;i<count;i++){
        // Bottom run moves aft, the return run moves forward. Each end
        // wraps half a circle and the two sides travel independently.
        const t=(span+i*pitch+dist)%span
        const u=t<run+PI*r?t:t-run-PI*r
        const far=t<run+PI*r?1:-1
        const a=min(PI,max(0,(u-run)/r))
        const z=u<run?run/2-u:-run/2-r*sin(a)
        pose.position.set(j*x,r+.048-far*r*cos(a),far*z)
        pose.rotation.x=a+(far===1?0:PI)
        pose.updateMatrix()
        links.setMatrixAt(i+(j>0?count:0),pose.matrix)
      }
    }
    links.instanceMatrix.needsUpdate=rollers.instanceMatrix.needsUpdate=true
  }
}
