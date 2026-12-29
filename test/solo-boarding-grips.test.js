import {boardingRate as rate} from '../public/boarding.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Matrix4,Vector3} from 'three'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {steeringHands} from '../public/first-person.js'
import {transferPlan,transferPose,doorRemaining,planDriverPull} from '../public/boarding.js'
import {carShell,seatPose,roadSpecs,craftSpecs} from '../public/rules.js'
import {riderGrip,saddle} from '../public/utility-riders.js'
import {lowSeat} from '../public/seat-posture.js'

const player={id:'p1',hp:100,weapon:21,helmet:75,action:'idle',age:0,pitch:0}
const up=new Vector3(0,1,0)
const doorCars=['sedan','patrol','taxi','suv','sport','apex','gt','rally','nova','viper']
function scenario(kind,side,seat,angle,check,ground=0){
  const spec=roadSpecs[kind]??craftSpecs[kind]
  const v={kind,id:'v1',x:0,y:0,z:144,yaw:angle,speed:0,hp:spec.hp,seats:[],steer:0,rpm:0}
  const row=seatPose({...v,x:0,z:0,yaw:0},seat).z
  const foot=new Vector3(side*(spec.w/2+1.25),ground,row).applyAxisAngle(up,angle).add(v)
  foot.yaw=angle-side*Math.PI/2
  const actor=person(player)
  const vehicle=makeCar(kind,3)
  vehicle.position.copy(v)
  vehicle.rotation.y=v.yaw
  const at=name=>actor.getObjectByName(name).getWorldPosition(new Vector3())
  try{
    for(const out of [false,true]){
      const plan=transferPlan(v,seat,foot,out,0),dt=plan.duration/180
      let last
      for(let i=0;i<=180;i++){
        const t=dt*i,frame=transferPose(plan,v,t)
        const phase=frame.phase
        v.boarding=frame
        if(plan.swing!=null)v[side>0?'door1':'door0']=doorRemaining(phase,kind)
        vehicle.userData.update(v,t,dt,3)
        actor.position.copy(frame)
        actor.rotation.y=frame.yaw
        actor.userData.update({...player,...frame,transfer:plan,transferPose:frame},t,dt)
        const joints=['leftFist','rightFist','leftFoot','rightFoot','leftKnee','rightKnee','head'].map(at)
        const info=[kind,side,out?'out':'in',phase.toFixed(4)].join(' ')
        if(last)for(const [j,p] of joints.entries()){
          const distance=p.distanceTo(last[j])
          assert.ok(distance<.199,info+' joint '+j+' jumps '+distance)
        }
        last=joints
        const [left,right,lFoot,rFoot]=joints
        assert.ok(Math.min(lFoot.y,rFoot.y)>.076,info+' sole below road')
        check({info,kind,side,phase,frame,v,vehicle,joints,at,actor,out,left,right,lFoot,rFoot})
      }
    }
  }finally{
    actor.userData.dispose()
    vehicle.userData.dispose?.()
  }
}

