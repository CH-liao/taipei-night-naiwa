import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Vector3} from 'three'
import {makeCar,warmCar} from '../public/cars.js'
import {roadSpecs} from '../public/rules.js'
import {steeringHands} from '../public/first-person.js'

const kinds=['apex','sport','viper','nova','rally','gt','gt1','f1','sedan','patrol','taxi','suv','bike']
const state=kind=>({kind,id:'v',x:0,y:0,z:0,yaw:0,hp:roadSpecs[kind].hp,seats:['p1'],speed:30,
  braking:0,gearIndex:2,motorRpm:4100,ignition:true,broken:0})
function disposed(mesh){
  let released=false
  mesh.addEventListener('dispose',()=>{released=true})
  return ()=>assert.ok(released)
}

for(const kind of kinds)test(kind+' · a side impact folds only that mirror and repair clears scores',()=>{
  const original=warmCar(kind),model=makeCar(kind),v=state(kind)
  const body=model.getObjectByName('coachwork'),src=original.closedFrame
  assert.equal(original.mirrors.length,2)
  for(const side of [-1,1]){
    v.damage=side<0?{left:.84}:{right:.84}
    model.userData.update(v,54,1/30,2)
    const damaged=body.geometry
    assert.notEqual(damaged,src)
    for(const {side:s,lens,end} of original.mirrors){
      const a=new Vector3(),b=new Vector3()
      let moved=0,cracked=0
      for(const i of src.index.array.subarray(lens,end)){
        a.fromBufferAttribute(src.attributes.position,i)
        b.fromBufferAttribute(damaged.attributes.position,i)
        moved=Math.max(moved,a.distanceTo(b))
        if(src.attributes.color.getX(i)!==damaged.attributes.color.getX(i))cracked++
      }
      if(s===side)assert.ok(moved>.08&&cracked>0)
      else assert.equal(moved+cracked,0)
    }
    const layers=model.children.filter(m=>m.name==='paintScores')
    assert.ok(layers.length)
    const checks=layers.map(m=>disposed(m.geometry))
    if(original.doors.length){
      const lines=layers.find(m=>m.hinge?.name===(side===1?'door1':'door0'))
      assert.ok(lines)
      const wiper=model.getObjectByName('windscreenWipers')
      assert.ok(wiper.visible)
      v.broken=1
      model.userData.update(v,54.12,.04,2,side===1?0:1)
      assert.equal(wiper.visible,false)
      assert.ok(Math.abs(lines.hinge.rotation.y)>.1)
      assert.ok(lines.quaternion.equals(lines.hinge.quaternion))
      if(original.rearDoors?.length){
        const rear=layers.find(m=>m.hinge?.name===(side===1?'door3':'door2'))
        model.userData.update(v,54.22,.04,2,side===1?2:3)
        assert.ok(Math.abs(rear.hinge.rotation.y)>.1)
        assert.ok(rear.quaternion.equals(rear.hinge.quaternion))
      }
      v.broken=0
    }
    v.damage={}
    model.userData.update(v,55,.04,2)
    const blade=model.getObjectByName('windscreenWipers')
    if(kind!=='f1'&&kind!=='bike'){
      assert.ok(blade.visible)
      model.userData.update({...v,ignition:false},55.03,.03,2)
      assert.equal(blade.visible,false)
    }
    assert.equal(body.geometry,src)
    for(const check of checks)check()
    assert.equal(model.getObjectByName('paintScores'),undefined)
  }
  model.userData.dispose()
})

