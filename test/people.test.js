import {swingDuration} from '../public/stance.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Vector3} from 'three'
import {person} from '../public/people.js'
import {strikePeak} from '../public/feedback.js'
import {movePlayer} from '../public/locomotion.js'
import {flyoverX,bridgeHeight} from '../public/map.js'

function player(){
  const m=person({id:'p1'})
  return (action,age,changes={})=>{
    const s={hp:100,speed:0,pitch:0,yaw:0,weapon:0,action,age,...changes}
    m.rotation.y=s.yaw
    m.userData.update(s,age,1/60)
    m.updateMatrixWorld()
    const at=(key,z=0)=>m.getObjectByName(key).localToWorld(new Vector3(0,0,z))
    return {left:at('leftFist'),right:at('rightFist'),head:at('head'),tip:at('held',.585)}
  }
}

test('jab, cross and finishing swing alternate, reach forward and recover',()=>{
  const pose=player(),rest=pose('idle',0)
  const peaks=[0,1,2].map(combo=>pose('punch',strikePeak(0,false,combo),{combo}))
  for(const [i,p] of peaks.entries()){
    const [hand,guard]=i===1?[p.right,p.left]:[p.left,p.right]
    assert.ok(hand.z>.75&&Math.abs(hand.x)<.1&&hand.y>1&&hand.y<1.36)
    assert.ok(guard.z<.4&&guard.y>1.2)
  }
  assert.ok(peaks[2].left.z>peaks[0].left.z+.06)
  assert.ok(pose('punch',.17,{combo:2}).left.x>.12)
  assert.deepEqual(pose('punch',swingDuration(0),{combo:2}),rest)
  const wind=pose('heavy',.08),hit=pose('heavy',strikePeak(0,true,0))
  assert.ok(wind.left.z<rest.left.z&&hit.left.z>peaks[2].left.z)
  assert.deepEqual(pose('heavy',swingDuration(0,true)),rest)
})

test('baton arcs across the forward line and resets without a weapon switch',()=>{
  const pose=player(),baton={weapon:1}
  const rest=pose('idle',0,baton)
  for(const heavy of [false,true]){
    const action=heavy?'heavy':'punch',peak=strikePeak(1,heavy,0)
    const lead=pose(action,peak-.05,baton),hit=pose(action,peak,baton),follow=pose(action,peak+.04,baton)
    assert.ok(lead.tip.x<-.4&&follow.tip.x>.5)
    assert.ok(Math.abs(hit.tip.x)<.1&&hit.tip.z>1.3&&hit.tip.y>.75&&hit.tip.y<1.35)
    assert.deepEqual(pose('idle',0,baton),rest)
    for(let i=0;i<=100*swingDuration(1,heavy);i++)assert.ok(pose(action,i/100,{...baton,crouch:true}).tip.y>.04)
    for(let i=0;i<10;i++)pose('idle',i/60,baton) // let the knees extend
    assert.deepEqual(pose('idle',0,baton),rest)
  }
})

function rig(yaw=0){
  const root=person({id:'p1'}),box=new Box3()
  const node=name=>root.getObjectByName(name)
  const at=name=>root.worldToLocal(node(name).getWorldPosition(new Vector3()))
  let time=0
  return (x=0,z=0,changes={})=>{
    const s={hp:100,speed:Math.hypot(x,z),yaw,pitch:0,weapon:0,action:'walk',age:time,...changes}
    root.rotation.y=s.yaw
    root.position.x+=(x*Math.cos(s.yaw)+z*Math.sin(s.yaw))/60
    root.position.z+=(z*Math.cos(s.yaw)-x*Math.sin(s.yaw))/60
    root.position.y=s.y??0
    const result=root.userData.update(s,time,1/60)
    time+=1/60
    root.updateMatrixWorld(true)
    const sole=side=>box.setFromObject(node(side+'Sole'),true).min.y-root.position.y
    return {...result,l:sole('left'),r:sole('right'),left:at('leftFoot'),right:at('rightFoot'),
      knee:at('rightKnee'),hips:at('hips'),head:at('head'),fist:at('leftFist')}
  }
}

