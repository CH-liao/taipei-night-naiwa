import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Color} from 'three'
import {gunPose} from '../public/gunnery.js'
import {tractorBeams} from '../public/tractor-beam.js'
import {roadSpecs} from '../public/rules.js'

const setup=()=>{
  const v={x:300,y:0,z:-940,kind:'tractor',hp:650,yaw:Math.PI/2,extension:1,id:'v1'}
  const car={x:322,y:0,z:-940,kind:'sedan',id:'v2'}
  const cars=new Map([[v.id,v],[car.id,car]])
  const fx=tractorBeams(),camera=new Vector3(300,4,-940)
  const shot={source:v.id,...gunPose(v).muzzle,tx:322,ty:.7,tz:-940}
  return {v,car,cars,fx,shot,step:(t,dt=.016)=>fx.update(t,dt,cars,camera)}
}
test('tractor tether follows the moving muzzle and load and clears on loss of target',()=>{
  const {fx,v,car,cars,step}=setup()
  const [lines,,rings]=fx.group.children
  v.towing=car.id
  for(let i=0;i<3;i++){
    car.z+=1;v.turret=.14*i
    step(i)
    const middle=new Vector3().fromArray(lines.instanceMatrix.array,12)
    const expected=new Vector3().copy(car)
    expected.y+=roadSpecs.sedan.height*.5
    expected.lerp(gunPose(v).muzzle,.5)
    assert.ok(middle.distanceTo(expected)<.0001)
    assert.ok(rings.count>=5&&lines.count>40)
    for(const m of fx.group.children)assert.ok(m.instanceMatrix.array.every(Number.isFinite))
  }
  cars.delete(car.id);step(4)
  assert.ok(fx.group.children.every(m=>!m.visible))
})
test('confirmed probes and pushes have different colors, fade, and reset between rooms',()=>{
  const {fx,shot,step}=setup()
  const [lines]=fx.group.children,c=new Color()
  fx.fire({...shot,preview:true});step(0)
  assert.equal(lines.count,0)
  for(const push of [false,true]){
    fx.fire({...shot,push});step(0,.25);step(.25,.25)
    fx.group.children[2].getColorAt(0,c)
    assert.equal(c.getHex(),push?0xffbb45:0x50faff)
    step(.5)
    assert.equal(lines.count,0)
  }
  fx.fire(shot);fx.update(1,.01,null);step(2)
  assert.equal(lines.count,0)
})
