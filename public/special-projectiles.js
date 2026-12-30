import * as T from 'three'

// Shared linework for an opening net, a snare around the body and an
// impact decal. Keep it out of the terrain and targeting ray tests.
const silk=new T.LineBasicMaterial({color:0xc9fbff})
function strands(wrap){
  const pts=[],n=16,rows=7
  function point(i,j){
    const a=i*2*Math.PI/n+j*.062,r=wrap?.54+.08*Math.sin(j*.9):j/rows
    return [Math.cos(a)*r,wrap?.08+j*.22:Math.sin(a)*r,wrap?Math.sin(a)*r:.25*r*r]
  }
  for(let i=0;i<n;i++)for(let j=0;j<=rows;j++){
    const p=point(i,j)
    if(j)pts.push(...p,...point(i,j-1))
    pts.push(...p,...point(i+1,j))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  return g
}
const mesh=strands(false),snare=strands(true)
export function webWrap(){return new T.LineSegments(snare,silk)}
const shell=new T.CapsuleGeometry(.19,.78,6,18)
const paint=new T.MeshStandardMaterial({color:0x454d48,metalness:.45,roughness:.48})
const fin=new T.BoxGeometry(.61,.029,.31)
const safety=new T.MeshStandardMaterial({color:0xffbf43})
const band=new T.CylinderGeometry(.194,.194,.068,18)
const drop=new T.SphereGeometry(.16,12,8)
const poison=new T.MeshBasicMaterial({color:0x83ff36})
export function payload(web,venom){
  if(venom)return new T.Mesh(drop,poison)
  const root=new T.Group()
  if(web){
    const net=new T.LineSegments(mesh,silk)
    root.add(net)
    root.userData.update=(a,t)=>{
      net.rotation.z=t*3.4
      net.scale.setScalar(1.5*(.33+Math.min(1,Math.max(0,224/76-a.fuse)*4)*.68))
    }
  }else{
    const body=new T.Mesh(shell,paint),ring=new T.Mesh(band,safety)
    body.rotation.x=ring.rotation.x=Math.PI/2
    ring.position.z=.29
    root.add(body,ring)
    for(let i=0;i<2;i++){
      const flap=new T.Mesh(fin,paint)
      flap.position.z=-.38;flap.rotation.z=i*Math.PI/2;root.add(flap)
    }
  }
  return root
}
export function nets(world){
  const pool=[]
  let next=0
  return {
    cast(e){
      const net=pool[next]??=new T.LineSegments(mesh,silk)
      if(!net.parent)world.add(net)
      next=(next+1)%16
      net.position.set(e.x,e.y+.056,e.z)
      net.rotation.x=-Math.PI/2;net.visible=true
      net.userData.radius=e.radius
      net.userData.time=0
    },
    step(dt,active){
      for(const net of pool)if(net.visible){
        const age=net.userData.time+=dt
        net.visible=active&&age<.51
        net.scale.setScalar(.32+(net.userData.radius-.32)*Math.min(1,age/.145))
      }
    }
  }
}
