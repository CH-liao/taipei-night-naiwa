import {Vector3} from 'three'
import {water} from './map.js'
import {seatPose,traceWall,terrainHit,cameraCar} from './rules.js'
import {smokeBetween} from './arsenal.js'
import {flies} from './flight-input.js'
import {handle} from './controls.js'

// The city draw distance is shorter than the flight ceiling. Project names
// separately from model LOD, preserving depth direction and line of sight.
export const nameRange=650
export const airToGroundRange=1150
const point=new Vector3(),ray=new Vector3(),screen=new Vector3()
const {abs,min,max,round}=Math
export function projectPlayer(camera,me,p,cars,craft,projectiles){
  if(!me.hp||!p.hp||p.role||p.id===me.id)return
  const ride=p.vehicle&&(cars.get(p.vehicle)??craft.get(p.vehicle))
  const pos=p.transferPose??(ride?seatPose(ride,p.seat):p)
  point.copy(pos)
  // The swimming root sits below the surface. Trace to the visible head
  // instead of terminating the line of sight under water.
  if(p.swimming&&!ride&&!p.transferPose)point.y=max(water[0].y+.58,pos.y+1.65)
  else point.y+=p.transferPose?1.65-.61*pos.seatMix:ride?1.04:p.crouch?1.13:1.65
  const distance=point.distanceTo(camera.position)
  const pilot=me.vehicle&&craft.get(me.vehicle)
  const airborne=me.parachute||pilot&&flies(pilot.kind)&&!pilot.grounded
  const groundTarget=!p.parachute&&(!ride||!flies(ride.kind)||ride.grounded)
  if(distance>(airborne&&groundTarget?airToGroundRange:nameRange)||distance<.1)return
  screen.copy(point).applyMatrix4(camera.matrixWorldInverse)
  if(screen.z>=-camera.near)return
  screen.applyMatrix4(camera.projectionMatrix)
  if(abs(screen.x)>1||abs(screen.y)>1)return
  ray.subVectors(point,camera.position).divideScalar(distance)
  if(traceWall(camera.position,ray,.01)<distance||
    terrainHit(camera.position,ray,distance)<distance||
    smokeBetween(projectiles.values(),camera.position,point))return
  for(const group of [cars,craft])for(const v of group.values()){
    if(v.id===me.vehicle||v.id===p.vehicle)continue
    // Reject vehicles far from the sight line before testing the hull.
    const dx=v.x-camera.position.x,dz=v.z-camera.position.z
    if(abs(dx)>distance+16||abs(dz)>distance+16||abs(dx*ray.z-dz*ray.x)>16)continue
    if(cameraCar(camera.position,ray,v)<distance)return
  }
  return {x:(1+screen.x)*.5,y:(1-screen.y)*.5,metres:round(distance)}
}

// Anchor each pointer at its own player, even when several passengers
// project onto almost the same pixel. Keep the target under the text clear.
export function placeName(point,width,height,stack){
  const x=round(point.x*width),y=round(point.y*height)
  const centre=max(0,min(96,width/2))
  const left=max(centre,min(width-centre,x))
  const room=stack.filter(row=>abs(row.left-left)<191)
  let bottom=y-12
  while(room.some(row=>abs(row.bottom-bottom)<25))bottom-=25
  if(bottom<26){
    bottom=y+35
    while(room.some(row=>abs(row.bottom-bottom)<25))bottom+=25
  }
  const slot={left,bottom,x,y}
  stack.push(slot)
  return slot
}

export function playerTags(hud){
  const entries=new Map()
  function create(p){
    const tag=document.createElement('span'),name=document.createElement('b')
    const range=document.createElement('small'),pin=document.createElement('i')
    tag.className='tag'
    name.textContent=handle(p)
    tag.append(name,range,pin)
    hud.append(tag)
    const entry={tag,range,pin}
    entries.set(p.id,entry)
    return entry
  }
  return function update(camera,me,players,cars,craft,projectiles,online,width,height){
    const stack=[]
    for(const [id,{tag}] of entries)if(!players?.has(id)){
      tag.remove()
      entries.delete(id)
    }
    if(!players)return
    for(const p of players.values()){
      const current=entries.get(p.id)
      const point=me&&(p.bot||!online||online.includes(p.id))&&projectPlayer(camera,me,p,cars,craft,projectiles)
      if(!point){
        if(current&&!current.tag.hidden)current.tag.hidden=true
        continue
      }
      const entry=current??create(p)
      const {tag,range,pin}=entry
      const {left,bottom,x,y}=placeName(point,width,height,stack)
      const text=p.protect?'保護中':point.metres+' m'
      if(text!==range.textContent)range.textContent=text
      const mate=!!me.team&&me.team===p.team,shield=!!p.protect,up=bottom>y
      if(entry.mate!==mate)tag.classList.toggle('mate',entry.mate=mate)
      if(entry.protected!==shield)tag.classList.toggle('protected',entry.protected=shield)
      if(entry.left!==left||entry.bottom!==bottom){
        entry.left=left;entry.bottom=bottom
        tag.style.transform='translate('+left+'px,'+bottom+'px) translate(-50%,-100%)'
      }
      const margin=x-left,top=bottom<y?'100%':'0',pinHeight=max(4,abs(y-bottom)-(bottom<y?5:28))
      if(entry.margin!==margin)pin.style.marginLeft=(entry.margin=margin)+'px'
      if(entry.top!==top)pin.style.top=entry.top=top
      if(entry.height!==pinHeight)pin.style.height=(entry.height=pinHeight)+'px'
      if(entry.up!==up)pin.classList.toggle('up',entry.up=up)
      if(tag.hidden)tag.hidden=false
    }
  }
}
