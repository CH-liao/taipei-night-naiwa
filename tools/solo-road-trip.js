// Long continuous single-driver World replay. Uses ordinary throttle, brakes,
// steering and entry actions, with traffic, pedestrians and scenery active.
import {mkdirSync,writeFileSync} from 'node:fs'
import {World} from '../sim.js'
import {district} from '../public/map.js'
import {stepSeconds as dt} from '../public/sync.js'
import {vehicleHealth} from '../public/rules.js'

const {atan2,hypot,cos,sin,min,max,abs,sqrt}=Math
const world=new World(),p=world.add('drive','本機行程'),v=world.act(p.id,'callCraft','apex')
const site=world.events.findLast(e=>e.type==='craftDelivery')
Object.assign(p,{x:site.x,y:site.y,z:site.z,yaw:atan2(v.x-site.x,v.z-site.z)})
function transfer(){
  world.act(p.id,'enter')
  for(let i=0;p.transfer&&i<Math.ceil(10/dt);i++)world.step(dt)
}
transfer()
if(p.vehicle!==v.id)throw Error('Cannot enter')
const route=[[v.x,v.z],[-48,-2],[-48,-96],[-75,-96],[-75,96],[192,96],[192,192],[672,192],
  [672,432],[-336,432],[-336,720],[-576,720],[-576,-480],[384,-480],[384,-672],[604,-672]]
const rows=['s,x,y,z,yaw,speed,spin,steer,slide,hp,waypoint,zone'],checkpoints=[],stops=[],areas=new Set()
let i=1,t=0,parked=false,speed=0,height=0,progress=0
const dist=()=>hypot(route[i][0]-v.x,route[i][1]-v.z)
let best=dist()
while(t<270&&p.vehicle===v.id){
  const [x,z]=route[i],[a,b]=route[i-1]
  const dx=x-a,dz=z-b,span=hypot(dx,dz)
  const lead=min(span,max(0,((v.x-a)*dx+(v.z-b)*dz)/span+5+abs(v.speed)*.42))
  const diff=atan2(a+dx*lead/span-v.x,b+dz*lead/span-v.z)-v.yaw
  const err=atan2(sin(diff),cos(diff))
  const last=i===route.length-1
  const goal=min(abs(err)>.5?7:abs(err)>.15?11:42,sqrt((last?0:55)+max(0,dist()-(last?4:10))*17))
  const brake=last&&dist()<5
  const axis=max(-1,min(1,err*2.55-v.spin*.42))
  world.input(p.id,{yaw:v.yaw,x:-axis,z:brake?0:v.speed<goal?1:v.speed>goal+.6?-1:0,brake,sprint:goal>30})
  world.events.length=0
  world.step(dt)
  t+=dt
  const area=district(v.x,v.z)
  areas.add(area)
  speed=max(speed,v.speed);height=max(height,v.y)
  const data=[t,v.x,v.y,v.z,v.yaw,v.speed,v.spin,v.steer,v.lateral,vehicleHealth(v),i].map(n=>+n.toFixed(3))
  rows.push([...data,area].join(','))
  if(world.events.some(e=>e.type==='crash'&&e.id===v.id))stops.push(data)
  if(last&&dist()<6&&abs(v.speed)<.2){parked=true;break}
  if(!last&&dist()<7.5){checkpoints.push(data);i++;best=dist();progress=t}
  if(dist()<best-.15){progress=t;best=dist()}
  if(t-progress>6)break
}
if(parked)transfer()
const result={route,checkpoints,areas:[...areas],peakSpeed:speed,maxY:height,impacts:stops,parked,exited:!p.vehicle,last:rows.at(-1)}
mkdirSync('evidence/dynamics',{recursive:true})
const file='evidence/dynamics/route-'+(process.argv[2]||'latest')
writeFileSync(file+'.csv',rows.join('\n')+'\n')
writeFileSync(file+'.json',JSON.stringify(result,null,2)+'\n')
console.log(result.areas,parked,result.exited,result.last,stops.length)
if(!parked||p.vehicle)process.exitCode=1
