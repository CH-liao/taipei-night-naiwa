import * as T from 'three'
import {buildCity} from './city.js'
import {makeCar} from './cars.js'
import {makeFrog} from './frog.js'
import {person,objectModel} from './people.js'
import {sound} from './sfx.js'
import {shotCue,reaction,swingAge} from './feedback.js'
import {seatPose,traceWall,traceActor,traceCar,eyeHeight,vehicleStats,cameraLimit,rollLift} from './rules.js'
import {ground} from './map.js'
import {cameraAnchor,vehicleTrack,closeRange} from './camera.js'

const {sin,cos,PI,abs,min,max,hypot}=Math
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const texture=document.createElement('canvas')
texture.width=texture.height=64
const pen=texture.getContext('2d'),fade=pen.createRadialGradient(32,32,1,32,32,32)
fade.addColorStop(0,'#ffffffff');fade.addColorStop(.54,'#ffffffbf');fade.addColorStop(1,'#ffffff00')
pen.fillStyle=fade;pen.fillRect(0,0,64,64)
const soft=new T.CanvasTexture(texture),plane=new T.PlaneGeometry()
const materials=[0x10091e,0xffd43b].map((color,i)=>new T.MeshBasicMaterial({color,map:soft,transparent:true,depthWrite:false,opacity:i?.76:.67}))
function shadow(width,depth,item){
  const obj=new T.Mesh(plane,materials[+item])
  obj.rotation.x=-PI/2
  obj.scale.set(width,depth,1)
  return obj
}
const roles={ped:'奶蛙路人',clerk:'便利店員',dealer:'軍需店員',cop:'巡警',swat:'特勤',driver:'駕駛',rider:'騎士',passenger:'乘客'}
export const label=a=>a?.name||roles[a?.role]||'奶蛙'
const lerpAngle=(a,b,k)=>a+Math.atan2(sin(b-a),cos(b-a))*k

function lobby(){
  const cast=[]
  function add(role,x,z,yaw,action,variant=cast.length){
    const model=makeFrog(role,variant)
    const actor={x,y:0,z,yaw,action,hp:100,age:0,variant,role,speed:0}
    model.position.set(x,0,z);model.rotation.y=yaw
    model.add(shadow(1.35,1,false));model.children.at(-1).position.y=.026
    cast.push({model,actor})
  }
  add('ped',10.59,-7.92,-.26,'chin')
  add('ped',12.33,-9.07,-.61,'belly')
  add('clerk',16,-14.5,0,'trade')
  add('cop',8,-12,PI,'walk')
  add('ped',-8,-12,1,'walk')
  const sequences=[['chin','tilt','wave','belly','laugh','idle'],['belly','laugh','point','cheeks','tilt','wave']]
  const group=new T.Group()
  for(const {model} of cast)group.add(model)
  const car=makeCar('sedan',2),driver=makeFrog('driver',3)
  group.add(car,driver)
  group.userData.update=(t,dt)=>{
    for(let i=0;i<cast.length;i++){
      const {actor:a,model:m}=cast[i]
      a.age=t
      if(i<2){
        const interval=i===0?3.9:3.2
        a.action=sequences[i][Math.floor(t/interval)%6]
        a.age=t%interval
        a.look=sin(t+i*3)*.2
      }else if(i>2){
        m.position.z=-18+sin(t*.15+i)*9
        m.rotation.y=cos(t*.15+i)>0?0:PI
      }
      m.userData.update(a,t,dt,4)
    }
    const v={kind:'sedan',x:3,z:6-(t*6)%54,yaw:PI,y:0,hp:280,speed:6,seats:['driver']}
    car.position.set(v.x,0,v.z);car.rotation.y=PI
    car.userData.update(v,t,dt,9)
    const pos=seatPose(v,0)
    driver.position.copy(pos);driver.rotation.y=PI
    driver.userData.update({action:'drive',age:t,vehicle:'car',kind:'sedan',seat:0},t,dt,9)
  }
  return group
}

