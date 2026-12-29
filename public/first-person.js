import {saddle,riderGrip} from './utility-riders.js'
import {lowSeat,seatedGrip,steeringRoll,shiftPull,shiftStyle,driverGrip} from './seat-posture.js'
import * as T from 'three'
import {objectModel} from './people.js'
import {fleetSpecs,vehiclePose,isThrowable,throwCount} from './rules.js'
import {categoryOf} from './arsenal.js'
import {upperStance,barrelLengths,drawClock,heldClip,supportPoint} from './stance.js'
import {oxFur} from './ox-coat.js'
import {frogParts} from './shape.js'

const {smoothstep,lerp,clamp}=T.MathUtils
const {PI,sin,cos,max,min}=Math
const up=new T.Vector3(0,1,0),neutral={lean:0,twist:0,tilt:0}
const horn=new T.MeshStandardMaterial({vertexColors:true,roughness:.62})
horn.name='ox-apricot-hoof'
// Weld the shading of the U seam without losing the UV wrap.
function finishShape(g,count){
  g.computeVertexNormals()
  const n=g.attributes.normal
  for(let i=0;i<n.count;i+=count+1){
    const v=new T.Vector3().fromBufferAttribute(n,i).add(new T.Vector3().fromBufferAttribute(n,i+count)).normalize()
    for(const j of [i,i+count])n.setXYZ(j,v.x,v.y,v.z)
  }
  return g
}
// Each palm is one closed surface. The cleft deepens only towards
// the tips so the two rounded toes stay joined at the wrist.
function hoofShape(){
  const count=48,g=new T.SphereGeometry(1,count,44),p=g.attributes.position,tones=[]
  const shade=new T.Color(0xac6440),base=new T.Color(0xffc699),tip=new T.Color(0xffe2bb)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),edge=Math.abs(y)
    const front=smoothstep(-z,-.85,.86)
    const groove=(.42+.58*front)*Math.exp(-edge*18)
    const r=1+.12*sin(edge*PI)-.25*groove
    p.setXYZ(i,x*.058*r,y*.069,z*.064*r+.014*groove*front)
    const color=base.clone().lerp(tip,.48*front+.14*(1+y)).lerp(shade,.91*groove+.13*(1-front))
    tones.push(color.r,color.g,color.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  finishShape(g,count)
  const n=g.attributes.normal
  for(let i=0;i<=count;i++){
    n.setXYZ(i,0,1,0)
    n.setXYZ(n.count-1-i,0,-1,0)
  }
  return g
}

// Shoulder to wrist follows local +Y. Wrap the common coat texture
// once around the arm and comb it along decreasing V towards the hoof.
function forelegShape(){
  const g=new T.BufferGeometry(),pos=[],uv=[],tones=[],idx=[]
  const rings=[[-.50,.012],[-.48,.055],[-.44,.077],[-.37,.082],[-.18,.081],[.04,.074],[.23,.062],
    [.31,.058],[.36,.059],[.40,.056],[.434,.049],[.465,.036],[.48,.014]]
  const count=96
  for(const [j,[y,r]] of rings.entries())for(let i=0;i<=count;i++){
    const u=i/count,a=u*2*PI
    const tuft=.53*sin(27*a)+.28*sin(14*a+.7)+.19*sin(9*a+2.6)
    const end=smoothstep(y,.21,.44)
    const radius=r+.00085*sin(a*5-y*3)+(.0007+.0019*end)*tuft
    const tone=.96+.03*tuft-.13*end
    pos.push(radius*cos(a),y+end*.017*tuft*(1-smoothstep(y,.435,.48)),radius*sin(a))
    uv.push(u,.5-y)
    tones.push(tone,tone,tone)
    if(i&&j){
      const b=pos.length/3-1,c=b-count-1
      idx.push(c-1,b-1,c,c,b-1,b)
    }
  }
  // The cabin camera can look almost straight down at the proximal end.
  const end=(rings.length-1)*(count+1)
  for(let i=1;i<count-1;i++)idx.push(0,i,i+1,end,end+i+1,end+i)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  g.setIndex(idx)
  return finishShape(g,count)
}
const palm=hoofShape(),drivingPalm=palm.clone().rotateY(PI),leg=forelegShape()
// Highest sight line in local weapon space. This keeps the centre free,
// including during recoil, without reducing world or viewmodel FOV.
const sightHeight=[0,0,.173,.173,.173,.173,.274,0,0,0,0,.173,.173,.226,.226,.226,.226,.274,.274,.264,.226,.226]

