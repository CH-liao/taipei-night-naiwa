// Local position-based dynamics. World owns translation, injury and recovery;
// the renderer solves inertia relative to that origin at a fixed frequency.
import {Vector3 as V, Quaternion as Q, Matrix4} from 'three'
import {carTop,roadSpecs} from './rules.js'
import {ground,nearbyWalls} from './map.js'
const h=1/90,{min,max,hypot,sin,cos}=Math
const down=new V(0,-1,0),forward=new V(0,0,1),up=new V(0,1,0)
const diff=new V(),normal=new V(),a=new V(),b=new V(),c=new V(),matrix=new Matrix4()
const q=new Q(),inverse=new Q(),spine=new Q(),lower=new Q(),upper=new Q()
const clamp=(v,l,r)=>max(l,min(r,v))

function constrain(i,j,lo,hi){
  diff.subVectors(j.x,i.x)
  const d=diff.length()
  if(!d||d>=lo&&d<=hi)return
  const push=(d-clamp(d,lo,hi))/(d*(i.w+j.w))
  i.x.addScaledVector(diff,push*i.w)
  j.x.addScaledVector(diff,-push*j.w)
}
function frame(x,y,out){
  c.crossVectors(x,y).normalize()
  if(c.lengthSq()<.99)return out.identity()
  x.normalize()
  y.crossVectors(c,x)
  return out.setFromRotationMatrix(matrix.makeBasis(x,y,c))
}