test('combustion starter and idle move the instrument mount without vibrating the wheel contact patch',()=>{
  for(const kind of kinds){
    const car=makeCar(kind),v={...state(kind),speed:0,motorRpm:860}
    const wheels=car.getObjectByName('wheels'),original=wheels.instanceMatrix.array.slice()
    const step=t=>car.userData.update(v,t,.016,2)
    step(1)
    const cluster=car.getObjectByName('cockpitDisplay')
    const pulse=cluster.rotation.x
    const exhaust=car.getObjectByName('exhaustShimmer')
    const fuel=exhaust?.instanceColor.array[1]
    step(2)
    if(kind==='nova')assert.equal(cluster.rotation.x,pulse)
    else{
      assert.notEqual(cluster.rotation.x,pulse)
      assert.ok(fuel>exhaust.instanceColor.array[1])
    }
    assert.deepEqual(wheels.instanceMatrix.array,original)
    v.ignition=false
    step(2.1)
    assert.equal(cluster.visible,false)
    car.userData.dispose()
  }
})

test('brake heat follows the wheel transforms and cools, combustion shimmer stays attached to exhausts',()=>{
  const q=new Matrix4(),p=new Matrix4()
  for(const kind of kinds){
    const car=makeCar(kind),v=state(kind)
    const step=(t,d=2)=>car.userData.update(v,t,1/30,d)
    step(0)
    const mist=car.getObjectByName('exhaustShimmer')
    if(kind==='nova')assert.equal(mist,undefined)
    else{
      const expected=kind==='bike'||kind==='f1'?2:kind==='viper'||kind==='gt'?8:4
      assert.ok(mist.visible&&mist.count===expected,kind)
      assert.ok(mist.instanceMatrix.array.every(Number.isFinite))
      const idle=mist.instanceMatrix.array.slice()
      step(.08)
      assert.notDeepEqual(idle,mist.instanceMatrix.array)
    }
    assert.equal(car.getObjectByName('brakeHeat'),undefined)
    Object.assign(v,{braking:1,steer:.34,spin:.15,accel:-8})
    for(let i=1;i<52;i++)step(i/30+.08)
    const discs=car.getObjectByName('brakeHeat'),wheels=car.getObjectByName('wheels')
    assert.ok(discs.visible&&discs.count===4,kind)
    if(kind!=='bike')for(let i=0;i<4;i++){
      wheels.getMatrixAt(i,p)
      discs.getMatrixAt(i,q)
      assert.ok(p.equals(q))
    }
    const release=disposed(discs),hide=mist&&disposed(mist)
    step(2,120)
    assert.equal(discs.visible,false)
    if(mist)assert.equal(mist.visible,false)
    v.braking=0
    v.ignition=false
    v.surface='puddle'
    for(let i=0;i<90;i++)step(2+i/30)
    assert.equal(discs.visible,false)
    if(mist)assert.equal(mist.visible,false)
    car.userData.dispose()
    release()
    hide?.()
  }
})

test('opposite paddles and wrists respond to upshifts and downshifts without losing contact',()=>{
  for(const kind of kinds){
    const car=makeCar(kind),hands=steeringHands(),v=state(kind)
    const step=t=>{
      car.userData.update(v,t,.018,2)
      return hands.update(v,t)
    }
    const first=step(1),paddles=car.getObjectByName('gearPaddles')
    if(kind==='nova'||kind==='bike'){
      assert.equal(paddles,undefined)
    }else{
      const rest=paddles.instanceMatrix.array.slice(),release=disposed(paddles)
      const base=first.right.hand.rotation.x
      for(const [gear,t,i] of [[3,1.05,0],[2,1.35,1]]){
        v.gearIndex=gear
        step(t)
        const hands=step(t+.07),moving=i?hands.left:hands.right
        assert.ok(moving.hand.rotation.x<base-.12,kind)
        assert.ok(paddles.instanceMatrix.array[14+i*16]<rest[14+i*16]-.015)
        assert.equal(paddles.instanceMatrix.array[30-i*16],rest[30-i*16])
        const grip=moving.hand.position.clone()
        step(t+.21)
        assert.ok(grip.equals(moving.hand.position))
        assert.deepEqual(rest,paddles.instanceMatrix.array)
      }
      car.userData.dispose()
      release()
      continue
    }
    car.userData.dispose()
  }
})
