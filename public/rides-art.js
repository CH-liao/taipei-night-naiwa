import {wheel,rideLabels,rides,ridePose,wheelAngle,trackTop} from './rides.js'
import * as T from 'three'
const blue=0x61eeff,gold=0xffbb55,white=0xffedc6,slate=0x29424f,trim=0xb7c5c9
const sides=[-1,1],turn=Math.PI*2

// Bind the same reusable parts to a small number of moving reference frames.
// Instance counts and colors stay fixed. Only transforms change each tick.
function machinery(id,{shared,group,animate}){
  const frames=[],parts=new Map()
  const body=shared.wall,lit=shared.glow
  const glass=shared.glass??=new T.MeshBasicMaterial({transparent:true,opacity:.42,depthWrite:false})
  const temp=new T.Matrix4(),rotation=new T.Euler(0,0,0,'YXZ'),size=new T.Vector3()
  function frame(pose){
    const basis=new T.Matrix4()
    frames.push(t=>{
      const p=pose(t)
      basis.makeRotationFromEuler(rotation.set(-p.pitch,p.yaw,p.roll)).setPosition(p.x,p.y,p.z)
    })
    return (mat,x,y,z,w,h,d,color,spin=0)=>{
      if(!parts.has(mat))parts.set(mat,[])
      const local=new T.Matrix4().makeRotationZ(spin).scale(size.set(w,h,d)).setPosition(x,y,z)
      parts.get(mat).push({basis,local,color})
    }
  }
  if(id==='wheel'){
    const ring=frame(t=>({x:wheel.x,y:wheel.y,z:wheel.z,yaw:0,pitch:0,roll:wheelAngle(t)}))
    const steps=wheel.seats*3,da=turn/steps
    for(let i=0;i<steps;i++){
      const u=i*da,mid=u+da*.5,r=wheel.r*Math.cos(da*.5),len=2*wheel.r*Math.sin(da*.5)
      const x=Math.sin(mid)*r,y=-Math.cos(mid)*r
      for(const side of sides){
        ring(body,x,y,1.56*side,len+.046,.337,.22,trim,mid)
        ring(lit,x,y,1.69*side,len-.1,.179,.069,i%4===0?gold:blue,mid)
        if(i%3===0){
          const x=Math.sin(u)*wheel.r*.5,y=-Math.cos(u)*wheel.r*.5
          ring(body,x,y,1.55*side,.158,wheel.r,.155,slate,u)
          ring(lit,x,y,1.644*side,.073,wheel.r-.23,.051,i%2?blue:white,u)
        }
      }
      // Triangular inner brace returns each hub spoke to the next rim joint.
      if(i%3===0){
        const r=(wheel.r-1.82)*Math.cos(da*1.5),a=u+da*1.5
        ring(body,wheel.r*Math.sin(u),-wheel.r*Math.cos(u),0,.282,.24,3.34,slate)
        for(const s of sides){
          ring(body,r*Math.sin(a),-r*Math.cos(a),s*1.549,2*(wheel.r-1.82)*Math.sin(da*1.5)+.13,.275,.24,trim,a)
          ring(body,(wheel.r-.92)*Math.sin(u),-(wheel.r-.92)*Math.cos(u),s*1.549,.147,1.84,.155,slate,u)
        }
      }
    }
    for(let seat=0;seat<wheel.seats;seat++){
      // The cabin pendulum pivots at its roof. Its body remains level.
      const pod=frame(t=>ridePose(id,t,seat)),accent=seat%3===0?gold:blue
      pod(body,0,-.107,0,2.91,.214,2.54,slate)
      pod(body,0,2.306,0,2.83,.167,2.43,slate)
      pod(body,0,2.467,0,.38,.191,.41,trim)
      pod(glass,0,1.25,0,2.716,1.946,2.34,0x86d8ee)
      pod(body,0,.235,-.531,2.52,.47,.684,0x466472)
      for(const k of sides){
        pod(lit,0,2.204,k*1.198,2.87,.105,.089,accent)
        pod(lit,0,.144,k*1.174,2.836,.272,.142,accent)
        for(const j of sides)pod(body,j*1.351,1.229,k*1.146,.074,2.072,.082,trim)
      }
    }
  }else if(id==='coaster'){
    for(let seat=0;seat<4;seat++){
      const car=frame(t=>ridePose(id,t,seat)),accent=seat===0?gold:blue
      car(body,0,-.143,0,2.32,.286,3.07,slate)
      car(body,0,.236,-.58,1.52,.472,.832,0xac482c)
      car(body,0,.813,-.945,1.49,1.377,.22,slate)
      car(body,0,.378,1.165,2.23,.732,.48,trim)
      car(lit,0,.536,1.435,1.93,.111,.08,accent)
      car(glass,0,.957,1.136,2.024,.44,.143,0xa0e6ff)
      for(const s of sides){
        car(body,s*1.025,.331,0,.21,.662,2.97,trim)
        car(lit,s*1.128,.402,0,.097,.149,2.88,accent)
        car(body,s*.789,-.381,0,.234,.193,2.75,0x0e2731)
        car(lit,s*.789,-.478,0,.222,.063,2.67,blue)
        car(body,s*.573,.89,-.063,.091,.131,1.477,0xecaa4b)
      }
    }
  }else{
    const car=frame(t=>ridePose('drop',t))
    car(body,0,-.178,0,5.56,.356,2.27,slate)
    car(body,0,1.02,-1.026,5.33,2.34,.34,trim)
    car(lit,0,.012,1.098,5.53,.115,.121,gold)
    car(body,0,2.298,-.115,5.61,.14,2.32,slate)
    car(lit,0,2.219,.988,5.65,.123,.195,blue)
    for(const k of [-1,0,1]){
      const x=k*1.66
      car(body,x,.242,-.44,1.41,.484,.793,0x354a5e)
      car(body,x,1.22,-.776,1.397,1.566,.21,slate)
      car(body,x,.91,.526,1.43,.121,.134,gold)
      for(const s of sides)car(body,x+s*.658,.91,-.099,.119,.135,1.191,gold)
    }
  }
  // Track moving bounds even while the rig is asleep. The train's outer
  // car centres are 4.83 m along the track from its midpoint. Another
  // 3 m encloses every car corner at any pitch and bank.
  const bounds=id==='wheel'?new T.Sphere(new T.Vector3(wheel.x,wheel.y,wheel.z),24):
    new T.Sphere(new T.Vector3(),id==='coaster'?8:3.6)
  const batches=[]
  for(const [material,items] of parts){
    const mesh=new T.InstancedMesh(shared.cube,material,items.length),color=new T.Color()
    mesh.name='park-'+id
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for(const [i,item] of items.entries())mesh.setColorAt(i,color.setHex(item.color))
    mesh.boundingSphere=bounds
    batches.push({mesh,items})
    group.add(mesh)
  }
  function tick(t,view,rear){
    if(id!=='wheel'){
      const p=ridePose(id,t,1.5)
      bounds.center.set(p.x,p.y+(id==='drop'?1:0),p.z)
    }
    if(view&&!view.intersectsSphere(bounds)&&!rear?.intersectsSphere(bounds))return
    for(const update of frames)update(t)
    for(const {mesh,items} of batches){
      for(let i=0;i<items.length;i++){
        const {basis,local}=items[i]
        mesh.setMatrixAt(i,temp.multiplyMatrices(basis,local))
      }
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  tick(0)
  animate(tick)
}

export function drawRides(a,kit){
  const {x,y,z,id}=a,{light,quad,box,beam,trackBox,panel,moving}=kit
  if(id==='arch'||id==='portal'){
    const {w}=a,tone=id==='arch'?gold:blue
    for(const s of sides){
      panel(x,8.82,z+s*.744,w+.56,2.03,rideLabels[3],s>0?0:Math.PI,'blue')
      for(const h of [7.62,9.98])light(x,h,z+s*.758,w+1.42,.113,.05,tone)
      const u=x+w*s/2
      light(u,3.83,z,.77,7.51,.17,tone)
      for(const k of sides){
        light(u,4.71,z+k*.623,.27,5.54,.055,tone)
        for(let i=0;i<4;i++)light(u,.42+.32*i,z+k*.623,.61,.14,.06,i%2?white:tone)
      }
      moving(x,7.79,z+s*.779,2.15,.116,.041,white,w*.41,3.62,s*1.8)
    }
    return
  }
  if(id==='lantern'){
    const tint=a.phase===0?gold:blue
    // Inlaid strips and terrazzo tree wells are flush with the flat plaza.
    quad(x,z,10.82,3.48,.015,0x31515c)
    for(const k of sides){
      quad(x,z+1.66*k,10.8,.08,.023,tint)
      quad(x+k*3.7,z,2.67,2.67,.024,0x274344)
      light(x+.286*k,2.85,z,.042,5.51,.107,tint)
      light(x,4.58,z+.291*k,.44,2.26,.036,tint)
      for(let i=0;i<4;i++)light(x,4.04+.31*i,z+k*.319,.48,.05,.047,white)
    }
    return
  }
  if(id==='track'){
    const {start,end,rail}=a
    const dx=end.x-start.x,dz=end.z-start.z,dy=end.y-start.y
    const pitch=-Math.atan2(dy,Math.hypot(dx,dz)),yaw=Math.atan2(dx,dz)
    const length=Math.hypot(dx,dy,dz)+.035
    // Vertical end planes match the same four oriented corners as the
    // collision prism. Neighbouring sections hide the cut ends.
    const top=rail.rim.map(([u,v])=>[u,trackTop(rail,u,v),v])
    const bottom=top.map(([u,h,v])=>[u,h-rail.track.h,v])
    const skin=(a,b,c,d,tint)=>{kit.tri(a,b,c,tint);kit.tri(a,c,d,tint)}
    skin(top[0],top[1],top[2],top[3],slate)
    skin(bottom[3],bottom[2],bottom[1],bottom[0],slate)
    for(const i of [1,3]){
      const k=(i+1)%4
      skin(top[i],bottom[i],bottom[k],top[k],trim)
    }
    for(const k of sides){
      const u=x+k*Math.cos(yaw)*.915,v=z-k*Math.sin(yaw)*.915
      trackBox(u,y+.046,v,.192,.142,length,trim,pitch,yaw)
      trackBox(u,y+.124,v,.124,.08,length-.087,a.i%6?blue:gold,pitch,yaw,true)
    }
    return
  }
  if(id==='support'){
    light(x,y*.5,z,.968,y*.9,.176,0x78cedc)
    box(x,y-.11,z,1.19,.236,1.19,trim)
    light(x,.275,z,.957,.192,.957,gold)
    return
  }
  if(id==='wheel'||id==='drop'){
    // The wheel has only 14.4 m from its gate to the fountain's outer
    // kerb. Start at the end of the 4.13 m entry apron and keep both
    // halos, the joint strips and guide lights entirely on the new pad.
    const pad=id==='wheel'
      ? {tint:blue,centre:z+9.13,w:21.2,d:10,radii:[3.08,4.27],joints:4,jointLength:9.2,
        lane:5.04,guideZ:z+9.13,guideLength:9.66,lamps:6,spacing:1.65,lampLength:1.02}
      : {tint:gold,centre:z+21,w:34,d:34,radii:[10,13.6],joints:8,jointLength:31,
        lane:4,guideZ:z+22,guideLength:35,lamps:12,spacing:2.68,lampLength:1.72}
    const {centre,tint,radii}=pad
    quad(x,centre,pad.w,pad.d,.005,0x334957)
    for(let j=0;j<48;j++){
      const u=j*turn/48,s=Math.sin(u),c=Math.cos(u)
      for(const r of radii){
        trackBox(x+r*s,.021,centre+r*c,2*r*Math.sin(Math.PI/48)-.07,.014,j%6?.117:.47,
          j%6?tint:white,0,u,true)
      }
    }
    for(const k of sides){
      const u=x+k*pad.lane
      quad(u,pad.guideZ,.45,pad.guideLength,.023,0x233447)
      for(let j=0;j<pad.lamps;j++){
        light(u,.038,z+5+j*pad.spacing,.123,.024,pad.lampLength,j%4?tint:white)
      }
      for(let i=0;i<pad.joints;i++)quad(x+k*(6+i*1.24),centre,.056,pad.jointLength,.013,0x688087)
    }
  }
  const index=rides.findIndex(b=>b.id===id)
  const color=index===2?gold:blue
  panel(x,5.115,z+.226,9.01,1.202,rideLabels[index],0,index===2?'gold':'blue')
  panel(x,5.115,z-.226,9.01,1.202,rideLabels[index],Math.PI,index===2?'gold':'blue')
  quad(x,z+1.53,10.51,5.2,.007,0x3e5961)
  for(const k of sides){
    moving(x,4.55,z+k*.237,.76,.078,.051,white,4.05,2.82,k*Math.PI/2)
    light(x+k*4.464,2.218,z+.188,.081,4.39,.052,color)
    for(let i=0;i<6;i++)quad(x+k*2.553,z+.115+i*.718,2.8,.091,.022,color)
  }
  if(id==='wheel'){
    for(const k of sides){
      for(const s of sides){
        const z=wheel.z+k*3.6
        beam(x+s*13,1,x+s*.75,21.23,z,.644,trim)
        beam(x+s*13,1,x+s*.75,21.23,z+k*.388,.127,blue)
        box(x+s*13,.867,z,2.96,.122,2.57,trim)
        light(x+s*13,.692,z,2.96,.096,2.57,gold)
      }
      light(x,wheel.y,wheel.z+k*4.451,2.24,2.25,.093,gold)
    }
  }else if(id==='drop'){
    for(const s of sides){
      light(x+s*1.735,16,-844,.113,32,3.432,blue)
      light(x+s*1.844,16,-841.997,.129,32,.08,gold)
      for(let i=0;i<15;i++)box(x,1+i*2.135,-844+s*1.71,3.52,.136,.08,trim)
      light(x,33,-844+s*2.766,6.83,.19,.135,gold)
    }
    for(let i=0;i<15;i++)beam(x-1.58,1+i*2.135,x+1.58,3.135+i*2.135,-842.258,.175,trim)
  }
  machinery(id,kit)
}
