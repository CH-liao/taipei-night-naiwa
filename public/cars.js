import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { vehicleStats, seatPose } from './rules.js'

const trim = 0x151928, tyre = 0x11121c, alloy = 0xa8bad8, teal = 0x56f7fe
const navy = 0x203a92, white = 0xe4e9f4, red = 0xff2948
const paint = [0x17bdac, 0xf5593c, 0xffb636, 0x7280de, 0xf2e6d8, 0xb23163]
const metal = new T.MeshStandardMaterial({vertexColors:true, roughness:.36, metalness:.24})
const light = new T.MeshBasicMaterial({vertexColors:true})
const windowGlass = new T.MeshBasicMaterial({color:0x8ab8d9, transparent:true, opacity:.14, depthWrite:false, side:T.DoubleSide})
const cache = new Map()
const box = new T.BoxGeometry()
const drum = new T.CylinderGeometry(.5,.5,1,16)
const ring = new T.TorusGeometry(.191,.023,5,20)
const sides = [-1,1]
const {PI, abs, atan2, hypot} = Math
const Y = PI / 2

// Merge fixed trim into the body once per paint scheme. Axles remain articulated.
function parts() {
  const pieces = []
  function stamp(g, c, x,y,z, w,h,d, pitch=0,yaw=0,roll=0) {
    const copy = g.clone().scale(w,h,d).rotateZ(roll).rotateX(pitch).rotateY(yaw).translate(x,y,z)
    const colors = new Float32Array(copy.attributes.position.count * 3)
    const tint = new T.Color(c)
    for (let i=0; i<colors.length; i+=3) tint.toArray(colors,i)
    copy.setAttribute('color',new T.BufferAttribute(colors,3))
    pieces.push(copy)
  }
  return {
    add: (...args) => stamp(box,...args), stamp,
    build: () => mergeGeometries(pieces)
  }
}

function wheel(bike) {
  const key = bike ? 'slim' : 'wide'
  if (!cache.has(key)) {
    const {stamp,add,build} = parts()
    const r = bike ? .267 : .344, w = bike ? .133 : .222
    stamp(drum, tyre, 0,0,0, r*2,w,r*2,0,0,Y)
    stamp(drum, 0x3b4053, 0,0,0, r*1.43,w+.006,r*1.43,0,0,Y)
    stamp(drum, alloy, 0,0,0, r*.43,w+.024,r*.43,0,0,Y)
    for (let i=0; i<4; i++) add(alloy, 0,0,0, w+.015,.03,r*1.37,i*PI/4)
    cache.set(key,build())
  }
  return cache.get(key)
}

