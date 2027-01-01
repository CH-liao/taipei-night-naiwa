import {freezeTransform} from './render-buffers.js'
import * as T from 'three'
import {parts} from './coach.js'
import {curbs,streetProps,roadFixtures} from './roadside.js'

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

function streetside(kind){
  const m=parts(),steel=0x5c6567,black=0x182530,wood=0x9b6b42
  function stamp(g,c,...args){m.stamp(g,c,...args);g.dispose()}
  if(kind==='can'){
    stamp(new T.CylinderGeometry(.061,.062,.19,12),0xbd4032,0,.096,0,1,1,1)
    for(const y of [.013,.092,.19])stamp(new T.CylinderGeometry(.064,.064,.015,12),0xe0dfdb,0,y,0,1,1,1)
  }else if(kind==='sack'){
    stamp(new T.DodecahedronGeometry(.2,0),0x264453,0,.19,0,1,1.18,1)
    m.add(0x122833,0,.396,0,.11,.105,.12,.3)
    m.add(0xc6bf74,0,.366,0,.124,.023,.129)
  }else if(kind==='table'||kind==='chair'){
    const seat=kind==='chair',r=seat?.227:.38,y=seat?.45:.735
    m.add(seat?0xcf462d:0xc4ae88,0,y,0,r*2,.06,r*2)
    for(const a of [-1,1])for(const b of [-1,1]){
      m.add(steel,a*r*.83,y*.5,b*r*.83,.04,y,.04)
      if(seat&&a===1)m.add(0xcc4831,r*.83,.63,b*r*.83,.049,.39,.047)
    }
    if(seat)m.add(0xc63823,.19,.8,0,.053,.154,.44)
  }else if(kind==='cycle'){
    for(const d of [-1,1]){
      stamp(new T.TorusGeometry(.262,.028,6,20),black,0,.289,d*.437,1,1,1,0,Math.PI/2)
      for(let i=0;i<6;i++)m.add(steel,0,.289,d*.437,.009,.51,.009,i*Math.PI/6)
      m.rail(0xe8b238,[0,.29,d*.437],[0,.285,0],.037)
      m.rail(0xeb9c21,[0,.29,d*.437],[0,.69,d*.24],.045)
      m.rail(steel,[0,.285,0],[0,.69,d*.24],.035)
    }
    m.add(0xe8a02f,0,.69,0,.043,.046,.51)
    m.add(black,0,.736,-.24,.17,.08,.23)
    m.add(steel,0,.804,.24,.05,.25,.054)
    m.add(black,0,.931,.24,.48,.036,.041)
  }else if(kind==='crate'){
    m.add(wood,0,.392,0,.73,.78,.73)
    for(const d of [-1,1]){
      for(const y of [.062,.71])m.add(0xcd9e67,0,y,0,.78,.084,.78)
      m.add(0xbe8b53,d*.374,.39,0,.04,.88,.093,.77)
      m.add(0xbe8b53,0,.39,d*.374,.091,.88,.04,0,0,-.77)
    }
  }else{
    m.add(steel,0,.735,0,.076,1.41,.78)
    for(let i=-3;i<=3;i++)m.add(0x889599,0,.735,.11*i,.097,1.39,.036)
    for(const d of [-1,1]){
      m.add(black,0,.042,.29*d,.68,.084,.119)
      m.add(0xffb73c,0,1.36,.25*d,.12,.115,.218)
    }
  }
  return m.finishMesh()
}

// One batch per type. Knocks are server state; late joiners see both
// motion and settled objects and removals restore the authored transforms.
export function buildRoadside(scene){
  const o=new T.Object3D()
  const {plates:regional}=roadFixtures()
  const plates=new T.InstancedMesh(new T.CylinderGeometry(.45,.46,.022,24),new T.MeshPhongMaterial({color:0x48484b,shininess:42}),20+regional.length)
  let index=0
  for(let i=-2;i<=2;i++)for(let j=-2;j<=1;j++){
    o.position.set(i*48+3.16,.019,j*48+17.2)
    o.updateMatrix()
    plates.setMatrixAt(index++,o.matrix)
  }
  for(const p of regional){
    o.position.set(p.x,.026,p.z)
    o.updateMatrix()
    plates.setMatrixAt(index++,o.matrix)
  }
  scene.add(freezeTransform(plates))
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
  const groups=[['cone',cone()],['bin',bin()],['carton',carton()],['barrier',barrier()],
    ...['chair','table','cycle','crate','panel','sack','can'].map(k=>[k,streetside(k)])].map(([kind,g])=>{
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
        o.rotation.set(v.tilt||0,v.yaw||0,p.kind==='panel'?.19*Math.sin(v.tilt||0):0,'YXZ')
        o.updateMatrix()
        if((p.kind==='barrier'||p.kind==='panel')&&v.tilt&&!v.crushed){
          // Shear the top rail away from its feet as the flexible posts load.
          const shear=Math.sin(v.tilt*2)*(p.kind==='barrier'?.24:.13)
          const e=o.matrix.elements
          for(let j=0;j<3;j++)e[j+4]+=shear*e[j+8]
        }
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
