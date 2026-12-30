import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector3} from 'three'
import {cameraAnchor,followCamera} from '../public/camera.js'
import {transferPlan,doorRemaining} from '../public/boarding.js'
import {makeCar} from '../public/cars.js'
import {craftSpecs,roadSpecs,seatPose} from '../public/rules.js'
import {lookControl} from '../public/look.js'

test('the first-person sight takes the open side of the hull to each roof optic',t=>{
  const driver={hp:100,id:'p',weapon:6}
  let peak=0,count=0
  for(const kind of ['military','tank','apc','mech','railtank','ufo2','skyfort','spider']){
    const spec=roadSpecs[kind]??craftSpecs[kind]
    const model=makeCar(kind,3)
    const v={id:'v',kind,x:0,y:0,z:144,yaw:.38,hp:100,speed:0,mode:false,deploy:0,grounded:true,turret:0,elevation:0,seats:['p']}
    const fleet=new Map(),craft=new Map()
    ;(craftSpecs[kind]?craft:fleet).set(v.id,v)
    const inside={...driver,...seatPose(v,0),vehicle:v.id,seat:0,kind}
    const dt=1/60,ray=new Raycaster(),last=new Vector3(),meshes=[]
    const collect=o=>{if(o.isMesh)meshes.push(o)}
    for(const side of [-1,1])for(const turret of kind==='tank'||kind==='skyfort'?[0,.67,1.3,-1.3,1.76,-1.83,2.18,-2.28]:[0,1.3,-1.3]){
      v.turret=turret
      const x=side*(spec.w/2+1.25)
      const foot={x:x*Math.cos(v.yaw),y:0,z:v.z-x*Math.sin(v.yaw),yaw:v.yaw-side*Math.PI/2}
      const outside={...driver,...foot}
      const cam=new PerspectiveCamera(60,527/669,.035,330),follow=followCamera(cam)
      const view={yaw:foot.yaw,pitch:-.09,settings:{firstPerson:true},pos:outside}
      const look=lookControl(view,view.settings)
      const step=(actor,time)=>{
        const q=cameraAnchor(fleet,actor,view,craft,time)
        const rig=follow(q,actor,view,fleet,dt,craft)
        if(q.phase==null)return
        assert.ok(rig.firstPerson&&!rig.foreground.has(v.id))
        const plan=actor.transfer,phase=q.phase
        const d=plan.side>0?1:0
        v.door0=v.door1=0
        v['door'+d]=doorRemaining(phase,kind)
        v['limit'+d]=1.31
        v.boarding={phase,seat:0,side:plan.side,style:plan.style}
        model.position.copy(v)
        model.rotation.y=v.yaw
        model.userData.update(v,time,dt,3)
        model.updateMatrixWorld(true)
        meshes.length=0
        model.traverseVisible(collect)
        ray.ray.origin.copy(last)
        ray.ray.direction.subVectors(cam.position,last)
        ray.far=ray.ray.direction.length()
        ray.ray.direction.normalize()
        peak=Math.max(peak,ray.far)
        const hit=ray.far>1e-8&&ray.intersectObjects(meshes,false)[0]
        if(hit||ray.far>18.16*dt)throw Error([kind,turret,side,plan.out,phase,ray.far,hit?.object.name].join(' '))
        last.copy(cam.position)
        count++
      }
      for(const out of [false,true]){
        const plan=transferPlan(v,0,foot,out,out?8:0)
        if(out)look.board(7500,inside,v)
        const from=out?inside:outside
        step(from,plan.start-dt)
        last.copy(cam.position)
        const actor={...from,transfer:plan}
        const frames=Math.ceil(plan.duration/dt)
        for(let i=0;i<=frames;i++)step(actor,plan.start+plan.duration*i/frames)
      }
    }
    model.userData.dispose()
  }
  t.diagnostic(JSON.stringify({peak,count}))
})