test('rendered soles clear the ground in eight directions, crouch and dodge with alternating contact cues',()=>{
  for(const [x,z,action] of [[0,4.5],[0,-4.5],[4.5,0],[-4.5,0],[0,7.5],
    [5.3,5.3],[-5.3,5.3],[5.3,-5.3],[-5.3,-5.3],[0,0,'crouch'],[0,2.2,'crouch'],[10,0,'dodge']]){
    const update=rig(1.13)
    let steps=0,side=0,peak=0,advance=0
    for(let i=0;i<180;i++){
      const p=update(x,z,{crouch:action==='crouch',action:action??'walk'})
      const low=Math.min(p.l,p.r)
      assert.ok(low>=0&&low<.034,`${x},${z} frame ${i} sole ${low}`)
      assert.ok(p.left.x<p.right.x)
      peak=Math.max(peak,p.l,p.r)
      if(p.step){
        assert.notEqual(p.step,side)
        side=p.step
        const foot=side===1?p.right:p.left
        assert.ok((side===1?p.r:p.l)<.001)
        advance+=(foot.x-side*.117)*x+foot.z*z
        steps++
      }
    }
    if(x||z){
      assert.ok(steps>=8&&steps<=16&&advance>0,`${x},${z} ${steps} contacts, advance ${advance}`)
      assert.ok(peak>.055)
    }else assert.equal(steps,0)
  }
})

test('local travel controls foot placement and torso lean, and turning pivots at rest',()=>{
  const directions=[[0,4.5],[0,-4.5],[4.5,0],[-4.5,0]]
  const [front,back,right,left]=directions.map(([x,z])=>{
    const update=rig(-2.6)
    return Array.from({length:90},()=>update(x,z)).slice(15)
  })
  const mean=(poses,key)=>poses.reduce((total,p)=>total+p.head[key]-p.hips[key],0)/poses.length
  assert.ok(mean(front,'z')>mean(back,'z')+.06)
  assert.ok(mean(right,'x')>mean(left,'x')+.08)
  assert.ok(front.some((p,i)=>p.right.z-back[i].right.z>.54))
  assert.ok(right.some((p,i)=>p.right.x-left[i].right.x>.23))
  const spin=rig()
  const turn=Array.from({length:140},(_,i)=>spin(0,0,{yaw:i/30}))
  assert.ok(turn.some(p=>p.l>.04)&&turn.some(p=>p.r>.04))
  assert.deepEqual(turn.map(p=>p.step).filter(Boolean),[-1,1])
})

test('start, brake, crouch and dodge blend into a planted stance with the fist still free to strike',()=>{
  const update=rig(),idle=update()
  const start=update(0,7.5)
  assert.ok(start.right.distanceTo(idle.right)<.16)
  for(let i=0;i<40;i++)update(0,7.5)
  const stop=update()
  assert.ok(stop.hips.y<idle.hips.y)
  for(let i=0;i<30;i++)assert.equal(update().step,0)
  const crouch=Array.from({length:13},()=>update(0,0,{crouch:true}))
  assert.ok(crouch[0].hips.y>crouch[4].hips.y&&crouch[4].hips.y>crouch[10].hips.y)
  assert.ok(crouch.at(-1).hips.y<.5)
  for(let i=0;i<20;i++)update(10,0,{action:'dodge'})
  for(let i=0;i<30;i++)update()
  const jab=update(0,0,{action:'punch',age:strikePeak(0,false,0)})
  assert.ok(jab.fist.z>.75)
  assert.ok(jab.hips.distanceTo(idle.hips)<.001)
})

test('jump pushes off, tucks through shots and hits, extends, lands once and compresses before standing',()=>{
  const update=rig(),idle=update()
  const air=Array.from({length:42},(_,i)=>{
    const t=i/60
    return update(0,4.5,{airborne:true,vy:6.5-19*t,y:6.5*t-9.5*t*t,
      action:i<15?'jump':i<25?'shoot':'hurt',weapon:2,hit:i===30?.3:0})
  })
  assert.ok(air.every(p=>!p.step&&!p.land&&p.l>=0&&p.r>=0))
  assert.ok(air[0].hips.y<air[5].hips.y)
  assert.ok(air[20].knee.z>idle.knee.z+.2)
  assert.ok(air[20].r>.29&&air[20].l>.16)
  assert.ok(air[40].r<.001&&air[40].l<.001)
  const down=Array.from({length:22},()=>update(0,0,{airborne:false,vy:0}))
  assert.ok(down[0].land>6&&down[0].l<.001&&down[0].r<.001)
  assert.ok(down.slice(1).every(p=>!p.land&&!p.step))
  assert.ok(down[4].hips.y<down[0].hips.y-.08)
  assert.ok(down.at(-1).hips.distanceTo(idle.hips)<.001)
})

test('standing and crouched jumps stay within head clearance through the real flight and landing',()=>{
  const box=new Box3()
  for(const crouch of [false,true])for(const pitch of [-1.45,-.55,0,.55,1.45]){
    const p={id:'p1',x:0,y:0,z:0,yaw:0,hp:100,stamina:100,weapon:0,pitch,crouch}
    const m=person(p),head=m.getObjectByName('head')
    let landings=0
    for(let i=-12;i<70;i++){
      movePlayer(p,{crouch},1/60,[],[],{jump:i===0})
      m.position.copy(p)
      const event=m.userData.update({...p,action:p.airborne?'jump':'idle',age:i/60},i/60,1/60)
      m.updateMatrixWorld(true)
      if(i<0)continue
      if(event.land)landings++
      assert.ok(box.setFromObject(head,true).max.y-p.y<=(crouch?1.52:1.83))
      if(p.airborne)assert.equal(event.step,0)
    }
    assert.equal(landings,1)
  }
})

