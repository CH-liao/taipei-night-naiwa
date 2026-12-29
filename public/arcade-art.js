import {arcadeLabels,gameNames} from './arcade.js'

const cyan=0x57edf8,gold=0xffc262,coral=0xff7853,cream=0xffeed5,ink=0x182633
const signs=[-1,1],{PI,cos,sin}=Math
export function drawArcade(a,{quad,box,light,round,detail,bays,moving,panel}){
  const {x,z,part,game}=a
  const edge=a.hall?gold:cyan
  if(part==='hall'){
    quad(x,z,41,35,.008,0x192d42)
    for(let j=-4;j<=4;j++){
      quad(x+4*j,z,.05,35,.015,0x45647b)
      if(j)quad(x,z+4*j,41,.047,.016,0x486987)
    }
    for(const side of signs){
      const X=x+side*20.49
      for(let j=-2;j<=2;j++){
        light(X,3.34,z+j*6.8,.053,6.61,.14,j%2?coral:cyan)
        bays.panel(57,X,3.52,z+j*6.8,0,side,6.55,6.77,0x9dbecc)
        bays.panel(55,x+side*21.02,3.52,z+j*6.8,0,-side,6.6,6.91,0x9abcbd)
      }
      for(const dz of [-13,10])for(const y of [.43,1.39,5.34,6.36]){
        light(x+side*18,y,z+dz,.915,.119,.915,edge)
      }
      light(x+side*1.95,.024,z,.11,.026,34.8,edge)
      light(x+side*7.4,10.25,z,.31,.32,13.05,edge)
      for(const [w,d,h] of [[42,36,7.35],[35,28,8.56],[23,21,9.42]]){
        light(x,h,z+side*(d/2+.02),w,.114,.084,side<0?cyan:gold)
        light(x+side*(w/2+.02),h,z,.084,.114,d,edge)
      }
    }
    panel(x,4.23,z-17.46,28,3.8,arcadeLabels[1],0,'ink')
    panel(x,5.04,z+17.46,6.3,1.39,arcadeLabels[3],PI,'green')
    for(const dz of [-14,-7,0,7,14]){
      box(x,6.71,z+dz,39,.58,.76,ink)
      for(const k of signs)light(x+9.8*k,6.39,z+dz,17.92,.076,.42,k<0?cyan:gold)
      moving(x,6.33,z+dz,3.02,.076,.48,cream,16,7,dz)
    }
    for(const side of signs){
      const u=x-12+side*1.38
      panel(u,2.36,z+12.91,2.21,.72,arcadeLabels[2],PI,'gold')
      light(u,1.54,z+12.91,.63,.104,.12,gold)
      box(u,.76,z+12.92,1.15,.42,.08,ink)
    }
    return
  }
  if(part==='front'){
    panel(x,6.22,z+.92,30.85,2.92,arcadeLabels[0],0,'ink')
    for(const side of signs){
      const u=x+side*4.25
      light(u,1.91,z+.034,.21,3.82,.086,edge)
      light(x+side*12.25,2.11,z+1.73,.16,4.22,.036,gold)
      bays.panel(54,x+side*12.68,2.05,z+.017,1,0,14.54,4.01,0x94ccdc)
      for(let j=0;j<6;j++)light(x+side*(6+j*2.4),2.01,z+.043,.074,3.75,.074,j%2?gold:cyan)
      light(x+side*2,.028,z+1.35,3.48,.037,.091,cream)
    }
    for(const y of [4.76,7.68]){
      light(x,y,z+.94,30.98,.095,.065,edge)
      moving(x,y,z+.99,4.72,.129,.074,cream,12.8,5.1,y)
    }
    light(x,4.188,z+1.46,29,.12,.43,cream)
    return
  }
  if(part==='counter'){
    panel(x,3.68,z-.59,6.34,1.01,arcadeLabels[2],PI,'gold')
    light(x,1.01,z-.59,6.48,.098,.064,gold)
    for(let i=-2;i<=2;i++){
      detail(x+i,.42,z-.579,.84,.41,.04,ink)
      light(x+i,.54,z-.61,.24,.065,.023,cyan)
    }
    return
  }
  if(part!=='machine')return
  const color=[coral,cyan,gold][game],face=z+.97
  panel(x,2.89,face,2.36,.477,gameNames[game],0,['red','blue','gold'][game])
  light(x,.136,face,2.31,.089,.039,color)
  for(const k of signs)light(x+k*1.161,1.7,face,.086,2.84,.074,color)
  box(x,.49,face,1.51,.54,.052,ink)
  for(let j=0;j<4;j++)light(x-.48+j*.32,.79,face+.027,.19,.11,.076,j===0?cream:color)
  if(game===2){
    const {w,d,h,base}=a.screen
    bays.glass(x,base+h/2,z,w,h,d,0x88d8ea)
    box(x,1.8,z-.92,2.41,1.61,.06,ink)
    // A hanging three-finger claw and a row of milk frogs under glass.
    light(x,2.44,z,.051,.38,.051,gold)
    for(const k of signs)box(x+k*.117,2.13,z,.08,.29,.083,cream)
    for(let i=-1;i<=1;i++){
      const u=x+i*.648,c=i===0?gold:0x67d6a8
      round(u,1.29,z+.35,.58,.5,.49,c)
      round(u,1.23,z+.397,.49,.26,.46,cream)
      for(const k of signs){
        round(u+k*.168,1.55,z+.35,.179,.179,.179,c)
        round(u+k*.168,1.55,z+.412,.108,.118,.107,ink)
      }
    }
  }else{
    box(x,1.8,face,2.08,1.42,.049,ink)
    if(game===0){
      for(let j=0;j<24;j++){
        const t=j*PI/12
        light(x+.542*cos(t),1.81+.542*sin(t),face+.04,.076,.074,.025,coral)
      }
      moving(x,1.81,face+.05,.218,.218,.037,cream,.37,2.33,0)
      light(x,1.81,face+.04,1.71,.021,.021,coral)
    }else for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      light(x+.493*i,1.8+.427*j,face+.042,.38,.319,.025,i===-j?cyan:0x295270)
    }
  }
}
