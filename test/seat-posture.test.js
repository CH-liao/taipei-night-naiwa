import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,PerspectiveCamera,Euler,Raycaster} from 'three'
import {seatPose,fleetSpecs,vehiclePose,carShell,traceActor,traceCar,traceGlass} from '../public/rules.js'
import {person} from '../public/people.js'
import {humanVolumes} from '../public/stance.js'
import {makeFrog} from '../public/frog.js'
import {frogParts} from '../public/shape.js'
import {crewTitles} from '../public/fleet-crew.js'
import {makeCar} from '../public/cars.js'
import {followCamera} from '../public/camera.js'
import {steeringHands} from '../public/first-person.js'
import {gtRoof,spines} from '../public/sport-shell.js'
import {lowSeat,seatedGrip,steeringRoll} from '../public/seat-posture.js'

const kinds=['apex','viper','nova','gt','sport','f1','gt1','skycar','catamaran']
const vehicle=kind=>({kind,id:'v',x:0,y:0,z:0,yaw:0,speed:0,hp:fleetSpecs[kind].hp,seats:['p1']})
function state(v,seat,role,job,variant=0){
  return {...seatPose(v,seat),kind:v.kind,vehicle:v.id,age:2,seat,hp:100,speed:0,id:'p1',role,job,
    weapon:0,pitch:0,variant,action:'drive',steer:0,braking:0,hit:0,helmet:100,armor:100}
}
function render(actor,s){
  actor.userData.update(s,2,1/30,1)
  actor.position.copy(s)
  actor.updateMatrixWorld(true)
}
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-6,JSON.stringify([a,b]))

for(const kind of kinds)test(kind+' · visor, steering and visible head follow the same seat under roll and pitch',()=>{
  const v=vehicle(kind),fit=lowSeat(kind),a=person({id:'p1',armor:100,helmet:100}),rig=head=>a.getObjectByName(head)
  const s=state(v,0)
  render(a,s)
  const eye=rig('head').localToWorld(new Vector3(0,.05,.138))
  const {left,right}=steeringHands().update(v)
  near(left.hand.position,rig('rightFist').getWorldPosition(new Vector3()))
  near(right.hand.position,rig('leftFist').getWorldPosition(new Vector3()))
  if(fit.craft){
    const view=new PerspectiveCamera(60,16/9,.035,330)
    followCamera(view)(s,s,{pitch:-.105,yaw:0,settings:{firstPerson:true}},new Map(),.016,new Map([['v',v]]))
    view.updateMatrixWorld(true)
    for(const grip of [left,right]){
      const ndc=grip.hand.position.clone().project(view)
      assert.ok(Math.abs(ndc.x)>.28&&Math.abs(ndc.x)<.66&&ndc.y>-.98&&ndc.y<-.62)
    }
  }
  const center=rig('head').localToWorld(new Vector3(0,.015,0))
  near(center,new Vector3().copy(humanVolumes(s,false).find(p=>p.part==='head')).add(s))
  if(!fit.craft){
    const car=makeCar(kind)
    car.userData.update(v,1,.016,0,0)
    car.updateMatrixWorld(true)
    const display=car.getObjectByName('cockpitDisplay').position
    const ray=new Raycaster(eye,display.clone().sub(eye).normalize(),0,eye.distanceTo(display))
    assert.deepEqual(ray.intersectObjects([car.getObjectByName('coachwork'),car.getObjectByName('steeringRim')]),[])
    car.userData.dispose()
  }
  for(const moving of [false,true]){
    if(moving)Object.assign(v,{yaw:.74,spin:.32,speed:12,accel:-7,bank:.11,pitch:.075})
    const {pitch,lean}=vehiclePose(v),basis=new Euler(pitch,v.yaw,lean,'YXZ')
    const camera=new PerspectiveCamera(60,16/9,.01,100)
    const m=new Map([['v',v]]),e=new Map()
    followCamera(camera)(seatPose(v,0),s,{pitch:0,yaw:v.yaw,settings:{firstPerson:true}},fit.craft?e:m,1/30,fit.craft?m:e)
    near(camera.position,eye.clone().applyEuler(basis))
    const actor={...s,...seatPose(v,0)}
    const dir=new Vector3(-Math.sign(s.x)||-1,0,0).applyEuler(basis)
    const origin=camera.position.clone().addScaledVector(dir,-4)
    const hit=traceActor(origin,dir,actor,v)
    assert.equal(hit.part,'head')
    assert.ok(hit.dist<traceCar(origin,dir,v))
    const panes=traceGlass(origin,camera.position,fit.craft?[]:[v],fit.craft?[v]:[])
    assert.equal(panes.length,kind==='f1'?0:1)
    if(panes.length)assert.ok(panes[0].t<hit.dist)
  }
})

