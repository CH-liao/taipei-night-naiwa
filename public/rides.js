// All clocks are in authoritative simulation seconds. The route, speed
// table and position lookup are shared by passengers and visible cars.
const {PI,sin,cos,sqrt,min,max,abs,hypot,atan2}=Math,turn=2*PI,g=9.81
const wrap=(v,m)=>v-m*Math.floor(v/m)
export const wheel={x:42,z:-841,y:36.85,r:34,hang:2.55,seats:24,period:288}
const lift=8,pause=1.5,travel=29,dock=7.5,brake=8.7
const plunge=sqrt(2*(travel-brake)/g),speed=g*plunge,stop=2*brake/speed
export const dropPeriod=dock+lift+pause+plunge+stop
export const orbitPeriod=34.5
export const rides=[
  {id:'wheel',name:'巨型光環摩天輪',x:wheel.x,z:wheel.z+3},
  {id:'coaster',name:'磁浮光軌雲霄飛車',x:54,z:-786},
  {id:'drop',name:'極限自由落體光塔',x:126,z:-838},
  {id:'orbit',name:'天際星環飛椅',x:150,z:-849}
]
export const rideLabels=rides.map(b=>b.name).concat('夜線未來樂園 · CYBER PARK')

// Angle in radians along the ellipse. Raised cosine transitions have a
// horizontal tangent at each summit, valley and end of the station.
const hills=[[0,.28],[.09,.28],[1.065,29],[1.786,7.6],[2.412,19.5],
  [3.46,8.9],[4.036,22.1],[4.76,22.2],[5.486,20.4],[turn-.09,.28],[turn,.28]]
function curve(u){
  u=wrap(u,turn)
  let j=1
  while(hills[j][0]<u)j++
  const [a,y]=hills[j-1],[b,top]=hills[j],p=(u-a)*PI/(b-a)
  const dx=119*cos(u),dz=-75*sin(u),dy=(top-y)*PI*sin(p)/(2*(b-a))
  return {x:54+119*sin(u),z:-864+75*cos(u),y:y+(top-y)*.5*(1-cos(p)),
    yaw:atan2(dx,dz),pitch:atan2(dy,hypot(dx,dz))}
}

