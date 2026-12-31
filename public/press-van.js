import * as T from 'three'
import {pressPanes} from './rules.js'
import {parts,finish} from './coach.js'
import {disc} from './utility-kit.js'
import {decor} from './world-regions.js'
import {drawPlaza} from './plaza-art.js'
import {printPanel} from './print-panel.js'

// Replay the actual parked prop's drawing recipe once per city. The chassis
// faces +Z, while the artwork is authored pointing down the street along +X.
export function pressVan({signs,signMaterial}){
  const site=decor.find(p=>p.kind==='plaza'&&p.part==='van')
  const body=parts(),hubs=[],xyz=[],uv=[],base={x:site.x,y:0,z:site.z}
  let hub
  function box(x,y,z,w,h,d,color,roll=0,pitch=0){
    const {geometry,origin}=hub??{geometry:body,origin:base}
    geometry.add(color,x-origin.x,y-(origin.y??0),z-origin.z,w,h,d,pitch,0,roll)
  }
  drawPlaza(site,{
    box,detail:box,light:box,quad(){},
    cab:true,
    hub(x,y,z){
      if(x==null){hub=null;return}
      hub={geometry:parts(),origin:{x,y,z}}
      hubs.push(hub)
    },
    beam(x,y,u,v,z,r,c){box((x+u)/2,(y+v)/2,z,Math.hypot(u-x,v-y),r,r,c,Math.atan2(v-y,u-x))},
    incline(x,y,z,w,h,d,c,p){box(x,y,z,w,h,d,c,0,p)},
    round(x,y,z,w,h,d,c,side){
      disc(body,c,x-site.x,y,z-site.z,side?h:w,side?w:h,d,0,0,side?Math.PI/2:0)
    },
    panel(x,y,z,w,h,label,yaw){printPanel(signs,xyz,uv,x-site.x,y,z-site.z,w,h,label,yaw)}
  })
  const posters=new T.BufferGeometry()
  posters.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  posters.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const shell=body.finishMesh(),paint=finish(0xe86f2c)
  const glass=new T.MeshBasicMaterial({color:0x234455,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide})
  const windows=pressPanes.map(({points,indices})=>{
    const pane=new T.BufferGeometry()
    pane.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
    pane.setIndex(indices)
    return pane
  })
  for(const h of hubs)h.geometry=h.geometry.finishMesh()
  return ()=>{
    const root=new T.Group(),frame=new T.Group()
    root.add(frame)
    frame.rotation.y=-Math.PI/2
    frame.add(new T.Mesh(shell,paint),new T.Mesh(posters,signMaterial))
    const panes=windows.map(g=>new T.Mesh(g,glass))
    root.add(...panes)
    const wheels=hubs.map(({geometry,origin})=>{
      const wheel=new T.Mesh(geometry,paint)
      wheel.position.set(origin.x-site.x,origin.y,origin.z-site.z)
      frame.add(wheel)
      return wheel
    })
    root.userData.update=(v,t,dt)=>{
      for(let i=0;i<panes.length;i++)panes[i].visible=!(v.broken&(1<<i))
      for(const wheel of wheels)wheel.rotation.z-=v.speed*dt/.46
    }
    return root
  }
}