function coachwork(kind, color) {
  const key = kind+color
  if (cache.has(key)) return cache.get(key)
  const {w,d} = vehicleStats[kind]
  const bike = kind === 'bike', patrol = kind === 'patrol', sport = kind === 'sport'
  const z = d / 2, x = w / 2
  const driver = seatPose({x:0,y:0,z:0,yaw:0,kind},0)
  const body = parts(), led = parts(), glass = parts()
  const {add,stamp} = body
  const axles = []
  if (bike) {
    axles.push([0,.267,.78],[0,.267,-.78])
    add(trim, 0,.22,.045, .46,.12,1.14)
    add(trim, 0,.462,-.15, .44,.08,1.16)
    add(color, 0,.356,-.23, .46,.18,1.13)
    add(color, 0,.49,-.773, .43,.146,.34,.17)
    add(color, 0,.63,.65, .44,.76,.25,.31)
    add(trim, 0,1.008,.762, .44,.19,.255,-.26)
    add(color, 0,1.077,.765, .52,.145,.28,-.26)
    add(alloy, 0,1.14,driver.z+.5, .69,.052,.055)
    for (const side of sides) {
      add(trim, side*.279,1.14,driver.z+.5, .18,.078,.079)
      add(alloy,side*.114,.46,.743, .051,.45,.06,-.2)
      add(trim,side*.108,.283,-.662, .044,.06,.36)
      add(alloy,side*.209,.319,-.485, .064,.135,.68)
      add(trim,side*.215,1.211,.8,.026,.22,.028,0,0,-.45*side)
      add(color,side*.283,1.313,.8,.15,.084,.062)
      add(alloy,side*.283,1.313,.766,.12,.06,.01)
      add(trim,side*.274,.23,.428,.169,.052,.31)
    }
    led.add(0xfff4ce,0,1.053,.913,.37,.094,.03,-.2)
    led.add(red,0,.51,-.949,.35,.074,.028)
    add(white,0,.381,-.98,.237,.14,.04,.22)
  } else {
    const reach = sport ? 1.44 : 1.5
    add(trim,0,.23,0,w-.23,.13,d-.26)
    add(color,0,.556,1.405,w-.23,.532,2*z-2.84)
    add(color,0,.568,-1.413,w-.23,.553,2*z-2.85)
    add(color,0,.728,z-.68,w-.22,.247,1.21,sport ? .13 : .056)
    add(trim,0,.948,.648,1.94,.143,.38)
    add(trim,0,.96,-.865,1.84,.12,.72)
    add(sport ? trim : color,0,1.845,-.18,w-.18,.106,2.25)
    add(trim,0,.452,z-.038,w-.26,.265,.072)
    add(0x3e485d,0,.655,z-.034,.85,.164,.05)
    add(trim,0,.537,.004,.14,.37,1.47)
    for (const side of sides) {
      const seat = seatPose({x:0,y:0,z:0,yaw:0,kind}, side<0 ? 0 : 1)
      add(trim,seat.x,.37,seat.z,.777,.1,.69)
      add(trim,seat.x,.76,seat.z-.491,.741,.826,.115,-.087)
      add(0x393049,seat.x,1.204,seat.z-.53,.44,.296,.152)
      for (const sign of sides) axles.push([side*(x-.129),.344,sign*reach])
      add(patrol ? white : color,side*(x-.051),.605,0,.1,.609,2.24)
      add(trim,side*(x-.065),.898,0,.111,.068,2.16)
      add(alloy,side*(x-.013),.78,-.446,.028,.038,.225)
      add(trim,side*(x-.043),.325,0,.083,.139,2.11)
      add(color,side*(x-.121),.773,-1.599,.224,.264,1.104)
      add(color,side*(x-.121),.758,1.599,.224,.244,1.104,sport ? .11 : .036)
      add(color,side*(x-.121),.445,-z+.212,.224,.417,.35)
      add(color,side*(x-.121),.445,z-.212,.224,.417,.35)
      add(trim,side*(x-.09),1.331,.987,.081,1.058,.094,-.545)
      add(color,side*(x-.09),1.331,-1.257,.122,1.026,.22,.29)
      add(trim,side*(x-.09),1.331,-.655,.075,.949,.074)
      add(color,side*(x-.058),1.057,.721,.108,.097,.24)
      add(alloy,side*(x-.058),1.057,.595,.108,.067,.02)
      glass.add(white,side*(x-.086),1.336,-.122,.016,.851,2.08)
      led.add(0xddfaff,side*.666,.691,z-.021,.485,sport ? .074 : .135,.052)
      led.add(0xffba50,side*.913,.691,z-.032,.042,.12,.063)
      led.add(red,side*.64,.731,-z+.022,.547,.132,.052)
      led.add(red,side*.913,.731,-z+.103,.067,.115,.157)
      stamp(drum,alloy,side*.734,.309,-z+.069,.148,.128,.148,Y)
      if (patrol) {
        add(navy,side*(x-.006),.611,0,.019,.174,2.22)
        stamp(drum,0xe1a654,side*x,.587,.043,.274,.019,.274,0,0,Y)
      }
      if (sport) {
        add(trim,side*.655,.954,-z+.291,.06,.292,.092)
        add(trim,side*.168,.864,z-.69,.186,.027,1.21,.13)
        add(color,side*.894,1.119,-z+.29,.03,.2,.411)
      }
    }
    glass.add(white,0,1.33,.987,1.91,1.036,.014,-.545)
    glass.add(white,0,1.339,-1.257,1.91,.958,.014,.29)
    for (const end of sides) {
      add(white,0,.51,end*(z-.017),.48,.166,.038)
      add(trim,0,.514,end*z,.295,.047,.012)
    }
    stamp(ring,trim,driver.x,1.13,driver.z+.45,1,1,1,.361)
    add(trim,driver.x,1.13,driver.z+.45,.389,.041,.03,.361)
    add(trim,driver.x,1.066,.518,.078,.071,.336,.335)
    if (patrol) {
      add(trim,0,1.961,-.108,1.297,.124,.307)
      led.add(0x2778ff,-.359,1.995,-.108,.574,.139,.32)
      led.add(red,.359,1.995,-.108,.574,.139,.32)
    }
    if (sport) {
      add(trim,0,1.078,-z+.291,1.84,.064,.37,-.19)
      led.add(red,0,.731,-z+.022,.83,.036,.04)
    }
  }
  const data = {frame:body.build(), windows:bike ? null : glass.build(), lamps:led.build(), axles}
  cache.set(key,data)
  return data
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
  const color = kind === 'patrol' ? navy : paint[variant % paint.length]
  const model = coachwork(kind,color)
  const body = new T.Mesh(model.frame,metal)
  const wheels = new T.InstancedMesh(wheel(bike),metal,model.axles.length)
  const lamps = new T.Mesh(model.lamps,light)
  const mist = new T.Mesh(puff,fumes)
  const wash = new T.Mesh(beam,glare)
  wash.rotation.x = -Y
  wash.position.set(0,.018,vehicleStats[kind].d/2+1.85)
  wash.scale.set(bike ? 2.1 : 3.7,4.25,1)
  const bar = new T.Mesh(box,flash)
  bar.scale.set(.48,.144,.345)
  const place = new T.Object3D()
  group.add(body,wheels,lamps,mist,wash,bar)
  if (model.windows) group.add(new T.Mesh(model.windows,windowGlass))
  let heading, spin = 0, steering = 0
  group.userData.update = (v,time,dt,distance) => {
    const speed = v.speed || 0
    const ratio = v.hp / vehicleStats[kind].hp
    const turn = (v.yaw||0) - (heading??v.yaw??0)
    heading = v.yaw
    spin += speed * dt / model.axles[0][1]
    const target = abs(speed)<.5 ? 0 : T.MathUtils.clamp(Math.sin(turn)*1.8 / (speed*Math.max(dt,.001)), -.45,.45)
    steering = T.MathUtils.damp(steering,target,11,dt)
    model.axles.forEach(([x,y,z],i) => {
      place.position.set(x,y,z)
      place.rotation.set(spin, z>0 ? steering : 0, 0, 'YXZ')
      place.updateMatrix()
      wheels.setMatrixAt(i,place.matrix)
    })
    wheels.instanceMatrix.needsUpdate = true
    body.material = ratio <= 0 ? scorch : metal
    lamps.visible = ratio > 0
    wash.visible = lamps.visible && !!v.seats?.[0] && distance < 42
    bar.visible = lamps.visible && kind === 'patrol' && !!v.siren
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