// Integrate travel time along spatial arc length. Potential energy turns
// into speed downhill. Station thrust and braking each bound v² by 2as.
const n=1536,step=turn/n
const distances=new Float64Array(n+1),times=new Float64Array(n+1),rates=new Float64Array(n+1)
let previous=curve(0)
for(let i=1;i<=n;i++){
  const p=curve(i*step)
  distances[i]=distances[i-1]+hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z)
  previous=p
}
for(let i=1;i<=n;i++){
  rates[i]=sqrt(min(2*4.1*distances[i],2*4.9*(distances[n]-distances[i]),81+2*g*(29-curve(i*step).y)))
  times[i]=times[i-1]+2*(distances[i]-distances[i-1])/(rates[i]+rates[i-1])
}
export const coasterPeriod=times[n]+dock
function angleAt(t){
  t=wrap(t,coasterPeriod)-dock
  if(t<=0)return 0
  let a=0,b=n
  while(b>a+1){
    const k=(a+b)>>1
    if(t<times[k])b=k
    else a=k
  }
  const dt=t-times[a],v=rates[a]+(rates[b]-rates[a])*dt/(times[b]-times[a])
  return (a+(rates[a]+v)*.5*dt/(distances[b]-distances[a]))*step
}
function trailing(u,offset){
  // Car spacing follows distance on the 3D curve, even around the
  // short-radius ends of the oval and on the steepest drop.
  const cell=u/step,k=min(n-1,Math.floor(cell))
  const s=wrap(distances[k]+(distances[k+1]-distances[k])*(cell-k)-offset,distances[n])
  let a=0,b=n
  while(b>a+1){
    const mid=(a+b)>>1
    if(distances[mid]<=s)a=mid
    else b=mid
  }
  return (a+(s-distances[a])/(distances[b]-distances[a]))*step
}
function bank(u,y){
  const radius=hypot(119*cos(u),75*sin(u))**3/(119*75)
  return -min(.51,Math.atan2(81+2*g*(29-y),radius*g))*min(1,(1-cos(u))/.062)
}
function dropHeight(t){
  t=wrap(t,dropPeriod)-dock
  if(t<0)return 0
  if(t<lift)return travel*.5*(1-cos(PI*t/lift))
  t-=lift+pause
  if(t<0)return travel
  if(t<plunge)return travel-g*.5*t*t
  const left=plunge+stop-t
  return brake*(left/stop)**2
}
export const wheelAngle=(t,seat=0)=>turn*(wrap(t,wheel.period)/wheel.period+seat/wheel.seats)
export function ridePose(id,t,seat=0){
  if(id==='wheel'){
    const a=wheelAngle(t,seat)
    return {x:wheel.x+wheel.r*sin(a),y:wheel.y-wheel.r*cos(a)-wheel.hang,z:wheel.z,yaw:0,pitch:0,roll:0}
  }
  if(id==='orbit'){
    // Ease through three revolutions, returning to the same boarding bay at rest.
    const u=max(0,(wrap(t,orbitPeriod)-dock)/(orbitPeriod-dock))
    const a=turn*(seat/8+3*u)-3*sin(turn*u),rise=sin(PI*u)**2
    return {x:150+6.3*sin(a),z:-858+6.3*cos(a),y:.43+14*rise,yaw:a+PI/2,pitch:0,roll:-.22*rise}
  }
  if(id==='drop')return {x:126+seat*1.66,z:-841,y:.38+dropHeight(t),yaw:0,pitch:0,roll:0}
  if(id==='coaster'){
    const u=trailing(angleAt(t),seat*3.22),p=curve(u)
    p.roll=bank(u,p.y)
    // Keep the low side of the banking vehicle above the inner rail.
    p.y+=.94
    return p
  }
}
export function waitSeconds(id,t){
  if(id==='wheel'){
    const interval=wheel.period/wheel.seats,phase=wrap(t,interval)
    return phase<=3.1||interval-phase<=3.1?0:interval-phase-3.1
  }
  const period=id==='drop'?dropPeriod:id==='orbit'?orbitPeriod:coasterPeriod,phase=wrap(t,period)
  return phase<=dock?0:period-phase
}
export function boardSeat(id,t){
  if(waitSeconds(id,t)>0)return null
  if(id==='wheel')return wrap(-Math.round(t*wheel.seats/wheel.period),wheel.seats)
  return id==='coaster'||id==='drop'||id==='orbit'?0:null
}

// Invert the ellipse at this point and use the normal distance to the
// centreline. The elevated deck is reachable only from its own level.
export function rideSurface(x,z,previous){
  const dx=(x-54)/119,dz=(z+864)/75
  if(abs(dx*dx+dz*dz-1)>.034)return
  const u=atan2(dx,dz),t=sin(u),s=cos(u)
  // Project the point onto the local tangent before evaluating elevation.
  const nearest=u+((dx-t)*s*119**2-(dz-s)*t*75**2)/((119*s)**2+(75*t)**2)
  const p=curve(nearest)
  if(previous>=p.y-.44&&hypot(x-p.x,z-p.z)<=1.12)return p.y
}

export function trackTop(b,x,z){
  const slope=b.track
  return slope.y+(x-b.x)*slope.x+(z-b.z)*slope.z
}