function arm(parent,d,driving=false){
  const hand=new T.Mesh(driving?drivingPalm:palm,horn),forearm=new T.Mesh(leg,oxFur()),axis=new T.Vector3()
  parent.add(hand,forearm)
  const reach=(from,to,roll)=>{
    hand.position.copy(to)
    hand.rotation.set(-.19,d*.18,roll)
    axis.subVectors(to,from)
    forearm.position.lerpVectors(from,to,.5)
    forearm.scale.y=axis.length()
    forearm.quaternion.setFromUnitVectors(up,axis.normalize())
  }
  return {hand,forearm,reach}
}

// A separate short-frustum lens keeps the hands out of the street depth
// buffer. Both perspectives consume the same attack, draw and reload clocks.
export function firstPersonKit(){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.012,4)
  const key=new T.DirectionalLight(0xfff3e9,2.21)
  key.position.set(-1,3,2)
  const rim=new T.DirectionalLight(0xffeccb,.64)
  rim.position.set(2,1,-2)
  scene.add(new T.HemisphereLight(0xf1f5ff,0xc9b3a0,1.61),key,rim)
  const left=arm(scene,-1),right=arm(scene,1)
  const a=new T.Vector3(),b=new T.Vector3(),hand=new T.Vector3()
  const tools=new Map()
  const flare=new T.Mesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial({color:0xffde77}))
  const drawState=drawClock()
  let k,tool,clip,raised=0,lit=0,pace=0,running=0,sway=0,lift=0,brace=0
  function update(s,t,dt,aspect,flash){
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix()}
    const gun=barrelLengths[s.weapon],toss=isThrowable(s.weapon),age=s.age||0
    if(s.weapon!==k){
      k=s.weapon
      if(tool)scene.remove(tool)
      if(k&&!tools.has(k)){
        const model=objectModel(k,!!gun)
        tools.set(k,model)
      }
      tool=tools.get(k)
      clip=tool?.getObjectByName('magazine')
      if(tool)scene.add(tool)
      if(gun)tool.add(flare)
      lit=brace=0
    }
    const mag=gun&&heldClip(s),change=mag?.carry||0
    const stance=upperStance(s,neutral,toss,change)
    const {wind,strike,follow,recoil,guarded,charge,cast,through}=stance
    const reach=max(.55,min(1,aspect))
    const low=drawState(s,t)
    const wall=gun?1-smoothstep(s.muzzleGap??10,.25,gun+.71):0
    // Match the shoulder's raise time even when aim changes on a shot.
    raised=clamp(raised+(s.aim&&gun&&!s.reload?1:-1)*dt/.145,0,1)
    const focus=smoothstep(raised,0,1)
    const phase=(s.gaitPhase??t*1.53)*2*PI
    const blend=1-Math.exp(-24*dt)
    pace=lerp(pace,s.airborne?0:smoothstep(s.speed||0,0,3.75),blend)
    running=lerp(running,s.airborne?0:smoothstep(s.speed||0,4.5,7.5),blend)
    const land=(s.stride?.[7]||0)*.01*(1-smoothstep((s.stride?.[6]??500)*.001,.025,.23))
    const bob=pace*(1-.75*focus)
    lift=lerp(lift,bob*.01*sin(phase*2)-.025*land+(s.airborne?.013*clamp((s.vy||0)/6,-1,1):0),blend)
    sway=lerp(sway,bob*.014*sin(phase),blend)
    a.set(.305*reach,-.46,-.02);b.set(-.31*reach,-.43,-.06)
    if(gun){
      const r=focus*(1-wall),spin=k===19?s.spin||0:0
      // Keep the sprinting arms raised across the burst, even outside ADS.
      // A shot never moves the camera, the aiming ray or the player's feet.
      const shooting=s.action==='shoot'&&!s.reload?1-smoothstep(age,.13,.28):0
      brace=lerp(brace,shooting,1-Math.exp(-dt*(shooting>brace?27:12)))
      const run=running*(1-r)*(1-change)*(1-brace)
      const fold=max(wall,low)
      const x=(.177-.158*r+.065*change+.024*fold+(k===19?.048:0))*reach+sway
      const y=-sightHeight[k]-.085+.024*r-.14*fold-.035*run+.012*recoil+lift+.003*sin(t*2.79)
      const z=-(categoryOf(k)===1?.523:k===20?.612:.551)-.042*r+.072*recoil+.046*fold-.225*change
      const grip=tool.position.set(x,y+.003*spin*sin(age*78),z)
      tool.rotation.set(.023-.079*recoil+.97*fold+.35*run-.103*change+.012*bob*sin(phase*2),
        PI+.154*(1-r)+.014*r+.18*change+.25*run,-.37*change-.043*recoil-.22*run-.022*bob*sin(phase),'YXZ')
      tool.userData.animate(s,mag,dt)
      // A long barrel can rise above its rear sight under recoil. Constrain
      // the viewmodel only. No camera kick, ray offset or FOV change.
      const top=k===19?.216:k===20?.175:k===21?.169:.137
      grip.y=min(grip.y,-top-.019+min(0,sin(tool.rotation.x))*gun)
      const support=supportPoint(mag)
      hand.set(-.019,-.015,.002).applyQuaternion(tool.quaternion).add(grip)
      right.reach(a,hand,.02-.37*change)
      hand.set(support.x,support.y,support.z).applyQuaternion(tool.quaternion).add(grip)
      left.reach(b,hand,.4+mag.reach*.38)
      lit=flash?.weapon===k?.046:max(0,lit-dt)
      flare.visible=lit>0&&wall<.72
      tool.userData.tip(flare.position)
      flare.position.z+=.036
      const flashSize=k===20?1.8:k===12?.39:k===19?1.26:1
      flare.scale.set(.036,.041,.114).multiplyScalar(flashSize*min(1,lit*36))
      flare.rotation.z=t*87
    }else{
      const mixed=stance.side===1
      for(const side of [-1,1]){
        const extend=(side===-1)===mixed?strike:0
        const guard=guarded?.07:0
        const x=.189*reach*(1-extend*.67)
        hand.set(side*x+sway,-.173+guard+lift+.073*extend-.18*low,-.389-.36*extend+.087*wind)
        if(side===1&&toss)hand.set((.177+.075*charge-.044*cast)*reach+sway,-.209+.064*charge+.08*cast-.031*through+lift-.18*low,-.43+.115*charge-.32*cast)
        const limb=side===1?right:left
        limb.reach(side===1?a:b,hand,-side*(.37+extend*.66))
      }
      if(tool){
        tool.position.copy(right.hand.position)
        tool.visible=!toss||(!s.inventory||throwCount(s)>0)&&(!stance.released||age>.364)
        if(toss){
          tool.position.y+=k===23?-.028:k===22?.011:.058
          tool.position.z-=.038
          tool.rotation.set(charge*.71,.1,-.35)
        }else{
          const swing=k===9?.29:k===10?.082:.17
          tool.rotation.set(-.99+.79*strike-.36*wind+.54*follow,PI+swing+.55*follow,-.04)
        }
      }
    }
    return {tool,clip,flare,stance,left,right}
  }
  function render(renderer){
    const clear=renderer.autoClear
    renderer.autoClear=false
    try{renderer.clearDepth();renderer.render(scene,camera)}
    finally{renderer.autoClear=clear}
  }
  return {scene,camera,update,render}
}

