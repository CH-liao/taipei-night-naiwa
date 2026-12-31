// The steps, chute and dive arc use the same centreline as the rider.
const {sin,cos,PI,hypot}=Math
export function poolActivity(p){
  if(p.x<140||p.x>249||p.z<1678||p.z>1784||p.transit||p.climb)return
  if(!p.swimming){
    for(const z of [1704,1770])if(hypot(p.x-150,p.z-z+21)<2.4)
      return z===1704?{ride:'slide',label:'彩虹滑水道'}:{ride:'diveBoard',label:'高台跳水'}
  }else if(hypot(p.x-234,p.z-1704)<12){
    return {ride:'float',label:p.ring?'離開浮圈':'乘坐浮圈 · 沿水道漂流'}
  }
}
export function chute(slide,u){
  const r=u*PI,z=slide?1704:1770
  if(u<0)return {x:150,y:(1+u)*6,z:z-16+5*u}
  if(slide)return {x:150+2.8*sin(2*r)*sin(r),y:.36+2.82*(1+cos(r)),z:z-16+14*u}
  return {x:150,y:u<.4?6:6+2.4*(u-.4)-20*(u-.4)**2,z:z-16+15*u}
}
export function waveHeight(t,z){
  return .24*sin(t*2.8+z*.68)+.09*sin(t*4.2-z*.42)
}
export function resortArt(kit,x,z,y,name){
  const {box,light,panel,round}=kit
  const slide=z===1704
  panel(x,y+4.2,z+16.1,9.9,1.42,name)
  if(x!==150){
    for(let j=0;j<16;j++){
      const a=j*PI/8
      round(x+11.2*cos(a),y+.28,z+11.2*sin(a),.57,.52,.57,j%2?0xf56758:0xffdf65)
    }
    return
  }
  for(let i=0;i<24;i++){
    const {x:u,y:h,z:v}=chute(slide,i/24-1)
    box(u,y+h-.09,v,2.7,.18,.24,0x127795)
    for(const s of [-1,1])box(u+s*1.29,y+h+.38,v,.1,.98,.28,0xffbc42)
  }
  for(const s of [-1,1])box(x+s*1.12,y+3,z-16,.26,6,.26,0x315977)
  const n=slide?60:24
  for(let i=0;i<=n;i++){
    const {x:u,y:h,z:v}=chute(slide,slide?i/n:.4*i/n)
    box(u,y+h-.12,v,2.23,.24,.38,slide?0x47c6e0:0xfbdc5b)
    if(slide)for(const s of [-1,1])light(u+s*1.09,y+h+.23,v,.19,.6,.38,[0xfb6748,0xffbe36,0xf2ee9b,0x5ed2bf,0x8ca9fe][Math.floor(i/13)])
  }
}