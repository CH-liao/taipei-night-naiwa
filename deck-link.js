// The authoritative flight belongs to a hull and a single seated pilot.
// A cancelled link retires its projectile without detonating it.
const linkDuration=60,launchTransition=.82
const warhead={name:'艦載電腦導彈',speed:68,damage:1600,blast:410,radius:23,impulse:1.5,piercing:true}
const valid=(v,p)=>v.hp>0&&!v.sinking&&!v.destroyed&&!v.expired&&!v.returning&&
  p?.hp>0&&p._.offlineSince===undefined&&!p.transfer&&p.vehicle===v.id&&v.seats[0]===p.id&&!p.rideGun

export function endLink(v){
  v.linkPilot=null
  v.linkRocket=null
}
export function deckCommand(world,v,p,op){
  if(!valid(v,p))return
  if(op==='mode'){
    if(v.linkPilot)return endLink(v)
    v.linkPilot=p.id
    p._.mountPress=null
    return
  }
  if(op!=='launch'||v.linkPilot!==p.id||v.linkRocket||v._.deckReady>world.time)return
  const s=Math.sin(v.yaw),c=Math.cos(v.yaw)
  const g={kind:'rocket',weapon:20,by:p.id,source:v.id,id:'g'+world.nextId++,remote:true,
    x:v.x+s*7.91+c*1.094,y:v.y+2.37,z:v.z+c*7.91-s*1.094,
    yaw:v.yaw,pitch:1.48,fuse:linkDuration,_:{owner:p,mount:v.kind,hull:v,dir:{},gun:warhead}}
  velocity(g)
  v.linkRocket=g.id
  v._.deckReady=world.time+30
  v.deckWait=30
  world.projectiles.push(g)
  world.events.push({type:'mounted',seq:++world.eventSeq,id:p.id,source:v.id,voice:'rocket',x:g.x,y:g.y,z:g.z,
    tx:g.x+g.vx,ty:g.y+g.vy,tz:g.z+g.vz,projectile:g.id})
}
function velocity(g){
  const d=g._.dir
  d.x=Math.sin(g.yaw)*Math.cos(g.pitch);d.y=Math.sin(g.pitch);d.z=Math.cos(g.yaw)*Math.cos(g.pitch)
  g.vx=d.x*warhead.speed;g.vy=d.y*warhead.speed;g.vz=d.z*warhead.speed
}
export function deckTick(world,v){
  v.deckWait=Math.max(0,(v._.deckReady||0)-world.time)
  if(v.linkPilot&&(!valid(v,world.players.get(v.linkPilot))||
    v.linkRocket&&!world.projectiles.some(g=>g.id===v.linkRocket)))endLink(v)
}
export function steerLink(world,g,dt){
  const {owner:p,hull:v}=g._
  if(v.linkRocket!==g.id)return false
  if(!valid(v,p)||!world.craft.includes(v)||g.fuse<=dt+1e-7||
     Math.max(Math.abs(g.x),Math.abs(g.z))>=2000||g.y>=500){
    endLink(v)
    return false
  }
  const i=world.time-p._.last<.6?p._.input:null
  // Absolute, projectile-scoped commands never accumulate on repeated inputs.
  // Clear the launcher vertically before pitching into the requested heading.
  const guided=i?.deckId===g.id
  if(guided){
    const delta=i.deckYaw-g.yaw
    g.yaw+=Math.max(-dt*2.8,Math.min(dt*2.8,Math.atan2(Math.sin(delta),Math.cos(delta))))
  }
  if(linkDuration-g.fuse<launchTransition)g.pitch=Math.max(0,g.pitch-dt*1.85)
  else if(guided)g.pitch+=Math.max(-dt*2.4,Math.min(dt*2.4,i.deckPitch-g.pitch))
  velocity(g)
  return true
}