export function createView(canvas,options){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.035,330)
  const animateCity=buildCity(scene,renderer),menu=lobby(),world=new T.Group()
  scene.add(world,menu)
  const models=new Map(),sparks=[]
  const track=vehicleTrack()
  const target=document.querySelector('#target'),stats=document.querySelector('#stats')
  let frames=0,stamp=0,kick=0,start=performance.now()/1000,range=0,firstFrame
  const frameTimes=[]
  function resize(){
    const factor={low:.69,mid:1,high:1.5}[options.quality]
    const [w,h]=options.recordSize??[innerWidth,innerHeight]
    renderer.setPixelRatio(options.recordSize?1:min(devicePixelRatio,factor))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  function make(a,key){
    const vehicle=key==='vehicles',item=key==='items'
    const m=vehicle?makeCar(a.kind,Number(a.id.slice(1))):item?objectModel(a.weapon??a.supply):
      key==='projectiles'?objectModel(7):a.role?makeFrog(a.role,a.variant):person(a)
    m.position.copy(a);m.rotation.y=a.yaw||0
    const v=vehicle&&vehicleStats[a.kind]
    const shade=shadow(v?v.w*1.45:1.3,v?v.d*1.22:1,item)
    world.add(m,shade)
    const entry={m,shade,key,action:a.action}
    if(key==='players'){
      entry.tag=document.createElement('span')
      entry.tag.className='tag';entry.tag.textContent=a.name
      document.querySelector('#hud').append(entry.tag)
    }
    models.set(a.id,entry)
    return entry
  }
  function prune(state){
    for(const [id,{m,shade,key,tag}] of models){
      if(state?.[key].has(id))continue
      m.userData.dispose?.()
      tag?.remove()
      world.remove(m,shade);models.delete(id)
    }
  }
  const flash=new T.MeshBasicMaterial({color:0xffbe45}),sphere=new T.SphereGeometry(1,10,8),beam=new T.BoxGeometry()
  const flare=new T.MeshBasicMaterial({color:0xfff3bf})
  const shield=new T.MeshBasicMaterial({color:0x63dfff})
  let punch=0,shoulder=0
  function effect(e,me){
    const dist=hypot(me.x-e.x,me.z-e.z)
    if(dist>65&&e.type!=='impact')return
    if(e.type==='impact'){
      const point=vec(e.x,e.y,e.z).project(camera)
      if(e.melee&&e.local&&!options.steady)punch=e.guarded?.42:e.strong||e.down?1.65:1
      for(let i=0;i<(e.down||e.strong?12:7);i++){
        const mesh=new T.Mesh(beam,i%2?e.guarded?shield:flash:flare)
        mesh.position.copy(e)
        const angle=i*2.4,v=vec(cos(angle),sin(angle)+.26,sin(i*3.7)).normalize().multiplyScalar(e.strong?3.4:2.3)
        mesh.lookAt(mesh.position.clone().add(v))
        mesh.scale.set(e.melee?.031:.018,.018,.105)
        world.add(mesh);sparks.push({mesh,v,life:e.down||e.strong?.23:.15})
      }
      if(abs(point.z)<1)return point
      return
    }
    if(e.type==='shot'&&e.id===me.id)kick=shotCue(e)?.kick??kick
    if(e.type==='shot'&&(e.weapon<2||e.weapon===7))return
    const blast=e.type==='boom'
    const mesh=new T.Mesh(blast?sphere:beam,flash)
    mesh.position.copy(e)
    if(!blast){
      const end=vec(e.tx,e.ty,e.tz)
      mesh.scale.set(.014,.014,mesh.position.distanceTo(end))
      mesh.lookAt(end)
      mesh.position.lerp(end,.5)
    }
    world.add(mesh)
    sparks.push({mesh,life:blast?.3:.068,blast})
  }
  function render(t,dt,state,me,view){
    menu.visible=!me;world.visible=!!me
    let fov=55
    if(!me){
      range=kick=punch=shoulder=0
      view.rideYaw=undefined
      track()
      menu.userData.update(t-start,dt)
      const wide=min(1,camera.aspect/1.45)
      camera.position.set(10+.12*sin(t*.25),1.16,-4.85+(1-wide)*1.55)
      camera.lookAt(9.14+(1-wide)*1.29,1.59,-11)
      if(models.size)prune()
    }else{
      const {yaw,pitch,aim}=view
      const seated=!!me.vehicle
      const cars=track(state.vehicles,t,view)
      const pos=cameraAnchor(cars,me,view)
      fov=seated?70:aim&&me.weapon===6?23:aim?47:65
      const o=vec(pos.x,pos.y+(seated?1.5:eyeHeight(me)),pos.z)
      const d=vec(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
      const melee=!seated&&me.weapon<2
      const near=options.steady?.65:closeRange(pos,yaw,me,state)
      shoulder=melee?shoulder+(near-shoulder)*(1-Math.exp(-dt*(near>shoulder?9:5))):0
      const offset=d.clone().multiplyScalar(seated?-6.7:aim&&!melee?-1.7:-3.55+1.15*shoulder)
      if(seated)offset.y+=1.3
      else{
        const side=.61+1.31*shoulder
        offset.add(vec(-cos(yaw)*side,.24+.53*shoulder,sin(yaw)*side))
      }
      const len=offset.length()
      offset.normalize()
      const limit=max(.05,min(len,cameraLimit(o,offset,cars.values(),me.vehicle)-.19))
      range=range&&limit>range?range+(limit-range)*(1-Math.exp(-13*dt)):limit
      camera.position.copy(o).addScaledVector(offset,range)
      let focus=min(aim&&me.weapon===6?172:60,traceWall(o,d)),aimed
      if(!seated&&!melee){
        for(const v of state.vehicles.values())focus=min(focus,traceCar(o,d,v))
        for(const list of [state.npcs,state.players])for(const a of list.values()){
          if(a.id===me.id||!a.hp)continue
          const {dist}=traceActor(o,d,a)
          if(dist<focus){aimed=a;focus=dist}
        }
      }
      // A melee strike uses a cone. Looking at the nearest ray intersection
      // would snap between the other player's torso and the wall behind it.
      if(melee)focus=1/((1-shoulder)/60+shoulder/2)
      target.textContent=aimed?label(aimed)+'  '+aimed.hp+' HP':''
      camera.lookAt(o.addScaledVector(d,seated?24:max(.05,focus)))
      if(!options.steady){
        camera.rotateX(kick)
        if(punch>.001){
          fov-=punch*1.55
          camera.rotateZ(punch*.007)
        }
      }
      camera.updateMatrixWorld()
      kick*=Math.exp(-17*dt)
      punch*=Math.exp(-21*dt)
      const smooth=1-Math.exp(-19*dt)
      const elapsed=view.received?max(0,min(.11,t-view.received/1000)):0
      for(const key of ['vehicles','npcs','players','items','projectiles']){
        for(const a of (key==='vehicles'?cars:state[key]).values()){
          const dist=view.photo?hypot(a.x-view.photo.from[0],a.z-view.photo.from[2]):hypot(a.x-camera.position.x,a.z-camera.position.z)
          const entry=models.get(a.id)
          if(dist>(aim&&me.weapon===6?178:options.quality==='low'?45:84)){
            if(entry)entry.m.visible=entry.shade.visible=false
            if(entry?.tag)entry.tag.hidden=true
            continue
          }
          const {m,shade,action,tag}=entry??make(a,key)
          const self=a.id===me.id,item=key==='items'
          m.visible=!(self&&!seated&&(range<1.15||aim&&me.weapon===6))
          shade.visible=!a.vehicle&&key!=='projectiles'
          let goal=self?pos:a,angle=self&&!seated?yaw:a.yaw||0
          if(a.vehicle&&cars.has(a.vehicle)){
            goal=self?pos:seatPose(cars.get(a.vehicle),a.seat)
            angle=goal.yaw
          }
          const blend=self||a.vehicle||key==='vehicles'||m.position.distanceToSquared(goal)>20?1:smooth
          m.position.lerp(goal,blend)
          m.rotation.y=lerpAngle(m.rotation.y,angle,blend)
          if(key==='vehicles'){
            m.rotation.order='YXZ';m.rotation.z=a.roll||0
            if(a.roll)m.position.y=a.y+rollLift(a)
          }
          if(tag){
            tag.hidden=true
            if(!self&&dist<26&&!a.vehicle&&a.hp){
              const above=m.position.clone().add(vec(0,a.crouch?1.55:2,0))
              const ray=above.clone().sub(camera.position),len=ray.length()
              above.project(camera)
              if(abs(above.z)<1&&traceWall(camera.position,ray.normalize())>len){
                tag.hidden=false
                tag.style.left=(above.x+1)*50+'%';tag.style.top=(1-above.y)*50+'%'
              }
            }
          }
          shade.position.set(m.position.x,ground(a.x,a.z,a.y)+.027,m.position.z)
          shade.rotation.order='YXZ';shade.rotation.y=m.rotation.y
          if(item){
            m.position.y=a.y+.38+.09*sin(t*2.2+a.z)
            m.rotation.y=t*1.25
          }
          if(entry&&action!==a.action){
            entry.action=a.action
            if(a.role&&dist<10&&reaction[a.action])sound(reaction[a.action],.75-dist*.068,view.audioTime)
          }
          if(m.visible){
            let pose=a.action&&elapsed?{...a,age:a.age+elapsed,hit:max(0,a.hit-elapsed)}:a
            const swing=self&&view.swing
            if(swing&&a.hp&&!seated&&swing.weapon===a.weapon){
              const age=swingAge(swing,t)
              if(age<(swing.weapon<2?.26:.32)&&(!a.hit||swing.weapon<2)&&!(swing.confirmed&&a.age<.08&&age>.18&&a.action==='shoot')){
                if(a.action==='shoot')swing.confirmed=true
                pose={...pose,action:a.weapon>1?'shoot':swing.heavy?'heavy':'punch',age,combo:swing.combo}
              }else view.swing=null
            }
            const entering=key==='vehicles'?a.seats.findIndex(id=>(state.npcs.get(id)??state.players.get(id))?.action==='enter'):-1
            m.userData.update?.(pose,t,dt,dist,entering)
          }
        }
      }
      prune(state)
    }
    for(let i=sparks.length-1;i>=0;i--){
      const s=sparks[i]
      if(s.blast)s.mesh.scale.setScalar(2*sin(s.life/.3*PI))
      if(s.v){
        s.mesh.position.addScaledVector(s.v,dt);s.v.y-=5*dt
        s.mesh.scale.z=max(.005,s.life*.7)
      }
      if((s.life-=dt)<0){world.remove(s.mesh);sparks.splice(i,1)}
    }
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    if(view.photo){
      camera.position.set(...view.photo.from)
      camera.lookAt(...view.photo.at)
    }
    animateCity(t,camera)
    renderer.render(scene,camera)
    firstFrame??=Math.round(performance.now())
    stats.hidden=!options.stats
    frames++
    if(options.stats)frameTimes.push(dt*1000)
    if(t-stamp>=1){
      const {calls,triangles}=renderer.info.render
      if(options.stats){
        frameTimes.sort((a,b)=>a-b)
        const heap=performance.memory?.usedJSHeapSize
        stats.textContent=Math.round(frames/(t-stamp))+' FPS · p95 '+frameTimes[Math.floor(frameTimes.length*.95)].toFixed(1)+' ms\n'+
          calls+' calls · '+triangles+' triangles\n'+renderer.info.memory.geometries+' geometries · '+renderer.info.memory.textures+' textures'+
          (heap?'\nJS heap ≈ '+(heap/1048576).toFixed(1)+' MiB':'')+
          '\n首頁首幀 '+firstFrame+' ms'+(me&&view.joinMs?' · 進房 '+view.joinMs+' ms':'')+
          '\n'+(document.fullscreenElement?'全螢幕':'視窗模式')
      }
      frameTimes.length=0
      frames=0;stamp=t
    }
  }
  return {render,resize,effect}
}
