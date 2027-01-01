import {wetAt,depthMargin} from './world-coast.js'
import {seabed} from './abyss.js'
import {ground,water,nearbyWalls} from './map.js'

export const krakenArms=[
  {name:'深淵雙聯電漿砲',voice:'autocannon',plasma:true,interval:1/12,speed:210,damage:32,structure:85,blast:26,radius:4.5,range:480,clip:18,reload:1,low:-1.22173,high:.785398},
  {name:'天穹防空機砲',voice:'chain',interval:1/24,speed:410,damage:8,structure:8,blast:6,radius:2.5,range:650,clip:96,reload:4.5,aa:true,low:-.17453,high:1.55334},
  {name:'觸手粉碎',interval:1,range:18,radius:6,damage:70,structure:260},
  {name:'深淵追蹤導彈',voice:'rocket',interval:.49,speed:144.44444,damage:60,structure:155,blast:49,radius:18,range:650,clip:8,reload:1.05,seek:380,turn:.663225}
]
const {min,max,sin,cos,abs,hypot}=Math
const approach=(a,b,t)=>a+min(t,max(-t,b-a))
const line=water[0].y,roadSpeed=70/3.6
// A broad shelf lifts the belly before the leading arms reach the quay.
function shoreBlend(margin){
  const u=max(0,min(1,1-margin/7))
  return u*u*(3-2*u)
}
export const damagedArms=v=>v.armDamage?.filter(h=>h>=250).length??0
export function crawl(v,i,h,bed,tune,load,obstacle,impact){
  const prior={x:v.x,y:v.y,z:v.z,yaw:v.yaw},boost=v.boost>0
  const submerged=v.y<line-.55,walking=v.y<=bed+.19,land=!wetAt(v.x,v.z)
  const turn=land?2.617994:submerged?Math.PI:tune.yawRate
  const maxSpeed=land?roadSpeed:walking?96/3.6:submerged?(boost?250:170)/3.6:boost?310/3.6:tune.speed
  const margin=land?0:depthMargin(v.x,v.z)
  const shoreLimit=margin>48?Infinity:Math.sqrt(roadSpeed**2+150*max(0,margin-1))
  const target=min(shoreLimit,v.shock?4:damagedArms(v)>=4?maxSpeed*.85:maxSpeed)
  const brake=i.brake||v.speed*i.z<0
  const maneuver=i.z<0&&v.y< -38&&abs(v.x+1450)<14&&abs(v.z-125)<12
  const reverse=maneuver?7:14,drive=maneuver?tune.drive/3:tune.drive
  // Shared by server and prediction. Use the same hull sweep as manual sailing.
  if(v.departure&&(i.x||i.z||i.jump||i.crouch||i.brake||i.nitro))v.departure=0
  const auto=v.departure===2,depth=max(0,line-v.y)
  if(auto){
    const speed=v.gateOpen||v.z>146?min(13,depth*1.6,max(0,221-v.z)):0
    v.speed=approach(v.speed,speed,h*(speed<v.speed?7:5.5))
  }else v.speed=approach(v.speed,brake?0:(i.z||0)*(i.z<0?reverse:target),h*(brake?tune.brake:!i.z?tune.coast:load*drive*(boost?2.43:i.sprint?1.32:1)))
  const drag=(land?.21:walking?.34:submerged?.14:.075)*abs(v.steer||0)*(1-damagedArms(v)*.044)
  if(!auto)v.speed*=Math.exp(-drag*h)
  v.speed=min(v.speed,shoreLimit)
  v.steer=approach(v.steer||0,-(i.x||0),10*h)
  v.spin=v.steer*turn*(v.speed<0?-1:1)
  v.yaw+=v.spin*h
  v.bank=-.15*v.steer*min(1,abs(v.speed)/25)
  v.lateral=0
  v.x+=sin(v.yaw)*v.speed*h;v.z+=cos(v.yaw)*v.speed*h
  const wet=wetAt(v.x,v.z),rise=auto?min(10,max(0,v.z-155)*.64,depth*1.45+.2):i.jump?32:i.crouch?-28:0
  v.vy=approach(v.vy,i.brake?0:rise,(auto?10:96)*h)
  if(wet){
    const distance=depthMargin(v.x,v.z),blend=shoreBlend(distance)
    const floor=seabed(v.x,v.z)*(1-blend),ceiling=line*(1-blend)
    if(distance<7)v.breach=0
    if(distance>=7&&v.y<line-.02&&v.y+v.vy*h>=line-.02&&v.vy>11)v.breach=.53
    if(v.breach>0){
      v.breach=max(0,v.breach-h)
      v.y=line+1.32*sin(Math.PI*v.breach/.53)
    }else v.y=min(ceiling,max(floor,v.y+v.vy*h))
    if(v.y===floor||v.y===ceiling)v.vy=0
  }else{
    const floor=ground(v.x,v.z,v.y)
    if((floor-v.y>4&&!i.jump)||floor-v.y>12||land&&floor-v.y>max(.22,1.428*abs(v.speed)*h)){
      Object.assign(v,prior);v.speed=0;return
    }
    v.y=floor;v.vy=v.breach=0
  }
  const blocked=()=>obstacle(prior)
  let hit=blocked()
  if(hit&&!wet&&!hit.kind){
    for(const b of nearbyWalls(v.x,v.z,6)){
      const top=b.base+b.h
      if(top>v.y&&top-ground(v.x,v.z,v.y)<=4&&abs(b.x-v.x)<b.w/2+4.76&&abs(b.z-v.z)<b.d/2+4.76)v.y=top
    }
    hit=blocked()
  }
  const across=abs(cos(v.yaw)),along=abs(sin(v.yaw))
  if(hit||abs(v.x)+5.225*across+4.75*along>2000||abs(v.z)+5.225*along+4.75*across>2000||!v.gateOpen&&abs(v.x+1450)<14&&abs(v.z-137)<5&&abs(v.y+43)<7){
    Object.assign(v,prior)
    const s=abs(v.speed)
    v.speed=v.spin=v.vy=0
    if(hit&&s>6)impact(s,hit.kind?hit:null)
  }
  if(!wet)v.speed=min(v.speed,roadSpeed)
  v.grounded=!wet||v.y>=line-.05
  if(auto&&(!wet||v.y===line&&v.speed<.05||hit))v.departure=0
  v.medium=!wet?'陸行':walking?'海床':submerged?'潛航':'水面'
}
export function armImpact(v,point,amount){
  if(!point)return amount
  const a=v.yaw,dx=point.x-v.x,dz=point.z-v.z,x=dx*cos(a)-dz*sin(a),z=dx*sin(a)+dz*cos(a),h=point.y-v.y
  if(hypot(x/1.1,h-5.2,z-3)<1.56)return amount*1.35
  if(v.shock&&h>3.4&&z< -2.6)return amount*1.5
  if(h<2.4&&hypot(dx,dz)>2.5){
    const j=(Math.floor(Math.atan2(x,z)*4/Math.PI)+8)%8
    const hp=v.armDamage?.slice()??Array(8).fill(0)
    hp[j]=min(250,hp[j]+amount);v.armDamage=hp
  }
  return amount
}
