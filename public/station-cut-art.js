import {stationBed} from './world-regions.js'

const seam=0x394854,ivory=0xe0ddc9,teal=0x267977,amber=0xffb74f
const sides=[-1,1]

// The vertical walls stay inside the original x=88 and x=104 planes.
// Recess the backing by 4 cm so the render-only paint and reflectors
// can follow the grade without protruding into the driving envelope.
export function cutWall({x,z,w,d,base,h},{box,tri,light}){
  const side=Math.sign(x-96),face=x-side*w/2
  box(x+side*.02,base+h/2,z,w-.04,h,d,0x929489)
  box(face+side*.02,-.036,z,.04,.072,d,seam)
  function strip(a,b,loA,loB,hiA,hiB,depth,c){
    const u=face+side*depth
    const p=[u,loA,a],q=[u,loB,b],r=[u,hiB,b],s=[u,hiA,a]
    if(side>0){tri(p,q,r,c);tri(p,r,s,c)}
    else{tri(p,r,q,c);tri(p,s,r,c)}
  }
  // Both ends of every six-metre bay land on the same slope segment.
  // The two grade breaks are exactly 39 metres from the crossing.
  for(let i=-12;i<=12;i++){
    const t=i*6,v=z+t,a=v-3,b=v+3
    const A=stationBed(a),B=stationBed(b),y=stationBed(v)
    const band=(lo,hi,depth,color)=>strip(a,b,A+lo,B+lo,A+hi,B+hi,depth,color)
    band(.02,.34,.024,seam)
    band(.34,.49,.019,ivory)
    band(.49,.93,.024,teal)
    band(.93,1.02,.018,ivory)
    const top=Math.abs(t)<=12?-.765:-.17
    // Leave a dark expansion joint between the precast panels.
    strip(a+.032,b-.032,A+1.05,B+1.05,top,top,.029,i%2?0xb8b7a7:0xc3c0b3)
    strip(a,a+.04,A+.051,A+.051,top,top,.011,seam)
    light(face+side*.009,y+.708,v,.018,.128,.685,i%3?0xffdfa5:0xffad46)
    if(Math.abs(t)>36)continue
    const under=Math.abs(t)<=9
    const upper=under?4.76:5.04
    band(upper-.24,upper,.017,0x516875)
    if(under){
      // Fluorescent side cassettes repeat under the short covered span.
      box(face+side*.017,y+3.63,v,.018,.332,2.89,seam)
      light(face+side*.004,y+3.63,v,.008,.153,2.69,0xd3f3f0)
    }
  }
  for(const end of sides){
    const v=z+end*11
    // Yellow and charcoal hazard paint on the portal reveals, seen from
    // either approach. Slanted edges use the existing triangle batch.
    strip(v-.7,v+.7,-4.79,-4.79,-1.12,-1.12,.014,0x293237)
    for(let i=0;i<5;i++){
      const y=-4.72+i*.644
      strip(v-.686,v+.686,y,y+.342,y+.294,y+.636,.006,amber)
    }
  }
}

// Flush fixtures occupy the underside of the original 68 cm deck.
// The lowest face remains at -0.68 m, the upper road remains at 0 m.
export function cutDeck({x,z,w,d,base,h},{box,light}){
  box(x,base+(h+.032)/2,z,w,h-.032,d,0x4f565d)
  box(x,base+.025,z,w,.014,d,0x999d98)
  for(const side of sides){
    box(x,base+.009,z+side*(d/2-.065),w,.018,.13,teal)
    box(x+side*7.52,base+.014,z,.61,.008,d-.26,seam)
    light(x+side*7.31,base+.005,z,.069,.01,d-.26,0x8acec6)
    for(let j=-2;j<=2;j++){
      const u=x+side*4.39,v=z+j*4.24
      // The blue-grey diffuser flange separates the lamp from the slab.
      box(u,base+.014,v,.918,.008,3.72,seam)
      light(u,base+.008,v,.623,.006,3.49,0x92a7ac)
      for(const k of sides)light(u+k*.143,base+.0025,v,.142,.005,3.31,0xfff1d0)
    }
  }
  for(let i=-2;i<=2;i++)box(x,base+.012,z+i*4.24,1.37,.012,3.987,0x717d80)
  for(let i=-2;i<2;i++)box(x,base+.011,z+(i+.5)*4.24,14.38,.014,.084,seam)
}
