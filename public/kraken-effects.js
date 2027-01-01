// All shapes reuse the field renderer's instanced batches.
const {PI,sin,cos,min,max}=Math
const tau=2*PI
export function insideInk(g,p){
  return !!p&&((p.x-g.x)**2+(p.z-g.z)**2)/g.r**2+((p.y-g.y)/g.h)**2<=1
}
function inkCloud(g,t,eye,batch){
  if(!g||t>=g.end||eye.distanceToSquared(g)>(g.r+520)**2)return
  const {selfId,self,veil,black,smoke,halos}=batch
  const own=g.by===selfId,age=max(0,t-g.start)
  // One depth-writing core occludes even bright meshes. Cover the view
  // from inside too, including a chase camera outside the cloud.
  const inside=insideInk(g,eye)||insideInk(g,self)
  if(inside)veil.material.opacity=max(veil.material.opacity,own?.27:1)
  if(inside)return
  if(!own)black.add(g.x,g.y,g.z,g.r,g.h,g.r,0,0x020105)
  else smoke.add(g.x,g.y,g.z,g.r,g.h,g.r,0,0x04020b)
  // Thin moving boundary, kept out of the operator's central field.
  for(let i=0;i<12;i++){
    const a=i*tau/12+age*.13,d=g.r*(.81+.02*sin(i+age))
    smoke.add(g.x+d*sin(a),g.y+.08*g.h*cos(i*7+age),g.z+d*cos(a),
      .28*g.r,g.h*(.52+.12*sin(i+age)),.23*g.r,a,0x080411)
  }
  if(age<.62)halos.add(g.x,g.y,g.z,g.r*age*1.6,1,g.r*age*1.6,0,0x8359c5)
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
