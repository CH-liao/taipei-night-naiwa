import {researchDeck} from './research-decks.js'
import {games,metroX} from './venue-games.js'
import {passageArt} from './lab-passages.js'
import {fixtures} from './venue-fixtures.js'
import {labArt} from './eclipse-art.js'
import {siteExterior} from './site-exteriors.js'
import {abyssArt} from './abyss-art.js'
import * as T from 'three'
import {byId,launchCycle} from './exploration.js'
const {sin,cos,PI,abs,min}=Math
const navy=0x172736,white=0xe1e3df,steel=0x547286,gold=0xffb653,teal=0x50eeea,red=0xfa493c,wood=0x945b38,green=0x36805c
const colors={lab:teal,inn:gold,prison:0xff914d,medical:0xf1425a,casino:0xf36abc,ruins:0xae52ed,power:red,home:0xffb24c}
// One instanced animation per moving assembly. Everything fixed, including
// ornate detail, joins the sector's ordinary or emissive geometry batches.
function motion(k,x,y,z,parts,pose,geometry=k.shared.cube){
  const mesh=new T.InstancedMesh(geometry,k.shared.glow,parts.length)
  const stamp=new T.Object3D()
  for(const [i,[a,b,c,w,h,d,color,spin=0]]of parts.entries()){
    stamp.position.set(a,b,c);stamp.scale.set(w,h,d);stamp.rotation.z=spin
    stamp.updateMatrix()
    mesh.setMatrixAt(i,stamp.matrix)
    mesh.setColorAt(i,new T.Color(color))
  }
  mesh.position.set(x,y,z)
  k.group.add(mesh)
  k.animate(t=>{pose(mesh,t);mesh.updateMatrix()})
}
function rotor(k,x,y,z,r,lights){
  const parts=[]
  for(let i=0;i<18;i++){
    const a=PI*i/9,u=r*cos(a),v=r*sin(a)
    parts.push([u,v,0,.44,r*.37,.52,i%4?wood:lights,a],[u/2,v/2,0,r,.14,.17,steel,a])
    if(i%3===0)parts.push([u,v,-.7,1.9,1.24,1.5,wood])
  }
  motion(k,x,y,z,parts,(m,t)=>{m.rotation.z=sin(t*.32)*.12-.16})
  for(const s of [-1,1])k.beam(x+s*r*.55,y-r-2,x,y,z+.5,.68,steel)
}
function exhibits(a,k){
  const {id,x,y,z,w,d,zone:i,label}=a
  const {round,box,light,detail,beam,arc}=k
  fixtures(a,i,y,box,round)
  if(id==='abyss')return abyssArt(a,k,motion)
  const accent=colors[id]??teal
  if(id==='lab'){
    for(const s of [-1,1]){
      const u=x+s*13
      if(i===0){
        for(let j=-2;j<=2;j++){
          const v=z+j*12
          round(u,y+.5,v,3.5,1,3.5,navy)
          motion(k,u,y+1,v,[[0,1,0,.7,3,.8,0xdf751e,-.4],[1.5,2,0,3.2,.6,.87,gold,-.32],[3,1,0,.35,1.4,.46,steel],[3,.31,0,.15,.4,.17,teal]],(m,t)=>{m.rotation.y=sin(t+j)*.81})
          for(let l=0;l<5;l++)light(u+3+l*.09,y+1.28+l*.09,v,.05,.11,.06,white)
        }
      }else if(i>=3&&y<0){
        for(let j=0;j<5;j++)round(u,y+1+j*.59,z,6-j*.33,.58,6-j*.33,j===2?0x261c50:j%2?navy:i===3?0x67f293:0x8b7cec)
      }else{
        for(const d of [-1,1])box(u,y+1.28,z+d*12,.11,2.56,19,0x3c7293)
        for(let j=-3;j<=3;j++)light(u,y+1,z+j*7,.14,.08,6.8,teal)
      }
    }
    if(i===2){
      for(const s of [-1,1])round(x+s*18,y+11,z,1,11,1,steel)
      round(x+18,y+16,z,11,1.3,11,white)
      for(let j=0;j<6;j++)round(x-20,y+7,z-29+j*9,7,3,7,steel)
    }
  }else if(id==='medical'){
    for(const s of [-1,1]){
      if(i===0)for(const v of [0,1])light(x+s*7,y+3,z+d/2+.14,v?.82:3.2,v?3.2:.82,.16,red)
      if(i===1||i===2)for(let j=-2;j<=2;j++){
        const u=x+s*6,v=z+9*j
        box(u+s,y+1.22,v,.6,.18,1,0xa7d6e5)
        if(i===1)round(u,y+3,v,1.45,.27,1.45,teal)
      }
    }
  }else if(id==='mall'){
    if(i===0)for(const s of [-1,1]){
      for(let j=0;j<30;j++)box(x-13+j*.52,y+j*.232,z+s*4,.54,.24,2.4,steel)
      beam(x-13,y+1,x+2.6,y+8,z+s*5.2,.11,gold)
    }
    if(i===2){
      light(x,y+3,z-24,29,5,.18,0x97ccee)
    }
  }else if(id==='aquarium'){
    for(const s of [-1,1]){
      for(let j=0;j<17;j++){
        const v=z-15+j*1.7
        round(x+9*s,y+.64,v,.62,1+sin(j)*.66,.51,j%2?0xff7461:0xeab357)
        light(x+s*9.47,y+2+sin(j*2),v,.4,.31,.8,j%3?teal:gold)
      }
      motion(k,x+8*s,y+3,z,Array.from({length:22},(_,j)=>[sin(j*3),sin(j),j*.54-5,.3,.38,.87,j%2?0x61d9e8:0xe2a650]),(m,t)=>{m.position.z=z+6*sin(t*.36);m.position.y=y+3+sin(t)*.27})
      if(i===2)for(let j=-7;j<=7;j++)beam(x+s*9,y+2,x+s*4,y+6,z+j*2,.22,white)
    }
  }else if(id==='casino'){
    for(const s of [-1,1])for(let j=-2;j<=2;j++){
      const u=x+s*11,v=z+6*j
      round(u,y+1.1,v,3.3,.15,3.3,green)
      for(let l=0;l<6;l++)detail(u+cos(l),y+1.28,v+sin(l),.26,.24,.26,l%2?red:white)
    }
    if(i===3)for(let j=0;j<3;j++)for(let f=0;f<9;f++)light(x-11+f*.6,y+.2+j*.3,z,.55,.28,1,gold)
  }else if(id==='home'){
    for(const s of [-1,1])for(let j=-2;j<=2;j++){
      const u=x+s*11,v=z+10*j
      if(i===1){
        for(const f of [-1,1])box(u+f*1.14,y+.95,v-.36,.72,.6,.26,white)
      }else if(!i)for(let f=0;f<4;f++){
        box(u,y+.18+f*1.35,v,5,.14,2,0xca6434)
        for(const l of [-1,0,1])box(u+l*1.62,y+.74+f*1.35,v,1.44,1,1.7,0xc3a06a)
      }
    }
  }else if(id==='inn'){
    for(let j=-2;j<=2;j++)for(const s of [-1,1]){
      const u=x+s*11,v=z+j*6
      if(i===1){
        round(u,y+.94,v,4.5,.12,4.5,0x62aea4)
      }else if(i===2){
        box(u-1.4,y+.6,v,.7,.27,2.4,white)
      }else{
        box(u,y+1.9,v,.37,3.8,.37,wood)
        round(u,y+2.5,v,1,1.6,1,0xf4c385)
      }
    }
  }else if(id==='ruins'&&!i){
    rotor(k,x-34,y+19,z-21,17,accent)
    for(let j=0;j<18;j++){
      const u=x+21+14*cos(j*PI/9),v=z+14*sin(j*PI/9)
      if(j%4)box(u,y+1.6,v,1.8,1,1,0x99634b)
      const h=12+sin(j)*5
      box(x+46,y+h,z-36+j*4,3,.3,4.2,wood)
      for(let l=0;l<6;l++)detail(x+45+sin(l)*.4,y+h-.66*l,z-36+j*4,.6,.91,.4,green)
    }
    round(x+21,y+6,z,31,.87,31,0x763443)
    for(let j=0;j<8;j++)box(x-23,y+6+j*.55,z+26,20-2*j,.58,16,0x47344a)
  }else if(id==='sky'&&i===2){
    for(let j=0;j<12;j++)round(x,y+j*.75,z,23-j*j*.13,.83,23-j*j*.13,white)
    motion(k,x,y+8,z,[[8,1,0,22,3,3,steel,.33],[18,4.44,0,1,3.3,3.3,teal,.33]],(m,t)=>{m.rotation.y=t*.13})
    for(let s of [-1,1])for(let j=0;j<3;j++)beam(x+16+s*2,y,x+16,y+2,z+9+j,.3,gold)
  }else if(id==='prison'&&!i){
    for(const s of [-1,1])for(const t of [-1,1]){
      const u=x+s*(w/2-4),v=z+t*(d/2-4)
      box(u,y+11,v,6,2,6,navy)
      light(u,y+11.5,v,6.1,.26,6.1,gold)
    }
  }else if(id==='power'&&!i){
    for(const s of [-1,1]){
      for(let j=0;j<16;j++)round(x+s*25,y+7+j,z-12,12+(j-10)**2*.09,1,12+(j-10)**2*.09,0x8d8278)
    }
  }else if(id==='ship'||id==='rig'){
    if(!i){
      for(const s of [-1,1]){
        const u=x+s*(w/2-10)
        beam(u,y+22,u+14*s,y+30,z-14,1.5,gold)
        box(u+14*s,y+24,z-14,.13,12,.14,navy)
        for(let j=0;j<6;j++)beam(u-4,y+j*3,u+4,y+j*3+3,z-14,.29,steel)
      }
      if(id==='rig')for(let j=0;j<22;j++)box(x,y-j*.35,z+28.5,2,.11,.5,gold)
      else box(x,y-2.35,z,w-1,4,d-1,0x792d27)
    }
  }else if(id==='tunnel'){
    for(const s of [-1,1])box(x,y+.085,z+s*.84,w,.17,.13,steel)
    for(let j=-10;j<=10;j++)light(x+11*j,y+4.6,z,4,.1,.43,white)
    const car=[]
    for(let j=-2;j<=2;j++){
      car.push([j*9,1.67,0,8.77,3.2,2.9,0xb8c7cd],[j*9,.6,0,8.79,.58,2.96,0x2d7695])
      for(let m=-2;m<=2;m++)car.push([j*9+1.61*m,2.2,0,1.28,.95,3,navy])
    }
    motion(k,x,y,z,car,(m,t)=>{m.position.x=metroX(t)})
  }
  if(label.includes('停機坪')){
    for(let j=0;j<32;j++){const a=j*PI/16;arc(x+8*sin(a),y+.04,z+8*cos(a),1.6,.08,.5,gold,a)}
    for(const s of [-1,1])box(x+s*2,y+.08,z,1,.1,7,white)
    box(x,y+.08,z,4,.1,1,white)
  }
}
export function explorationArt(a,k){
  const {x,y,z,d,w,pieces,id,label,zone}=a
  const {box,detail,light,panel,round}=k
  researchDeck(a,k)
  if(id==='abyss')return abyssArt(a,k,motion)
  const accent=colors[id]??teal
  for(const p of pieces)box(...p)
  if(id==='mine'||id==='drain')return passageArt(a,k,motion)
  if(id==='lab'||id==='vault'||id==='tube'||id==='prototype')labArt(a,k,motion)
  if(id==='prototype')return
  if(id==='pool')return
  if(id==='tunnel'){exhibits(a,k);return}
  const site=byId[id]
  if(site){
    siteExterior(site,a,k)
    for(const [key,u,h,v] of games)if(key===id&&y===h){
      for(let j=0;j<12;j++){
        const a=j*PI/6
        light(u+1.63*cos(a),h+.068,v+1.63*sin(a),.26,.075,.26,j%3?teal:gold)
      }
      panel(u,y+2.67,v-1.65,4.25,.98,'E  ·  互動區')
    }
    const {landing:l}=site
    // Lift indicators face both the street and the interior.
    panel(l.x,y+3.14,l.z+1.89,min(5.5,w*.53),.78,label,PI)
    for(const s of [-1,1]){
      light(l.x+s*2.27,y+1.36,l.z,.12,2.72,.12,accent)
      light(l.x+s*1.15,y+.063,l.z,2.2,.06,2.4,s===1?accent:0xf8964b)
    }
    if(!zone&&!site.existing&&!site.open){
      panel(x,y+4,z+d/2+.26,12,1.64,label)
      for(const s of [-1,1]){
        box(x+s*3.14,y+2,z+d/2,.38,4,.54,navy)
        for(let u=7;u<w/2-2;u+=5){
          box(x+s*u,y+2.5,z+d/2,4.4,3.9,.11,navy)
          detail(x+s*u,y+2.5,z+d/2+.09,3.9,3.4,.13,0x295979)
          light(x+s*u,y+.71,z+d/2+.18,4,.06,.11,accent)
        }
      }
    }
    if(zone===0&&site.existing)panel(site.street.x,y+3,site.street.z-.8,7,1.32,label)
    for(const [u,h,v,b,r,depth]of pieces){
      if(r===.88){
        if(id==='terminal'||id==='atc'||id==='command'||id==='tower'||id==='lab'){
          box(u,h+.94,v,1.3,.9,.13,navy)
          light(u,h+.95,v+.079,1.08,.66,.028,accent)
          detail(u,h+.48,v+.4,.9,.04,.32,steel)
        }else for(let j=-1;j<=1;j++)detail(u+j,h+.66,v,.56,.44,.53,j?gold:teal)
      }else if(r===2.65){
        for(let j=-4;j<=4;j++)detail(u+j*.5,h,v+depth/2,.13,2.47,.11,steel)
      }
    }
    exhibits(a,k)
  }else if(id==='bay'){
    const deck=[[0,-.43,0,46,.86,46,0x344c5d]]
    for(let i=0;i<36;i++)deck.push([19*sin(i*PI/18),.03,19*cos(i*PI/18),.57,.08,.57,i%3?gold:teal])
    motion(k,1679,0,z,deck,(m,t)=>{m.position.y=launchCycle(t,k.shared.lab?.lift).floor})
    for(const side of [-1,1]){
      motion(k,1679,19,z,[[0,0,0,22,.56,49,0x405069],[-10.8*side,-.32,0,.27,.21,47,gold]],(m,t)=>{
        m.position.x=1679+side*(11+launchCycle(t,k.shared.lab?.lift).aperture)
      })
      for(let j=0;j<5;j++)light(1679+side*22.9,-14+3*j,z,.12,.1,42,teal)
    }
    // The lower edge rests above the complete gate assembly, including
    // the projecting light strips. Match the physical 7 m doorway centre.
    const gateX=1616.5,postTop=4.2,signY=postTop+1.04
    box(gateX,6.48,z-42.5,17,.41,5.2,steel)
    for(const s of [-1,1]){
      for(let i=0;i<7;i++)detail(gateX+s*(1+i),6.18,z-42.5,.12,.26,4.99,navy)
      light(gateX+s*3.15,6.02,z-43.38,4.86,.059,.33,white)
      detail(gateX+s*3.87,3.67,z-41.55,.48,.42,.94,navy)
      light(gateX+s*3.87,3.67,z-42.03,.2,.17,.03,red)
      for(let j=0;j<8;j++)detail(gateX+s*4.02,.25+j*.22,z-41.26,.57,.17,.063,j%2?navy:0xd7a04c)
    }
    for(const u of [1628,1635,1642]){
      round(u,9.1,z-40,3.15,2.32,3.15,steel)
      round(u,10.32,z-40,3.34,.28,3.34,navy)
      for(let j=0;j<5;j++)round(u,8.7+j*.31,z-40,3.28,.065,3.28,white)
      light(u,10.62,z-40,.27,.42,.27,0xff754b)
    }
    box(gateX,signY,z-44.65,14.34,2.08,1.02,navy)
    panel(gateX,signY,z-45.18,14,1.73,label,PI)
    light(gateX,postTop+.08,z-45.17,14,.07,.06,teal)
    recoveryExterior(k,z)
    for(let j=0;j<12;j++){
        const u=1627+6.7*j
        box(u,4,z-40.48,6.4,4.6,.36,navy)
        box(u,4,z-40.7,6,4.2,.24,0x25445b)
        light(u,1.9,z-40.87,6,.08,.08,teal)
        box(u,4,z+40.46,6.2,4.8,.2,navy)
        for(let n=0;n<4;n++){
          detail(u-2.1+n*1.4,4,z-40.855,.065,4.16,.06,steel)
          detail(u,2.53+n*.89,z+40.61,5.84,.64,.14,steel)
        }
        detail(u,5.37,z-40.88,5.91,.11,.073,white)
      }
    for(const s of [-1,1]){
      box(gateX+s*4,postTop/2,z-40.9,.58,postTop,.65,white)
      light(gateX+s*3.6,postTop/2,z-40.92,.14,postTop,.66,teal)
      for(let j=0;j<6;j++){
        const v=z+s*(11+4*j)
        for(const u of [1613,1645]){
          box(u,4.48,v,.76,9,.87,steel)
          light(u,6.53,v,.84,3,.96,teal)
          box(u,9,v,4,.5,.98,white)
        }
        for(const u of [1610.8,1642]){
          box(u,1.12,v,3.4,2.24,3.72,j%3?0x3b4b58:0x874833)
          for(const side of [-1,1]){
            for(let n=0;n<6;n++)detail(u+side*1.71,1.16,v-1.47+n*.59,.06,1.85,.16,steel)
            detail(u,1.12+side*.99,v,3.51,.15,3.8,navy)
            detail(u+side*1.15,1.17,v, .1,2.34,3.85,0xc3a378)
            detail(u,1.23,v+side*1.89,.7,.46,.04,white)
          }
        }
      }
      for(let j=0;j<22;j++){
        const a=PI*j/11
        k.arc(1629+8*sin(a),.05,z+22*s+8*cos(a),2,.04,.26,teal,a)
      }
    }
    for(const s of [-1,1])for(const q of [-1,1]){
      light(x+24+s*22,19.38,z+q*12,.42,.15,22,teal)
      light(x-26+s*9,.056,z+q*22,.28,.06,18,gold)
    }
  }
}

