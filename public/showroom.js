import * as T from 'three'
import {garage,interiors,deliveries,buildings} from './map.js'
import {vehicleStats} from './rules.js'
import {makeCar} from './cars.js'

const {PI}=Math
const steel=0x454c50, brass=0xb08a60, ink=0x202328, cream=0xffe2b7, led=0xe1f2ff

// Project the full bounds of each exhibit onto intervening building faces.
// A partial overlap keeps the complete model, including distant scope views.
function hidden(p,car){
  if(p.z< -62.5)return false
  const near=p.z-car.z-1.2,far=p.z-car.z+1.2
  const left=car.x-2.55-p.x,right=car.x+2.55-p.x
  const door=(p.z+62.5)
  if(p.x+door*left/(left<0?near:far)>37||
    p.x+door*right/(right<0?far:near)<11)return true
  if(p.z< -37)return false
  for(const b of buildings){
    if(b.z-b.d/2>=p.z)continue
    for(let k=-1;k<=1;k++){
      const z=b.z+(b.d/2-.02)*k
      if(z<=-62.5||z>=p.z)continue
      const t=(p.z-z)/far,u=(p.z-z)/near
      const roof=p.y+(2.2-p.y)*(p.y>2.2?t:u)
      if(roof>b.h-.02)continue
      const lo=p.x+left*(left<0?u:t),hi=p.x+right*(right<0?t:u)
      if(lo>b.x-b.w/2+.03&&hi<b.x+b.w/2-.03)return true
    }
  }
  return false
}

// Bottom strip of the city's existing sign atlas. One marque, six ID panels
// and a pair of handover signs, all legible from the central aisle.
export function showroomLabels(c){
  c.save()
  c.translate(0,1792)
  c.textAlign='center';c.textBaseline='middle'
  const font=' "Microsoft JhengHei", "Noto Sans TC", sans-serif'
  const write=(x,y,size,s,c1,max)=>{
    c.font='bold '+size+'px'+font;c.fillStyle=c1;c.fillText(s,x,y,max)
  }
  const bg=c.createLinearGradient(0,0,0,256)
  bg.addColorStop(0,'#12171f');bg.addColorStop(.52,'#263345');bg.addColorStop(1,'#10151b')
  c.fillStyle=bg;c.fillRect(0,0,2048,256)
  for(const y of [8,244]){
    c.fillStyle='#bf9367';c.fillRect(18,y,988,3)
  }
  for(let i=0;i<3;i++){
    const x=47+52*i
    c.beginPath();c.moveTo(x,166);c.lineTo(x+65,61)
    c.lineTo(x+102,61);c.lineTo(x+37,166);c.closePath()
    c.fillStyle=['#f3dbaa','#e3a061','#cb6747'][i];c.fill()
  }
  write(603,103,123,'夜 線 車 行','#fff5df',675)
  write(603,199,29,'NIGHTLINE    /    MOTOR    GALLERY','#dfb887',673)
  for(const [i,{kind}] of garage.displays.entries()){
    const x=1024+i%3*256,y=Math.floor(i/3)*128
    c.fillStyle='#0e1219';c.fillRect(x,y,256,128)
    c.fillStyle=['#ee912f','#9070cc','#229b8d','#477ecc','#d3d9df','#ce523f'][i]
    c.fillRect(x+10,y+10,7,108)
    write(x+131,y+32,21,'0'+(i+1)+'    /    '+kind.toUpperCase(),'#c5cddd',205)
    write(x+131,y+82,42,vehicleStats[kind].name,'#ffedcd',202)
  }
  for(let i=0;i<2;i++){
    const y=i*128
    c.fillStyle='#19403d';c.fillRect(1792,y,256,128)
    write(1920,y+42,42,'交車區  '+(i+1),'#fdf6d9',213)
    write(1920,y+94,20,'DELIVERY','#acd6c4',205)
  }
  c.restore()
}

