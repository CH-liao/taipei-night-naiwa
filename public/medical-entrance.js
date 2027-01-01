import * as T from 'three'
import {parts} from './coach.js'

// Sliding doors between the ground floor lift landing and triage.
// Open for any approaching occupant, including a passenger or stretcher.
export function medicalEntrance(parent){
  const root=new T.Group(),x=547,z=-23.6
  root.position.set(x,0,z)
  root.name='Triage entrance'
  parent.add(root)
  const m=parts()
  for(const side of [-1,1]){
    m.add(0x87a4ab,side*1.19,1.34,0,.057,2.68,.092)
    m.add(0xe7ebea,0,1.12,.05*side,2.38,.095,.018)
    m.add(0x1b8c94,0,1.23,.05*side,2.38,.036,.018)
  }
  for(const y of [.06,2.62])m.add(0x536975,0,y,0,2.4,.12,.094)
  const frame=m.finishMesh(),metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.47,metalness:.28})
  const pane=new T.BoxGeometry(2.34,2.5,.034)
  const glass=new T.MeshPhongMaterial({color:0x9bdfea,transparent:true,opacity:.22,depthWrite:false,shininess:88})
  const doors=[-1,1].map(()=>{
    const leaf=new T.Mesh(frame,metal),screen=new T.Mesh(pane,glass)
    screen.position.y=1.34
    leaf.add(screen)
    root.add(leaf)
    return leaf
  })
  const lintel=new T.Mesh(new T.BoxGeometry(9.74,.19,.32),new T.MeshLambertMaterial({color:0x476770}))
  lintel.position.y=2.77
  root.add(lintel)
  let amount=0
  function occupied(group){
    for(const p of group.values())if(Math.abs(p.y)<2&&Math.abs(p.x-x)<4.9&&Math.abs(p.z-z)<3.9)return true
    return false
  }
  return (camera,players,npcs,dt)=>{
    root.visible=Math.abs(camera.x-x)<78&&Math.abs(camera.z-z)<82&&Math.abs(camera.y)<15
    if(!root.visible)return
    const open=occupied(players)||occupied(npcs)
    amount=T.MathUtils.clamp(amount+dt*(open?3.8:-1.5),0,1)
    doors[1].position.x=1.205+2.42*amount*amount*(3-2*amount)
    doors[0].position.x=-doors[1].position.x
  }
}
