import * as T from 'three'
import {parts,finish} from './coach.js'
import {wheelHeight,tyreRadius} from './roadside.js'
import {PI,Y,abs,min,max,sin,cos,steps,disc,tube,shockMount,sides,steel,gold,chrome,carbon,dark,rubber} from './utility-kit.js'

const hubPlan={
  semi:[10,.644,.197],bus:[12,.655,.188],firetruck:[10,.605,.215],ambulance:[8,.671,.181],
  falcon:[6,.702,.17],storm:[9,.657,.179],tractor:[8,.599,.226],fang:[7,.657,.172],
  armored:[10,.609,.2],military:[8,.548,.2],salvo:[10,.548,.192],apc:[12,.548,.214],
  buggy:[5,.548,.15],mammoth:[9,.548,.21],amphibian:[7,.548,.197],
  superbike:[5,.737],naked:[7,.704],cruiser:[9,.663],motogp:[6,.711],dirtbike:[28,.763],dragster:[6,.711]
}
const tyres=new Map(),distant=new WeakMap()
function distantWheel(full,cast,rim,edge){
  // Keep tyre radius, width and rim colour at a distance. Omit individual
  // threaded fasteners and tread blocks at sizes smaller than a few pixels.
  const m=parts()
  const lathe=(color,rows)=>m.skin(color,steps(18,t=>rows.map(([x,r])=>[x,r*cos(t*2*PI),r*sin(t*2*PI)])))
  lathe(rubber,[[-.49,rim],[-.48,.855],[-.235,1],[.235,1],[.48,.855],[.49,rim]])
  for(const j of sides){
    lathe(edge,[[.487*j,rim-.048],[.491*j,rim+.01]])
    lathe(cast,[[.46*j,0],[.397*j,rim*.63],[.475*j,rim-.046]])
    for(let i=0;i<6;i++){
      const a=i*PI/3
      const p=(r,t)=>[j*.49,r*rim*cos(a+t),r*rim*sin(a+t)]
      m.face(dark,[p(.324,-.09),p(.786,-.17),p(.78,.19),p(.357,.128)])
    }
  }
  distant.set(full,m.finishMesh())
}
// One unit-radius, unit-width wheel per rim family. The tire may stretch
// axially without increasing its contact radius. Discs stay inside the rim.
export function runningGeometry(kind,s){
  const rough=['mammoth','salvo','buggy','apc','military','amphibian','dirtbike'].includes(kind)
  const offroad=kind==='mammoth'||kind==='amphibian'||kind==='buggy'
  const key=kind,fleet=!s.bike&&!rough&&kind!=='dragster'&&kind!=='armored'
  // Bead, ventilation, lug pitch and cast hub are specified per axle family.
  const [holes,bead,boss]=hubPlan[kind]??[8,.632,.184]
  if(tyres.has(key))return tyres.get(key)
  const m=parts(),wire=kind==='dirtbike',slick=kind==='dragster'||kind==='motogp'
  const rim=slick?.711:wire?.763:rough?.548:bead
  const edge=kind==='naked'?0x83de2b:kind==='superbike'?0x962835:kind==='motogp'?0x42558a:steel
  const cast=kind==='apc'?0x464732:kind==='military'?0x353731:
    fleet?0x657184:kind==='cruiser'?chrome:offroad?0x24242b:0x363849
  const revolve=(c,profile,n=32)=>m.skin(c,steps(n,t=>profile.map(([x,r])=>[x,r*cos(2*PI*t),r*sin(2*PI*t)])))
  const crown=rough?.956:1
  revolve(rubber,[[-.486,rim],[-.493,rough?.887:.851],[-.373,crown-.041],[-.231,crown-.006],[0,crown],
    [.231,crown-.006],[.373,crown-.041],[.493,rough?.887:.851],[.486,rim]])
  if(rough){
    // Three staggered rows wrap around the shoulder. The outer tread angles
    // in opposite directions so the chevrons meet at the centre.
    const count=offroad?19:wire?26:23
    for(let i=0;i<count;i++)for(const lane of [-1,0,1]){
      const a=2*PI*(i+(lane===0?.51:0))/count
      const lug=(x,t,r)=>[x,cos(a+t)*r,sin(a+t)*r]
      const rows=[-.14,0,.14].map(dx=>{
        const x=lane*.321+dx,r=1-.096*(x/.472)**4
        const t=lane*dx*.41+(lane===0?.029*Math.abs(dx)*7:0),w=(wire?1.79:2.24)/count
        return [lug(x,t-w-.015,r-.085),lug(x,t-w,r-.014),lug(x,t-w+.026,r),
          lug(x,t+w-.026,r),lug(x,t+w,r-.014),lug(x,t+w+.015,r-.085)]
      })
      const c=offroad?0x2c292b:0x22232a
      m.skin(c,rows)
      for(const row of [rows[0],rows[2]])m.face(c,row)
    }
  }else if(!slick&&!s.bike)for(let i=0;i<24;i++)for(const side of sides){
    const a=2*PI*(i+(side<0?.375:0))/24
    // A yawed box tips its outer corners outside the contact circle.
    // Sweep each block around the axle instead, keeping both shoulders.
    const patch=(r,offset)=>[-1,1].map(sign=>{
      const angle=a+offset+sign*side*.042
      return [side*(.242+.2315*sign),cos(angle)*r,sin(angle)*r]
    })
    const rows=[patch(.956,-.026),patch(1,-.026),patch(1,.026),patch(.956,.026)]
    if(side<0)for(const row of rows)row.reverse()
    m.skin(0x17181c,rows)
    for(let q=0;q<2;q++)m.face(0x17181c,(q?rows:rows.slice().reverse()).map(row=>row[q]))
  }
  revolve(dark,[[-.485,rim],[.485,rim]])
  for(const side of sides){
    const skin=(c,p,n)=>revolve(c,p.map(([x,r])=>[x*side,r]),n)
    skin(rough&&!wire?0x64574b:edge,[[.465,rim-.04],[.512,rim-.024],[.486,rim+.009]])
    if(fleet||kind==='armored'){
      skin(0x171921,[[.39,.125],[.461,.19],[.466,.257],[.381,.301]])
      skin(steel,[[.482,.164],[.521,.166],[.533,.129],[.534,.017]])
      skin(kind==='mammoth'?0xffb314:chrome,[[.466,rim-.055],[.52,rim-.051],[.51,rim-.023]])
    }
    if(rough&&!wire){
      skin(0x191b21,[[.512,rim+.009],[.515,.659],[.502,.753],[.484,.847]])
      skin(kind==='mammoth'?0xffb314:steel,[[.507,rim-.063],[.519,rim-.058],[.507,rim-.046]])
    }
    const rotor=wire?.338:kind==='dragster'?.278:rim*.729
    if(s.bike){
      skin(0x5b5856,[[.299,rotor*.65],[.341,rotor*.79],[.362,rotor],[.309,rotor+.01],[.257,rotor*.773]],32)
      skin(0x272933,[[.309,.137],[.287,rotor*.691],[.266,rotor*.691],[.251,.137]],20)
      for(let i=0;i<24;i++){
        const a=i*PI/12,point=(r,t)=>[.367*side,r*rotor*cos(a+t),r*rotor*sin(a+t)]
        m.face(dark,[point(.813,0),point(.877,.016),point(.937,.082),point(.845,.085)])
      }
    }else skin(rough?0x353331:steel,[[.291,.138],[.286,rotor],[.238,rotor+.01],[.232,.138]],24)
    skin(cast,[[.266,.138],[.465,.163],[.531,.115],[.531,0]],18)
    if(rough&&!wire&&!offroad||fleet||kind==='armored')skin(cast,[[.356,.102],[.322,rim-.093],[.466,rim-.039]],20)
    const n=holes
    for(let j=0;j<n;j++){
      const a=2*PI*j/n,b=a+(wire?(j%2?.379:-.379):.167)
      const p=(x,r,t)=>[x*side,r*cos(t),r*sin(t)]
      if(offroad){
        const spoke=(x,t)=>[p(x,.118,t-.162),p(x,rim-.039,t-.022),p(x,rim-.033,t+.215),p(x,.128,t+.245)]
        const face=spoke(.485,a)
        m.face(cast,face)
        m.skin(0x0c1015,[face,spoke(.348,a)])
        m.rail(0x635957,face[0],face[1],.014)
        disc(m,gold,...p(.506,boss,a),.035,.031,.035,0,0,Y)
      }else if(rough&&!wire||fleet||kind==='armored'){
        disc(m,dark,...p(.404,rim*.598,a),.12,.021,1.04/n,0,0,Y)
        disc(m,chrome,...p(.485,boss,a),.043,.037,.043,0,0,Y)
      }else m.rail(wire?chrome:cast,p(wire&&j%2?.214:.464,.13,a),p(.444,rim-.021,b),wire?.015:.098,wire?.014:.069)
      if(!wire&&s.bike){
        disc(m,0xa18450,...p(.379,.352,a),.047,.026,.047,0,0,Y)
        m.rail(cast,p(.443,.343,a+.064),p(.438,rim-.031,a-.069),.045,.044)
      }
    }
  }
  const geo=m.finishMesh()
  // Rubber shoulders and tread use the low-gloss slot, including the
  // individually coloured lugs. Preserve the metallic bead and spokes.
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    const radius=Math.hypot(position.getY(i),position.getZ(i))
    if(radius>rim+.026){
      uv.setXY(i,.35,.1)
    }
  }
  distantWheel(geo,cast,rim,edge)
  tyres.set(key,geo)
  return geo
}
export function roadWheels(group,geometry,axles,bike=false){
  const wheels=new T.InstancedMesh(geometry,finish(0xffffff),axles.length)
  wheels.name='wheels'
  group.add(wheels)
  const pose=new T.Object3D(),grade=new T.Quaternion(),inverse=new T.Quaternion(),orientation=new T.Euler(0,0,0,'YXZ')
  const spin=new Float64Array(axles.length)
  let lastAngle,lastPitch,lastLean,lastHeight,lastPressure,lastX,lastY,lastZ,lastYaw,lastPunctures
  const far=distant.get(geometry)
  function update(v,dt,angle,pitch,lean,slopePitch=0,slopeLean=0,distance=0){
    if(far&&distance>31)wheels.geometry=far
    else if(distance<26)wheels.geometry=geometry
    const speed=v.speed||0,heading=v.yaw||0,height=v.spring||0
    const pressure=v.punctures?v.pressure?.reduce((a,b)=>a+b,0):0
    if(!speed&&!v.spin&&lastAngle===angle&&lastPitch===pitch&&lastLean===lean&&lastHeight===height&&
       lastPressure===pressure&&lastPunctures===v.punctures&&lastYaw===heading&&lastX===v.x&&lastY===v.y&&lastZ===v.z)return
    lastAngle=angle;lastPitch=pitch;lastLean=lean;lastHeight=height
    lastPressure=pressure;lastPunctures=v.punctures;lastYaw=heading;lastX=v.x;lastY=v.y;lastZ=v.z
    inverse.setFromEuler(orientation.set(pitch,0,lean)).invert()
    grade.setFromEuler(orientation.set(slopePitch+(v.flightPitch||0),0,bike?lean:slopeLean))
    inverse.multiply(grade)
    const c=cos(heading),sn=sin(heading)
    for(let i=0;i<axles.length;i++){
      const [x,r,z,w]=axles[i],radius=tyreRadius(v,i,r)
      const lift=!v.roll&&v.x!=null&&v.z!=null?wheelHeight(v.x+c*x+sn*z,v.z-sn*x+c*z,v.y):0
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

let coil
// All four exposed springs use one draw. Each matrix spans the current wheel
// centre and its fixed upper wishbone, also when one tyre has lost pressure.
export function buggyShocks(group,wheels,axles){
  if(!coil){
    const spring=parts()
    disc(spring,chrome,0,0,.5,.08,1,.08,Y)
    for(const z of [.057,.952])disc(spring,steel,0,0,z,.204,.104,.204,Y)
    tube(spring,0x155ff4,steps(88,t=>[.095*cos(22*PI*t),.095*sin(22*PI*t),.061+.883*t]),.019,5)
    coil=spring.finishMesh()
  }
  const rig=new T.InstancedMesh(coil,finish(0xffffff),axles.length)
  rig.name='shockSprings'
  group.add(rig)
  const pose=new T.Object3D(),wheel=new T.Matrix4(),axis=new T.Vector3(0,0,1)
  const mounts=axles.map(([x,,z])=>new T.Vector3(...shockMount(x,z)))
  const delta=new T.Vector3()
  let version=-1
  return ()=>{
    if(version===wheels.instanceMatrix.version)return
    version=wheels.instanceMatrix.version
    for(let i=0;i<axles.length;i++){
      wheels.getMatrixAt(i,wheel)
      pose.position.setFromMatrixPosition(wheel)
      delta.subVectors(mounts[i],pose.position)
      pose.scale.z=delta.length()
      pose.quaternion.setFromUnitVectors(axis,delta.normalize())
      pose.updateMatrix()
      rig.setMatrixAt(i,pose.matrix)
    }
    rig.instanceMatrix.needsUpdate=true
  }
}

// One pair of final drives on the tank. The sprocket is a continuous
// toothed ring rather than one draw call per tooth. Its forward face has
// alternating bolt heads so its direction is visible at low speed.
function finalDrive(){
  const m=parts(),teeth=13
  for(const j of sides){
    m.skin(0x807663,steps(teeth*4,t=>{
      const a=2*PI*t,r=Math.round(t*teeth*4)%4<2?.901:.806
      return [[.442,.508],[.442,r],[.498,r],[.498,.508],[.442,.508]].map(([x,u])=>[j*x,u*cos(a),u*sin(a)])
    }))
    for(let i=0;i<teeth;i++){
      const a=2*PI*i/teeth
      m.add(i%3?carbon:gold,j*.505,.678*cos(a),.678*sin(a),.019,.102,.107,a)
    }
  }
  return m.finishMesh()
}

export function trackGeometry(s,armored=false){
  const roller=parts(),link=parts(),x=s.axles[1][0],r=s.axles[0][1],w=s.axles[0][3]
  const run=s.d-.96-2*r,span=2*run+2*PI*r,count=Math.ceil(span/.213),n=Math.ceil(run/(2*r)),pitch=span/count
  disc(roller,rubber,0,0,0,1.85,.654,1.85,0,0,Y)
  for(const side of sides){
    disc(roller,0x5b5b42,.343*side,0,0,1.58,.157,1.58,0,0,Y)
    disc(roller,0x3c4134,.427*side,0,0,.657,.095,.657,0,0,Y)
    disc(roller,0x727259,.478*side,0,0,.366,.061,.366,0,0,Y)
    const lip=steps(23,t=>[.614,.687,.763].map((u,i)=>[side*(i===1?.434:.391),u*cos(t*2*PI),u*sin(t*2*PI)]))
    roller.skin(0x8b856f,lip)
    for(let i=0;i<7;i++)disc(roller,dark,.427*side,.58*cos(2*PI*i/7),.58*sin(2*PI*i/7),.136,.052,.136,0,0,Y)
  }
  link.add(carbon,0,0,0,w,.067,pitch*.959)
  link.add(0x736b60,0,-.038,0,w*.957,.021,pitch*.258)
  for(const j of sides){
    link.add(0x514d43,w*.457*j,.002,0,w*.087,.088,pitch*.902)
    link.add(0x3b362e,w*.471*j,.06,.019,w*.041,.071,pitch*.54)
  }
  link.add(dark,0,-.038,0,w*.606,.012,pitch*.772)
  const compact=parts(),simple=parts()
  compact.add(carbon,0,0,0,w,.084,pitch*.966)
  disc(simple,0x4d5041,0,0,0,1.82,.811,1.82,0,0,Y)
  return {roller:roller.finishMesh(),link:link.finishMesh(),simple:simple.finishMesh(),compact:compact.finishMesh(),
    x:abs(x),r,w,run,span,count,n,pitch,sprocket:armored?finalDrive():null}
}
export function tracked(group,{roller,link,simple,compact,x,r,w,run,span,count,n,pitch,sprocket}){
  const pose=new T.Object3D(),rollers=new T.InstancedMesh(roller,finish(0xffffff),2*(n+1))
  const links=new T.InstancedMesh(link,finish(0xffffff),2*count)
  rollers.name='bogies';links.name='tracks'
  group.add(rollers,links)
  const gears=sprocket&&new T.InstancedMesh(sprocket,rollers.material,2)
  if(gears){gears.name='sprockets';group.add(gears)}
  let left=0,right=0,leftAngle=0,rightAngle=0,lastX,lastZ,lastYaw,lastDive,lastRoll,lastSpring
  const lift=new Float32Array(n+1)
  return (v,dt,distance=0,dive=0,roll=0)=>{
    if(distance>34){rollers.geometry=simple;links.geometry=compact}
    else if(distance<29){rollers.geometry=roller;links.geometry=link}
    const speed=v.speed||0,spin=v.spin||0,heading=v.yaw||0,spring=v.spring||0
    if(!speed&&!spin&&links.instanceMatrix.version&&v.x===lastX&&v.z===lastZ&&heading===lastYaw&&
       dive===lastDive&&roll===lastRoll&&spring===lastSpring)return
    lastX=v.x;lastZ=v.z;lastYaw=heading;lastDive=dive;lastRoll=roll;lastSpring=spring
    const c=cos(heading),sn=sin(heading),grounded=!v.roll&&!v.sinking&&v.x!=null&&v.z!=null
    // A belt loop is not a whole number of wheel revolutions. Wrapping
    // bogie rotation at the belt seam otherwise produces a visible jerk.
    const dl=(speed-spin*x)*dt,dr=(speed+spin*x)*dt
    left=(left+dl)%span
    right=(right+dr)%span
    leftAngle=(leftAngle+dl/r)%(2*PI)
    rightAngle=(rightAngle+dr/r)%(2*PI)
    for(const j of sides){
      const dist=j<0?right:left
      pose.scale.set(w,r,r)
      for(let i=0;i<=n;i++){
        const z=run*(i/n-.5)
        const curb=grounded?wheelHeight(v.x+c*j*x+sn*z,v.z-sn*j*x+c*z,v.y):0
        lift[i]=v.roll?0:max(-.164,min(.164,curb+z*dive-j*x*roll-spring))
        pose.position.set(j*x,r+.048+lift[i],z)
        pose.rotation.x=j<0?rightAngle:leftAngle
        pose.updateMatrix()
        rollers.setMatrixAt(i+(j>0?n+1:0),pose.matrix)
        if(gears&&i===0)gears.setMatrixAt(j>0?1:0,pose.matrix)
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
        // Interpolate between the same bogies on the bottom and return
        // runs. Both arcs follow the end rollers, including in reverse.
        const station=max(0,min(n,n*(far*z/run+.5))),k=min(n-1,Math.floor(station))
        const dy=lift[k]+(lift[k+1]-lift[k])*(station-k)
        pose.position.set(j*x,r+.048-far*r*cos(a)+dy,far*z)
        pose.rotation.x=a+(far===1?0:PI)
        pose.updateMatrix()
        links.setMatrixAt(i+(j>0?count:0),pose.matrix)
      }
    }
    if(gears)gears.instanceMatrix.needsUpdate=true
    links.instanceMatrix.needsUpdate=rollers.instanceMatrix.needsUpdate=true
  }
}
