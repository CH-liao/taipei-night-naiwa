import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { vehicleStats, seatPose } from './rules.js'
import { parked } from './map.js'
import { parts, finish, wheel, glassMaterial, enamel, carbon as trim, chrome as alloy, red, amber, ice } from './coach.js'
import { bodywork } from './bodywork.js'

const white=0xe4e9f4
const paint=[0x0db79c,0xff5334,0xffae13,0x646eed,0xeee6da,0xb11b4b,0x4083eb,0xb66de5,0xa9dc28]
const signature={sedan:0x728dbe,suv:0x497568,sport:0xff9821,apex:0x7148f8,gt:0x0aa687,
  rally:0x246dff,nova:0xf4faff,viper:0xff273b,bike:0x58dfd8}
const cache=new Map()
const box=new T.BoxGeometry(),fairing=new RoundedBoxGeometry(1,1,1,1,.15)
const drum=new T.CylinderGeometry(.5,.5,1,16)
const mudguard=new T.TorusGeometry(.248,.037,6,12,Math.PI)
const sides=[-1,1]
const {PI,abs}=Math
const Y=PI/2

function scooter(){
  const driver=seatPose({x:0,y:0,z:0,yaw:0,kind:'bike'},0)
  const color=enamel,axles=[],body=parts(),{add,stamp,skin,rail}=body
  const smooth=(...args)=>stamp(fairing,...args)
  const oval=f=>Array.from({length:17},(_,i)=>f(Math.cos(PI*i/8),Math.sin(PI*i/8)))
  axles.push([0,.267,.78,.133],[0,.267,-.78,.133])
  add(trim, 0,.22,.045, .46,.12,1.14)
  skin(color,[[-.949,.416,.146,.094],[-.818,.418,.214,.128],[-.61,.348,.251,.128],
    [-.28,.329,.262,.142],[-.056,.331,.232,.094],[.219,.347,.192,.089],[.386,.278,.158,.074]]
    .map(([z,y,w,h])=>oval((a,b)=>[w*a,y+h*b,z])))
  skin(trim,[[-.818,.483,.116],[-.698,.468,.216],[-.395,.451,.227],[.142,.451,.216],[.314,.454,.187],[.419,.423,.076]]
    .map(([z,y,w])=>oval((a,b)=>[w*a,y+.056*b,z])))
  skin(color,[[.164,.461,.132,.064],[.262,.537,.211,.112],[.54,.627,.25,.152],
    [.799,.717,.262,.119],[.902,.727,.217,.096],[.968,.742,.113,.053]]
    .map(([y,z,w,h])=>oval((a,b)=>[w*a,y,z+h*b])))
  smooth(trim, 0,1.008,.762, .44,.19,.255,-.26)
  smooth(color, 0,1.077,.765, .52,.145,.28,-.26)
  stamp(mudguard, color, 0,.267,.78, 1,1,2.54,0,Y)
  stamp(drum,alloy,0,1.048,.894,.278,.081,.278,Y)
  body.stamp(drum,ice,0,1.048,.935,.221,.022,.221,Y)
  for (let j=0;j<3;j++) add(trim,0,.637+.047*j,.796+.012*j,.156-.018*j,.017,.023,.24)
  add(alloy, 0,1.14,driver.z+.5, .69,.052,.055)
  for (const side of sides) {
    add(amber,side*.173,.784,.809,.042,.133,.026,.31)
    rail(alloy,[side*.174,.705,.801],[side*.126,.437,.745],.017,.023)
    rail(trim,[side*.227,.368,-.713],[side*.25,.312,-.13],.053,.087)
    rail(alloy,[side*.249,.393,-.723],[side*.267,.331,-.17],.024,.021)
    rail(alloy,[side*.119,.277,-.781],[side*.121,.495,-.495],.047,.04)
    add(trim, side*.279,1.14,driver.z+.5, .18,.078,.079)
    stamp(drum,alloy,side*.341,1.14,driver.z+.5,.081,.021,.081,0,0,Y)
    add(alloy,side*.114,.46,.743, .051,.45,.06,-.2)
    add(trim,side*.108,.283,-.662, .044,.06,.36)
    add(trim,side*.215,1.211,.8,.026,.22,.028,0,0,-.45*side)
    smooth(color,side*.283,1.313,.8,.15,.084,.062)
    add(alloy,side*.283,1.313,.766,.12,.06,.01)
    add(trim,side*.274,.23,.428,.169,.052,.31)
  }
  stamp(drum,trim,.186,.228,-.61,.108,.568,.108,Y+.134)
  stamp(drum,alloy,.186,.232,-.678,.116,.309,.116,Y+.134)
  stamp(drum,trim,.186,.269,-.903,.088,.032,.088,Y+.134)
  stamp(drum,alloy,-.173,.258,-.672,.147,.393,.145,Y+.084)
  add(trim,0,.443,-.936,.318,.153,.084,.153)
  body.add(red,0,.51,-.949,.35,.074,.028)
  add(white,0,.381,-.98,.237,.14,.04,.22)

  return {closedFrame:body.finishMesh(),axles,doors:[],rim:'bike'}
}

export function warmCar(kind){
  if(!cache.has(kind)){
    const model=kind==='bike'?scooter():bodywork(kind)
    wheel(model.rim)
    cache.set(kind,model)
  }
  return cache.get(kind)
}

