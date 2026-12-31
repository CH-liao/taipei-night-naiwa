import * as T from 'three'
import {craftSpecs,fleetSpecs,marine,twoWheeler} from './rules.js'
import {cityTime} from './urban.js'

// One depth-tested draw for the whole fleet. No light sources, additive
// sprites or screen-space glow. Preserve the driver switch and broken lenses.
export function runningLights(batch){
  const bulbs=batch(768,new T.SphereGeometry(1,7,4),new T.MeshBasicMaterial({toneMapped:false}))
  const slot=new T.Object3D(),color=new T.Color()
  let gain=0
  function start(time){
    bulbs.count=0
    gain=cityTime(time).night
  }
  function lens(m,x,y,z,w,h,c){
    const i=bulbs.count
    if(i>=bulbs.instanceMatrix.count)return
    slot.position.set(x,y,z).applyQuaternion(m.quaternion).add(m.position)
    slot.quaternion.copy(m.quaternion)
    slot.scale.set(w,h,h)
    slot.updateMatrix()
    bulbs.setMatrixAt(i,slot.matrix)
    bulbs.setColorAt(i,color.set(c).multiplyScalar(gain*.86))
    bulbs.count++
  }
  function add(v,m,range){
    if(gain<.03||range>120||!m.visible||!v.hp||v.sinking||v.ignition===false||v.beam===0)return
    const {w,d,height}=fleetSpecs[v.kind]
    const boat=marine(v.kind),bike=twoWheeler(v.kind)
    const air=craftSpecs[v.kind]&&!boat&&!bike&&!['skycar','hovercar'].includes(v.kind)
    const y=boat?Math.min(1.45,height*.57):air?height*.45:Math.min(1.12,height*.42)
    if(boat||air){
      const wing=air&&['jet','vtol','stealth','mirage','b2','bizjet'].includes(v.kind)
      const x=w*(wing?.46:boat?.445:.28),z=d*(wing?-.14:boat?.16:.08)
      const r=Math.min(.125,.038+w*.009)
      lens(m,x,y,z,r,r,0xff473b)
      lens(m,-x,y,z,r,r,0x4dffc9)
      lens(m,0,y,-d*.455,r,r,0xfff0bb)
      return
    }
    for(const side of [-1,1]){
      const bit=side<0?1:2,x=w*side*(bike?.091:.334)
      if(!(v.lightsBroken&bit))lens(m,x,y,d*.492,bike?.068:.143,.053,0xfff2c9)
      if(!(v.lightsBroken&(bit<<2)))lens(m,x,y,-d*.493,bike?.065:.15,.047,0xf34835)
    }
  }
  function finish(){
    if(bulbs.count)bulbs.instanceMatrix.needsUpdate=bulbs.instanceColor.needsUpdate=true
  }
  return {start,add,finish}
}
