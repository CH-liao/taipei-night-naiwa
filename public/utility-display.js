import * as T from 'three'
import {chassis} from './driving.js'
import {carbon,steel} from './utility-kit.js'

function anchor(s,kind){
  if(kind==='cruiser')return [0,s.seatY+.57,s.seatZ+.575,.574]
  if(kind==='dirtbike'||kind==='naked')return [0,s.seatY+.502,s.seatZ+.625,.619]
  if(kind==='motogp'||kind==='superbike')return [0,s.seatY+.465,s.seatZ+.574,.642]
  return [s.seatX,s.seatY+(s.bike?.49:.729),s.seatZ+(s.bike?.68:.642),s.bike?.619:.413]
}
export function dashHousing(m,s,kind){
  const [x,y,z,p]=anchor(s,kind)
  m.add(steel,x,y,z,.236,.113,.052,p)
  m.add(carbon,x,y+.022*Math.sin(p),z-.022*Math.cos(p),.221,.103,.024,p)
  const controls=kind==='ambulance'?3:kind==='firetruck'?4:s.tracks?5:s.bike?1:s.cab?2:0
  for(let i=0;i<controls;i++){
    const dx=(i%2?1:-1)*(.13+.023*Math.floor(i/2))
    m.add(steel,x+dx,y,z,.022,.081,.04,p)
    m.add(i===0?0xe16933:0x85aaa7,x+dx,y+.014,z-.023,.012,.027,.018,p)
  }
  if(!s.bike)m.add(carbon,x,y-.098,z+.015,.109,.147,.046,p)
  else m.rail(steel,[x,y-.029,z],[x,s.seatY+.304,z-.095],.031,.039)
}
const masks=[63,6,91,79,102,109,125,7,127,111,80,84]
const bars=[[0,2],[1,1],[1,-1],[0,-2],[-1,-1],[-1,1],[0,0]]
const segment=new T.BoxGeometry(),lit=new T.MeshBasicMaterial({toneMapped:false})
const inks=[0xc3ffff,0x65f3a5,0xffc73c,0xff4b28,0x263843].map(value=>new T.Color(value))
// A single instance batch for the complete cluster. Parked vehicles retain
// only the housing. Integer quantization avoids re-uploading unchanged data.
export function dash(group,s,kind){
  const [x,y,z,p]=anchor(s,kind)
  const transform=new T.Matrix4(),limit=kind==='hovercar'?1:chassis[kind].redline
  let panel,code=-1,index
  function line(x,y,w,h,c){
    transform.makeScale(w,h,.002)
    transform.setPosition(x,y,-.037)
    panel.setMatrixAt(index,transform)
    panel.setColorAt(index++,inks[c])
  }
  function digit(i,value,c){
    const mask=masks[value]
    for(let k=0;k<7;k++)if(mask&(1<<k)){
      const [a,b]=bars[k]
      line(i-a*.012,b*.011,a?.004:.022,a?.02:.004,c)
    }
  }
  return (v,visible)=>{
    if(!visible||!v.seats?.[0]){
      if(panel)panel.visible=false
      return
    }
    if(!panel){
      panel=new T.InstancedMesh(segment,lit,50)
      panel.name='dashReadout'
      panel.position.set(x,y,z)
      panel.rotation.x=p
      panel.frustumCulled=false
      group.add(panel)
    }
    panel.visible=true
    const kph=Math.min(999,Math.round(Math.abs(v.speed||0)*3.6))
    const gear=kph<1?11:v.speed<0?10:Math.min(9,v.gearIndex||1)
    const rpm=T.MathUtils.clamp(Math.round(((kind==='hovercar'?v.rpm:v.motorRpm)||0)*18/limit),0,18)
    const hp=Math.round(T.MathUtils.clamp(v.hp/s.hp,0,1)*20)
    const signature=kph+gear*1000+rpm*12000+hp*228000
    if(code===signature)return
    code=signature
    index=0
    if(kph>=100)digit(.077,Math.floor(kph/100),0)
    if(kph>=10)digit(.038,Math.floor(kph/10)%10,0)
    digit(-.001,kph%10,0)
    digit(-.075,gear,2)
    line(-.039,0,.002,.049,4)
    for(let i=0;i<18;i++)line(.091-.0107*i,.034,.009,.009,i>=rpm?4:i<12?1:i<16?2:3)
    line(.005,-.036,.009*hp,.005,hp<6?3:1)
    panel.count=index
    panel.instanceMatrix.needsUpdate=panel.instanceColor.needsUpdate=true
  }
}
