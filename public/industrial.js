// All equipment pads share coordinates with the collision grid. Keep the
// central pair of access lanes and the ring of NPC footpaths open.
export function industrialLot(solid,x,z,depth){
  const seed=((x*13+z*17)/8|0)%53
  const short=depth<60,reach=short?9.5:31
  for(const side of [-1,1]){
    const line=z+side*reach
    const bay=x+side*18
    const layout=(seed+(side>0?2:0))%4
    const stack=layout<2
    if(stack){
      const height=8+(seed*3+side*2)%11
      for(const k of [-1,1]){
        const h=height+(k>0?0:3)
        const silo=solid(bay+k*2.55,line,4.26,4.26,h,0,'bulk')
        silo.band=seed%4
      }
      solid(bay,line,.46,.62,height-1,0,'gantry')
    }else{
      // Glazed production and control towers, with distinct roofline and
      // plant room heights rather than opening doors on upper floors.
      const height=layout===2?9+seed%5:4.6
      const tower=solid(bay,line,12.2,5.7,height,0,'works')
      tower.band=seed%4
      solid(bay+2.8,line,3,3,1.2,height,'fan')
    }
    const t=x-side*23
    const place=solid(t,line,13.3,5.9,3.8,0,'transit')
    place.band=(seed+1)%4
    if(!short){
      const h=13+seed%15
      solid(x+side*30,z-side*15,2.16,2.16,h,0,'flue')
      solid(x+side*30,z-side*19,2.16,2.16,h*.8,0,'flue')
      solid(x+side*30,z-side*17,2.3,6.45,1.73,0,'worksBase')
    }
  }
}
const colors=[0x9b4734,0x387478,0xc58529,0x30587b]
const metal=0x55616b,dark=0x23323c,white=0xdcd6bb
export function industrialEquipment(b,box,detail,light,quad,sign){
  const {style,x,z,w,h,d,base}=b,accent=colors[b.band]||metal
  const y=base+h/2,top=base+h
  if(style==='bulk'||style==='flue'){
    const stack=style==='flue',size=w
    // Stepped corners, hoop bands, gauge ladder, rain cover and beacon.
    const shell=stack?0xa24e3c:0x9babb1
    for(const [i,j] of [[1,.64],[.84,.84],[.64,1]])box(x,y,z,w*i,h,d*j,shell)
    for(const f of [.15,.6,.88,.97]){
      const band=stack?white:f===.88?accent:metal
      const thickness=f===.88?h*.1:.19
      box(x,top-h*f,z,w*1.018,thickness,d*.76,band)
      box(x,top-h*f,z,w*.76,thickness,d*1.018,band)
    }
    if(stack)box(x,top-.3,z,w*.77,.63,w*.77,dark)
    else{
      for(let i=0;i<2;i++)box(x,top-.19*i,z,size*(.52+i*.23),.28,size*(.52+i*.23),0x586872)
      const u=x+w/2
      for(const i of [-1,1])detail(u,y,z+i*.28,.073,h,.073,0xf4b046)
      for(let i=1;i<h;i+=.55)detail(u,y-h/2+i,z,.078,.047,.62,0xd9b76b)
    }
    light(x+.26,top+.16,z,.21,.22,.21,0xff4d25)
  }else if(style==='gantry'||style==='worksBase'){
    box(x,y,z,w,h,d,metal)
    if(style==='gantry')for(const t of [top-.25,top-2.1,2])box(x,t,z,2.1,.22,.38,0xd67722)
  }else if(style==='fan'){
    box(x,y,z,w,h,d,metal)
    for(const i of [-1,1])for(let j=0;j<4;j++)detail(x,y-.36+j*.22,z+i*d/2,w*.85,.09,.08,dark)
  }else if(style==='transit'||style==='works'){
    const office=style==='works',levels=office?Math.round(h/3.4):1
    box(x,y,z,w,h,d,office?0x7a8180:accent)
    for(const side of [-1,1]){
      const front=z+side*d/2
      if(office){
        for(let level=0;level<levels;level++){
          const wy=base+(level+.58)*h/levels
          box(x,wy,front,w-.34,1.84,.1,dark)
          for(let k=-3;k<=3;k++){
            const color=(b.band+k+level+side)%4===0?0xfbd596:0x497083
            const pane=color===0xfbd596?light:detail
            pane(x+k*1.62,wy,front+side*.07,1.51,1.57,.06,color)
          }
          box(x,wy-1.13,front,w,.23,.48,white)
        }
        box(x+3.4,1.24,front,1.75,2.48,.16,0x304253)
        box(x+3.4,2.64,front,2.24,.18,.74,accent)
      }else{
        for(let i=-6;i<=6;i++)detail(x+i,1.9,front,.079,3.53,.082,dark)
        box(x,2.15,front+side*.06,5.1,1.6,.08,dark)
        sign(x,2.15,front+side*.12,5.04,1.42,'南港機廠',side)
        box(x+side*w/2,1.91,z,.08,3.37,d-.24,0x505454)
        for(let i=-2;i<=2;i++)detail(x+side*(w/2+.08),1.91,z+i,.09,3.33,.1,white)
      }
      box(x,top-.21,front,w,.36,.33,office?accent:dark)
      box(x+side*w/2,y,z,.15,h,d*.15,metal)
    }
    quad(x,z,w+4.5,d+4,.012,0x555453)
    for(const side of [-1,1])for(let i=0;i<4;i++)quad(x+side*(w/2+.35+i*.45),z,.17,d+.4,.025,0xd8a740)
  }else return false
  return true
}
