// Small static landmarks. Place actual obstacles before seeding the forest.
// No new entity types or per-frame searches in the simulation.
import {ledges} from './world-coast.js'
export function districts({add,art,terrain,site,island,solids,crossesRoad,decor}){
  function fixture(part,x,z,w,d,h,label){
    const y=terrain(x,z)
    const b=add(x,z,w,d,h,y,0x55626a)
    b.hidden=true
    art(part,x,z,y,{w,d,h,label})
  }
  // The four east campus parcels were once industrial lots. Keep the north
  // entrances, east-west cross streets and supply strips free of trunks.
  function trees(x,z,scale){
    if(crossesRoad(x,z,1.8)||solids.some(b=>Math.abs(x-b.x)<b.w/2+1&&Math.abs(z-b.z)<b.d/2+1))return
    const y=terrain(x,z)
    const backing=add(x,z,.32*scale,.32*scale,2.5*scale,y,0x79593b,'treeTrunk')
    backing.hidden=true
    decor.push({kind:'tree',x,z,y,scale,backing,planted:true,outer:true})
  }
  for(const x of [336,432])for(const z of [394,491]){
    art('grove',x,z,0,{court:x===336&&z===394})
    for(const s of [-1,1]){
      for(const t of [-24,-14,14,24])trees(x+t,z+s*9,1.36+.24*Math.cos(t+x))
      trees(x+31*s,z,1.55)
    }
  }
  // Street trees along the Gongguan pedestrian approach.
  for(const [x,z] of [[-75,570],[-61,572],[-48,574],[-35,574],[-78,598],[-70,608],[-57,612],[-31,599],[-16,606],[-5,610]])
    trees(x,z,1.28)
  // Mineral pools on stone plinths in the courtyards below the inns.
  for(const x of [-892,-768,-643])for(const z of [-1283,-1168,-995]){
    if(x===-892&&z===-1168)continue // west hairpin
    fixture('spring',x,z,17,10,1.05,'北投溫泉')
    const u=x+21
    if(!crossesRoad(u,z,8))site('lodge',u,z,13,11,5.2,0x785845,'湯屋')
  }
  for(const [x,z] of [[1212,645],[1272,820],[1162,1175],[1155,1330],[858,1190]]){
    for(let i=-3;i<=3;i++){
      const u=x+8*i,v=z+Math.sin(i*2)*3
      fixture('outcrop',u,v,7.8,7,3.5+Math.cos(i*1.3)*2)
    }
  }
  const {x:ix,z:iz}=island
  site('lodge',ix-15,iz-30,19,12,5.6,0x936143,'守燈人宿舍')
  for(const side of [-1,1]){
    for(let j=-5;j<=5;j++){
      const x=ix+j*8,z=iz+side*(63+Math.cos(j*1.6)*3)
      fixture('outcrop',x,z,7.6,8,2.4+Math.sin(1.63*j+side)*1.5)
    }
    for(let j=-2;j<=2;j++){
      const x=ix+side*35,z=iz+21*j
      add(x,z,5,5,2.55,0,0).hidden=true
      add(x-3*side,z+3,3,3,2.05,0,0).hidden=true
    }
  }
  for(const side of [-1,1]){
    for(let j=-6;j<=6;j++){
      if(Math.abs(j)===1)continue
      const x=ix+side*(43+Math.sin(j*7)),z=iz+j*10
      fixture('outcrop',x,z,7.4,10.4,1.8+Math.cos(j*2.4)*1.2)
    }
    for(let j=-4;j<=4;j++){
      if(j===1)continue
      trees(ix+side*(24+3*Math.cos(j*11)),iz+j*12,.83+.26*Math.cos(j*1.3))
    }
  }
  art('islandPaths',ix,iz,0)
  // Low breakwaters leave the two deployment aprons and moorings open.
  for(const z of [382,451,493,614,695,763,873,927])art('fenders',-1103,z,0)
  for(const x of [-906,-779,-684,-565,-456,-308])art('dunes',x,1149,0)
  for(let z=-1380;z<1420;z+=48){
    const x=-210
    if(crossesRoad(x,z,12)||solids.some(b=>Math.abs(x-b.x)<b.w/2+3&&Math.abs(z-b.z)<b.d/2+9))continue
    if(z<1130)art('reeds',x,z,terrain(x,z))
  }
  for(const z of [240,388,480])for(const x of [1020,1140,1260,1380]){
    art('loadingBays',x,z+26,0,{number:Math.floor((x-900)/120),label:z===240?'南港冷軋':z===388?'重工組裝':'鐵道物流'})
  }
  for(const x of [1104,1200,1296])art('viaduct',x,0,8)
  for(const x of [388,496,604,816,924,1032,1190,1310])art('apron',x,-1220,0)
  for(const z of [-873,-808])art('curb',1094,z,0,{label:z===-873?'入境  ARRIVALS':'出境  DEPARTURES'})
  for(const x of [410,580,820,980,1160,1340])art('pad',x,-1285,0)
  for(const x of [120,161,201,241])art('furrow',x,590,0)
  for(const x of [-46,18,120,179,235])art('crossing',x,624,0)
  art('forecourt',528,-131,0)
  art('paving',5,-116,0)
}

