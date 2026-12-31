// All shapes reuse the field renderer's instanced batches.
const {PI,sin,cos,min,max}=Math
const tau=2*PI
function inkCloud(g,t,eye,{halos,mist,rims}){
  if(!g||t>=g.end||eye.distanceToSquared(g)>19600)return
  const age=max(0,t-g.end+(g.r===30?8:5)),fade=min(1,(g.end-t)*.82)
  const radius=g.r*(1-Math.exp(-5.6*age))*fade
  if(radius<.08)return
  // Swirling lobes leave a thinner column around the operator's sight.
  for(let i=0;i<16;i++){
    const a=i*2.4+age*(i%2?.29:-.19),d=radius*(i%2?.68:.41)
    const scale=radius*(.43+.09*sin(i+age*2))
    mist.add(g.x+d*sin(a),g.y+radius*(.07+.16*sin(i*7+age)),g.z+d*cos(a),
      scale,scale*.81,scale*1.25,a,i%2?0x150e28:0x06061c)
  }
  if(age<.95)halos.add(g.x,g.y+.2,g.z,radius,1,radius,0,0x8557ec)
  for(let i=0;i<56;i++){
    const u=(i*.618+age*.6)%1,a=i*2.4+age*(.65-u*.3),d=radius*(.48+.52*u)
    const f=sin(u*PI)*fade
    rims.add(g.x+d*sin(a),g.y+radius*(u*.42-.11),g.z+d*cos(a),
      (.14+i%4*.25)*f,.05*f,.065*f,a,i%5?0x9268fc:0x5efaff)
  }
}
export function abyssEffects(v,t,eye,batch){
  const {halos,mist,rims}=batch
  inkCloud(v.ink,t,eye,batch)
  inkCloud(v.previousInk,t,eye,batch)
  if(eye.distanceToSquared(v)>90000)return
  const {x,y,z,yaw}=v,wet=v.medium!=='陸行',deep=y< -1.2
  if(v.boost>0){
    const s=sin(yaw),c=cos(yaw)
    for(let j=0;j<22;j++){
      const u=(t*2.8+j*.618)%1,d=3+u*13,w=(j%2?1:-1)*(2+u*3),r=.23+.73*(1-u)
      mist.add(x+w*c-d*s,y+.87+sin(j)*u,z-w*s-d*c,r,r,r*3,yaw,wet?0x84f9ff:0xffbd6b)
      rims.add(x+w*c-d*s,y+1,z-w*s-d*c,r*.17,.1,r*3.7,yaw,wet?0x42daff:0xff8c40)
    }
  }
  if(!v.shock)return
  const age=t-v.shock,charging=age<0,f=max(0,1+age/2.2)
  const r=charging?35:min(35,age*55),tint=charging?0xff702a:wet?0x56efff:0xffca6f
  halos.add(x,y+.35,z,r,1,r,0,tint)
  if(charging){
    for(let j=0;j<3;j++){
      const b=4+30*(1-(f*2+j/3)%1)
      halos.add(x,y+.75+j*.32,z,b,1,b,0,0x862a16)
    }
    for(let j=0;j<8*f;j++){
      const a=yaw+PI/8+j*PI/4,h=1+f*4
      rims.add(x+6*sin(a),y+h/2,z+6*cos(a),.17,h,.21,a,0xffba39)
    }
  }else for(let i=1;i<=3;i++){
    const b=r-i*1.5
    if(b>0)halos.add(x,y+.37+i*.36,z,b,1,b,0,i===1?0xe8ffff:0x447eee)
  }
  for(let i=0;i<72;i++){
    const a=tau*i/72+(charging?t*.52:0),u=(t*1.4+i*.618)%1
    const d=charging?5+u*29:r*(.76+.24*u)
    const h=charging?.6+f*2.6*u:(1+4*u)*(1.4-age)
    const px=x+d*sin(a),pz=z+d*cos(a)
    rims.add(px,y+.26+h*.5,pz,.065,h,charging?.6:1.8,a,tint)
    if(!charging&&i%2===0)mist.add(px,y+.48+h*.36,pz,1.35,deep?h*.37:h*.72,1.35,a,wet?0xb0ebff:0xd69b64)
  }
}
