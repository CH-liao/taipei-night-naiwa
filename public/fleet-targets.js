import * as T from 'three'
import {allContracts} from './contracts.js'

const {sin,cos,PI}=Math
const colors={drive:0xffbe3a,boat:0x44f6dd,air:0x8ed9ff}
const equipment=new Set(['swing','lift','scoop'])
export function buildFleetTarget(scene){
  const root=new T.Group()
  root.name='fleetTarget'
  root.visible=false
  scene.add(root)
  // Static shapes only. Every objective reuses the same GPU resources.
  const bright=new T.MeshBasicMaterial({transparent:true,opacity:.9,depthWrite:false,toneMapped:false})
  const soft=new T.MeshBasicMaterial({transparent:true,opacity:.18,depthWrite:false,toneMapped:false,side:T.DoubleSide})
  soft.forceSinglePass=true
  const rim=new T.Mesh(new T.TorusGeometry(1,.022,6,48),bright)
  const band=new T.Mesh(new T.CylinderGeometry(1,1,.32,40,1,true),soft)
  const pin=new T.Mesh(new T.OctahedronGeometry(1),bright)
  const fire=new T.InstancedMesh(new T.ConeGeometry(1,1,7),
    new T.MeshBasicMaterial({toneMapped:false,transparent:true,opacity:.94,depthWrite:false}),14)
  const ember=new T.Object3D()
  fire.frustumCulled=false
  for(let i=0;i<fire.count;i++)fire.setColorAt(i,new T.Color([0xff460f,0xffb510,0xff7110,0xffda48][i%4]))
  root.add(rim,band,pin,fire)
  let last
  function update(me,time){
    const job=me?.job,goal=job&&allContracts[job.kind]?.steps[job.index],f=goal?.fleet
    root.visible=!!(f&&me.hp)
    if(!root.visible)return
    if(goal!==last){
      last=goal
      const ring=f.tool==='ring',precise=equipment.has(f.tool)
      fire.visible=f.tool==='hose'
      const r=ring?f.radius:precise?1.25:fire.visible?2.65:Math.min(8,f.radius)
      const hue=fire.visible?0xff6a19:precise?0x77ffc5:colors[goal.mode]
      bright.color.setHex(hue);soft.color.setHex(hue)
      root.position.set(goal.x,goal.y+(ring||precise?0:.087),goal.z)
      rim.scale.setScalar(r)
      rim.rotation.set(ring?0:PI/2,ring?PI/2:0,0)
      band.visible=!ring
      band.scale.set(r,precise?.88:fire.visible?1.5:4,r)
      band.position.y=band.scale.y*.16
      pin.visible=!ring&&!fire.visible
      pin.scale.setScalar(precise?.116:.486)
    }
    pin.position.y=(equipment.has(f.tool)?.337:3.45)+.147*sin(time*3)
    pin.rotation.y=time*2
    bright.opacity=.832+.165*sin(time*4)
    if(fire.visible){
      for(let i=0;i<fire.count;i++){
        const a=i*2.4,r=.32*Math.sqrt(i),h=1.85+.633*sin(i*1.72+time*6.73)+.295*sin(i*7+time*15)
        ember.position.set(cos(a)*r,h*.434,sin(a)*r)
        ember.scale.set(.457,h,.38)
        ember.rotation.set(.158*cos(time*8+i),a,.238*sin(time*6+i))
        ember.updateMatrix()
        fire.setMatrixAt(i,ember.matrix)
      }
      fire.instanceMatrix.needsUpdate=true
    }
  }
  update.dispose=()=>{
    root.removeFromParent()
    for(const m of root.children)m.geometry.dispose()
    fire.dispose()
    fire.material.dispose()
    bright.dispose()
    soft.dispose()
  }
  return update
}
