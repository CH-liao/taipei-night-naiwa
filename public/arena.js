// Coordinates are metres. The same profile drives ground contact, the cut
// in the pavement, the ramp meshes and the two landings of the gallery.
export const arena={x:432,z:240,rim:38,end:30,pit:21,gate:10,y:-2.8,deck:5.5}
export const districtShops=[
  {id:'gongguan',name:'公館校園生活館',type:'food',x:42,z:766},
  {id:'xinyi',name:'信義科技軍需站',type:'arms',x:432,z:178}
]
export const arenaLabels=['夜線賽博競技場 · CYBER ARENA','東門　EAST','西門　WEST',
  '觀戰席　↑','01　│　01','機動整備區　SERVICE','補給　SUPPLY',...districtShops.map(s=>s.name)]
const {x:X,z:Z,rim,end,pit,gate,y,deck}=arena
const {abs,min,floor}=Math
const stepCount=42,run=29.4,tread=run/stepCount,rise=(deck-y)/stepCount
const stepsTop=i=>i===stepCount?deck:y+i*rise

// Ease onto the ramp at the bottom, then ease off over fourteen metres.
// A short crest would trigger the race-car suspension's takeoff impulse.
const grades=[0,.10,.2,.30,.28,.26,.24,.22,.20,.18,.16,.14,.12,.10,.08,.06,.04,.02]
const distances=[0]
for(let i=1;i<grades.length;i++)distances.push(distances[i-1]+(grades[i]+grades[i-1])/2)
const height=distances.map(v=>y-y*v/distances.at(-1))
export function rampY(offset){
  const t=abs(offset)-pit
  if(t<=0)return y
  if(t>=rim-pit)return 0
  const i=floor(t)
  return height[i]+(height[i+1]-height[i])*(t-i)
}
export function arenaFloor(x,z){
  const dx=abs(x-X),dz=abs(z-Z)
  if(dx>=rim||dz>=end)return
  return dx<=pit?y:dz<=gate?rampY(dx):0
}
export function arenaSurface(x,z,previous){
  const dx=x-X,dz=z-Z,u=abs(dx),v=abs(dz)
  if(u>rim||v>end)return
  if(u<=22&&v<=30&&(v>=24||u>=17)&&previous>=deck-.39)return deck
  if(v>=19&&v<24){
    const ascent=dz<0?dx:-dx
    if(ascent>=-run/2&&ascent<=17){
      const step=stepsTop(min(stepCount,1+floor((ascent+run/2)/tread)))
      if(previous>=step-.27)return step
    }
  }
  return arenaFloor(x,z)
}

// These caches are appended after the original IDs. Both teams have
// access to medicine and ammunition without leaving the pit.
export const arenaCaches=[]
for(const s of [-1,1]){
  arenaCaches.push(
    {x:X+s*14,z:Z+s*15,y,type:'case'},
    {x:X+s*5,z:Z+s*14,y,type:'rifle'},
    {x:X+s*10,z:Z-s*15,y,type:'smg'},
    {x:X+s*14,z:Z-s*27,y:deck,type:'sniper'}
  )
}