// Radii follow the two costumes. The hip and shoulder girdles are separate
// constrained triangles, allowing spinal flexion and limited axial twist.
export function articulated(frog,angle,energy=1,part='chest'){
  const nodes=[],links=[],limits=[],limbs=[]
  const hipY=frog?.491:.85, shoulderY=frog?.959:1.311
  function node(x,y,z,r,m){
    const p=new V(x,y,z)
    const item={x:p,old:p.clone(),w:1/m,r}
    nodes.push(item)
    return item
  }
  function rod(i,j){const length=i.x.distanceTo(j.x);links.push([i,j,length,length])}
  const hip=node(0,hipY,0,frog?.262:.194,11)
  const chest=node(0,shoulderY,0,frog?.266:.183,12)
  const skull=node(0,frog?1.329:1.593,.018,frog?.316:.232,5)
  rod(hip,chest);rod(chest,skull)
  limits.push([hip,skull,(skull.x.y-hipY)*.902,1.24])
  for(const side of [-1,1]){
    const socket=node(side*(frog?.141:.117),hipY,0,.089,4)
    const shoulder=node(side*(frog?.282:.26),shoulderY,frog?.039:0,.093,3)
    const elbow=node(shoulder.x.x+side*.041,shoulderY-(frog?.219:.285),-.048,.084,2.2)
    const wrist=node(elbow.x.x+side*.057,elbow.x.y-(frog?.193:.254),.074,.075,1.38)
    const hand=node(wrist.x.x,wrist.x.y-.086,.102,.071,.62)
    const knee=node(socket.x.x,hipY-(frog?.209:.378),.063,.109,4.4)
    const ankle=node(socket.x.x,frog?.083:.121,-.016,.075,2.25)
    const toe=node(socket.x.x+side*.022,frog?.064:.063,frog?.134:.157,.061,1)
    rod(hip,socket);rod(chest,shoulder);rod(hip,shoulder);rod(chest,socket)
    rod(shoulder,elbow);rod(elbow,wrist);rod(wrist,hand)
    rod(socket,knee);rod(knee,ankle);rod(ankle,toe)
    // Minimum endpoint reach caps joint flexion. Secondary constraints
    // prevent hyperextension, folded wrists and toes through the shins.
    limits.push([shoulder,wrist,.16, frog?.446:.581],[socket,ankle,.225,frog?.426:.741],
      [elbow,hand,frog?.24:.288,.39],[knee,toe,frog?.19:.333,frog?.358:.497],
      [hip,elbow,.258,1],[hip,wrist,.288,1.13],[chest,hand,.274,1],
      [skull,hand,skull.r+.056,1.22],[chest,knee,.46,1.03])
    limbs.push({side,socket,shoulder,elbow,wrist,hand,knee,ankle,toe})
  }
  const [l,r]=limbs
  rod(l.socket,r.socket);rod(l.shoulder,r.shoulder)
  for(const key of ['knee','ankle','elbow','hand','toe'])limits.push([l[key],r[key],l[key].r*2,2])
  for(const u of limbs){
    const diagonal=u.shoulder.x.distanceTo(u.socket.x)
    limits.push([u.shoulder,u.socket,diagonal*.93,diagonal*1.072])
    for(const v of limbs)limits.push([u.hand,v.knee,.163,1.54],[u.wrist,v.socket,.171,1.4])
  }
  const twist=sin(2*angle+.67)*.46
  for(const n of nodes){
    const speed=(n.x.y-hipY*.66)*3.96*energy+(n===skull&&part==='head'?.88:0)
    n.old.x-=h*(sin(angle)*speed+twist*n.x.z)
    n.old.z-=h*(cos(angle)*speed-twist*n.x.x)
    n.old.y-=h*energy*(.37+n.x.x*twist)
  }
  let age=0,accumulator=0,quiet=0
  // Terrain is queried in world space, including raised decks. Do not
  // approximate a ramp by a single horizontal plane under the pelvis.
  function step(root,near){
    const {x,y,z}=root.position,yaw=root.rotation.y,S=sin(yaw),C=cos(yaw)
    const walls=nearbyWalls(x,z,2)
    for(const p of nodes){
      diff.subVectors(p.x,p.old).multiplyScalar(.989)
      p.old.copy(p.x)
      p.x.add(diff);p.x.y-=12.4*h*h
      const X=x+C*p.x.x+S*p.x.z,Z=z-S*p.x.x+C*p.x.z
      p.floor=clamp(ground(X,Z,y)-y,-.75,.48)+p.r
      if(near)for(const v of near){
        const top=carTop(v,X,Z,p.r,true)-y+p.r
        if(!Number.isFinite(top)||top<p.floor)continue
        const c=cos(v.yaw),s=sin(v.yaw),spec=roadSpecs[v.kind]
        const u=(X-v.x)*c-(Z-v.z)*s,w=(X-v.x)*s+(Z-v.z)*c
        const across=spec.w*.5+p.r-Math.abs(u),along=spec.d*.5+p.r-Math.abs(w)
        if(top-p.x.y<min(.38,min(across,along)+.17)){
          // A sliding joint takes some tangential momentum from the bonnet.
          p.floor=max(p.floor,min(top,p.x.y+.087))
          const push=clamp(v.speed,-24,24)*h*.09
          p.old.x+=(p.x.x-p.old.x)*.16-sin(v.yaw-yaw)*push
          p.old.z+=(p.x.z-p.old.z)*.16-cos(v.yaw-yaw)*push
        }else{
          // Legs below the bumper separate horizontally before the torso
          // lands on the upper panel. Bound each correction at narrow seams.
          const dx=across<along?Math.sign(u)*min(.085,across):0
          const dz=across<along?0:Math.sign(w)*min(.085,along)
          const ax=dx*c+dz*s,az=dz*c-dx*s
          const rx=C*ax-S*az,rz=S*ax+C*az
          p.x.x+=rx;p.x.z+=rz;p.old.x+=rx*.87;p.old.z+=rz*.87
        }
      }
    }
    for(let iteration=0;iteration<6;iteration++){
      for(const edge of limits)constrain(...edge)
      for(const edge of links)constrain(...edge)
      // Keep knees and elbows bending to opposite sides of the coronal plane.
      normal.crossVectors(a.subVectors(r.socket.x,l.socket.x),b.subVectors(chest.x,hip.x)).normalize()
      for(const u of limbs){
        const knee=diff.copy(u.socket.x).lerp(u.ankle.x,.5).sub(u.knee.x).dot(normal)
        if(knee>0)u.knee.x.addScaledVector(normal,knee*.69)
        const elbow=diff.copy(u.elbow.x).addScaledVector(u.shoulder.x,-.5).addScaledVector(u.wrist.x,-.5).dot(normal)
        if(elbow>0)u.elbow.x.addScaledVector(normal,-elbow*.62)
      }
      // Preserve the initial line of impulse until the shoulder settles.
      // The wall projection below can still arrest or deflect the torso.
      if(age<.88){
        const along=sin(angle)*skull.x.x+cos(angle)*skull.x.z
        const deficit=min(.96,age*2.42)*min(1,energy)-along
        if(deficit>0){
          skull.x.x+=sin(angle)*deficit*.17
          skull.x.z+=cos(angle)*deficit*.17
        }
      }
      // Keep a fallen body within the server's recovery footprint.
      const extent=hypot(hip.x.x,hip.x.z)
      if(extent>.57){
        diff.set(hip.x.x,0,hip.x.z).multiplyScalar((.57-extent)/extent)
        for(const p of nodes){p.x.add(diff);p.old.addScaledVector(diff,.94)}
      }
      for(const p of nodes){
        if(p.x.y<p.floor)p.x.y=p.floor
        if(iteration!==2&&iteration!==5)continue
        const X=x+C*p.x.x+S*p.x.z,Z=z-S*p.x.x+C*p.x.z
        for(const w of walls){
          if(y+p.x.y+p.r<w.base||y+p.x.y-p.r>w.base+w.h)continue
          const dx=X-w.x,dz=Z-w.z,px=w.w*.5+p.r-Math.abs(dx),pz=w.d*.5+p.r-Math.abs(dz)
          if(px<=0||pz<=0||min(px,pz)>p.r+.17||w.cuts?.some(e=>e.nx*X+e.nz*Z>e.k+p.r))continue
          const ax=px<pz?Math.sign(dx)*px:0,az=px<pz?0:Math.sign(dz)*pz
          p.x.x+=C*ax-S*az;p.x.z+=S*ax+C*az
        }
      }
    }
    let motion=0
    for(const p of nodes){
      if(p.x.y<=p.floor+.001){
        const vy=p.x.y-p.old.y
        p.old.lerp(p.x,.32)
        p.old.y=p.x.y+min(0,vy)*.11
      }
      motion=max(motion,p.x.distanceToSquared(p.old))
    }
    quiet=motion<.000001?quiet+1:0
    age+=h
  }
  return {nodes,links,hip,chest,skull,limbs,
    get age(){return age},
    advance(root,dt,cars){
      if(age>=2.1||quiet>=14)return
      accumulator+=max(0,min(dt,.9))
      let near
      if(cars)for(const v of cars.values()){
        const r=(roadSpecs[v.kind]?.radius||0)+2.2
        if(Math.abs(v.x-root.position.x)<r&&Math.abs(v.z-root.position.z)<r&&
           Math.abs(v.y-root.position.y)<2.5)(near??=[]).push(v)
      }
      while(accumulator>=h&&age<2.1&&quiet<14){step(root,near);accumulator-=h}
    },
    orient(){
      frame(a.subVectors(r.socket.x,l.socket.x),b.subVectors(chest.x,hip.x),lower)
      frame(a.subVectors(r.shoulder.x,l.shoulder.x),b.subVectors(chest.x,hip.x),upper)
      spine.copy(lower).slerp(upper,.56)
    }}
}