export function installRides({solid,decor,crossesRoad}){
  const frame=0x365067,silver=0x90acb6,blue=0x176680
  function add(style,x,z,w,d,h,y,paint){
    const b=solid(x,z,w,d,h,y,style)
    b.paint=paint
    return b
  }
  for(const a of rides){
    decor.push({kind:'rides',x:a.x,z:a.z,y:0,id:a.id})
    for(const s of [-1,1])add('rideGate',a.x+s*4.46,a.z,.28,.34,4.46,0,frame)
    add('rideSign',a.x,a.z,9.3,.42,1.34,4.46,frame)
  }
  for(const s of [-1,1])for(const k of [-1,1]){
    const z=wheel.z+k*3.6
    add('wheelFoot',wheel.x+s*13,z,2.9,2.56,1.07,0,blue)
    // Tapered A-frame, with metre-high footings narrowing toward the axle.
    const rise=(wheel.y-1.32-1.07)/24
    for(let i=0;i<24;i++){
      const x=wheel.x+s*(13-12.25*(i+.5)/24)
      add('wheelStrut',x,z,1.27,.75,rise,1.07+i*rise,frame)
    }
  }
  add('wheelAxle',wheel.x,wheel.z,2.6,8.85,2.64,wheel.y-1.32,silver)
  add('orbitSpire',150,-858,1.68,1.68,21,0,frame)
  add('dropShaft',126,-844,3.52,3.4,32.2,0,frame)
  add('dropCap',126,-844,6.8,5.5,1.8,32.2,silver)
  for(const s of [-1,1])add('dropGuide',126+s*1.84,-842.24,.38,.45,32.2,0,blue)

  // The entry arch straddles the parkway. The lower face is 7.6 m above
  // the road. The other two signs and the plaza lighting are off-road.
  for(const [x,z,id] of [[-12,-686,'arch'],[24,-805,'portal'],[106,-805,'portal']]){
    const w=id==='arch'?19:14
    for(const s of [-1,1])add('parkGate',x+w*s/2,z,.72,1.21,7.6,0,frame)
    add('parkSign',x,z,w+1.4,1.46,2.44,7.6,frame)
    decor.push({kind:'rides',id,x,y:0,z,w})
  }
  for(const z of [-829,-801,-891,-918])for(const x of [-30,-14,14,70,87,146]){
    const phase=(x+z)%3
    const post=add('parkLantern',x,z,.56,.56,5.8,0,frame)
    decor.push({kind:'rides',id:'lantern',x,z,y:0,phase,post})
    if(z> -860)for(const sign of [-1,1])decor.push({kind:'tree',x:x+sign*3.7,z,y:0,scale:1.51+.13*phase})
  }
  const count=384
  for(let i=0;i<count;i++){
    const start=curve(i*turn/count),end=curve((i+1)*turn/count),p=curve((i+.5)*turn/count)
    const {x,z,y}=p,h=min(.64,y)
    const ux=cos(p.yaw),uz=-sin(p.yaw)
    const span=hypot(end.x-start.x,end.z-start.z),length=span+.036
    const grade=(end.y-start.y)/span,rise=abs(grade)*length*.5
    const w=abs(uz)*length+abs(ux)*2.24,d=abs(ux)*length+abs(uz)*2.24
    const rail=solid(x,z,w,d,h+2*rise,y-h-rise,'lightTrack')
    rail.track={x:-grade*uz,z:grade*ux,y,h}
    rail.rim=[]
    rail.cuts=[]
    // The diagonal sections have oriented footprints, not the bounding
    // square. Include both end planes for vehicle and projectile contacts.
    for(const [a,b] of [[-1,1],[1,1],[1,-1],[-1,-1]]){
      rail.rim.push([x+a*ux*1.12-b*uz*length*.5,z+a*uz*1.12+b*ux*length*.5])
    }
    for(const [nx,nz,r] of [[ux,uz,1.12],[-ux,-uz,1.12],[uz,-ux,length*.5],[-uz,ux,length*.5]]){
      rail.cuts.push({nx,nz,k:nx*x+nz*z+r})
    }
    rail.hidden=true
    decor.push({kind:'rides',id:'track',x,y,z,start,end,rail,i})
    if(i%10===0&&y>1.76&&!crossesRoad(x,z,1.83)){
      add('railPillar',x,z,.93,.93,y-h,0,frame)
      decor.push({kind:'rides',id:'support',x,y:y-h,z})
    }
  }
}