export function steeringHands(){
  const root=new T.Group(),left=arm(root,-1,true),right=arm(root,1,true)
  const stripe=new T.Mesh(new T.BoxGeometry(.027,.044,.046),new T.MeshStandardMaterial({color:0xffb33c}))
  root.add(stripe)
  const a=new T.Vector3(),b=new T.Vector3()
  const pull=shiftPull()
  function update(v,t=performance.now()*.001){
    const fit=saddle(v),{seatZ=v.kind==='bike'?.28:0,seatY,seatX:offset=fit?0:.49,seatOffsets}=fleetSpecs[v.kind]
    const seatX=seatOffsets?.[0]?.[0]??offset,{pitch,lean}=vehiclePose(v)
    root.position.copy(v)
    root.rotation.set(pitch,v.yaw,lean,'YXZ')
    const low=lowSeat(v.kind),turn=low?.craft?0:steeringRoll(v,false)
    function rim(angle){
      const y=.19*sin(angle)
      return b.set(seatX+.19*cos(angle),seatY+(low?.y??.71)+y*cos(.361),seatZ+(low?.z??.45)+y*sin(.361))
    }
    stripe.visible=!fit&&!low?.craft&&!['gt1','f1','tank','excavator'].includes(v.kind)
    stripe.position.copy(rim(PI/2+turn))
    stripe.rotation.z=turn
    const shift=pull(v,t),style=shiftStyle(v.kind)
    for(const d of [-1,1]){
      const side=d===1?left:right
      a.set(seatX+d*.24,seatY+.436,seatZ+.048)
      if(low){
        const [x,y,z]=seatedGrip(low,d,turn)
        a.set(seatX+d*.24,seatY+low.hip+.30*cos(low.lean),seatZ+.30*sin(low.lean))
        side.reach(a,b.set(seatX+x,seatY+y,seatZ+z),turn+d*.13)
        side.hand.rotation.x-=.25*max(0,d*shift)
        continue
      }
      if(fit){
        const [x,y,z]=riderGrip(v,d)
        a.set(seatX+d*.216,seatY+fit.hip+.26,seatZ+fit.lean*.29)
        side.reach(a,b.set(seatX+x,seatY+y,seatZ+z),turn+d*.19)
        if(style==='clutch')side.hand.rotation.x+=d>0?-.35*Math.abs(shift):-.21*shift
        continue
      }
      if(style){
        const [x,y,z]=driverGrip(v.kind,d,turn,shift)
        const release=d<0?min(1,Math.abs(shift)*1.8):0
        if(style==='stick'){
          a.x-=.125*release
          a.z-=.116*release
        }
        side.reach(a,b.set(seatX+x,seatY+y,seatZ+z),turn*(1-release)+d*.13)
        side.hand.rotation.x-=.37*release
        continue
      }
      side.reach(a,rim((d===1?.265:PI-.265)+turn),turn+d*.13)
      side.hand.rotation.x-=.25*max(0,d*shift)
    }
    return {left,right}
  }
  // The local body is hidden in helmet view. Keep each sleeve rooted
  // below the lens, including when the real elbow rises above the sill.
  // The wrists blend into the two steering grips as the rider settles.
  const start=new T.Vector3(),chest=new T.Vector3(),grip=new T.Vector3(),normal=new T.Vector3()
  const offset=new T.Vector3(),slide=new T.Vector3()
  function board(model,frame,camera,driver){
    const controls=root.visible
    // Keep the hands on the inner pull until the door has latched.
    const closing=frame.style==='door'&&!frame.access&&frame.doorAngle!=null
    const settled=controls?T.MathUtils.smoothstep(frame.phase,closing?.966:.87,closing?1:.945):0
    if(settled===1||!controls&&frame.phase>(closing?.999:.944))return
    if(!controls){
      root.position.copy(model.position)
      root.quaternion.copy(model.quaternion)
      stripe.visible=false
    }
    root.visible=true
    const wrists=model.userData.wrists??=[model.getObjectByName('leftFist'),model.getObjectByName('rightFist')]
    let parts
    const grab=camera&&driver?smoothstep(frame.pull,.035,.209)*(1-smoothstep(frame.pull,.691,.834)):0
    if(grab){
      // Follow the visible side of the driver's jacket as it rotates.
      // Using the centre of the torso can bury the hand behind the mesh.
      parts=frogParts({vehicle:true,kind:driver.kind,hp:100,seat:0,action:'drive',age:0,dragPose:driver})
        .filter(p=>p.part==='arm'||p.part==='body')
      chest.copy(parts[0]).applyAxisAngle(up,driver.yaw).add(driver)
      normal.subVectors(camera.position,chest).setY(0).normalize()
    }
    for(const [i,wrist] of wrists.entries()){
      const side=i?left:right
      const direction=i?-1:1
      if(camera)root.worldToLocal(camera.localToWorld(a.set(direction*.252,-.33,.045)))
      else root.worldToLocal(wrist.parent.getWorldPosition(a))
      root.worldToLocal(wrist.getWorldPosition(b))
      if(grab){
        grip.set(direction*.133*normal.z,.058-direction*.014,-direction*.133*normal.x)
          .addScaledVector(normal,.329).add(chest)
        // Catch a raised arm before reaching the jacket. Fade the edge
        // of each contact so a glancing touch cannot snap the wrist.
        let clearance=0
        slide.set(0,0,0)
        for(const p of parts){
          offset.copy(p).applyAxisAngle(up,driver.yaw).add(driver).sub(grip)
          const depth=offset.dot(normal),r=max(p.rx,p.rz)+.056
          const cross=Math.sqrt(max(0,offset.lengthSq()-depth*depth))
          if(cross>=r*1.48)continue
          const front=depth+Math.sqrt(max(.05*r*r,r*r-cross*cross))
          const edge=smoothstep(cross,r*.83,r*1.48),reach=front*(1-edge)
          if(reach>clearance){
            clearance=reach
            // Follow a glancing elbow a few centimetres sideways.
            const shift=p.part==='arm' ? .18*edge*(1-edge)*smoothstep(reach,0,.038) : 0
            slide.copy(offset).addScaledVector(normal,-depth).normalize().multiplyScalar(shift)
          }
        }
        grip.addScaledVector(normal,clearance).add(slide)
        b.lerp(root.worldToLocal(grip),grab)
      }
      if(settled){
        start.copy(side.forearm.position).multiplyScalar(2).sub(side.hand.position)
        a.lerp(start,settled)
        b.lerp(side.hand.position,settled)
      }
      side.reach(a,b,lerp(i?.14:-.14,side.hand.rotation.z,settled))
    }
  }
  return {root,update,board}
}
