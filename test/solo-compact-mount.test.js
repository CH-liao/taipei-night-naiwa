import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,Raycaster} from 'three'
import {makeCar} from '../public/cars.js'
import {gunPose,stations} from '../public/gunnery.js'
import {hardpoints,hingeReach} from '../public/mount-data.js'

for(const kind of ['military','apc','falcon','storm','tractor']){
  test(kind+' · compact mount tracks the physical joint and clears the roof through its full slide',()=>{
    const car=makeCar(kind),[,,,max,length]=hardpoints[kind]
    const slide=car.getObjectByName('slide')
    const shell=car.getObjectByName('coachwork')
    assert.ok(hingeReach(kind)<max*.4)
    const v={kind,x:0,y:0,z:0,yaw:0,hp:100,speed:0,spin:0,seats:['p']}
    let previous=0
    for(let n=0;n<=40;n++){
      v.elevation=Math.max(stations[kind].low,-n*.015)
      const reach=hingeReach(kind,v.elevation)
      assert.ok(reach>=previous&&reach<=max+.00001)
      previous=reach
      for(let i=0;i<16;i++){
        v.turret=i*Math.PI/8
        car.userData.update(v,n/30,1/30,4)
        car.updateMatrixWorld(true)
        const {joint,dir}=gunPose(v)
        const actual=slide.localToWorld(new Vector3(kind==='falcon'?-.19:0,0,max))
        assert.ok(actual.distanceTo(joint)<.0001)
        const ray=new Raycaster(new Vector3().copy(joint),new Vector3().copy(dir),0,length)
        assert.equal(ray.intersectObject(shell,false).length,0,kind+' '+n+' '+i)
      }
    }
    if(stations[kind].low<-.53)assert.ok(Math.abs(previous-max)<.0001)
    car.userData.dispose()
  })
}
