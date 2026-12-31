import {posters} from './airport-posters.js'

// Metres in the same coordinate frame as the runway thresholds. The two
// vehicle openings face the original taxi lanes. A8 has a narrow public
// stair entrance against its existing railings, not a third access road.
export const airportGates=[{x:260,z:-679.6,name:'松山機場西門'},{x:950,z:-679.6,name:'松山機場東門'}]
export const fenceHeight=26.8
export const fenceLines=[
  [250,-982,1464,-982],[250,-982,250,-679.6],[1464,-982,1464,-710],
  [250,-679.6,252,-679.6],[268,-679.6,321.56,-679.6],[324.44,-679.6,941,-679.6],
  [959,-679.6,988,-679.6],[988,-710,988,-679.6],[988,-710,1464,-710]
]
export function secureAirfield(add,art){
  for(const [x,z,u,v] of fenceLines){
    const length=u-x+v-z,n=Math.ceil(length/58)
    for(let i=0;i<n;i++){
      const a=x+(u-x)*(i+.5)/n,b=z+(v-z)*(i+.5)/n
      add(a,b,(u-x)/n||.24,(v-z)/n||.24,fenceHeight,0,0x56646a,'perimeter').hidden=true
      art('fence',a,b,0,{length:length/n,across:x!==u})
    }
  }
  for(const s of [-1,1]){
    // Guide passengers directly onto the stairs. No gap behind the rails.
    add(323+s*.98,-678.73,.94,.22,1.08,0,0xe6b75b)
    add(323+s*1.44,-679.15,.12,.96,1.08,0,0x596470)
  }
  for(const {x,z,name} of airportGates){
    const side=x===260?1:-1
    add(x+side*13,z-6,5,6,3.25,0,0x718088)
    for(const s of [-1,1]){
      add(x+s*7.89,z-.6,.43,1.2,5.95,0,0x52636a)
      add(x+s*7.89,z-3,.67,6,.48,0,0xd59d3a)
    }
    add(x,z-.6,16.4,.6,1.35,5.3,0x263949)
    art('checkpoint',x,z,0,{side,label:name})
  }
}
export function renderPerimeter(a,{box,light,detail,panel,quad}){
  const {x,z,part,side,label,across,length}=a
  if(part==='checkpoint'){
    const u=x+side*13
    box(u,2,z-6,5.13,1.12,6.13,0x244451)
    box(u,3.34,z-6,5.8,.25,6.6,0xd3d6cc)
    light(u,3.16,z-2.9,4.85,.12,.12,0xffe4a1)
    panel(x,5.96,z-.26,10,1.2,label)
    panel(x,5.96,z-.94,10,1.2,label,Math.PI)
    for(const s of [-1,1]){
      light(x+7.9*s,6.76,z-.6,.32,.31,.32,0xff5a42)
      light(x+4*s,5.48,z-.22,2.72,.23,.08,0x61ffb3)
      for(let j=0;j<5;j++){
        box(x+7.89*s,.8+j*.44,z+.06,.45,.22,.13,0xffb646)
        quad(x+s*3.45,z-3-j*1.3,5.15,.36,.053,0xe0d9bc)
      }
    }
    return
  }
  function run(offset,y,w,h,d,c,fn=box){
    fn(x+(across?offset:0),y,z+(across?0:offset),across?w:d,h,across?d:w,c)
  }
  // Add braced panels vertically, keeping the footing and beacon human-sized.
  const top=fenceHeight,foot=1.08
  run(0,foot/2,length,foot,.32,0x8b908b)
  run(0,(top+foot)/2,length,top-foot,.13,0x4f6269)
  for(let i=0;i<=6;i++)run(0,foot+(top-foot-.14)*i/6,length,.14,.18,0xa4b2b3)
  if(length>24&&panel){
    const index=Math.round((across?x:z)/length)
    const w=Math.min(length-6,42),h=w/4
    const center=top*.54
    run(0,center,w+.88,h+.92,.37,0x182735)
    run(0,center-h/2-.28,w+.84,.16,.4,0xc9ac6f)
    for(const s of [-1,1]){
      const poster=posters[Math.abs(index+(s>0?1:4)+(across?0:2))%posters.length]
      panel(x+(across?0:s*.22),center,z+(across?s*.22:0),w,h,'TSA/'+poster[0],
        across?(s>0?0:Math.PI):s*Math.PI/2,null)
    }
  }
  const n=Math.ceil(length/4.2),span=length/n
  for(let j=0;j<n;j++){
    const t=-length/2+j*span
    run(t,top/2,.24,top,.26,0x324148)
    run(t,top-.48,.26,.36,.28,0xe6b758)
    if(j%4===0)run(t,top+.16,.24,.32,.24,0xff6040,light)
    for(let i=1;i<8;i++)run(t+span*i/8,(top+foot)/2,.042,top-foot,.17,0x839599,detail)
  }
}