test('both ramp inclines support the rendered sole edges, including the crest and transverse travel',()=>{
  function check(x,z,vx,vz,yaw,count,height=bridgeHeight){
    const m=person({id:'p1'}),speed=Math.hypot(vx,vz)
    const soles=['leftSole','rightSole'].map(name=>m.getObjectByName(name))
    const pose={hp:100,action:speed?'walk':'idle',pitch:0,yaw,age:0,weapon:0,speed}
    m.rotation.y=yaw
    for(let i=0;i<count;i++){
      const t=i/60
      pose.age=t
      m.position.set(x+vx*t,height(z+vz*t),z+vz*t)
      const {step}=m.userData.update(pose,t,1/60)
      m.updateMatrixWorld(true)
      const lowest=soles.map(sole=>{
        const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]
          .map(([x,z])=>new Vector3(x,-.5,z).applyMatrix4(sole.matrixWorld))
        const gaps=corners.map(p=>p.y-height(p.z))
        if(!speed)assert.ok(gaps.every(gap=>gap>=0&&gap<.001))
        // Include a possible contact between corners at a change of grade.
        corners.forEach((a,j)=>{
          const b=corners[(j+1)%4]
          for(const edge of [-89,-61,61,89]){
            if((a.z-edge)*(b.z-edge)>=0)continue
            const p=a.clone().lerp(b,(edge-a.z)/(b.z-a.z))
            gaps.push(p.y-height(p.z))
          }
        })
        return Math.min(...gaps)
      })
      const low=Math.min(...lowest)
      assert.ok(low>=0&&low<.001,`z=${m.position.z} gap=${low}`)
      if(step)assert.ok(lowest[step===1?1:0]<.001)
    }
  }
  for(const side of [-1,1]){
    for(const yaw of [0,Math.PI/2,Math.PI]){
      check(flyoverX+2,side*75,0,0,yaw,2)
      check(flyoverX+2,side*90,0,-side*4.5,yaw,401)
      check(flyoverX+2,side*60,0,side*4.5,yaw,401)
    }
    check(flyoverX-4,side*75,4.5,0,Math.PI/2,106)
    check(flyoverX+4,side*75,-4.5,0,0,106)
    check(flyoverX+2,side*76,0,side*4.5,0,72,()=>0) // under the ramp
    check(0,side*76,0,side*4.5,0,72,()=>0) // road beside the bridge
  }
})

test('a jump over a ramp preserves the flight gap and reaches the incline without a frame of penetration',()=>{
  for(const side of [-1,1])for(const yaw of [0,Math.PI/2,Math.PI])for(const z of [-1,0,1])for(const crouch of [false,true]){
    const a={id:'p1',hp:100,stamina:100,pitch:0,weapon:0,crouch,x:flyoverX+2,z:75*side,y:bridgeHeight(75),yaw}
    const m=person(a),soles=['leftSole','rightSole'].map(key=>m.getObjectByName(key))
    let landings=0
    for(let i=-15;i<70;i++){
      movePlayer(a,{crouch,z},1/60,[],[],{jump:i===0})
      m.position.copy(a);m.rotation.y=yaw
      const event=m.userData.update({...a,action:a.airborne?'jump':'walk',age:i/60},i/60,1/60)
      m.updateMatrixWorld(true)
      let lowest=Infinity
      for(const sole of soles)for(const x of [-.5,.5])for(const z of [-.5,.5]){
        const p=new Vector3(x,-.5,z).applyMatrix4(sole.matrixWorld)
        lowest=Math.min(lowest,p.y-bridgeHeight(p.z))
      }
      assert.ok(lowest>=0)
      if(a.airborne&&a.y-bridgeHeight(a.z)>.5)assert.ok(lowest>.4)
      if(event.land){
        landings++
        assert.ok(lowest<.001)
      }
    }
    assert.equal(landings,1)
  }
})

test('stagger follows world impact direction for different player headings and clears',()=>{
  const pose=player()
  for(const yaw of [0,1.9,Math.PI]){
    const rest=pose('idle',0,{yaw})
    for(const impact of [0,Math.PI/2,Math.PI,-Math.PI/2]){
      const hit=pose('hurt',.08,{yaw,impact,hit:.28})
      const offset=hit.head.sub(rest.head)
      assert.ok(offset.dot(new Vector3(Math.sin(impact),0,Math.cos(impact)))>.12)
      assert.deepEqual(pose('idle',0,{yaw,impact,hit:0}),rest)
    }
  }
})
