import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster} from 'three'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
import {roadSpecs,seatPose,entrySeat,nearestCar} from '../public/rules.js'
import {transferPlan,transferPose} from '../public/boarding.js'

// Cast against the rendered plate, independently of the gait's height model.
test('all six APC rear seats walk up and down the deployed ramp with planted soles',()=>{
  const p={id:'p1',hp:100,weapon:21,helmet:75,age:0,action:'idle',pitch:0}
  const actor=person(p),car=makeCar('apc'),plate=car.getObjectByName('ramp')
  const soles=['leftSole','rightSole'].map(id=>actor.getObjectByName(id))
  const hips=actor.getObjectByName('hips'),pos=new Vector3(),down=new Vector3(0,-1,0),ray=new Raycaster()
  const offsets=[[0,0],[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]]
  for(const yaw of [0,1.48])for(let seat=2;seat<=7;seat++)for(const out of [false,true]){
    const seats=Array.from({length:8},(_,j)=>j>seat?'npc'+j:null)
    const v={kind:'apc',id:'v',x:0,y:0,z:0,yaw,hp:100,speed:0,seats,mode:true,deploy:1,turret:0,elevation:0}
    const x=(seat%2?-1:1)*.46,z=-roadSpecs.apc.d/2-(out?2.16:.88),c=Math.cos(yaw),s=Math.sin(yaw)
    const foot={x:x*c+z*s,y:0,z:z*c-x*s,yaw:yaw?yaw-2.89:0}
    if(!out){
      assert.equal(nearestCar(foot,[v],[],new Map(),'passenger'),v)
      assert.equal(entrySeat(foot,v,new Map(),'passenger'),seat)
    }
    const plan=transferPlan(v,seat,foot,out,0)
    const initial=out?{...p,...seatPose(v,seat),vehicle:v.id,kind:'apc',seat,action:'drive'}:p
    car.position.copy(v)
    car.rotation.y=yaw
    car.userData.update(v,1,1/60,4)
    car.updateMatrixWorld(true)
    let last
    const contacts=[0,0]
    for(let i=0;i<=(seat===6?181:180);i++){
      const t=i===181?(out?1.12336:.92701):plan.duration*i/180,frame=transferPose(plan,v,t)
      const note='seat '+seat+', out '+out+', yaw '+yaw+', time '+t
      actor.position.copy(frame)
      actor.rotation.y=frame.yaw
      actor.userData.update({...initial,...frame,transfer:plan,transferPose:frame},t,1/60)
      actor.updateMatrixWorld(true)
      const pelvis=hips.getWorldPosition(new Vector3())
      if(last&&i<=180)assert.ok(last.distanceTo(pelvis)<.095,note+' hip jump')
      last=pelvis
      for(const [index,shoe] of soles.entries())for(const [u,w] of offsets){
        shoe.localToWorld(pos.set(u,u?-.5:0,w))
        const y=pos.y
        ray.set(pos.setY(5),down)
        const hit=ray.intersectObject(plate)[0],gap=y-(hit?.point.y??0)
        if(out&&i===180)assert.ok(!hit&&Math.abs(y-(u?.002:.025))<.001,note+' landing')
        if(i===181&&!u&&index===Number(out))assert.ok(hit&&gap>.023&&gap<.03,note+' support')
        if(!hit)continue
        assert.ok(gap>=(u?0:.023),note+' sole '+index+' gap '+gap)
        if(!u&&gap<.03)contacts[index]++
      }
    }
    assert.ok(contacts.every(n=>n>4),'both feet take the load on seat '+seat)
  }
  actor.userData.dispose()
  car.userData.dispose?.()
})
