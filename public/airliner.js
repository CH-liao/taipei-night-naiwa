// Immutable airport scenery. Local +X is the nose and +Z is the boarding
// side. The same stations drive the visible flight surfaces and solid hull.
export const gate={kind:'airliner',x:302,y:0,z:-693.5,label:'登機口　A8　↑'}
export const deck=4
export const ramp={x:323,width:2.8,foot:-678.8,top:-687.6}
export const door={x:316,width:2.4}
export const fuselage=[
  [-21.8,5.39,.2,.27],[-20.2,5.22,.61,.63],[-17.5,4.98,1.35,1.29],
  [-15.2,4.68,1.93,1.96],[-12.8,4.4,2.24,2.34],
  [12.8,4.4,2.24,2.34],[15.2,4.4,2.24,2.34],
  [16.5,4.39,2.18,2.27],[17.55,4.28,2.02,2.05],[18.74,4.1,1.75,1.65],
  [19.92,3.85,1.32,1.11],[20.72,3.78,.82,.74],[21.18,3.76,.36,.4],[21.28,3.76,.07,.1]
]
// Span, trailing edge, leading edge, centre height, half-thickness.
export const wing=[[1.6,-6.6,3.56,3.13,.46],[5.5,-6.98,1.07,3.26,.35],
  [10.4,-8.26,-2.43,3.61,.25],[14.8,-10,-5.92,4.19,.145],
  [16.85,-10.7,-8.45,4.72,.094],[17.26,-10.9,-9.05,5.25,.08],
  [17.54,-11.45,-10.48,6.89,.047]]
export const stabilizer=[[.65,-20.5,-15.13,5.26,.22],[3.9,-21.06,-17.68,5.75,.153],[6.8,-21.84,-20.22,6.46,.08]]
export const fin=[[5.64,-20.08,-11.41,.27],[7.76,-20.32,-14.85,.22],
  [11.97,-20.85,-17.94,.11],[12.33,-20.88,-18.26,.08]]
export const turbines=[[-2.75,.62],[-2.28,.9],[-.34,1.17],[.23,1.39],[2.13,1.46],[3.27,1.43],[3.51,1.32]]
export const engine={z:7.05,y:1.91}
export const trucks=[{x:13,z:-6.1,length:5.82,width:2.5,height:3.1},
  {x:-15,z:8.5,length:2.97,width:1.73,height:1.72}]
export const trailers=[-11.95,-9,-6.05]

export function rampHeight(z){
  return deck*Math.max(0,Math.min(1,(ramp.foot-z)/(ramp.foot-ramp.top)))
}
export function boardingFloor(x,z,oldY){
  // Retain the ground level under the elevated tube and passenger bridge.
  if(z<=ramp.foot&&z>=ramp.top&&Math.abs(x-ramp.x)<=ramp.width/2){
    const h=rampHeight(z)
    if(oldY>=h-.55)return h
  }
  if(oldY>=deck-.55&&(
    x>=314.6&&x<=334&&z<=ramp.top&&z>=-690.5||
    Math.abs(x-door.x)<=door.width/2&&z>=gate.z&&z<=-690||
    x>=289.2&&x<=317.2&&Math.abs(z-gate.z)<2.16
  ))return deck
  return 0
}

export function installAirliner(solid){
  function bounds(x1,x2,y1,y2,z1,z2,style='airliner'){
    const b=solid((x1+x2)/2,(z1+z2)/2,x2-x1,z2-z1,y2-y1,y1,style)
    b.airliner=true
  }
  function local(x1,x2,y1,y2,z1,z2){
    bounds(x1+gate.x,x2+gate.x,y1,y2,z1+gate.z,z2+gate.z)
  }
  function mirrored(s,x1,x2,y1,y2,z1,z2){
    local(x1,x2,y1,y2,s<0?-z2:z1,s<0?-z1:z2)
  }
  // Open passenger cabin and boarding door. Recessed seat banks leave
  // a 1.36 m central aisle and an unobstructed galley at the forward end.
  local(-12.8,15.2,2.06,deck,-2.06,2.06)
  local(-12.8,15.2,6.43,6.74,-1.85,1.85)
  local(-12.8,15.2,deck,6.43,-2.24,-2.05)
  local(-12.8,12.8,deck,6.43,2.05,2.24)
  local(12.8,15.2,6.19,6.43,1.52,2.24)
  for(const s of [-1,1]){
    mirrored(s,-11.8,11.98,deck,5.17,.68,1.91)
    mirrored(s,-12.8,12.8,5.95,6.5,1.32,2.12)
    for(const surface of [wing,stabilizer]){
      for(let i=1;i<surface.length;i++){
        const a=surface[i-1],b=surface[i]
        const count=Math.ceil((b[0]-a[0])/1.7)
        for(let j=0;j<count;j++){
          const ratio=(j+.5)/count,mid=a.map((v,k)=>v+(b[k]-v)*ratio)
          const [span,back,nose,y,h]=mid,half=(b[0]-a[0])/count/2
          const rise=(b[3]-a[3])/(2*count)
          mirrored(s,back,nose,y-h-rise,y+h+rise,span-half,span+half)
        }
      }
    }
    mirrored(s,-2.75,3.51,.56,3.34,engine.z-1.38,engine.z+1.38)
    mirrored(s,-4.41,-2.21,0,2.92,2.04,3.02)
  }
  for(let i=1;i<fuselage.length;i++){
    const [x,a,r,h]=fuselage[i-1],[u,b,s,k]=fuselage[i]
    if(x>=-12.8&&u<=15.2)continue
    local(x,u,(a+b-h-k)/2,(a+b+h+k)/2,-(r+s)/2,(r+s)/2)
  }
  for(let i=1;i<fin.length;i++){
    const [h,a,b,r]=fin[i-1],[top,c,d]=fin[i]
    local((a+c)/2,(b+d)/2,h,top,-r,r)
  }
  local(11.78,12.89,0,2.25,-.45,.45)
  for(const {x,z,width:w,length:d,height:h} of trucks)local(x-d/2,x+d/2,0,h,z-w/2,z+w/2)
  for(const x of trailers)local(x-1.22,x+1.22,0,1.42,7.74,9.26)

  bounds(314.6,334,3.71,deck,-690.5,ramp.top,'step')
  bounds(314.6,334,6.53,6.75,-690.5,ramp.top)
  bounds(314.6,314.8,deck,6.53,-690.5,ramp.top)
  bounds(317.2,334,deck,6.53,-690.5,-690.36)
  for(const [l,r] of [[314.6,321.6],[324.4,334]])bounds(l,r,deck,6.53,-687.74,ramp.top)
  bounds(314.8,317.2,3.71,deck,-691.6,-690.4)
  bounds(314.8,317.2,6.19,6.58,-692.2,-690.4)
  for(const x of [314.78,317.22])bounds(x-.065,x+.065,deck,6.53,-691.8,-690.36)
  for(const x of [315.3,327,332])bounds(x-.25,x+.25,0,3.71,-689.3,-688.8)
  // Match the visible incline with a continuous walkable surface. Short
  // risers under it retain bullet collision and reject sideways entry.
  const rise=(ramp.foot-ramp.top)/32
  for(let i=0;i<32;i++){
    const z=ramp.foot-i*rise,y=rampHeight(z)
    bounds(321.6,324.4,0,Math.max(.02,y),z-rise,z,'step')
    if(i%4===0)for(const x of [321.6,324.4])bounds(x-.073,x+.073,0,y+1.36,z-4*rise,z)
  }
}
