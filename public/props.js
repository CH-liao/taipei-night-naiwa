import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {parts} from './coach.js'
import {curbs,streetProps} from './roadside.js'

function cone(){
  const m=parts()
  m.add(0x202831,0,.035,0,.38,.07,.38)
  m.add(0xd44216,0,.078,0,.324,.025,.324)
  const band=(t,b,colour)=>{
    const radius=y=>.171-y*.205
    const g=new T.CylinderGeometry(radius(t),radius(b),t-b,12)
    m.stamp(g,colour,0,(t+b)/2,0,1,1,1)
    g.dispose()
  }
  band(.245,.083,0xf74912)
  band(.33,.245,0xf5faf8)
  band(.44,.33,0xf94b1b)
  band(.525,.44,0xffffff)
  band(.633,.525,0xff5e22)
  return m.finishMesh()
}
function bin(){
  const m=parts(),steel=0x577b79,rim=0x132c33
  m.add(steel,0,.47,0,.58,.84,.53)
  m.add(rim,0,.91,0,.638,.078,.58)
  m.add(0x138e79,0,.971,0,.66,.086,.618)
  for(const side of [-1,1]){
    m.add(rim,0,.74,side*.27,.435,.125,.026)
    m.add(0xf4bd64,0,.62,side*.269,.435,.035,.014)
    m.add(rim,side*.262,.071,0,.083,.146,.446)
    for(let i=-2;i<=2;i++)m.add(0x476964,i*.105,.366,side*.269,.022,.365,.028)
  }
  return m.finishMesh()
}

function carton(){
  const m=parts()
  m.add(0xb38153,0,.217,0,.5,.434,.49)
  m.add(0xd4a373,0,.431,0,.509,.033,.496)
  m.add(0xdac092,0,.451,0,.082,.009,.5)
  for(const d of [-1,1]){
    m.add(0xe5dec8,.074,.24,d*.246,.24,.13,.009)
    for(let j=0;j<6;j++)m.add(0x47403a,.047+j*.021,.24,d*.252,.009,.084,.006)
    m.add(0x805538,d*.251,.35,0,.009,.036,.14)
  }
  return m.finishMesh()
}
function barrier(){
  const m=parts()
  for(const d of [-1,1]){
    m.add(0x29282b,0,.052,d*.26,.57,.104,.16)
    m.add(0xe97929,0,.48,d*.26,.103,.85,.109)
    m.add(0xffcd58,0,.94,d*.26,.12,.075,.12)
  }
  for(const y of [.39,.73]){
    m.add(0xf7efe0,0,y,0,.132,.19,.72)
    for(let j=-1;j<=1;j++)m.add(0xe44527,0,y,j*.24,.14,.19,.12)
  }
  return m.finishMesh()
}

// One batch per type. Knocks are server state; late joiners see both
// motion and settled objects and removals restore the authored transforms.
export function buildRoadside(scene){
  const o=new T.Object3D()
  const edge=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0xa19886}),curbs.length)
  edge.name='curbs'
  curbs.forEach(({x,z,w,d},i)=>{
    o.position.set(x,.031,z)
    o.scale.set(w,.102,d)
    o.updateMatrix()
    edge.setMatrixAt(i,o.matrix)
  })
  scene.add(freezeTransform(edge))
  o.scale.setScalar(1)
  const mat=new T.MeshLambertMaterial({vertexColors:true})
  const groups=[['cone',cone()],['bin',bin()],['carton',carton()],['barrier',barrier()]].map(([kind,g])=>{
    const items=streetProps.filter(p=>p.kind===kind)
    const mesh=new T.InstancedMesh(g,mat,items.length)
    mesh.name=kind
    scene.add(freezeTransform(mesh))
    return {items,mesh}
  })
  let previous=true
  function update(debris){
    if(!previous&&!debris?.size)return
    previous=!!debris?.size
    for(const {items,mesh} of groups){
      for(let i=0;i<items.length;i++){
        const p=items[i],v=debris?.get(p.id)??p
        o.position.set(v.x,v.y,v.z)
        if(v.ashed)o.scale.setScalar(0)
        else o.scale.set(1,1,v.crushed?.32:1)
        o.rotation.set(v.tilt||0,v.yaw||0,0,'YXZ')
        o.updateMatrix()
        mesh.setMatrixAt(i,o.matrix)
      }
      mesh.instanceMatrix.needsUpdate=true
      if(!mesh.boundingSphere){
        mesh.computeBoundingSphere()
        mesh.boundingSphere.radius+=10
      }
    }
  }
  update()
  return update
}
