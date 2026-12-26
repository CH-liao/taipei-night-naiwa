import {venues,expressRoads,roads,shops} from './map.js'
import {vendors,businessOpen} from './urban.js'
const {PI}=Math,half=PI/2

// Cut road runs where they meet, so markings stop before each actual junction.
// The two airport through-lanes are painted directly on the apron.
export function buildRoads({asphalt,junction,pavement,box,bulb,pool}){
  for(const [x,z,w,d] of [[0,-205,214,196],[0,237,214,148],[205,-205,196,196],[205,0,196,214],[205,209,196,204]]){
    pavement(0xadafa5,x,-.034,z,w,d,1,0,-half)
  }
  const horizontal=expressRoads.filter(r=>r.z1===r.z2)
  const vertical=expressRoads.filter(r=>r.x1===r.x2)
  const crossings=[]
  for(const h of horizontal)for(const v of vertical){
    const x=v.x1,z=h.z1
    if(x<h.x1||x>h.x2||z<v.z1||z>v.z2)continue
    crossings.push({x,z,w:v.w,d:h.w})
    if(roads.includes(x)&&roads.includes(z))continue
    junction(0xf8f6ea,x,-.009,z,v.w,h.w,1,0,-half)
  }
  for(const r of expressRoads){
    const across=r.z1===r.z2,offset=across?r.z1:r.x1
    const lo=across?r.x1:r.z1,hi=across?r.x2:r.z2
    const cuts=[]
    for(const c of crossings){
      const mid=across?c.x:c.z,rad=(across?c.w:c.d)/2
      if((across?c.z:c.x)===offset&&mid>=lo&&mid<=hi)cuts.push([mid-rad,mid+rad])
    }
    if(!across&&hi===-96)cuts.push([-102.5,-89.5])
    if(across&&lo===96)cuts.push([89.5,102.5])
    if(!across&&lo===96)cuts.push([89.5,102.5],[106,163])
    if(!across&&lo===162)cuts.push([162,163])
    cuts.push([hi,hi])
    let start=lo
    for(const [end,next] of cuts.sort(([a],[b])=>a-b)){
      const len=end-start,mid=(start+end)/2
      if(len>.1){
        const x=across?mid:offset,z=across?offset:mid
        asphalt(0xf8f6ea,x,-.009,z,r.w,len,1,across?half:0,-half)
        // Reflective lane markers and recessed light strips along the long stretches.
        for(let p=start+6;p<end-3;p+=12){
          const edge=offset+r.w/2+.33
          const X=across?p:edge,Z=across?edge:p
          box(0x494944,X,.028,Z,across?1.18:.22,.056,across?.22:1.18)
          bulb(0xd9bb76,X,.063,Z,across?.8:.12,.03,across?.12:.8)
          if(len>60)pool(0x765c3a,X,Z,3.2,3.2)
        }
      }
      start=Math.max(start,next)
    }
  }
}

const titleColors=[0x729782,0xc1894f,0xa96243,0x709bbc]
export const statusLamps=[
  ...shops.map(s=>({id:s.id,x:s.x,y:s.type==='garage'?3.95:3.02,z:s.type==='garage'?-62.18:s.z+3.97})),
  ...vendors.map(v=>({id:v.id,x:v.x,y:2.164,z:v.z+v.side*1.346}))
]