const scorch = new T.MeshLambertMaterial({color:0x2b2531})
const fumes = new T.MeshBasicMaterial({color:0x232134,transparent:true,opacity:.58,depthWrite:false})
const puff = new T.DodecahedronGeometry(.28)
const flash = new T.MeshBasicMaterial({color:0xfff6dd})
const glare = new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending})
const beam = new T.PlaneGeometry(1,1,2,1)
beam.setAttribute('color',new T.Float32BufferAttribute([
  .5,.8,1,0, .5,.8,1,.45, .5,.8,1,0,
  .5,.8,1,0, .5,.8,1,0, .5,.8,1,0
],4))

export function makeCar(kind, variant=0) {
  const group = new T.Group()
  const bike = kind === 'bike'
  const model = warmCar(kind)
  const home=parked[variant]
  const showcase=!variant||(home?.kind===kind&&kind!=='bike'&&
    (parked.findIndex(p=>p.kind===kind)===variant||home.x>0&&home.x<41&&abs(home.z)<6))
  const tint = showcase?signature[kind]:paint[Math.abs(variant|0)%paint.length]
  const metal = finish(kind==='patrol'?0x24429d:kind==='taxi'?0xffc214:tint)
  const body = new T.Mesh(model.closedFrame,metal)
  const wheels = new T.InstancedMesh(wheel(model.rim),finish(0xffffff),model.axles.length)
  const mist = new T.Mesh(puff,fumes)
  const wash = new T.Mesh(beam,glare)
  wash.rotation.x = -Y
  wash.position.set(0,.018,vehicleStats[kind].d/2+1.85)
  wash.scale.set(bike ? 2.1 : 3.7,4.25,1)
  const bar = new T.Mesh(box,flash)
  bar.scale.set(.48,.144,.345)
  const place = new T.Object3D()
  body.name='coachwork';wheels.name='wheels'
  group.add(body,wheels,mist,wash,bar)
  const glass = model.closedGlass && new T.Mesh(model.closedGlass,glassMaterial)
  if (glass) {glass.name='glass';group.add(glass)}
  const doors = model.doors.map(({hingeX,hingeZ,panel,pane},i) => {
    const hinge = new T.Group()
    hinge.name = 'door' + i
    hinge.position.set(hingeX,0,hingeZ)
    hinge.add(new T.Mesh(panel,metal),new T.Mesh(pane,glassMaterial))
    for (const part of hinge.children) part.position.copy(hinge.position).negate()
    group.add(hinge)
    return {hinge, opened:-Infinity}
  })
  let heading, spin = 0, steering = 0, axleReady=false
  group.userData.update = (v,time,dt,distance,enterSeat=-1) => {
    const speed = v.speed || 0
    const ratio = v.hp / vehicleStats[kind].hp
    const turn = (v.yaw||0) - (heading??v.yaw??0)
    heading = v.yaw
    spin = (spin+speed*dt/model.axles[0][1])%(PI*2)
    const target = abs(speed)<.5 ? 0 : T.MathUtils.clamp(Math.sin(turn)*1.8 / (speed*Math.max(dt,.001)), -.45,.45)
    if(!axleReady||speed||steering){
      steering = T.MathUtils.damp(steering,target,11,dt)
      if(abs(steering)<.0001)steering=0
      for(let i=0;i<model.axles.length;i++){
        const [x,y,z,w]=model.axles[i]
        place.position.set(x,y,z)
        place.scale.set(w,y,y)
        place.rotation.set(x<0?-spin:spin, (x<0?PI:0)+(z>0?steering:0), 0, 'YXZ')
        place.updateMatrix()
        wheels.setMatrixAt(i,place.matrix)
      }
      wheels.instanceMatrix.needsUpdate = true
      axleReady=true
    }
    body.material = ratio <= 0 ? scorch : metal
    if (glass) {
      let open = false
      for (const [i,door] of doors.entries()) {
        const occupant = v.seats?.[i] ?? null
        if (door.occupant !== undefined && door.occupant !== occupant) door.opened = time
        if (v.seats) door.occupant = occupant
        if (enterSeat === i) door.opened = time - .32
        const age = time - door.opened
        const amount = v.roll || ratio <= 0 ? 0 :
          T.MathUtils.smoothstep(age+.024,0,.085) * (1-T.MathUtils.smoothstep(age,.32,.49))
        door.hinge.rotation.y = -sides[i] * 1.31 * amount
        if (amount) open = true
      }
      for (const {hinge} of doors) hinge.visible = open
      body.geometry = open ? model.frame : model.closedFrame
      glass.geometry = open ? model.windows : model.closedGlass
    }
    wash.visible = ratio > 0 && !!v.seats?.[0] && distance < 42
    bar.visible = ratio > 0 && kind === 'patrol' && !!v.siren
    if (bar.visible) bar.position.set(Math.sin(time*21)>0 ? .36 : -.36,2,-.108)
    mist.visible = ratio < .36 && distance < 52
    if (mist.visible) {
      const t = (time*1.3 + variant*.127)%1
      mist.position.set(.1*Math.sin(time*7), (bike ? .57 : .87) + t*1.44, bike ? -.82 : 1.73)
      mist.scale.setScalar((1+t)*(bike ? .49 : 1))
    }
  }
  group.userData.dispose = () => wheels.dispose()
  group.userData.update({speed:0,hp:vehicleStats[kind].hp},0,0,0)
  return group
}