function recoveryExterior({box,detail,light,round},z){
  // Flush security booths and a key reader on the outside of the existing piers.
  for(const s of [-1,1]){
    const x=1616.5+6.18*s
    box(x,2.1,z-40.64,3.1,3.96,.56,steel)
    box(x,2.21,z-40.96,2.73,1.39,.16,navy)
    for(let i=-1;i<=1;i++)detail(x+.89*i,2.22,z-41.054,.8,1.28,.048,0x426d80)
    detail(x,1.44,z-41.11,2.89,.13,.45,white)
    for(let j=0;j<8;j++)detail(x,3.1+j*.12,z-41.04,2.98,.056,.25,navy)
    const p=1616.5+3.85*s
    detail(p,1.56,z-41.37,.46,.68,.18,navy)
    light(p,1.65,z-41.47,.28,.25,.03,teal)
    detail(p,1.43,z-41.47,.27,.044,.026,white)
    // Drain stacks, service valves and corrosion trails along the rear.
    for(let i=0;i<5;i++){
      const u=1655+s*(5+10*i),v=z+40.87
      round(u,3.96,v,.39,7.92,.39,steel)
      for(const h of [1.15,5.25,7.5])detail(u,h,v,.59,.16,.56,h===5.25?gold:navy)
      for(let n=0;n<3;n++)detail(u+.37+n*.1,7.6-.21*n,v-.257,.076,.56+n*.45,.03,0x795842)
    }
    for(let j=0;j<5;j++){
      const v=z+s*(11.4+j*6.33)
      box(1709.53,4.8,v,.12,3.67,5.68,navy)
      for(let n=0;n<7;n++)detail(1709.7,3.42+n*.45,v,.27,.23,5.31,steel)
      light(1709.75,2.66,v,.074,.088,5.34,j===0?gold:teal)
    }
    // The double freight tracks stop at the cargo opening.
    for(const dx of [-.27,.27])detail(1717,.04,z+s*2.46+dx,14.2,.02,.15,0x343f49)
    for(let j=0;j<7;j++)detail(1711.5+j*1.72,.055,z+s*6.95,1.31,.025,.21,gold)
    for(let j=0;j<8;j++){
      const v=z-20.3+j*5.8,u=1679+s*23.52
      box(u,19.54,v,2.34,.37,4.95,steel)
      detail(u,19.78,v,.93,.16,3.24,navy)
      for(const n of [-1,1])detail(u,19.8,v+1.94*n,1.7,.2,.28,gold)
    }
  }
  for(let i=0;i<4;i++)box(1655,6.87+.25*i,z+40.67,106,.16,.22,i===2?0xb67f4f:steel)
}
