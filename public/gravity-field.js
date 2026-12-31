import {stations} from './gunnery.js'
import * as T from 'three'

// One pooled assembly per active field. Reuse meshes across room and projectile changes.
export function fieldEffects(world){
  const ring=new T.RingGeometry(.978,1,96),sphere=new T.SphereGeometry(1,32,18)
  const black=new T.MeshBasicMaterial({color:0x070312})
  const rim=color=>new T.MeshBasicMaterial({color,transparent:true,opacity:.84,depthWrite:false,side:T.DoubleSide})
  const violet=rim(0xc694ff),orange=rim(0xff8429),white=rim(0xf3f7ff)
  const arc=new T.TorusGeometry(1,.043,6,64,4.82)
  const pool=[]
  function create(){
    const group=new T.Group(),core=new T.Mesh(sphere,black)
    const zone=new T.Mesh(ring,violet),clock=new T.Mesh(ring,white)
    zone.rotation.x=clock.rotation.x=-Math.PI/2
    const tails=Array.from({length:4},(_,i)=>new T.Mesh(arc,i%2?white:violet))
    const motes=new T.InstancedMesh(sphere,violet,22)
    motes.frustumCulled=false
    const pull=new T.Mesh(ring,violet)
    pull.rotation.x=zone.rotation.x
    pull.scale.setScalar(stations.ufo2.gun.pullRadius)
    group.add(zone,clock,core,motes,...tails,pull)
    world.add(group)
    return {group,zone,clock,core,tails,motes,pull}
  }
  const matrix=new T.Matrix4()
  function update(time,projectiles){
    let index=0
    for(const g of projectiles?.values()??[]){
      if(!g.field||g.field==='void')continue
      const {group,zone,clock,core,tails,motes,pull}=pool[index]??=create()
      index++
      const gravity=g.field==='gravity',r=g.fieldRadius,life=Math.max(0,g.fuse)/(gravity?2:1.2)
      group.visible=true
      group.position.set(g.x,g.y+.07,g.z)
      pull.visible=core.visible=motes.visible=gravity
      core.position.y=.53
      core.scale.setScalar(.56+.47*(1-life))
      zone.material=orange
      zone.scale.setScalar(r)
      clock.scale.setScalar(r*life)
      for(let i=0;i<tails.length;i++){
        const tail=tails[i]
        tail.material=i%2?white:zone.material
        tail.position.y=.53
        tail.rotation.set(1.2+i*.26,i*.57,time*(i+2)+i*2)
        tail.scale.setScalar((gravity?1.02:.25)+i*.17+life*.45)
      }
      if(gravity)for(let i=0;i<22;i++){
        const d=pull.scale.x*(1-(time*.93+i*.618)%1),a=i*2.39+time*4
        matrix.makeScale(.071,.043,.095)
        matrix.setPosition(Math.sin(a)*d,.48+d*(.15+.12*Math.sin(i*5)),Math.cos(a)*d)
        motes.setMatrixAt(i,matrix)
      }
      motes.instanceMatrix.needsUpdate=true
    }
    while(index<pool.length)pool[index++].group.visible=false
  }
  update.prepare=()=>{
    const field=pool[0]??=create()
    field.group.visible=false
    return field.group
  }
  return update
}