export function showroom(scene,{box,bulb,glass,panel,surface,indoor,pool}){
  // First eight solids are the architectural shell and service desk.
  // The remaining colliders belong to the six cars, rendered separately.
  for(const [i,b] of interiors.garage.slice(0,8).entries()){
    const {x,z,w,d,h,base}=b
    if(i===3||i===4)glass(0xffffff,x,h/2,z,w,h,d)
    else box(i===5?0x4f3c30:i===6?0x30373a:0x55524c,x,base+h/2,z,w,h,d)
  }
  const fascia=(x,y,z,w,h,yaw=0)=>panel(x,y,z,w,h,yaw,0,1792,1024,256)
  indoor(0x939899,24,.001,-73.5,26,22,1,0,-PI/2)
  box(ink,24,5.23,-73.5,25.45,.32,21.37)
  // A dark glazed upper storey and projecting bronze-lined portico.
  for(let side=0;side<4;side++){
    const yaw=side*PI/2,u=Math.sin(yaw),v=Math.cos(yaw)
    const depth=side%2?13.03:11.03,span=side%2?21.9:25.9
    surface(5,24+u*depth,7.83,-73.5+v*depth,span,2.98,yaw)
    if(side)surface(11,24+u*depth,2.58,-73.5+v*depth,span,5.1,yaw)
    for(let j=-4;j<=4;j++){
      const offset=j*span/8.1
      box(steel,24+u*(depth+.04)+v*offset,7.79,-73.5+v*(depth+.04)-u*offset,.11,3.36,.17,yaw)
    }
  }
  box(ink,24,9.51,-73.5,26.51,.25,22.33)
  box(steel,24,9.93,-73.5,12,.62,8)
  box(ink,24,5.55,-62.16,26.1,1.49,1.26)
  box(brass,24,4.837,-61.51,26.15,.076,.063)
  bulb(cream,24,4.79,-61.76,25.75,.078,.13)
  box(ink,24,5.31,-61.496,9.51,1.96,.172)
  fascia(24,5.31,-61.399,9.35,1.83)
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      box(steel,24+side*(2.85+i*2.51),2.4,-62.6,.097,4.8,.31)
    }
    box(steel,24+7.93*side,.15,-62.59,10.18,.3,.31)
    box(brass,24+7.93*side,1.03,-62.47,10.18,.045,.02)
    box(steel,24+7.93*side,3.87,-62.59,10.18,.083,.31)
    box(ink,24+side*2.873,2.02,-62.61,.14,4.03,.45)
    bulb(cream,24+side*2.865,2.03,-62.369,.046,3.78,.022)
    // Recessed timber piers and lighting rails along each wing.
    for(let i=0;i<7;i+=2){
      const z=-82.01+2.85*i
      box(0x634a37,24+side*12.626,2.46,z,.15,4.92,.21)
      box(brass,24+side*12.55,2.46,z,.042,4.92,.057)
    }
    box(steel,24+side*3.56,4.91,-73.5,.22,.28,21.43)
    bulb(led,24+side*3.56,4.744,-73.5,.074,.043,20.8)
    box(0x775743,24+side*8.08,2.43,-84.087,8.96,4.86,.16)
    for(let j=0;j<15;j++)box(0x4a3124,24+side*(3.9+j*.56),2.43,-83.98,.061,4.87,.08)
  }
  // Backlit marque, point-of-sale terminal, keyboard and low reception desk.
  box(ink,24,2.64,-84.06,7.17,4.86,.197)
  fascia(24,2.78,-83.952,6.64,1.56)
  box(0xbeb6a5,24,.806,-76.15,3.63,.061,.63)
  box(brass,24,.696,-75.862,3.51,.036,.049)
  fascia(24,.399,-75.86,1.91,.448)
  box(ink,24.48,.858,-76.31,.43,.05,.22)
  box(ink,24.68,1.027,-76.041,.46,.26,.088,0,-.13)
  box(steel,24.68,.89,-76.041,.11,.144,.085)
  bulb(0xb9d8d9,24.68,1.026,-75.989,.28,.022,.015)
  for(const [i,p] of garage.displays.entries()){
    const {x,z,yaw}=p,side=Math.sign(x-24)
    const px=24+side*12.66
    box(ink,px,2.55,z,.1,1.72,3.24)
    panel(px-.064*side,2.55,z,3.11,1.57,yaw,1024+(i%3)*256,1792+Math.floor(i/3)*128,256,128)
    box(steel,x,4.925,z,7.38,.19,.19)
    for(const dir of [-1,1]){
      box(ink,x,4.68,z+dir*1.76,6.92,.17,.22)
      bulb(led,x,4.58,z+dir*1.76,6.67,.074,.118)
      bulb(led,x+dir*3.28,4.58,z,.109,.074,3.52)
      box(0x9e926c,x,.004,z+dir*1.85,6.86,.008,.038)
    }
    pool(0xb8d8e2,x,z,7.82,5.74)
  }
  for(const [i,{x,z}] of deliveries.entries()){
    for(const s of [-1,1]){
      box(0xb5b9ae,x+s*2.07,.001,z,.095,.011,5.56)
      box(0xb5b9ae,x+s*1.72,.001,z+2.78,.72,.011,.095)
    }
    box(0xb5b9ae,x,.001,z-2.78,4.21,.011,.095)
    box(ink,x,4.33,-62.426,1.88,.84,.11)
    panel(x,4.33,-62.361,1.83,.79,0,1792,1792+128*i,256,128)
    pool(0xd7b789,x,z-1,6.16,5.3)
  }

  // Reuse the actual road-going models and their shared GPU buffers. No
  // additional asset uploads during lobby creation. The gallery has only
  // one glazed facade, so walls reject views from behind the building.
  const group=new T.Group()
  group.name='showroom-cars'
  scene.add(group)
  function* prepare(){
    while(group.children.length<garage.displays.length){
      const {kind,x,y,z,yaw}=garage.displays[group.children.length]
      const model=makeCar(kind)
      model.name='display-'+kind
      model.position.set(x,y,z)
      model.rotation.y=yaw
      model.updateMatrixWorld(true)
      model.traverse(o=>{o.matrixAutoUpdate=false})
      group.add(model)
      yield
    }
  }
  function show({position:p,far},state){
    if(Math.hypot(p.x-24,p.z+73.5)>far+35){group.visible=false;return}
    const inside=p.x>11&&p.x<37&&p.z>-84.5&&p.z<-62.5&&p.y<5.4
    const front=p.z>=-62.5&&p.y<5.4+1.34*(p.z+62.5)
    group.visible=inside||front
    if(!group.visible)return
    if(!state&&p.z> -38){group.visible=false;return}
    for(const _ of prepare()){ /* standalone views */ }
    let drawn=false
    for(let i=0;i<garage.displays.length;i++){
      const visible=!hidden(p,garage.displays[i])
      group.children[i].visible=visible
      drawn||=visible
    }
    group.visible=drawn
  }
  show.prepare=prepare
  return show
}
