import {settleDoor} from './transfer-fixture.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {World} from '../sim.js'
import {garage} from '../public/map.js'
import {entrySeat} from '../public/rules.js'
import {newRoad} from '../public/utility-data.js'
import {makeCar} from '../public/cars.js'

function setup(){
  const w=new World(),p=w.add('p','p'),b=w.add('b','b')
  Object.assign(p,{x:garage.x,y:0,z:garage.z+2,money:1e6})
  w.act('p','order','apc')
  const v=w.vehicles.find(v=>v.owner==='p')
  Object.assign(v,{mode:1,deploy:1,x:16,y:0,z:0,yaw:Math.PI/2})
  w.board(p,v,0)
  Object.assign(b,{x:12,z:-.3,y:0})
  return {w,p,b,v}
}

test('An open APC favours rear boarding, leaves the front seat free and lands passengers beyond the ramp',()=>{
  const {w,p,b,v}=setup()
  assert.equal(entrySeat(b,v,w.players,'steal'),-1)
  assert.equal(entrySeat(b,{...v,summoned:true},new Map(),'passenger'),-1)
  assert.equal(entrySeat(b,{...v,deploy:.41},w.players),1)
  assert.equal(entrySeat(b,{...v,mode:0},w.players),1)
  assert.equal(entrySeat(b,{...v,speed:2},w.players),1)
  assert.equal(entrySeat({...b,x:15,z:2},v,w.players),1)
  assert.equal(entrySeat({...b,z:.3},v,w.players),7)
  w.act('b','enter')
  settleDoor(w,w.players.get('b'))
  assert.equal(v.seats[6],'b')
  assert.equal(v.seats[1],null)
  assert.equal(v.seats[0],p.id)
  const third=w.add('c','c')
  Object.assign(third,{x:12,y:0,z:-.15})
  w.act('c','enter')
  settleDoor(w,w.players.get('c'))
  assert.equal(v.seats[7],'c')
  b._.lock=0
  w.act('b','enter')
  settleDoor(w,w.players.get('b'))
  assert.equal(b.vehicle,null)
  assert.ok(v.x-b.x>newRoad.apc.d/2+1.75)
  assert.ok(b.z<0&&b.z>-.8)
})

test('APC can use side exits if a person blocks the ramp, or the hatch has been closed',()=>{
  const {w,b,v}=setup()
  w.act('b','enter')
  settleDoor(w,w.players.get('b'))
  const blocker=w.add('c','c')
  Object.assign(blocker,{x:11.2,y:0,z:0})
  const side=w.exitSpot(b,v)
  assert.ok(side&&Math.abs(side.z)>newRoad.apc.w/2)
  blocker.x=9
  v.mode=0
  assert.deepEqual(w.exitSpot(b,v),side)
})

test('The ramp clears the rear aisle and its outer lip reaches the street at full travel',()=>{
  const g=makeCar('apc'),ramp=g.getObjectByName('ramp')
  const ray=new T.Raycaster(new T.Vector3(0,1.342,-6),new T.Vector3(0,0,1),0,3.66)
  for(const deploy of [0,1]){
    g.userData.update({kind:'apc',hp:1100,mode:deploy,deploy},0,1/30,2)
    g.updateMatrixWorld(true)
    const hit=ray.intersectObjects([g.getObjectByName('coachwork'),ramp])
    if(!deploy)assert.equal(hit[0]?.object.name,'ramp')
    else{
      assert.equal(hit.length,0)
      const tip=ramp.localToWorld(new T.Vector3(0,1.758,0))
      assert.ok(Math.abs(tip.y)<.023)
      assert.ok(tip.z< -5.2)
    }
  }
  g.userData.dispose()
})

test('Linked lower tread and bogie wheels clear a single curb under one side of each tracked vehicle',()=>{
  for(const kind of ['tank','excavator']){
    const s=newRoad[kind],g=makeCar(kind),x=Math.abs(s.axles[1][0])
    const at=new T.Matrix4()
    function sample(center){
      g.userData.update({kind,hp:s.hp,x:center,y:0,z:16,yaw:0,speed:0},0,.03,8)
      const result=[]
      for(const name of ['tracks','bogies']){
        const mesh=g.getObjectByName(name)
        mesh.getMatrixAt(0,at)
        result.push(at.elements[13])
        mesh.getMatrixAt(mesh.count/2,at)
        result.push(at.elements[13])
      }
      return result
    }
    const flat=sample(0),raised=sample(6.66-x)
    for(let i=0;i<4;i++)assert.ok(Math.abs(raised[i]-flat[i]-(i%2?.082:0))<.001,kind)
    g.userData.dispose()
  }
})
