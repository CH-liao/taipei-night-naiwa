import * as T from 'three'
import {parts,finish,rubber,carbon,chrome,cyan,amber,red,ice} from './coach.js'
import {cityTime} from './urban.js'
import {roadSpecs} from './rules.js'
import {chassis} from './driving.js'
import {activeWing,frontWing} from './sport-prototypes.js'
import {gtScreen} from './sport-shell.js'

const {abs,sin,cos,PI,max,min}=Math
const colours=[0xc9fbff,0xff3b28,0xffc337,0x58f3bc,0x131825].map(c=>new T.Color(c))
const segment=new T.BoxGeometry(),light=new T.MeshBasicMaterial({toneMapped:false})
const zeroThroughNine=[63,6,91,79,102,109,125,7,127,111,80,84]
const hs=.009,vs=.014
const bars=[[0,2,1],[1,1,0],[1,-1,0],[0,-2,1],[-1,-1,0],[-1,1,0],[0,0,1]]
const screenX=[0,.24,.6,.83,.96,1]
const mix=(v,w,s)=>v+s*(w-v)
const assets=new Map()
function shared(name,make){
  if(!assets.has(name))assets.set(name,make())
  return assets.get(name)
}
function spokes(race){
  const m=parts()
  if(race){
    for(const s of [-1,1]){
      m.skin(rubber,Array.from({length:14},(_,i)=>{
        const a=(i/13-.5)*1.7
        return Array.from({length:10},(_,j)=>{
          const b=j*2*PI/9,r=.19+.022*cos(b)
          return [s*r*cos(a),r*sin(a),.017*sin(b)]
        })
      }))
      m.rail(carbon,[s*.124,.143,0],[s*.079,.082,0],.053,.029)
      m.rail(carbon,[s*.124,-.143,0],[s*.079,-.068,0],.053,.034)
      for(let j=0;j<3;j++)m.add([red,cyan,amber][j],s*.126,.033-j*.028,-.026,.016,.017,.008)
    }
    m.add(carbon,0,0,0,.336,.146,.043)
    m.add(0x193649,0,0,-.021,.197,.116,.01)
  }else{
    m.add(carbon,0,0,0,.382,.049,.034)
    m.add(chrome,0,-.099,0,.038,.178,.019)
    m.add(amber,0,.189,0,.024,.048,.046)
    for(const s of [-1,1]){
      m.rail(chrome,[s*.035,-.003,-.004],[s*.114,-.148,0],.023,.019)
      m.add(rubber,s*.118,0,-.013,.051,.063,.024)
      m.add(ice,s*.118,.009,-.027,.022,.005,.005)
    }
  }
  return m.finishMesh()
}
let rainTick,rain
function strength(t){
  const tick=Math.floor(t*10)
  if(tick!==rainTick){rainTick=tick;rain=cityTime(t).rain}
  return rain
}
// One small instanced stream for digits, tachometer and health lamps. No
// canvases, dynamic textures or per-frame allocation for parked vehicles.
export function instruments(group,kind,model,shell){
  const s=roadSpecs[kind],single=!!model.prototype,drs=kind==='f1',apex=kind==='apex',bike=kind==='bike'
  const add=(name,g)=>{
    const m=new T.Mesh(g,finish(0xffffff))
    m.name=name
    m.visible=false
    group.add(m)
    return m
  }
  const steer=bike?null:add('steeringRim',shared(single?'yoke':'rim',()=>spokes(single)))
  if(steer){
    steer.position.set(s.seatX??.49,s.seatY+.71,s.seatZ+.45)
    steer.rotation.x=.361
  }
  const blade=apex||drs?add(apex?'airBrake':'drsFlap',shared(kind,()=>activeWing(kind))):null
  const front=drs?add('frontWing',shared('nose',frontWing)):null
  const cursor=new T.Object3D()
  let lights,n=0,lastCode=-1,extension=0,lastSteer
  function emit(x,y,z,w,h,d,c){
    cursor.position.set(x,y,z);cursor.scale.set(w,h,d)
    cursor.updateMatrix()
    lights.setMatrixAt(n,cursor.matrix)
    lights.setColorAt(n++,colours[c])
  }
  function digit(x,code,c){
    for(let j=0;j<7;j++)if(zeroThroughNine[code]&(1<<j)){
      const [a,b,h]=bars[j]
      emit(x-hs*a,vs*.67*b,0,h?.017:.0035,h?.0035:.016,.003,c)
    }
  }
  function gauges(v){
    if(!lights){
      lights=new T.InstancedMesh(segment,light,56)
      lights.name='cockpitDisplay'
      lights.frustumCulled=false
      lights.rotation.x=bike?.858:.361
      if(bike)lights.position.set(0,1.224,.697)
      else lights.position.set(s.seatX??.49,s.seatY+(single?.81:.774),s.seatZ+(single?.59:.567))
      group.add(lights)
    }
    lights.visible=true
    const speed=Math.min(999,Math.round(abs(v.speed||0)*3.6))
    const drive=chassis[kind],nGears=drive.range.length
    const load=abs(v.speed||0)/s.speed
    const gear=v.speed<-.2?10:speed===0?11:min(nGears,max(1,Math.floor(v.gearIndex||1+load*(nGears-.4))))
    const rpm=Number.isFinite(v.motorRpm)?v.motorRpm/drive.redline:
      min(1,.1+load*(nGears-.4)/max(1,gear)*.84)
    const revs=max(0,min(14,Math.round(14*rpm))),health=Math.ceil(8*v.hp/s.hp)
    const code=speed+1000*(gear+12*(revs+15*health))
    if(code===lastCode)return
    lastCode=code;n=0
    emit(0,0,.006,.184,.079,.004,4)
    if(speed>=100)digit(.056,Math.floor(speed/100),0)
    if(speed>=10)digit(.028,Math.floor(speed/10)%10,0)
    digit(0,speed%10,0)
    digit(-.061,gear,2)
    for(let i=0;i<revs;i++)emit(.078-.012*i,.031,0,.009,.006,.003,i>10?1:i>7?2:3)
    for(let i=0;i<health;i++)emit(.07-.02*i,-.031,0,.016,.004,.003,health<3?1:3)
    lights.count=n
    lights.instanceMatrix.needsUpdate=lights.instanceColor.needsUpdate=true
  }
  let wipers,rim,lip,anchor,hinge,tip
  function point(out,x,t){
    if(single){
      const p=gtScreen(x,t)
      return out.set(p[0],p[1]+.011,p[2]+.012)
    }
    const f=abs(x),sign=Math.sign(x)||1
    let j=1
    while(j<5&&screenX[j]<f)j++
    const u=(f-screenX[j-1])/(screenX[j]-screenX[j-1]),a=5+sign*(j-1),b=5+sign*j
    for(let c=0;c<3;c++){
      const offset=c===1?.043:0
      const p=mix(rim[a][c]-offset,lip[a][c],t),q=mix(rim[b][c]-offset,lip[b][c],t)
      out.setComponent(c,mix(p,q,u))
    }
    out.y+=.014
    out.z+=.072*(1-x*x)*sin(t*PI)+.013
    return out
  }
  function rod(i,p,q,width){
    cursor.position.lerpVectors(p,q,.5)
    cursor.lookAt(q)
    cursor.scale.set(width,.014,p.distanceTo(q))
    cursor.updateMatrix()
    wipers.setMatrixAt(i,cursor.matrix)
  }
  function sweep(time,rain){
    if(!wipers){
      if(!single){rim=shell.roofRow(shell.aTop);lip=shell.lid(shell.aBase)}
      anchor=new T.Vector3();hinge=new T.Vector3();tip=new T.Vector3()
      wipers=new T.InstancedMesh(segment,light,single?2:4)
      for(let i=0;i<wipers.count;i++)wipers.setColorAt(i,colours[4])
      wipers.name='windscreenWipers'
      wipers.frustumCulled=false
      group.add(wipers)
    }
    wipers.visible=true
    const a=.061+.824*(1-cos(time*(rain>.51?7:4)))
    for(let i=0;i<wipers.count;i+=2){
      const side=single?0:i-1
      const x=side*.476-.314
      point(anchor,x,.923)
      point(hinge,x+.472*cos(a),.923-.428*sin(a))
      point(tip,x+.759*cos(a),.923-.761*sin(a))
      rod(i,anchor,hinge,.013)
      rod(i+1,hinge,tip,.022)
    }
    cursor.quaternion.identity()
    wipers.instanceMatrix.needsUpdate=true
  }
  function update(v,t,dt,dist,material){
    const live=v.hp>0&&!v.roll&&!v.sinking,driver=live&&v.seats?.[0]!=null
    const npc=v.seats?.[0]?.startsWith?.('n')
    const angle=(v.steer||0)*(npc?-min(.61,abs(v.speed||0)*.18):.93)
    if(steer){
      steer.visible=driver||single
      if(lastSteer!==angle){steer.rotation.z=angle;lastSteer=angle}
    }
    if(driver&&dist<=5&&v.ignition!==false)gauges(v)
    else if(lights)lights.visible=false
    if(driver&&dist<12&&!drs&&!bike&&!(v.broken&1)&&strength(t)>.07)sweep(t,rain)
    else if(wipers)wipers.visible=false
    if(front){
      const damage=v.frontWing||0
      front.material=material
      front.visible=damage<.94
      front.rotation.z=-damage*.056
      front.position.z=-damage*.24
      front.scale.x=1-.194*damage
    }
    if(!blade)return
    blade.material=material
    if(drs){
      const opening=v.deploy??v.mode??0
      extension=T.MathUtils.damp(extension,live?opening:0,16,dt)
      blade.visible=true
      blade.position.set(0,1,-2.514)
      blade.rotation.x=.49-.49*extension
    }else{
      const speed=abs(v.speed||0),brake=speed>19?max(0,v.braking||0):0
      const goal=live&&(v.style||0)<24?max(T.MathUtils.smoothstep(speed,27,40),brake):0
      extension=T.MathUtils.damp(extension,goal,8,dt)
      blade.visible=extension>.012
      blade.position.set(0,s.belt-.05+.212*extension,-s.d/2+.227)
      blade.rotation.x=extension*(.096+brake*.73)
    }
  }
  return {update,dispose:()=>{lights?.dispose();wipers?.dispose()}}
}
