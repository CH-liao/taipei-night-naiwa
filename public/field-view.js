import {exhibits} from './east-post.js'
import {drainDepth} from './lab-passages.js'
import {starPath,wingPose,wingCrosswind} from './trail-stops.js'
import {terrain} from './world-regions.js'
import {abyssEffects} from './kraken-effects.js'
import {sump} from './exploration.js'
import {craneBaseX,launchDuration,tunnelExit} from './eclipse.js'
import {wakeProjection} from './abyss-exhibits.js'
import {waveHeight} from './splash-park.js'
import {trialTarget,beacon,echoPath,floodLevel,bayX,dryCabin,lockGate,hatchTravel,hatchLine,transferHatches} from './abyss.js'
import {fieldRadius,fieldSpeed,fieldHeight} from './inversion.js'
import * as T from 'three'

// These three batches are only visible through the north port. A low relief
// backdrop beyond the navigable foreground replaces a flat blue horizon.
function silhouette(points){
  const shape=new T.Shape()
  points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y))
  shape.closePath()
  return new T.ShapeGeometry(shape)
}
function deepRelief(){
  const vertices=[],indices=[]
  for(let j=0;j<145;j++){
    const x=j*2.9-208,h=7*Math.cos(x*.088)+6*Math.sin(x*.032)+1.65*Math.sin(j*56)
    const i=j*2
    vertices.push(x,-55,0,x,h,0)
    if(j)indices.push(i-2,i,i+1,i-2,i+1,i-1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  return geometry
}
function surveyBeam(){
  // Unit emitter at the origin, wide transparent end on negative Z.
  const cone=new T.CylinderGeometry(.028,1,1,14,1,true)
  const a=cone.attributes.position,rgba=[]
  for(let i=0;i<a.count;i++)rgba.push(1,1,1,a.getY(i)+.5)
  cone.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  return cone.translate(0,-.5,0).rotateX(Math.PI/2-.16)
}
// Fish and inspection lamps share the existing field batches. Keep them in
// the water between the windows and the echo track, outside the wet shaft.
function portWatch({rims,walls,shoal,beams,relief},eye,t,echo){
  const tier=Math.max(0,Math.min(2,Math.round((-eye.y-16)/12)))
  const height=-15-tier*12
  relief.add(-1540,-18,-63,1,1.04,1,0,0x195477)
  relief.add(-1578,-25,-32,.91,.93,1,0,0x0e354d)
  relief.add(-1560,-32-tier*4,5,1.15,1.14,1,0,0x0c2232)
  const progress=echo>t?1-(echo-t)/9:-1
  const escape=progress<0?0:Math.min(1,progress*6,(1-progress)*6)
  // Keep schools fixed to their own ports, blending the neighbouring bay
  // in at the partition. Only the sonar bay has three schools and five lamps.
  for(let bay=0;bay<5;bay++){
    const centre=bayX(bay),distance=Math.abs(eye.x-centre)
    if(distance>=34)continue
    const fade=Math.min(1,(34-distance)/10)
    surveyPort(centre,bay,fade,height,t,progress,escape,rims,walls,shoal,beams)
  }
}
function surveyPort(centre,bay,fade,height,t,progress,escape,rims,walls,shoal,beams){
  const count=bay?8:24
  for(let i=0;i<count;i++){
    const group=Math.floor(i/8),n=i%8
    const v=54+group*3+Math.sin(i*11+t),a=.23*t+group*2.1+bay*1.9
    const u=centre+12*Math.sin(a)+n*1.78-6+escape*(i%2?13:-13)
    const h=height+Math.cos(t*1.57+i)*.38+Math.sin(i*7.8)*1.44*(1+escape)
    const size=(.39+.18*(i%4))*fade,yaw=Math.cos(a)>0?0:Math.PI
    shoal.add(u,h,v,size*1.51,size*1.21,size,yaw+.23*Math.sin(9*t+i),i%6?0x194960:0xca944d)
    rims.add(u+.38*size*Math.cos(yaw),h+.05,v+.1,.054*fade,.053*fade,.05*fade,0,0x9bd7dc)
  }
  for(let j=0;j<(bay?2:5);j++){
    const x=centre+(bay?j*17-8.5:-17+j*8+(j===2?-3:0)),q=(t*.14+j*.28+bay*.13)%1
    const powered=progress<0||progress<j*.051||progress>.79+j*.045
    walls.add(x,height-2,63.7,.26,6,.28,0,0x183641)
    walls.add(x,height-1,63.7,1.37,.68,1.35,0,0xaa6239)
    rims.add(x,height-1,64.48,.77,.22,.17,0,powered?0x7edfeb:0x431f19)
    if(powered)beams.add(x,height-1,63,2.53*fade,2.53*fade,13,.47*Math.sin(t*.66+j+bay),0x79dcff)
    for(let i=0;i<3;i++)rims.add(x+.23*Math.sin(q*11+i),height-3+6*q+i*.49,63.64,.055,.084,.07,0,0x7491b4)
  }
}
// Only the local gallery is animated. The cabinets and floor guides live in
// the static sector batch. Moving parts reuse the existing instance pools.
export function galleryDisplay(v,t,eye,{crates,rims}){
  if(eye.y>0||eye.z> -704||eye.z< -773||eye.x<1566||eye.x>1774)return
  const s=exhibits[Math.floor((eye.x-1570)/50)]
  if(!s)return
  const {i,x}=s,y=-3.76,z=-767.16,on=v?.rig===i
  const age=on?Math.max(0,t-v.activated):0,k=Math.min(1,age/3)
  const flip=on&&v.alternate?-1:1
  const c=on?(flip>0?0x63f7ff:0xffad40):0x33536a
  for(let j=0;j<4;j++)rims.add(x+(j-1.5)*.38,-5.18,z+.68,.25,.085,.04,0,v?.bunker&(1<<j)?0x8dfba8:0x324355)
  if(i===0){
    const shift=on?Math.min(1,age*1.6):0
    for(const side of [-1,1]){
      const u=x+side*(2.86-1.58*shift)
      if(flip>0){
        for(let j=0;j<3;j++)crates.add(u,y+.61-j*.61,z,1.08,.52,.37,0,j===1?0xce7639:0x8999a8,side*.14)
      }else{
        crates.add(u,y,z,.34,1.8,.26,0,0x8999a8)
        rims.add(u,y+.86,z+.16,.62,.32,.1,0,c)
      }
      rims.add(x+side*.41,y+.36,z,.64,.16,.1,0,c)
    }
  }else if(i===1&&on){
    const h=y-1.05+2.12*(1-Math.abs(2*k-1))
    if(k<1)rims.add(x,h,z,3.54,.07,.86,0,c)
    for(let j=0;j<Math.floor(16*k);j++){
      const a=j*.44
      rims.add(x+flip*.78*Math.cos(a),-4.82+j*.13,-767.7+flip*.67*Math.sin(a),.25,.14,.22,0,c)
    }
  }else if(i===2&&on){
    for(let j=0;j<19;j++){
      const u=j/18
      if(u>k)break
      rims.add(x+flip*(u-.5)*5.6,y+.49*Math.sin(u*6.28),z-.5,.19,.15,.12,0,c)
    }
    for(let j=0;j<3;j++){
      const u=x+flip*(-2.25+4.5*k-j*.47)
      crates.add(u,-4.88,z,.42,.24,.4,0,0xc99252)
      rims.add(u,-4.69,z,.24,.12,.18,0,c)
    }
  }else if(i===3){
    const a=flip*(age<3?age*age:6*age-9)
    for(let j=0;j<12;j++){
      const b=a+j*Math.PI/6
      crates.add(x+.67*Math.cos(b),y+.67*Math.sin(b),z,.75,.16,.21,0,0x8999a8,b+.28)
    }
    rims.add(x,y,z,.47,.47,.29,0,c)
    for(const side of [-1,1])for(let j=0;j<Math.floor(6*k);j++)
      rims.add(x+side*(1.8+.27*j),y,z,.13,1.28,.13,0,c)
  }
}
export function fieldView(scene,camera){
  const pose=new T.Object3D(),color=new T.Color()
  const fieldFrustum=new T.Frustum(),clip=new T.Matrix4(),volume=new T.Box3()
  const stream=Array.from({length:18},(_,j)=>{
    const r=fieldRadius*(.67+.25*Math.sin(j*17)),a=j*2.4
    return {x:Math.sin(a)*r,z:Math.cos(a)*r,a}
  })
  function pool(geometry,count,opacity,blend=T.NormalBlending){
    const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity,blending:blend,side:T.DoubleSide})
    mat.vertexColors=geometry.hasAttribute("color")
    mat.forceSinglePass=true
    const mesh=new T.InstancedMesh(geometry,mat,count)
    mesh.frustumCulled=false
    mesh.count=0
    scene.add(mesh)
    return {mesh,add(x,y,z,w,h,d,angle,tint,tilt=0){
      if(mesh.count>=count)return
      pose.position.set(x,y,z)
      pose.rotation.set(0,angle,tilt);pose.scale.set(w,h,d);pose.updateMatrix()
      mesh.setMatrixAt(mesh.count,pose.matrix)
      mesh.setColorAt(mesh.count++,color.setHex(tint))
    }}
  }
  const walls=pool(new T.BoxGeometry(),512,.35)
  const rims=pool(new T.BoxGeometry(),1024,.87,T.AdditiveBlending)
  const halos=pool(new T.RingGeometry(.94,1,60).rotateX(-Math.PI/2),112,.77,T.AdditiveBlending)
  // Reserve the 48 rounded arm joints without evicting bubbles and field effects.
  const mist=pool(new T.IcosahedronGeometry(1,1),160,.19)
  const floats=pool(new T.TorusGeometry(.79,.184,8,48).rotateX(-Math.PI/2),8,1)
  floats.mesh.material.transparent=false
  floats.mesh.material.depthWrite=true
  const crates=pool(new T.BoxGeometry(),96,1)
  crates.mesh.material.transparent=false
  crates.mesh.material.depthWrite=true
  const black=pool(new T.SphereGeometry(1,40,24),4,1)
  const smoke=pool(new T.SphereGeometry(1,16,10),52,.28)
  Object.assign(black.mesh.material,{transparent:false,depthWrite:true,fog:false})
  Object.assign(smoke.mesh.material,{fog:false,side:T.FrontSide})
  const veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    uniforms:{alpha:{value:0}},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform float alpha;void main(){gl_FragColor=vec4(0.,0.,0.,alpha);}'
  }))
  veil.frustumCulled=false
  veil.visible=false
  veil.renderOrder=10000
  scene.add(veil)
  const shoal=pool(silhouette([[.58,0],[.42,.124],[.16,.17],[0,.32],[-.13,.16],[-.4,.046],[-.64,.19],[-.59,0],[-.64,-.19],[-.39,-.053],[-.11,-.15],[.2,-.18],[.46,-.094]]),32,.95)
  const beams=pool(surveyBeam(),8,.23,T.AdditiveBlending)
  const relief=pool(deepRelief(),3,1)
  relief.mesh.material.transparent=false
  relief.mesh.material.depthWrite=true
  const projection={walls,rims,halos,mist,shoal,beams,relief,black,smoke,veil}
  const list=[walls,rims,halos,mist,shoal,beams,relief,crates,floats,black,smoke]
  return (state,t,preview,players,selfId,selfPos)=>{
    for(const {mesh}of list)mesh.count=0
    projection.selfId=selfId
    projection.self=selfPos??state.players?.get?.(selfId)
    veil.material.opacity=0
    let frustumReady=false
    const eye=camera.position
    if(eye.y<0)galleryDisplay(state?.players?.get(selfId)?.visit,t,eye,{crates,rims})
    if(Math.abs(eye.x-1628)<800&&Math.abs(eye.z+1444)<800){
      const ship=state?.craft?.get?.('cclassified')
      const open=ship?.startEnd&&Math.abs(ship.x-1628)<15&&Math.abs(ship.z+1444)<15?
        Math.max(0,Math.min(1,t+1-ship.startEnd,(ship.y+45)/19,(22-ship.y)/14)):0
      for(const s of [-1,1]){
        const x=1628+s*(6+open*12.2)
        crates.add(x,-.265,-1444,12,.53,24,0,0x293747)
        rims.add(x-s*5.78,.009,-1444,.19,.013,23.9,0,0x995bfe)
      }
      if(open&&eye.y>0)walls.add(1628,-.03,-1444,24,.02,24,0,0x8755ef)
    }
    if(eye.y<0&&Math.abs(eye.x-1552.5)<32&&Math.abs(eye.z+1393)<14){
      for(const [a,b] of [[1549,1550.25],[1550.25,1554.75],[1554.75,1556]]){
        const lo=drainDepth(a,-1393),hi=drainDepth(b,-1393)
        walls.add((a+b)/2,-8+(lo+hi)/2,-1393,Math.hypot(b-a,hi-lo),.018,7.18,0,0x439cb2,Math.atan2(hi-lo,b-a))
      }
      for(let i=0;i<18;i++){
        const x=1550.3+(i*1.41+t*.52)%4.4
        walls.add(x,-6.89,-1396+(i*2.3)%6,.14,.018,.45+.19*Math.sin(t*3+i),.27,0x94e5ea)
      }
    }
    if(eye.y<1&&Math.abs(eye.x-sump.x)<64&&Math.abs(eye.z-sump.z)<52){
      const {x,y,z,w,d,depth}=sump,surface=y+depth
      walls.add(x,surface-.027,z,w,.055,d,0,0x4289a1)
      for(const side of [-1,1]){
        walls.add(x+side*w/2,surface-depth/2,z,.035,depth,d,0,0x236078)
        walls.add(x,surface-depth/2,z+side*d/2,w,depth,.035,0,0x236078)
        for(let i=0;i<8;i++){
          const u=x-27+7.5*i+Math.sin(i+t)
          rims.add(u,surface+.02,z+side*(1.6+1.1*Math.sin(i+1.4*t)),1+.66*Math.sin(t+i),.018,.064,.12,0x589bba)
        }
        const leak=x+side*24
        walls.add(leak,surface+1.68,z,.085,3.4,.073,0,0x9bcfe6)
        const radius=.22+((t+side*.35)%1+.99)%1
        halos.add(leak,surface+.027,z,radius,.5,radius,0,0x48869b)
      }
    }
    if(Math.abs(eye.x-234)<100&&Math.abs(eye.z-1737)<140){
      for(const p of players?.values()??state.players?.values()??[])if(p.ring){
        const q=p.id===selfId&&selfPos?selfPos:p
        const y=q.y+1.12+.035*Math.sin(t*5.2)
        floats.add(q.x,y,q.z,1,1,1,0,0xff991c)
        for(let j=0;j<4;j++){
          const a=j*Math.PI/2
          crates.add(q.x+.79*Math.sin(a),y,q.z+.79*Math.cos(a),.23,.38,.38,a,0xfff9de)
        }
      }
      for(let i=-9;i<=9;i++){
        const z=1770+i,level=waveHeight(t,z)
        walls.add(234,.19+level,z,2*Math.sqrt(112-i*i),.16,1.08,0,level>.18?0xbbfaff:0x3bcddb)
      }
    }
    if(Math.abs(eye.x+730)<85&&Math.abs(eye.z+1856)<80){
      for(let i=0;i<5;i++){
        const x=-721-i*4,z=-1856+(i%2)*5,y=terrain(x,z)
        for(let j=0;j<6;j++){
          const u=(.48*t+i*.37+j/6)%1
          mist.add(x+u*u*1.6,y+1+u*3.5,z,.26+u,.43+u,.3+u,0,0xffefd5)
        }
      }
    }
    if(Math.abs(eye.x-1400)<110&&Math.abs(eye.z-1840)<110){
      const v=state.players?.get(selfId)?.visit
      if(v?.trail||v?.shower>t)for(const [i,p] of starPath.entries()){
        const h=terrain(p.x,p.z)
        halos.add(p.x,h+.13,p.z,.42,1,.42,0,0x86efff)
        rims.add(p.x,h+.26,p.z,.17,.32+.23*Math.sin(t*5-i),.17,0,0xffe2a1)
      }
      if(v?.shower>t)for(let j=0;j<12;j++){
        const u=(t*.39+j*.37)%1
        for(let i=0;i<5;i++){
          const f=u-i*.017
          if(f<0)break
          const r=i?.18:.48
          rims.add(1394+j*4+18*f,145+(j%4)*2-23*f,1817+j%3,r,r*1.6,r,0,i?0x8ebcef:0xfff6ce)
        }
      }
    }
    if(Math.abs(eye.x-782)<80&&Math.abs(eye.z+1740)<90){
      const wind=wingCrosswind(t)
      for(let j=1;j<=7;j++)rims.add(782+j*wind/7,7-.03*j,-1755,.38,.15,.18,0,j%2?0xf37424:0xffe98b)
    }
    for(const p of state.players?.values()??[]){
      const s=p.survey
      if(!s||s.end<t||Math.abs(eye.x-s.x)>75||Math.abs(eye.z-s.z)>75)continue
      if(s.id==='glide'){
        const u=Math.max(0,Math.min(1,(t+3-s.end)/2.2)),q=wingPose(s,u)
        if(u<1){
          const a=Math.atan2(s.aim+2*s.drift*u,-29)
          for(const side of [-1,1]){
            crates.add(q.x+.26*side,q.y,q.z,.2,.095,1.16,a+.55*side,0xfff7d6)
            rims.add(q.x+.26*side,q.y+.065,q.z,.05,.09,1.17,a+.55*side,0xff6923)
          }
        }else if(s.hit)for(let i=0;i<16;i++){
          const r=2.2+3*(t+.8-s.end)
          rims.add(782+r*Math.sin(i*.393),4+r*Math.cos(i*.393),-1755,.24,.24,.24,0,0x30ff92)
        }
      }else if(s.id==='ship'){
        for(let i=2;i<32;i++)mist.add(s.x+i*Math.sin(p.yaw),s.y+2,s.z+i*Math.cos(p.yaw),i*.08,.9,i*.08,t,0xffffab)
      }else if(s.id==='rig'){
        const pressure=Math.min(1,Math.max(0,(s.end-t-11)/7))
        for(let j=0;j<14;j++){
          const angle=j*Math.PI/7
          walls.add(s.x+1.2*Math.sin(angle),s.y+.39+pressure,s.z+1.2*Math.cos(angle),.58,.21,.18,angle,pressure>.1?0xf08d2c:0x19d197)
          if(pressure)mist.add(s.x+Math.sin(angle)*1.16,s.y+1+(t*4+j*.62)%5,s.z+Math.cos(angle)*1.16,.41*pressure,pressure,.41*pressure,0,0xbfebff)
        }
      }else if(s.id==='aquarium'){
        for(let j=0;j<12;j++){
          const x=s.x+5*Math.cos(j+t*.37),z=s.z+5*Math.sin(j+t*.37),y=s.y+3+Math.sin(t+j)
          mist.add(x,y,z,.66,.49,.66,0,0x55efff)
          rims.add(x,y-.32,z,.12,.6,.1,0,j?0x59d4fc:0xffd222)
          if(!j)halos.add(x,y,z,.86,1,.86,0,0xffd222)
        }
      }else for(let j=0;j<12;j++)rims.add(s.x+3*Math.sin(j),s.y+1,s.z+3*Math.cos(j),.12,2,.12,0,0x64ffb9)
    }
    if(preview){
      const {x,y,z}=preview
      const cyan=0x44ded9
      halos.add(x,y+.14,z,fieldRadius,1,fieldRadius,0,cyan)
      halos.add(x,y+.16,z,1.35,1,1.35,0,cyan)
      for(const s of [-1,1]){
        rims.add(x+2*s,y+.17,z,1.7,.1,.13,0,cyan)
        rims.add(x,y+.17,z+2*s,.13,.1,1.7,0,cyan)
      }
    }
    if(Math.abs(eye.x-1572)<52&&Math.abs(eye.z+1461)<65&&Math.abs(eye.y+25)<8){
      for(let i=0;i<18;i++){
        const a=Math.PI*i/9
        rims.add(1584,-24.5+1.36*Math.sin(a),-1457+1.36*Math.cos(a),.24,.46,.46,0,0xffc739)
      }
      for(const p of state.players?.values()??[])if(p.pulse?.end>t){
        const {x,z,yaw}=p.pulse
        rims.add(x+6*Math.sin(yaw),-24.5,z+6*Math.cos(yaw),.1,.1,12,yaw,0x7edffa)
      }
    }
    if(Math.abs(eye.x+1530)<185&&Math.abs(eye.z-90)<150){
      if(eye.y<0){
        for(const {x,y} of transferHatches){
          if(Math.abs(eye.y-y)>12||Math.abs(eye.x-x)>55)continue
          // Cut away only the near hatch in the chase camera's line of sight.
          const self=state.players?.get?.(selfId),target=selfPos??self
          let open=0
          if(target&&!self?.transit&&target.z>hatchLine&&eye.z<hatchLine+.32){
            const r=Math.max(0,(hatchLine-eye.z)/(target.z-eye.z))
            const dx=Math.abs(eye.x+(target.x-eye.x)*r-x)
            const dy=eye.y+(target.y+1.35-eye.y)*r-y
            if(dx<3.1&&dy>-.3&&dy<4.4)continue
          }
          for(const rider of state.players?.values()??[]){
            if(!rider.transit)continue
            const a=(rider.id===selfId?selfPos:players?.get(rider.id))??rider
            if(Math.abs(a.x-x)<3&&Math.abs(a.y-y)<3)
              open=Math.max(open,Math.min(1,(8-Math.abs(a.z-hatchLine))/4))
          }
          for(const side of [-1,1]){
            const u=x+side*(1.25+2.55*open)
            walls.add(u,y+2,hatchLine,2.5,4,.36,0,0x296181)
            rims.add(u-side*1.19,y+2,hatchLine+.19,.08,3.94,.03,0,open>0?0x64ffcf:0xff9944)
            rims.add(u,y+1.22,hatchLine+.19,2.32,.1,.03,0,0xd0eaf9)
          }
        }
        if(eye.z<80&&eye.x<-1520){
          // Illuminated safety line and ribs remain outside the swim lane.
          for(let i=0;i<=16;i++){
            const u=-1530-i*5,v=45+i*.5
            if(Math.abs(u-eye.x)>32)continue
            rims.add(u,-4.32,v+1.3,.23,.23,.23,0,i%4?0x7fdddd:0xffb64a)
            if(i<16)walls.add(u-2.5,-4.32,v+1.55,.062,.062,5.04,-1.471,0xffba63)
          }
          if(Math.abs(eye.x+1610)<40)for(let i=0;i<=9;i++){
            halos.add(-1610,-4.5-4*i,53,2.24,1,2.24,0,i%3?0x407c9d:0x5bedc8)
            rims.add(-1608.5,-6.5-4*i,53,.078,3.89,.078,0,0xffbf78)
          }
        }
        let scan,echo=0,south=false
        for(const p of state.players?.values()??[]){
          if(p.scan?.end>t)scan=p.scan
          if(p.echo>echo){echo=p.echo;south=p.southEcho}
        }
        if(eye.z<=115&&dryCabin(eye))portWatch(projection,eye,t,south?0:echo)
        if(eye.x< -1580){
          for(let j=0;j<8;j++){
            const a=j*Math.PI/4
            rims.add(-1610+2*Math.sin(a),-18.86,70+2*Math.cos(a),.24,.12,.24,0,0x44eedd)
          }
          rims.add(beacon.x,-17.36,beacon.z,.47,.47,.22,0,echo>t?0x48ffad:0xff2233)
          const a=scan?.yaw??(Math.PI+.8*Math.sin(t))
          if(eye.y> -20&&eye.y< -8&&eye.z>=65&&eye.z<=115&&eye.x>=-1630)beams.add(scan?.x??-1610,-17.14,scan?.z??70,.41,.16,13,a-Math.PI,0x80eeed)
        }
        if(echo>t){
          const u=(9+t-echo)/9
          const {x,y,z}=echoPath(u,south)
          for(let j=0;j<26;j++){
            const r=j<6?2.1+j*.67:6*Math.pow((26-j)/20,1.3)
            walls.add(x-j*1.75,y+.8*Math.sin(j*.42-t*2),z,2.6,r*1.56,r*1.82,0,0x041020)
          }
          for(const side of [-1,1]){
            rims.add(x-5,y,z+side*4.75,.78,.52,.58,0,0xff471f)
            walls.add(x-17,y-1,z+side*8,3,.9,14,-side*.49,0x071c2a)
            walls.add(x-45,y,z+side*3,2,.95,9,-side*.7,0x041020)
          }
        }
      }
      if(eye.y< -34&&Math.abs(eye.x+1610)<44){
        const x=trialTarget(t)
        for(const s of [-1,1]){
          rims.add(x+s*1.65,-41.5,69,.16,2.4,.28,0,0xff8929)
          rims.add(x,-41.5+s*1.2,69,3.4,.16,.28,0,0xff8929)
        }
        walls.add(x,-41.5,69,3,2,.52,0,0xff5511)
      }
      for(const rider of state.players?.values()??[]){
        if(rider.trial){
          const f=Math.max(0,Math.min(1,1-(rider.trial.end-t)/1.2))
          const dx=rider.trial.x+1610
          rims.add(-1610+dx*f,-41.5,91-22*f,.38,.38,1.5,-Math.atan2(dx,22),0x69faff)
          for(let j=1;j<=6;j++)mist.add(-1610+dx*f,-41.5,91-22*f+j*.42,.2,.14,.29,0,0xc3f6ff)
        }
        const mode=rider.transit?.type
        if(!mode||mode==='ladder')continue
        // Draw the cabin around the rendered passenger, not the last packet.
        const p=(rider.id===selfId?selfPos:players?.get(rider.id))??rider
        if(mode==='gangway'){walls.add(p.x,.29,18.12,1.5,.15,3.3,0,0x71879e);continue}
        if(mode==='dive'||mode==='tube'){
          if(Math.abs(eye.x-p.x)<50&&Math.abs(eye.z-p.z)<50){
            for(let j=0;j<9;j++){
              const f=(t*1.6+j/9)%1
              mist.add(p.x+.34*Math.sin(j*7),p.y+1.24+f*2,p.z+.32*Math.cos(j*7),.065,.08,.065,0,0xb9f5ff)
            }
          }
          continue
        }
        const train=mode==='train',escape=mode==='escape'||mode==='afloat'||mode==='podReady',width=train?2.1:1.5
        if(escape){
          for(let j=0;j<=4;j++)halos.add(p.x,p.y+.35+j*.68,p.z,1.54,1,1.54,0,j%2?0x476381:0xf9a735)
          if(mode==='afloat')halos.add(p.x,-.46,p.z,2+.19*Math.sin(t*3),1,2+.19*Math.sin(t*3),0,0xd0faff)
          if(mode==='escape')for(const s of [-1,1])mist.add(p.x+s*.72,p.y-.68,p.z,.3,.92,.32,0,0x69c5ff)
        }else if(train){
          for(const side of [-1,1]){
            walls.add(p.x,p.y+.56,p.z+side*1.08,3.8,.49,.61,0,0x166398)
            walls.add(p.x,p.y+1.14,p.z+side*1.34,3.83,1,.23,0,0x316f84)
            rims.add(p.x,p.y+2.56,p.z+side*.89,3.93,.065,.084,0,0xffca67)
            for(let j=-2;j<3;j++)walls.add(p.x+j*.84,p.y+2.23,p.z+side*.89,.055,.66,.055,0,0xf6ead4)
          }
        }else{
          walls.add(p.x,p.y+2.92,p.z,3.04,.16,3.05,0,0x2e4f6f)
          for(const s of [-1,1])rims.add(p.x+s*1.45,p.y+.9,p.z,.05,.055,2.91,0,0x9fdbff)
        }
        walls.add(p.x,p.y-.09,p.z,width*2,.18,3,0,0x3694bb)
        for(const s of [-1,1]){
          walls.add(p.x+s*width,p.y+1.4,p.z,.07,2.8,3,0,0x93ebff)
          for(const d of [-1,1])rims.add(p.x+s*width,p.y+1.4,p.z+d*1.5,.06,2.8,.06,0,0x50eedf)
        }
      }
    }
    let dockDrawn=false
    for(const v of state.craft?.values()??[]){
      const crate=v.kind==='tandem'&&(v.sling||v.drop)
      if(crate&&Math.abs(eye.x-crate.x)<220&&Math.abs(eye.z-crate.z)<220){
        const {x,y,z}=crate
        crates.add(x,y+.76,z,1.55,1.5,1.6,0,0x395551)
        for(const s of [-1,1]){
          crates.add(x+s*.53,y+.76,z,.094,1.54,1.66,0,0xb29e62)
          crates.add(x,y+.76,z+s*.81,.18,.72,.04,0,0xffebe5)
          crates.add(x,y+.76,z+s*.81,.72,.18,.04,0,0xffebe5)
          if(v.sling){
            const h=v.y-y-1.32
            crates.add(x+s*.53,y+1.47+h/2,z,.048,h,.048,0,0x454447)
          }else if(!v.drop.end){
            const h=Math.max(0,Math.min(3,(t-v.drop.start)*3))
            crates.add(x+s*.53,y+1.5+h/2,z,.05,h,.05,0,0xcecfca)
          }
        }
        if(v.drop&&!v.drop.end){
          const h=Math.max(0,Math.min(3,(t-v.drop.start)*3))
          for(let j=-3;j<=3;j++)crates.add(x+j*h*.214,y+1.54+h*(1.23-.035*j*j),z,h*.22,.34,h*.72,0,j%2?0xd56528:0xe8dbbb)
        }
        if(v.drop?.end)halos.add(x,y+.06,z,1.9,1,1.9,0,0x45dcac)
      }
      if(v.berth)wakeProjection(v,t,eye,projection)
      if(!dockDrawn&&v.berth&&Math.abs(eye.x+1470)<135&&Math.abs(eye.z-110)<130&&eye.y<0){
        dockDrawn=true
        const slide=hatchTravel(v,t),open=slide>=.995
        if(Math.abs(eye.y+29)<6&&Math.abs(eye.x+1490)<40){
          for(const side of [-1,1]){
            const dry=!(v.repairAt>t)||!!(v.valves&(side<0?1:2))
            rims.add(-1478+side*1.43,-28.92,92.36,1.13,.12,.055,0,dry?0x53ccc0:0xf66449)
          }
        }
        if(Math.abs(eye.y+41)<6){
          const kraken=state.craft.get?.('cabyss')
          const stage=kraken?.waking>t?7+t-kraken.waking:kraken?.released?7:0
          for(let j=0;j<8;j++)rims.add(-1520+j*.59,-41.43,92.34,.44,.13,.07,0,stage>(j+1)*.7?0x347a7a:0xff9638)
          if(stage>5.6)rims.add(-1515.1,-41.43,92.34,.23,.23,.07,0,0xf43846)
          for(let j=0;j<6;j++)rims.add(-1440+j*.72,-41.43,92.34,.49,.13,.07,0,open?0x61f7a2:0xf06538)
        }
        const draining=Math.max(state.craft.get?.('cdeep')?.drain||0,state.craft.get?.('cabyss')?.drain||0)-t
        if(draining>0){
          const level=-43+Math.min(3,draining)
          walls.add(-1450,level,126,26,.1,21,0,0x3287ac)
          for(let j=0;j<10;j++){
            const x=-1461+j*2.4
            rims.add(x,level+.08,126+.48*Math.sin(j+t*4),1.6,.06,.08,0,0x82eeff)
            mist.add(x,level+.14,134,.31,.17,.46,0,0xb2e6fa)
          }
        }
        for(const s of [-1,1]){
          const x=lockGate.x+s*lockGate.halfWidth*(.5+slide)
          walls.add(x,lockGate.y+lockGate.h/2,lockGate.z,lockGate.halfWidth,lockGate.h,lockGate.d,0,0x1d3749)
          const edge=lockGate.x+s*(.12+lockGate.halfWidth*slide)
          rims.add(edge,-38.6,136.7,.13,8.5,.14,0,open?0x6bfadb:0xffae49)
          if(slide>0&&!open)for(let i=0;i<9;i++){
            const u=(t*.72+i*.31)%1
            mist.add(edge+s*.14,-43+8.7*u,136.2+.25*Math.sin(i),.14,.24,.14,0,0x9fddef)
          }
          for(let j=0;j<5;j++)rims.add(x,-42+j*1.7,136.7,12,.095,.19,0,open?0x46ebcd:0xff7146)
        }
        const left=v.repairAt-t
        for(const x of [-1503,-1477]){
          walls.add(x,-30,87,.16,2,.16,0,0x25465b)
          for(let i=0;i<8;i++){
            const a=i*Math.PI/4
            rims.add(x+Math.cos(a)*.48,-29.58+Math.sin(a)*.48,87,.39,.39,.18,0,left>0&&!(v.valves&(x< -1490?1:2))?0xff6633:0x42dec9)
          }
        }
        if(left>0){
          const level=floodLevel(left)
          walls.add(-1490,-31+level*1.32,78,37.8,.13,25,0,0x159fd1)
          for(let j=0;j<7;j++){
            rims.add(-1490+5*j-15,-24,68,.21,1,.18,0,Math.sin(t*6)>0?0xff3311:0x792e26)
            if(!(v.valves&(j<4?1:2)))mist.add(-1490+Math.sin(j)*5,-28.5+Math.cos(7*t+j)*.52,66+j*.54,.6,.32,1.6,0,0x67ceff)
          }
        }
      }
      if(v.id==='cclassified'&&Math.abs(eye.x-1628)<115&&Math.abs(eye.z+1444)<130){
        const clamp=x=>Math.max(0,Math.min(1,x))
        const sec=v.startEnd?t+8-v.startEnd:0
        if(v.launchAt){
          const u=clamp(1-(v.launchAt-t)/launchDuration)
          for(let j=0;j<5;j++){
            const r=8.7+1.35*Math.sin(j+u*5)
            halos.add(v.x,v.y+.1+j*1.55+u*2,v.z,r,1,r,0,j%2?0x835aff:0x83dbff)
          }
        }
        if(eye.y< -40&&eye.z> -1468){
          // Runway collars trace the actual crossing plane, ahead of the bulkhead.
          for(let j=0;j<48;j++){
            const a=j*Math.PI/24
            rims.add(1628+10.5*Math.sin(a),-58+6.45*Math.cos(a),tunnelExit,
              .34,.34,.65,0,(j+Math.floor(t*16))%6?0x825cff:0xaceaff)
          }
        }
        const blue=sec<1?0x5cbfff:sec<7?0xfc5d4e:0xf6bc52
        if(eye.y<1){
          if(sec>0&&sec<11){
            for(let i=0;i<8;i++){
              const a=i*Math.PI/4,phase=clamp((sec-i)*2)
              const dx=Math.sin(a),dz=Math.cos(a)
              for(let j=0;j<9;j++){
                const r=7+j*.91
                rims.add(1628+r*dx,-64.955,-1444+r*dz,.19,.04,.77,a,phase>j/10?0xebae54:0x262045)
              }
              const vent=(sec-2-i*.1)*.52
              if(vent>0&&vent<1)for(let j=0;j<3;j++){
                const r=6+vent*(2+j)
                mist.add(1628+r*dx,-62+vent*(j+2),-1444+r*dz,.54+vent,.31+vent,.53+vent,a,0xbabfdb)
              }
            }
          }
          for(let i=0;i<8;i++){
            const a=i*Math.PI/4,y=clamp(sec-2-i*.1),h=26-24*y
            rims.add(1628+(5.5+9*y)*Math.sin(a),-30-h/2,-1444+(5.5+9*y)*Math.cos(a),.17,h,.17,a,blue)
          }
          // Fold the magnetic shoes into floor recesses before boarding.
          for(let i=0;i<4;i++){
            const a=(i+.5)*Math.PI/2,r=6+clamp(sec-4)*1.5
            const h=.09+2.51*(1-clamp(sec-4))
            const x=1628+r*Math.sin(a),z=-1444+r*Math.cos(a)
            walls.add(x,-65+h/2,z,2.5,h,1.35,a,0x263349)
            rims.add(x,-65+h,z,1.96,.035,.15,a,blue)
          }
          for(let i=0;i<6;i++){
            const s=i%2?1:-1,row=Math.floor(i/2),base=craneBaseX(s,row)
            const len=.75+(Math.abs(base-1628)-6.25)*(1-clamp(sec-3)),z=-1455+11*row
            walls.add(base-s*len/2,-58,z,len,.8,.8,0,0x84aac0)
            rims.add(base-s*len,-58,z,.28,1,1,0,blue)
          }
          if(sec>5&&sec<11)for(let i=0;i<7;i++){
            const r=6+2*Math.sin(t*4-i)
            halos.add(1628,-64.8+i*.6,-1444,r,1,r,0,0x845aff)
          }
        }
      }
      if(v.kind==='kraken')abyssEffects(v,t,eye,projection)
      if(v.smash)halos.add(v.smash.x,v.smash.y+.23,v.smash.z,6,1,6,0,0xff8734)
      if(v.ribbon)for(const {a,b,end} of v.ribbon){
        if(end<t||eye.distanceToSquared(a)>48400)continue
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2,z=(a.z+b.z)/2
        const w=Math.hypot(a.x-b.x,a.z-b.z)+.075,angle=Math.atan2(a.z-b.z,b.x-a.x)
        const h=Math.min(4,(end-t)*13)
        walls.add(x,y+h/2,z,w,h,.075,angle,0x00bade)
        for(const edge of [.06,h])rims.add(x,y+edge,z,w,.067,.095,angle,0x87fff7)
      }
      if(v.field)for(const f of [v.priorField,v.field])if(f&&f.end>t&&eye.distanceToSquared(f)<90000){
        const live=t>=f.start,height=live?Math.min(fieldHeight,(t-f.start)*fieldSpeed):0
        if(camera.isPerspectiveCamera){
          if(!frustumReady){
            fieldFrustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
            frustumReady=true
          }
          volume.min.set(f.x-fieldRadius,f.y-12,f.z-fieldRadius)
          volume.max.set(f.x+fieldRadius,f.y+Math.max(12,height+2),f.z+fieldRadius)
          if(!fieldFrustum.intersectsBox(volume))continue
        }
        const tint=live?0x9d77ff:0xffac48
        for(let i=0;i<5;i++){
          const phase=i===0?0:((t*1.1+i*.25)%1)
          const r=fieldRadius*(1-.24*phase)
          halos.add(f.x,f.y+.14+(live?phase*10:phase*.65),f.z,r,1,r,0,tint)
        }
        if(live){
          const cyan=0x65f4ff,angle=t*.55,c=Math.cos(angle),s=Math.sin(angle)
          mist.add(f.x,f.y,f.z,fieldRadius,12,fieldRadius,t,0x903ade)
          for(let j=0;j<6;j++){
            const h=height-j*8
            if(h>9)halos.add(f.x,f.y+h,f.z,fieldRadius*.76,1,fieldRadius*.76,0,j===0?cyan:tint)
          }
          for(let j=0;j<18;j++){
            const {x,z,a}=stream[j]
            const h=((t-f.start)*fieldSpeed+j*6)%fieldHeight
            if(h<height)rims.add(f.x+x*c+z*s,f.y+h,f.z+z*c-x*s,.09,2.8,.09,a+angle,j%3?tint:cyan)
          }
        }
      }
    }
    veil.visible=veil.material.opacity>0
    veil.material.uniforms.alpha.value=veil.material.opacity
    for(const {mesh}of list){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      for(const [a,n]of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]]){
        a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*n);a.needsUpdate=true
      }
    }
  }
}