const steel=0x2c4253,slate=0x344f60,bone=0x8596a0,copper=0xc67139
export function installArena({solid,decor}){
  function section(x,z,w,d,base,h,paint=steel,style='arena'){
    const b=solid(X+x,Z+z,w,d,h,base,style)
    b.paint=paint
    return b
  }
  function effect(part,x=0,z=0,props={}){
    decor.push({kind:'arena',part,x:X+x,z:Z+z,y:0,...props})
  }
  function balustrade(x,z,w,d){
    const rail=section(x,z,w,d,deck,1.02,steel,'arenaRail')
    rail.hidden=true
    effect('rail',x,z,{rail})
  }
  section(0,0,pit*2,end*2,y-.36,.36,slate,'deck')
  effect('floor')
  for(const s of [-1,1]){
    // Each slab's bounding box encloses its two tilted planes. Resolve
    // sight lines against those planes, not the corners of the box.
    for(let i=0;i<rim-pit;i++){
      const top=height[i],rise=height[i+1]-top
      const b=section(s*(pit+i+.5),0,1,gate*2,top-1,1+rise,slate,'deck')
      b.hidden=true
      b.rampPlane={x:s*rise,z:0,y:top+rise/2,h:1}
    }
    effect('ramp',s*29.5,0,{s})
    for(const k of [-1,1]){
      section(s*29.5,k*20,17,20,-.35,.35,slate,'deck')
      section(s*21.24,k*20,.48,20,y,-y+1.05,bone)
      section(s*29.74,k*10.24,16.52,.48,y,-y+1.05,steel)
      section(s*19.55,k*13,1.2,1.2,y,deck-.44-y,bone)
      section(s*19.55,k*27,1.2,1.2,y,deck-.44-y,bone)
      // Stagger high and low cover away from two 8.5 m traffic lanes.
      const h=s===k?2.12:1.14
      section(s*10,k*10.5,5,2.3,y,h,slate,'arenaCover')
      section(s*12,k*12.4,1,1.5,y,1.14,copper,'arenaCover')
      effect('cover',s*10,k*10.5,{s,k,h})
      // Paired approach beacons each carry one end of the entrance sign.
      section(s*36,k*11.45,1.52,1.68,0,8.45,steel)
    }
    section(s*36,0,1.42,24.58,8.45,2.44,steel)
    effect('gate',s*36,0,{s})
    // Continuous ring, no duplicate slabs at corners. The east and west
    // spans cross at the bottom of the vehicle ramps to clear a 6.85 m mech.
    section(s*19.5,0,5,48,deck-.44,.44,bone,'deck')
    section(0,s*27,44,6,deck-.44,.44,bone,'deck')
    section(0,s*29.76,42,.48,y,-y+1.05,steel)
    balustrade(s*21.91,0,.18,59.64)
    balustrade(0,s*29.91,44,.18)
    balustrade(0,s*24.09,34,.18)
    balustrade(s*17.09,s*2.5,.18,42.64)
    // Opposing stairs. At both stair heads the opening is on the inner
    // side of the ring, never on the outside drop.
    for(let i=0;i<stepCount;i++){
      const dx=s*((i+.5)*tread-run/2),top=stepsTop(i+1)
      section(dx,-s*21.5,tread,5,y,top-y,i%2?0x798995:0x697882,'step')
      if(i%2===0)for(const edge of [19.08,23.92]){
        section(dx+s*tread/2,-s*edge,tread*2,.16,top,1.08,steel)
      }
    }
    section(s*(17+run/2)/2,-s*21.5,17-run/2,5,y,deck-y,bone,'step')
    balustrade(s*(17+run/2)/2,-s*19.08,17-run/2,.16)
    effect('gallery',0,-s*21.5,{s,tread,stepCount,rise,run})
    // Portal and LED fascia mounted behind the upper walkway.
    for(const k of [-1,1])section(k*11,s*30.62,.94,1.14,0,9.2,steel)
    section(0,s*30.62,25,1.14,9.2,3.55,steel)
    effect('marquee',0,s*30.62,{s})
  }

  // The scoreboard is solid; the projected light around the mast is not.
  section(0,0,2.8,2.8,y,.68,bone)
  section(0,0,1.8,1.8,y+.68,8.1,steel)
  section(0,0,4.12,4.12,y+8.78,2.24,steel)
  effect('score')

  for(const shop of districtShops)effect('shop',shop.x-X,shop.z-Z,{shop})
  // Leave the central approach and both drive-through maintenance bays open.
  effect('service',0,-96)
  for(const s of [-1,1]){
    for(const dx of [11,33])for(const dz of [-116,-80]){
      section(s*dx,dz,1.12,1.12,0,8.5,slate)
    }
    section(s*22,-98,23.12,37.12,8.5,.62,steel)
    section(s*22,-80,23.12,1.12,9.12,2.24,steel)
    section(s*33,-98,1.12,34.88,0,3.4,slate)
  }
}