function aim(i,j,axis,out){
  return out.setFromUnitVectors(axis,diff.subVectors(j.x,i.x).normalize())
}
function relative(bone,parent,rotation,k){
  q.copy(rotation).premultiply(inverse.copy(parent).invert())
  bone.quaternion.slerp(q,k)
}
function oxPose(sim,{body,torso,head,arms},k){
  body.position.lerp(sim.hip.x,k)
  body.quaternion.slerp(lower,k)
  torso.position.lerp(a.set(0,.24,0),k)
  relative(torso,lower,upper,k)
  b.set(0,1,0).applyQuaternion(upper)
  q.setFromUnitVectors(b,a.subVectors(sim.skull.x,sim.chest.x).normalize()).multiply(upper)
  relative(head,upper,q,k)
  for(let i=0;i<2;i++){
    const u=sim.limbs[i],bone=arms[i]
    for(const leg of [false,true]){
      const joint=leg?bone.leg:bone.arm,mid=leg?bone.knee:bone.elbow,end=leg?bone.ankle:bone.hand
      const first=leg?u.socket:u.shoulder,second=leg?u.knee:u.elbow,third=leg?u.ankle:u.wrist
      const parent=leg?lower:upper
      // Transport the previous frame down the chain, rather than choosing
      // an arbitrary wrist twist as the limb swings through vertical.
      a.copy(down).applyQuaternion(parent)
      b.subVectors(second.x,first.x).normalize()
      c.subVectors(third.x,second.x).normalize()
      const rot=sim.rot.setFromUnitVectors(a,b).multiply(parent)
      relative(joint,parent,rot,k)
      const bend=sim.bend.setFromUnitVectors(b,c).multiply(rot)
      relative(mid,rot,bend,k)
      a.copy(leg?forward:down).applyQuaternion(bend)
      b.subVectors(leg?u.toe.x:u.hand.x,third.x).normalize()
      relative(end,bend,q.setFromUnitVectors(a,b).multiply(bend),k)
      if(leg)bone.foot.quaternion.slerp(identity,k)
    }
  }
}
const identity=new Q()
function frogPose(sim,{mesh,bones},k){
  mesh.quaternion.slerp(identity,k)
  const base=bones.torso
  base.quaternion.slerp(spine,k)
  base.position.lerp(a.set(0,-.491,0).applyQuaternion(spine).add(sim.hip.x),k)
  inverse.copy(spine).invert()
  const neck=bones.head
  b.copy(up).applyQuaternion(spine)
  q.setFromUnitVectors(b,a.subVectors(sim.skull.x,sim.chest.x).normalize()).multiply(spine).premultiply(inverse)
  neck.quaternion.slerp(q,k)
  neck.position.lerp(a.set(0,-1.083,0).applyQuaternion(q).addScaledVector(up,1.083),k)
  for(const u of sim.limbs){
    const id=u.side
    for(const leg of [false,true]){
      const p=leg?u.socket:u.shoulder,m=leg?u.knee:u.elbow,e=leg?u.ankle:u.wrist
      const start=bones[(leg?'hip':'arm')+id],mid=bones[(leg?'knee':'elbow')+id],
        end=bones[(leg?'ankle':'wrist')+id],tip=bones[(leg?'foot':'hand')+id]
      const rotation=leg?identity:inverse
      const rot=aim(p,m,down,sim.rot).premultiply(rotation)
      const bend=aim(m,e,down,sim.bend).premultiply(rotation)
      start.quaternion.slerp(rot,k);end.quaternion.slerp(bend,k)
      mid.quaternion.slerp(q.slerpQuaternions(rot,bend,.5),k)
      for(const [bone,point] of [[start,p],[mid,m],[end,e],[tip,e]]){
        a.copy(point.x)
        if(!leg)a.sub(sim.hip.x).applyQuaternion(inverse).addScaledVector(up,.491)
        bone.position.lerp(a,k)
      }
      tip.quaternion.slerp(aim(e,leg?u.toe:u.hand,leg?forward:down,q).premultiply(rotation),k)
    }
  }
}

