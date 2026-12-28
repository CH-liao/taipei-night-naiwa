import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Mesh,MeshStandardMaterial,Group,BoxGeometry} from 'three'
import {followCamera} from '../public/camera.js'
import {selfView} from '../public/self-view.js'
import {makeCar} from '../public/cars.js'
import {person} from '../public/people.js'
test('100 wall, jump, shoulder, seat and camera cycles preserve shared and array materials',()=>{
  const apply=selfView({width:1920,height:1080}),follow=followCamera(new PerspectiveCamera(60,1.6,.035,330))
  const p={id:'p1',hp:100,x:16,y:0,z:-10.3,yaw:0,weapon:2,seat:0}
  const car={id:'v',kind:'tank',hp:100,seats:[p.id],x:0,y:0,z:120,yaw:0}
  const cars=new Map([[car.id,car]]),material=new MeshStandardMaterial()
  const shared=new Mesh(new BoxGeometry(),[material,material]),observer=shared.clone()
  const models=[person(p),makeCar('tank'),new Group().add(shared)]
  const base=new Map()
  for(const m of models)m.traverse(c=>{if(c.isMesh)base.set(c,[c.material,c.renderOrder])})
  for(let j=0;j<100;j++)for(let i=0;i<8;i++){
    const seated=i>=3&&i<=5,firstPerson=i===4||i===6
    Object.assign(p,{vehicle:seated?'v':null,kind:seated?'tank':null,airborne:i===2,y:i===2?1:0,hp:i===7?0:100})
    const rig=follow(seated?car:p,p,{aim:i%2,pitch:i===5?.9:0,yaw:j*.26,settings:{firstPerson,shoulder:j%2?1:-1}},cars,1/60)
    if(firstPerson)assert.ok(rig.hideSelf)
    for(const [k,m] of models.entries())apply(m,k===0?!rig.hideSelf&&!!p.hp&&!seated:seated&&rig.foreground.has('v'))
    assert.equal(observer.material[0],material)
    for(const [c,[mat,order]] of base){
      assert.equal(c.renderOrder,order)
      if(i===7)assert.equal(c.material,mat)
      for(const key of ['transparent','opacity','depthWrite','depthTest'])assert.equal(c.material[key],mat[key])
    }
  }
})
