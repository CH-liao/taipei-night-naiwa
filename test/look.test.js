import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lookControl} from '../public/look.js'
import {World} from '../sim.js'

function rig(){
  const settings={follow:'hold',turnSpeed:3,delay:1.5,horizontal:1,vertical:1,hip:1,ads:1,scope:.5,sensitivity:4}
  const view={yaw:0,pitch:0},v={yaw:1.5,speed:10},p={seat:0,hp:100,weapon:2}
  const look=lookControl(view,settings)
  const tick=(time,key,hz=60)=>look.frame(p,v,v.air,k=>k===key,time,1/hz)
  return {view,v,p,look,settings,tick}
}
test('the driver keeps manual angles at any refresh rate, including vertical-only flight input',()=>{
  for(const hz of [24,30,60,90,144]){
    const {v,p,view,look,settings,tick}=rig()
    v.air=true
    for(let i=1;i<=2*hz;i++)tick(i*1000/hz,'ArrowUp',hz)
    assert.equal(view.pitch,.97)
    assert.equal(view.yaw,0)
    tick(6000)
    assert.equal(view.pitch,.97)
    settings.follow='delay'
    tick(6500)
    assert.ok(view.pitch<.97&&view.yaw>0)
    look.center(p,v,6600)
    assert.equal(view.yaw,v.yaw)
    assert.equal(view.pitch,-.14)
  }
})
test('no passive yaw on a parked car, passenger, aim, drift, reverse, handbrake, rear, steady or disabled follow',()=>{
  for(const kind of ['park','passenger','aim','drift','reverse','brake','rear','steady','off']){
    const {v,p,view,settings,tick}=rig()
    if(kind==='park')v.speed=0
    if(kind==='passenger')p.seat=1
    if(kind==='drift')v.lateral=6
    if(kind==='reverse')v.speed=-18
    if(kind==='off')settings.follow='off'
    if(kind==='steady')settings.steady=true
    if(kind==='aim'||kind==='rear')view[kind]=true
    for(let i=0;i<600;i++)tick(i*1000/60,kind==='brake'?'Space':'')
    assert.equal(view.yaw,0,kind)
  }
})
test('lock transition ignores cursor warp and exact duplicate, retains immediate fine and fast manual input',()=>{
  const {look,view,tick,p}=rig()
  look.reset(null,100)
  let ev={timeStamp:101,movementX:640,movementY:-360}
  look.mouse(ev,true,p,101)
  assert.equal(view.yaw,0)
  ev={timeStamp:104,movementX:3,movementY:1}
  look.mouse(ev,true,p,104)
  look.mouse(ev,true,p,104)
  assert.equal(view.yaw,-3*4*.00059)
  look.mouse({...ev,timeStamp:501,movementX:430},true,p,501)
  assert.equal(view.yaw,-3*4*.00059)
  for(const [i,x] of [85,165,180].entries()){
    const at=510+i*8
    look.mouse({timeStamp:at,movementX:x,movementY:0},true,p,at)
  }
  assert.ok(Math.abs(view.yaw+433*4*.00059)<1e-9)
  const before=view.yaw
  tick(9500)
  assert.equal(view.yaw,before)
  view.aim=true
  p.weapon=6
  look.reset({clientX:23,clientY:10},9600)
  look.mouse({...ev,timeStamp:9620,clientX:21,clientY:10,buttons:4,movementX:975},false,p,9620)
  assert.equal(view.yaw,before+2*4*.00031*.5)
  look.reset(null,9700)
  look.mouse({...ev,clientX:86,clientY:10,buttons:4},false,p,9710)
  assert.equal(view.yaw,before+2*4*.00031*.5)
})

test('remembered 16x zoom never slows hip fire, other sights or vehicle optics',()=>{
  const {look,view,p}=rig()
  view.scopeZoom=16
  view.thermal=true
  function step(t,expected){
    const yaw=view.yaw
    look.mouse({timeStamp:t,movementX:1,movementY:0},true,p,t)
    assert.ok(Math.abs(yaw-view.yaw-expected)<1e-10)
  }
  p.weapon=6
  view.aim=true
  step(1,4*.00031*.5/16)
  view.thermal=false
  step(1.5,4*.00031*.5/16)
  view.thermal=true
  view.aim=false
  step(2,4*.00059)
  view.aim=true
  p.weapon=2
  step(3,4*.00031)
  p.weapon=6
  p.vehicle='jet'
  view.magnification=4
  step(4,4*.00031/4)
})

test('active and idle lock/drag discard warps, old samples and post-transition backlog without a tail',()=>{
  for(const locked of [true,false])for(const hz of [24,60,144]){
    const {look,view,tick,p}=rig()
    let clientX=16,clientY=16
    const move=(x,y,t,now=t)=>look.mouse({clientX:clientX+=x,clientY:clientY+=y,buttons:4,
      movementX:x,movementY:y,timeStamp:t},locked,p,now)
    const reset=t=>look.reset(locked?null:{clientX,clientY},t)
    reset(100)
    move(430,0,220)
    move(-430,0,235)
    move(0,640,5200)
    move(0,-640,5210)
    assert.deepEqual([view.yaw,view.pitch],[0,0])
    move(3,2,5220)
    const before=[view.yaw,view.pitch]
    assert.deepEqual(before,[-3*4*.00059,-2*4*.00059])
    move(48,32,5230,5430)
    assert.deepEqual([view.yaw,view.pitch],before)
    move(2,0,5440)
    before[0]-=2*4*.00059
    assert.deepEqual([view.yaw,view.pitch],before)
    reset(5500)
    move(60,40,5490,5501)
    for(let i=1;i<=hz*2;i++)tick(5500+i*1000/hz,null,hz)
    assert.deepEqual([view.yaw,view.pitch],before)
  }
})

test('wheel cancels the pending edge or wind-up, not locomotion or the cost of a committed shot',()=>{
  for(const weapon of [0,1,2,3,4,5,6,7,8]){
    const w=new World(),p=w.add('a','甲')
    Object.assign(p,{x:0,z:0,weapon})
    const shoot={yaw:0,fire:true,heavy:weapon<2,aim:true}
    const choose={...shoot,wheel:true,z:1,sprint:true}
    const stock=structuredClone(p.inventory)
    if(weapon>=7){
      w.input(p.id,{aim:true})
      w.step(1/30)
      assert.ok(p.primed)
    }
    w.input(p.id,shoot)
    if(weapon<2)w.step(1/30)
    w.input(p.id,choose)
    for(let i=0;i<12;i++)w.step(1/30)
    assert.ok(p.z>2.9&&!p.primed&&!p.aim)
    assert.deepEqual(p.inventory,stock)
    assert.ok(!w.snapshot().events.some(e=>e.type==='shot'&&e.id===p.id))
    if(weapon===2){
      w.input(p.id,shoot);w.step(1/30)
      w.input(p.id,choose);w.step(1/30)
      assert.equal(p.inventory[2].ammo,11)
    }
  }
})