test('the outside fist grips the latch before rotation and brings the inner pull back into the door jamb',()=>{
  for(const kind of doorCars)for(const side of [-1,1]){
    const shell=carShell(kind),spec=roadSpecs[kind]
    const endpoint=[],brace=[],hands=steeringHands()
    scenario(kind,side,side===1?0:1,side===1?0:-1.137,({info,phase,vehicle,left,right,at,actor,v,frame,out})=>{
      const hinge=vehicle.getObjectByName(side>0?'door1':'door0')
      const outer=phase>=.218&&phase<=.355
      const inner=phase>=.838&&phase<=.965
      if(kind==='sport'&&phase>=.225&&phase<=.447){
        const fist=actor.getObjectByName(side>0?'rightFist':'leftFist')
        const elbow=hinge.worldToLocal(fist.parent.getWorldPosition(new Vector3()))
        if(outer)assert.ok(side*elbow.x>.125,info+' elbow cut across the opening panel')
        if(Math.abs(elbow.x)<.101)
          assert.ok(elbow.z+shell.doorEnd<shell.doorStart-.073,info+' elbow caught the trailing edge')
      }
      if(outer||inner){
        // Pull centres from the two separate bodywork.js trim meshes.
        // Use the rendered hinge, not the IK target or its predicted angle.
        const h=outer?new Vector3(side*(shell.x-.032),spec.belt-.144,spec.seatZ-.329):
          new Vector3(side*(shell.x-(spec.performance?.211:.15)-.023),spec.belt-.165,
            shell.doorStart+.585*(shell.doorEnd-shell.doorStart))
        hinge.localToWorld(h.sub(hinge.position))
        const distance=Math.min(left.distanceTo(h),right.distanceTo(h))
        assert.ok(distance<(outer?.002:.035),info+' handle separation '+distance)
        hands.root.visible=side===1
        const controls=hands.update(v,phase)
        hands.board(actor,frame)
        const hand=side===1?controls.left.hand:controls.right.hand
        assert.ok(hands.root.visible&&hand.getWorldPosition(new Vector3()).distanceTo(h)<(outer?.002:.035),
          info+' first-person hand releases the pull')
        if(phase<.225)assert.equal(hinge.rotation.y,0)
      }
      const error=Math.abs(phase-.389)
      if(error<(endpoint[+out]?.error??Infinity))endpoint[+out]={height:at('head').y,error}
      // At the pivot the outside boot is planted on the road. Measure
      // in the vehicle frame so a rotated passenger door is covered too.
      const low=lowSeat(kind),delta=Math.abs(phase-(low?.484:.461))
      if(delta<(brace[+out]?.delta??Infinity)){
        const boot=at(side>0?'rightFoot':'leftFoot').sub(v).applyAxisAngle(up,-v.yaw)
        brace[+out]={boot,delta,hip:at('hips').y}
      }
      if(kind==='suv'&&Math.abs(phase-.544)<.002){
        const boot=at(side>0?'leftFoot':'rightFoot').sub(v).applyAxisAngle(up,-v.yaw)
        assert.ok(Math.abs(side*boot.x-spec.w/2)<.09&&boot.y>.442&&boot.y<.541,info+' missed side step')
      }
    })
    assert.equal(endpoint.length,2)
    assert.ok(endpoint.every(p=>p.error<.004),kind+' no sample near landing')
    assert.ok(endpoint[1].height<endpoint[0].height-.025,kind+' does not absorb the landing')
    for(const {boot,delta} of brace){
      assert.ok(delta<.004&&Math.abs(boot.y-.089)<.008,kind+' unweighted support foot')
      assert.ok(Math.abs(boot.x*side-spec.w/2-(lowSeat(kind)?.554:.503))<.024,kind+' narrow stance')
      assert.ok(boot.z-spec.seatZ>.065&&boot.z-spec.seatZ<.22,kind+' misplaced pivot')
    }
    assert.ok(brace[1].hip<brace[0].hip-.037,kind+' missing compression over outside boot')
  }
})

test('both front seats keep the whole outside sole clear of the tyre when pulling the door',()=>{
  const instance=new Matrix4(),tyre=new Box3(),shoe=new Box3()
  for(const kind of doorCars)for(const side of [-1,1]){
    let samples=0
    scenario(kind,side,side===1?0:1,0,({info,phase,vehicle,actor})=>{
      if(phase<.718)return
      const wheel=vehicle.getObjectByName('wheels')
      wheel.updateWorldMatrix(true,false)
      wheel.getMatrixAt(side===1?2:0,instance)
      tyre.setFromBufferAttribute(wheel.geometry.attributes.position)
        .applyMatrix4(instance.premultiply(wheel.matrixWorld))
      const sole=actor.getObjectByName(side===1?'rightSole':'leftSole')
      sole.updateWorldMatrix(true,true)
      shoe.setFromObject(sole,true)
      // Check every rendered sole vertex and the full tyre envelope.
      // A short pedal box may overlap the wheel longitudinally.
      const gap=Math.max(tyre.min.z-shoe.max.z,side===1?tyre.min.x-shoe.max.x:shoe.min.x-tyre.max.x)
      assert.ok(!shoe.isEmpty()&&gap>.02,info+' shoe to tyre gap '+gap)
      samples++
    })
    assert.ok(samples>70,kind+' missing the door pull')
  }
})