export function buildHalls({box,bulb,disk,pool,bloom,surface,sign}){
  const iron=0x30383b,brass=0xd49953
  for(const [i,{x,z,shell,fixtures}] of venues.entries()){
    const tone=titleColors[i],daylight=i%2?0xc9eafe:0xffde9c
    for(const b of shell)box(b.base?iron:0x6f716b,b.x,b.base+b.h/2,b.z,b.w,b.h,b.d)
    for(const side of [-1,1]){
      const yaw=side>0?0:PI
      sign(16+i,x,4.84,z+side*8.06,5.06,1.28,yaw)
      sign(28+i,x,4.68,z+side*7.61,5.02,1.21,yaw+PI)
      box(iron,x+side*9.512,2.72,z,.236,3.33,4.51)
      sign(36+i,x+side*9.38,2.72,z,4.33,3.21,-side*half)
      for(const s of [-1,1]){
        sign(36+i,x+s*6.34,2.66,z+side*7.49,3.38,2.53,yaw+PI)
        box(iron,x+s*6.34,2.66,z+side*7.56,3.56,2.71,.122)
      }
      box(tone,x,5.44,z+side*8.03,20.28,.37,.35)
      bulb(daylight,x,3.972,z+side*7.84,5.01,.07,.38)
      pool(daylight,x,z+side*8.08,10,7)
      for(const s of [-1,1]){
        surface(i===0?9:i===3?10:11,x+s*6.3,2.63,z+side*8.033,7.29,5.14,yaw)
        surface(i===0?2:11,x+s*6.3,2.74,z+side*7.651,7.29,5.39,yaw+PI)
        box(iron,x+s*2.646,2,z+side*7.84,.17,4,.63)
        for(let j=0;j<3;j++)box(brass,x+s*2.646,.31+j*.4,z+side*7.84,.18,.17,.64)
        box(tone,x+s*6.3,1,z+side*8.075,7.04,.14,.07)
        // Tall high-level clerestory opposite the low work lamps.
        surface(i===0?2:i===2?11:4,x+side*9.647,3.11,z+s*3.93,7.76,4.8,-side*half)
        surface(i===0?3:i===2?11:5,x+side*10.036,2.79,z+s*3.93,7.77,5.44,side*half)
        bulb(daylight,x+side*5,5.217,z+s*3.1,4.14,.079,.182)
        pool(daylight,x+side*3.64,z+s*3,9,8)
      }
    }
    for(const s of [-1,1]){
      // A long visual line catches the eye from both open doors.
      box(iron,x+s*2.31,4.54,z,.107,.13,15.26)
      bulb(daylight,x+s*2.31,4.46,z,.079,.043,15.23)
      for(let j=-1;j<=1;j++)box(iron,x+s*2.31,4.99,z+j*5,.074,.87,.074)
      if(i===0){
        disk(iron,x,3.87,z+s*4.43,1.31,.17,1.31,0,half)
        disk(0xe5dfb9,x,3.87,z+s*4.43,1.17,.205,1.17,0,half)
        box(iron,x,4.88,z+s*4.43,.08,.93,.08)
        for(const side of [-1,1]){
          box(iron,x+.075,4.031,z+s*4.43+side*.112,.041,.38,.025,0,0,-.43)
          box(iron,x-.2,3.811,z+s*4.43+side*.112,.43,.042,.025,0,0,.28)
        }
        for(let k=-6;k<=6;k++)box(0x997b47,x+s*2.19,.011,z+k*1.18,.112,.027,1.043)
      }else if(i===1){
        box(brass,x+s*5,4.2,z,.26,.27,14.26)
        for(let k=-1;k<=1;k++)disk(0x7f8283,x+s*5,4.23,z+k*5.78,.42,.11,.42,0,half)
      }else if(i===2){
        box(brass,x+s*5.33,4.3,z,.28,.32,14.62)
        box(iron,x+s*5.33,4.07,z,.39,.16,14.62)
        for(let k=-1;k<=1;k++)box(0x584e44,x+s*5.33,4.97,z+k*6.18,.112,1.04,.13)
        for(let j=0;j<3;j++){
          disk(j===1?0xb06c33:0x656869,x+s*6,3.43,z+(j-1)*.26,.044,1.44,.044)
        }
        box(0xc58b37,x+s*6,2.67,z,.314,.19,.88)
      }else{
        for(const k of [-1,0,1]){
          box(0x634b35,x+s*6.6,4.26,z+k*4.11,2.6,.11,.09)
          for(const edge of [-1,1])box(iron,x+s*6.6+edge*1.1,4.9,z+k*4.11,.043,1.27,.043)
          for(const dir of [-1,1])sign(39,x+s*6.6,3.38,z+k*4.11+dir*.032,2.27,1.66,dir>0?0:PI)
        }
      }
    }
    if(i===2){
      box(0xd29c45,x,4.14,z,11.48,.47,.71)
      for(let k=-7;k<=7;k++)box(iron,x+k*.704,4.14,z,.27,.56,.733,0,0,.47)
    }
    for(let k=-2;k<=2;k++){
      const Z=z+k*3.55
      box(iron,x,5.431,Z,19.74,.29,.16)
      box(0x797d79,x,6.046,Z,20.06,.128,.19)
      for(const s of [-1,1])box(tone,x+s*9.473,2.63,Z,.16,5.26,.17)
    }
    for(const [j,f] of fixtures.entries()){
      const X=f.x,Z=f.z,h=f.h
      box([0x875c3a,iron,0x896a48,0x716250][i],X,h/2,Z,f.w,h,f.d)
      if(i===0){
        for(let k=-3;k<=3;k++)bulb(k===0?0xb49f73:0x725c43,X+k*.5,h+.015,Z,.46,.024,.71)
        box(iron,X,.154,Z,4.01,.21,.81)
        box(0x895736,X,.695,Z+Math.sign(Z-z)*.35,4,.41,.11)
        for(const side of [-1,1])box(iron,X+side*1.72,.45,Z,.085,.864,.8)
      }else if(i===1){
        for(const s of [-1,1])box(brass,X+s*.92,h-.12,Z,.15,.28,4.14)
        for(let k=-3;k<=3;k++)box(0x7b8281,X,h+.028,Z+k*.48,1.65,.056,.203)
        disk(0x758791,X,1.59,Z,.79,1.54,.79,0,half)
        for(const side of [-1,1]){
          box(0x436572,X,1.62,Z+side*1.048,1.53,.84,.541)
          disk(iron,X,1.59,Z+side*.724,.82,.174,.82,0,half)
          sign(33,X,1.62,Z+side*1.337,1.31,.323,side>0?0:PI)
          bulb(side>0?0x56ba8c:brass,X-Math.sign(X-x)*.785,1.69,Z+side*1.07,.06,.136,.16)
        }
        for(let k=-2;k<=2;k++)disk(0x383d40,X,1.59,Z+k*.224,.821,.09,.821,0,half)
      }else if(i===2){
        for(const s of [-1,1])box(iron,X+s*.88,h/2,Z,.12,h+.05,f.d+.061)
        for(let k=.35;k<h;k+=.37)box(0x5e4636,X,k,Z,3.02,.032,f.d+.026)
        sign(34,X,h*.54,Z-Math.sign(Z-z)*1.335,1.68,.43,Z<z?0:PI)
        sign(38,X-Math.sign(X-x)*1.528,h*.54,Z,1.68,1.21,X<x?half:-half)
        for(const s of [-1,1])box(0xab8a56,X+s*1.396,h/2,Z,.16,h,2.64)
      }else{
        box(0xab8056,X,h,Z,4.17,.098,1.57)
        for(let k=-2;k<=2;k++)box([0x598c8a,0x7a623d,0x92725f][(j+k+3)%3],X+k*.61,h+.088,Z,.522,.085,1.18)
        const plane=Z+Math.sign(Z-z)*.38
        box(0x77452e,X,1.58,plane,2.31,1.27,.16)
        for(const s of [-1,1])sign(39,X,1.58,plane+s*.088,2.06,1.15,s>0?0:PI)
        for(let k=-2;k<=2;k++)disk([0xad6541,0x635434,0x246568][(k+2)%3],X+k*.36,1.17,Z-Math.sign(Z-z)*.46,.228,.21,.228)
      }
    }
  }
  for(const [i,v] of vendors.entries()){
    const {x,z,side,yaw,counter:c,awning:a}=v
    const tone=[0x863933,0x337367,0xb89165,0x40647d][i]
    box(iron,x,.426,c.z,c.w,.852,c.d)
    box(tone,x,.42,c.z+side*.254,c.w-.13,.64,.05)
    box(0x9e9c8e,x,.845,c.z,2,.086,.53)
    for(const s of [-1,1])box(iron,x+.94*s,1.53,c.z,.063,1.4,.077)
    box(tone,x,2.265,a.z,a.w,.13,a.d)
    for(let j=-4;j<=4;j++)box(j%2?tone:0xbaad8a,x+j*.24,2.35,a.z,.239,.08,1.089)
    sign(20+i,x,2.39,z+side*1.371,1.83,.44,yaw)
    // Trays of skewers, bottled tea, coffee tins and stacked bowls.
    for(let j=-3;j<=3;j++){
      const h=[.059,.28,.21,.127][i],X=x+j*.206
      box([0xb2703b,0x788c59,0x8b6242,0xe1ddc0][i],X,.888+h/2,c.z,.156,h,i===0?.39:.21)
      if(i===0)box(0xd4b48b,X,.94,c.z+.19*side,.026,.023,.174)
      else box(i===1?0x539c8e:0xc0b499,X,.9+h,c.z,.165,.027,.213)
    }
    bloom(0x906f47,x,1.53,c.z+side*.353,2.19,1.56,1,yaw)
  }
}

// Reuse the traffic light batch for a lit strip on an open shop, and one
// short red standby light when its clerk has finished their shift.
export function shopLights(seconds,update){
  for(const p of statusLamps){
    const open=businessOpen(p.id,seconds)
    update(p.x,p.y,p.z,open?1.54:.23,.057,.091,open?0xffe0a7:0xd64835)
  }
}