// Correct the last few centimetres for horns, snouts, boots and gear.
// Fit the local support plane at landing and at rest, never per rendered frame.
function settle(root){
  const {x,y,z}=root.position
  const dx=ground(x+.5,z,y)-ground(x-.5,z,y),dz=ground(x,z+.5,y)-ground(x,z-.5,y)
  const sx=Math.abs(dx)<.45?dx:0,sz=Math.abs(dz)<.45?dz:0
  root.updateMatrixWorld(true)
  let low=Infinity
  root.traverseVisible(m=>{
    if(!m.isMesh)return
    m.skeleton?.update()
    const count=m.geometry.attributes.position.count
    for(let i=0;i<count;i+=Math.max(1,Math.floor(count/1800))){
      m.getVertexPosition(i,a).applyMatrix4(m.matrixWorld)
      low=min(low,a.y-y-(a.z-z)*sz-(a.x-x)*sx)
    }
  })
  return clamp(.009-low,-.17,.36)
}

// No allocations or physics work for an upright character. Pooled residents
// discard the solver when reassigned. A living impact blends out on recovery.
export function fallRig(root,rig){
  let sim
  const frog=!!rig.bones
  function reset(){sim=undefined}
  function update(s,dt,distance=0,cars){
    const dead=s.hp===0,active=dead||s.tumble>0||s.crashRoll>0&&s.hit>0
    if(!active||s.vehicle||s.dragPose&&s.hp||s.transferPose||s.swimming||s.parachute||s.form==='egg'||distance>60){
      reset()
      return
    }
    const dir=(s.impact??root.rotation.y)-root.rotation.y,age=dead?s.age||0:0
    if(!sim||sim.dead!==dead||Math.abs(sim.dir-dir)>.8||age+.12<sim.last){
      sim=articulated(frog,dir,dead?1:.84+.28*(s.crashRoll||s.tumble),s.hitPart)
      Object.assign(sim,{dead,dir,rot:new Q(),bend:new Q()})
      sim.advance(root,min(.86,age),cars)
    }else sim.advance(root,min(dt||0,.15),cars)
    sim.last=age
    sim.orient()
    const k=dead?min(1,sim.age*9):min(1,sim.age*11)*(s.tumble?min(1,s.tumble*3):min(1,s.hit*8))
    if(frog)frogPose(sim,rig,k)
    else oxPose(sim,rig,k)
    if(dead&&sim.age>.44){
      const stage=sim.age>.82?2:1
      if(sim.contact!==stage){
        sim.contact=stage
        sim.clearance=settle(root)
      }
      if(frog){
        rig.bones.torso.position.y+=sim.clearance/rig.mesh.scale.y
        for(const side of [-1,1])for(const key of ['hip','knee','ankle','foot'])
          rig.bones[key+side].position.y+=sim.clearance/rig.mesh.scale.y
      }else rig.body.position.y+=sim.clearance
    }
  }
  return {update,reset}
}