test('both grips take the load before the swing and stay attached until the support foot lands',()=>{
  const tail={bike:.26,superbike:.51,naked:.412,dirtbike:.38,cruiser:.392,motogp:.491,hoverbike:.331,maglev:.386,jetski:.446}
  for(const kind of ['bike','superbike','naked','dirtbike','cruiser','motogp','hoverbike','maglev','jetski']){
    for(const side of [-1,1]){
      const feet=[null,null],hips=[]
      scenario(kind,side,0,side*.827,({info,phase,v,left,right,lFoot,rFoot,out,at})=>{
        if(phase>=.37&&phase<=.873){
          for(const d of [-1,1]){
            const target=new Vector3(...riderGrip(v,d)).applyAxisAngle(up,v.yaw).add(seatPose(v,0))
            const gap=(d<0?left:right).distanceTo(target)
            assert.ok(gap<.025,info+' handlebar separation '+gap)
          }
        }
        if(phase>=.335&&phase<=.485){
          const planted=side>0?rFoot:lFoot
          const origin=feet[+out]??=planted
          assert.ok(planted.distanceTo(origin)<.008&&Math.abs(planted.y-.089)<.008,info+' sliding shoe')
        }
        if(Math.abs(phase-.583)<.002){
          const heel=side>0?lFoot:rFoot
          assert.ok(heel.y>seatPose(v,0).y+.113,info+' low swing')
          const z=heel.clone().sub(seatPose(v,0)).applyAxisAngle(up,-v.yaw).z
          assert.ok(Math.abs(z+tail[kind])<.02,info+' misses the rear of the saddle')
        }
        if(Math.abs(phase-.7056)<.002)hips[+out]=at('hips').y
      })
      assert.ok(hips[1]>hips[0]+.021,kind+' dismount lacks the push off the seat')
    }
  }
})

test('a jet ski alongside the quay takes weight in the footwell before leaving the dock',()=>{
  for(const side of [-1,1]){
    let samples=0
    scenario('jetski',side,0,side*.827,({info,phase,v,lFoot,rFoot})=>{
      if(phase<.335||phase>.485)return
      const [x,y]=saddle({...v,seat:0}).foot
      const ankle=(side>0?rFoot:lFoot).clone().sub(seatPose(v,0)).applyAxisAngle(up,-v.yaw)
      assert.ok(Math.abs(side*ankle.x-x)<.008&&Math.abs(ankle.y-.089-y)<.008,info+' missed footwell')
      if(phase<.369)assert.ok(Math.abs((side>0?lFoot:rFoot).y-.609)<.008,info+' missed quay')
      samples++
    },.52)
    assert.ok(samples>48)
  }
})

test('the jetpack webbing follows both hands to the fastener on donning and unloads before release',()=>{
  for(const side of [-1,1]){
    scenario('jetpack',side,0,side*2.05,({info,phase,vehicle,left,right})=>{
      if(phase<.45||phase>.771)return
      const harness=vehicle.children.filter(m=>m.name==='harness')
      assert.equal(harness.length,2)
      const u=Math.min(1,Math.max(0,(phase-.469)/.256))
      const down=u*u*(3-2*u)
      for(const m of harness){
        const d=Math.sign(m.position.x)
        const web=m.localToWorld(new Vector3(d*(.01-.05*down),1.291-.402*down,.5+.019*down))
        const distance=(d<0?left:right).distanceTo(web)
        assert.ok(distance<.017,info+' strap separation '+distance)
        if(phase>.725)assert.ok(Math.abs(m.rotation.y)<1e-6,info+' buckle')
      }
    })
  }
})

test('a braced pull reaches high work cabs and low buckets without scaling the forearms',()=>{
  const actor=person(player)
  const hands=['leftFist','rightFist'].map(name=>actor.getObjectByName(name))
  try{
    for(const [kind,limit] of [['excavator',.045],['semi',.035],['sport',.04],['superbike',.125],['dirtbike',.16]]){
      const v={kind,id:'v1',x:0,y:0,z:144,yaw:.61,speed:0,hp:100,seats:['n1']}
      const foot=new Vector3(roadSpecs[kind].w/2+1.25,0,0).applyAxisAngle(up,v.yaw).add(v)
      foot.yaw=v.yaw-Math.PI/2
      const plan=planDriverPull(transferPlan(v,0,foot,false,0),v,'n1')
      plan.retreat=1.55
      for(let i=24;i<=67;i++){
        const t=plan.approachTime+(1.8/rate)*i/100
        const frame=transferPose(plan,v,t)
        actor.position.copy(frame)
        actor.rotation.y=frame.yaw
        actor.userData.update({...player,...frame,transfer:plan,transferPose:frame},t,.018)
        const [left,right]=hands.map(hand=>{
          const p=hand.getWorldPosition(new Vector3())
          const forearm=p.distanceTo(hand.parent.getWorldPosition(new Vector3()))
          assert.ok(Math.abs(forearm-.288)<1e-6)
          return p
        })
        const gap=left.lerp(right,.5).distanceTo(frame.pullTarget)
        assert.ok(gap<limit,kind+' pull gap '+gap+' at '+i)
      }
    }
  }finally{
    actor.userData.dispose()
  }
})