export function landscape(a,{box,detail,round,quad,arc,panel,light,tri,beam}){
  const {part,x,y,z,h,w,d,label}=a
  const amber=0xffb751,white=0xe1e0cf,steel=0x465666,blue=0x72cff3
  const sides=[-1,1]
  switch(part){
    case 'grove':
      quad(x,z,71,32,.009,0x6f8955)
      quad(x,z,72,4,.018,0xc3b79c)
      quad(x,z,5.3,42,.022,0xc3b79c)
      for(const s of sides){
        quad(x+s*30,z,2.6,32,.021,0xd2c49c)
        for(const t of sides){
          const u=x+t*16,v=z+s*9
          quad(u,v,22,9,.024,a.court?0x507952:0x598047)
          for(let k=0;k<7;k++)quad(u+k*3-9,v-5*s,2.7,.64,.028,0xd2c59f)
          for(const side of sides){
            const p=u+8*side
            detail(p,.14,v,3.3,.27,.83,0x927457)
            detail(p,.39,v,3.2,.28,.79,0x566b35)
            for(let j=-2;j<=2;j++)detail(p+j*.56,.55,v,.41,.18,.4,a.court?0xf9b29a:0xd9c86a)
          }
        }
      }
      if(a.court)for(let i=-5;i<=5;i++){
        const dx=Math.sqrt(36-i*i)
        quad(x,z+i,dx*2,1.02,.04,0x837872)
        quad(x,z+i,dx*1.72,1.02,.045,0xd6ceba)
      }
      return
    case 'spring':
      box(x,y-1,z,w,3.02,d,0x635b54)
      box(x,y+1.02,z,w-.8,.06,d-.8,0x72beb4)
      for(const s of sides){
        box(x,y+1.05,z+s*4.8,w,.2,.48,0xa29681)
        box(x+8.28*s,y+1.04,z,.45,.2,d,0x978c79)
        for(let i=-3;i<4;i++)detail(x+i*2.3,y+1.17,z+s*4.8,2.22,.14,.54,0xc3b59a)
        for(let i=0;i<5;i++)detail(x+s*(2+i*.62),y+1.067,z+2*Math.cos(i),1.34,.015,.093,0xc4eee2)
        round(x+s*7.7,y+1.65,z-4,.26,1.2,.26,0x564132)
        light(x+s*7.7,y+2.4,z-4,.55,.63,.55,amber)
      }
      box(x,y+1.65,z-4,6,1.35,.26,0x5a392c)
      panel(x,y+1.65,z-3.84,5.6,1.1,label,0,'gold')
      return
    case 'outcrop':{
      // Uneven facets, anchored below the slope to avoid a floating border.
      const crown=[x+w*.15*Math.cos(z),y+h,z+d*.12*Math.sin(x)]
      const points=Array.from({length:7},(_,i)=>{
        const t=i*2*Math.PI/7
        return [x+.5*w*Math.sin(t),y+h*(.57+.23*Math.sin(i*8+x)),z+.5*d*Math.cos(t)]
      })
      for(let i=0;i<7;i++){
        const p=points[i],q=points[(i+1)%7],u=[p[0],y-3,p[2]],v=[q[0],y-3,q[2]]
        tri(p,q,crown,x<0?0x8e9085:i%2?0x60724b:0x647058)
        tri(p,u,v,i%2?0x66635c:0x696a60)
        tri(p,v,q,0x79756a)
      }
      return
    }
    case 'islandPaths':
      for(const e of ledges)if(e.reach){
        box(e.x,-.48,e.z,e.reach,.96,12,0x766f61)
        for(let i=-2;i<=2;i++){
          const u=e.x+e.sign*(e.reach/2-.41)
          round(u,-.21,e.z+i*2.25,.94,.56,2.31,i%2?0x595a54:0x655f51)
          detail(u,-.015,e.z+i*2.25,.71,.078,1.32,0x484e43)
        }
      }
      // Sloping stone revetment with two flat landing aprons.
      for(const s of sides)for(let j=-6;j<6;j++){
        for(const east of [false,true]){
          const at=(k,edge)=>{
            const near=(east?48:72)-(edge?0:7+3*Math.cos(1.61*k))
            const p=k*(east?12:8)*(edge?1:.88)
            return east?[x+s*near,edge?.008:.14,z+p]:[x+p,edge?.008:.14,z-s*near]
          }
          // Broken tide line and a wet basalt apron, outside the dry
          // boundary but flush with the water beside the landing gaps.
          const waterline=k=>{
            const reach=(east?48:72)+.6+.51*Math.cos(k*4.1+s)
            const offset=k*(east?12:8)
            return east?[x+s*reach,-.48,z+offset]:[x+offset,-.48,z-s*reach]
          }
          const p=at(j,false),q=at(j+1,false),u=at(j+1,true),v=at(j,true)
          if(!east||j>1||j< -2){
            const a=waterline(j),b=waterline(j+1)
            tri(v,u,b,0x434647);tri(v,b,a,0x545559)
            // Shingle fans and split basalt shelves fade below the water
            // before the channel margin. Leave both landing approaches free.
            for(let t=0;t<4;t++){
              const k=j+t*.25,f=.5+.5*Math.cos(2.67*k+s*5.7+(east?0:2))
              const point=(step,dist,h)=>{
                const along=(k+step)*(east?12:8),r=(east?48:72)+dist
                return east?[x+s*r,h,z+along]:[x+along,h,z-s*r]
              }
              const apex=point(.114,-.19-1.4*f,.024+.13*f)
              const tide=offset=>point(offset,.78+.62*Math.sin(6.28*(k+offset)+s),-.395)
              const rim=[point(0,-.36,.03),tide(0),point(.116,1.19+f,-.486),
                tide(.25),point(.25,-.36,.03),point(.16,-1.7-f*2.6,.034)]
              for(let l=0;l<rim.length;l++){
                const r=rim[l],n=rim[(l+1)%rim.length]
                tri(apex,s>0?n:r,s>0?r:n,l===2?0x464747:f>.55?0x605c50:l%2?0x9b8a70:0x817766)
              }
              if(f>.44){
                const [X,,Z]=point(.13,2+f*3.8,-.56)
                round(X,-.84,Z,1.84*f,.5,2.77*f,0x304848)
              }
            }
            for(let n=0;n<5;n++){
              const k=j+n*.2,edge=waterline(k)
              const r=.18+.095*Math.sin(k*93)
              detail(edge[0],-.471,edge[2],east?r:1.01,.042,east?1.36:r,0xadcfca)
            }
          }
          if(s>0){tri(p,q,u,0x99917d);tri(p,u,v,0xb7ad96)}
          else{tri(p,u,q,0xa5a497);tri(p,v,u,0x99917d)}
        }
      }
      quad(x,z,6,115,.022,0xb4aa90)
      quad(x,z+10,88,5,.029,0xa2967f)
      quad(x-9,z-19,22,4,.031,0xb5a58c)
      for(const s of sides)for(let j=0;j<6;j++){
        const t=j*Math.PI/6+(s<0?Math.PI:0)
        arc(x+Math.cos(t)*16,.018,z+Math.sin(t)*16,2,.04,8.7,0xd1bfa3,t)
        detail(x+3*s,.055,z+8+j*8,.3,.1,7,0x766e5f)
      }
      return
    case 'fenders':
      for(let i=-2;i<=2;i++){
        box(x-.94,-.21,z+3*i,.48,.6,2.73,i%2?0xe4ad41:0x323641)
        detail(x+.28,.03,z+3*i,1.9,.04,.24,white)
      }
      light(x,.16,z,.38,.25,.39,z%2?amber:blue)
      return
    case 'dunes':
      for(let j=-3;j<=3;j++){
        const u=x+j*4
        tri([u-3,.014,z+9],[u+3,.014,z+9],[u,.15,z-3+Math.sin(j)],0xd6b88c)
        detail(u,.013,z+10+Math.cos(j)*.33,3.8,.02,.48,0xdcd1ab)
      }
      return
    case 'reeds':
      for(let j=-7;j<=7;j++){
        const u=x+1.35*Math.sin(j*7),v=z+j*1.16
        tri([u-1,y-.09,v],[u,y+1+.38*Math.cos(j+x),v+.25],[u+1,y-.09,v],j%2?0x929758:0x697d4b)
        detail(u,y+.48,v,.06,1.3,.064,0xb29555)
      }
      return
    case 'loadingBays':{
      const c=[0x438487,0xe7913f,0xa95344,0x6688a3][a.number-1]
      for(const s of sides){
        const u=x+s*19
        box(u,4,z+.32,13,8,.53,steel)
        for(let j=0;j<9;j++)detail(u,.5+j*.83,z+.61,12,.76,.08,0x849294)
        box(u,8.5,z+1.5,15,.45,3.7,c)
        light(u,8.2,z+2.9,11,.12,.19,white)
        for(let j=-2;j<=2;j++)detail(u+j*3,.028,z+3.9,.094,.044,6,0xf1b748)
      }
      box(x,12,z+.28,62,2.65,.63,c)
      panel(x,12,z+.62,16,2.28,label)
      return
    }
    case 'viaduct':
      for(const s of sides){
        box(x,y-1,z+s*9,96,.82,1,steel)
        light(x,y-.6,z+s*11,95.5,.13,.16,blue)
        for(let i=-3;i<=3;i++){
          detail(x+i*12,y-.94,z+s*9.55,.3,.96,.26,0x92a3a9)
          light(x+i*12,y+.72,z+s*10.82,.32,.2,.39,amber)
        }
      }
      return
    case 'apron':
      quad(x,z,58,43,.008,0x797d79)
      quad(x,z,.28,44,.025,amber)
      for(const s of sides){
        quad(x+22*s,z,1,40,.021,0xf1d590)
        for(let i=-3;i<=3;i++)detail(x+25*s,.032,z+i*5,4,.04,.23,white)
        light(x+21*s,.09,z-20,.32,.16,.32,blue)
      }
      return
    case 'curb':
      for(let j=-2;j<=2;j++){
        quad(x,z+j*5,5,.14,.05,white)
        detail(x+3,.08,z+j*5,.3,.16,4.94,j%2?amber:steel)
      }
      box(x+3.2,3.62,z,.38,1.04,13,steel)
      panel(x+2.99,3.62,z,12,.91,label,-Math.PI/2,'green')
      return
    case 'pad':
      for(let j=0;j<20;j++){
        const t=Math.PI*j/10
        arc(x+Math.cos(t)*14,.024,z+Math.sin(t)*14,.19,.033,4.14,0xe7c475,t)
      }
      return
    case 'furrow':
      quad(x,z,38,1.35,.018,0xaca88b)
      quad(x,z,38,.76,.023,0x679897)
      for(let j=-3;j<=3;j++)detail(x+j*5,.055,z,.22,.08,1.5,0x77684a)
      return
    case 'crossing':
      for(let j=-6;j<=6;j++)quad(x,z+j*.97,3.6,.48,.056,white)
      return
    case 'paving':
      quad(x,z,22,22,.016,0x85827d)
      for(let i=-4;i<=4;i++)quad(x+i*2.3,z,.11,22,.022,0xbcb5a6)
      return
    case 'forecourt':
      for(const s of sides){
        quad(x,z+13.7*s,29,3.6,.025,0x536574)
        quad(x+13.7*s,z,3.6,24,.025,0x536574)
        for(let i=-6;i<=6;i++){
          detail(x+2.25*i,.038,z+s*13.7,.05,.019,3.6,0xb9bdb7)
          light(x+s*12.3,.057,z+1.8*i,.16,.08,1.3,blue)
        }
      }
  }
}