test('unscaled human, frog, uniforms and helmets stay inside the canopy and clear of the race nose',()=>{
  const rigs=[[],['ped'],['cop'],['swat'],['clerk'],['vendor'],['driver'],['passenger'],['rider'],
    ['ped','port'],['ped','airport'],...[12,24,36,48].map(i=>['ped',undefined,i]),
    ...Object.keys(crewTitles).map(job=>[job.endsWith('Driver')?'driver':'ped',job])]
  const p=new Vector3()
  for(const [role,job,variant] of rigs){
    const a=role?makeFrog(role,variant,job):person({id:'p1',armor:100,helmet:100})
    for(const kind of kinds){
      const v=vehicle(kind),fit=lowSeat(kind),spec=fleetSpecs[kind]
      const shell=fit.craft||spines[kind]?null:carShell(kind)
      for(const [steer,braking,hit,seat] of [[0,0,0,0],[1,0,0,0],[-1,1,.21,0],[1,1,.27,1]]){
        if(seat>=spec.seats)continue
        const s={...state(v,seat,role,job,variant),steer,braking,hit,speed:8,hitPart:'head',impact:0}
        render(a,s)
        const label=[kind,role||'human',job,variant,steer,seat].join(' ')
        const skeleton=role&&a.children[0].skeleton
        if(role)near(a.children[0].scale,new Vector3(1,1,1))
        if(!seat)for(const d of [-1,1]){
          const hand=role?skeleton.getBoneByName('hand'+d):a.getObjectByName(d>0?'rightFist':'leftFist')
          near(hand.getWorldPosition(p),new Vector3(...seatedGrip(fit,d,steeringRoll(s,!!role))).add(s))
        }
        if(role){
          const head=skeleton.getBoneByName('head').localToWorld(new Vector3(0,1.313,.05))
          near(head,new Vector3().copy(frogParts(s).find(x=>x.part==='head')).add(s))
          const dir=new Vector3(-Math.sign(s.x)||-1,0,0)
          const start=head.clone().addScaledVector(dir,-4)
          start.y+=.104
          const contact=traceActor(start,dir,s,v)
          assert.equal(contact.part,'head',label)
          assert.ok(contact.dist<traceCar(start,dir,v),label)
        }
        let floor=Infinity,ceiling=Infinity,foot=Infinity,crown
        a.traverseVisible(m=>{
          if(!m.isMesh)return
          for(let i=0;i<m.geometry.attributes.position.count;i++){
            const {x,y,z}=m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld)
            floor=Math.min(floor,y-s.y)
            if(y<.24&&spines[kind]&&z>s.z+.5){
              const [start,end]=spines[kind].slice(5,7)
              foot=Math.min(foot,y-start[2]-(z-start[0])*(end[2]-start[2])/(end[0]-start[0]))
            }
            if(y<s.y+.75)continue
            const limit=shell?shell.topY(z,x/(shell.x*shell.cap))-.038:
              kind==='gt1'?gtRoof(x/.354,z)[1]-.014:spec.roof??spec.height
            if(limit-y<ceiling){ceiling=limit-y;crown=p.clone()}
          }
        })
        assert.ok(floor>=0&&foot>=0,label+' floor '+floor+' pedal '+foot)
        assert.ok(ceiling>0,label+' roof '+ceiling)
        if(fit.craft){
          const [hit]=traceGlass({...crown,y:2},{...crown,y:.5},[],[v])
          assert.ok(hit?.y>crown.y,label+' canopy')
        }
      }
    }
    a.userData.dispose?.()
  }
})
