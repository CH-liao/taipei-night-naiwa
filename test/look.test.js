import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lookControl} from '../public/look.js'

function rig(){
  const settings={follow:'hold',turnSpeed:3,delay:1.5,horizontal:1,vertical:1,hip:1,ads:1,scope:.5,sensitivity:4}
  const view={yaw:0,pitch:0},v={yaw:1.5,speed:10},p={seat:0}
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
  const {look,view,tick}=rig()
  look.reset(null,100)
  let ev={timeStamp:101,movementX:640,movementY:-360}
  look.mouse(ev,true,2,101)
  assert.equal(view.yaw,0)
  ev={timeStamp:104,movementX:3,movementY:1}
  look.mouse(ev,true,2,104)
  look.mouse(ev,true,2,104)
  assert.equal(view.yaw,-3*4*.00059)
  look.mouse({...ev,timeStamp:501,movementX:430},true,2,501)
  assert.ok(view.yaw< -1)
  const before=view.yaw
  tick(9500)
  assert.equal(view.yaw,before)
  view.aim=true
  look.reset({clientX:23,clientY:10},9600)
  look.mouse({...ev,clientX:21,clientY:10,buttons:4,movementX:975},false,6,9620)
  assert.equal(view.yaw,before+2*4*.00031*.5)
  look.reset(null,9700)
  look.mouse({...ev,clientX:86,clientY:10,buttons:4},false,6,9710)
  assert.equal(view.yaw,before+2*4*.00031*.5)
})
