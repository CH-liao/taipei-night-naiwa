import {solids} from './world-regions.js'
import {menus,prices,stallPlan} from './market.js'

// One address per physical awning. Nothing in this table belongs to a room.
export const booths=solids.filter(b=>b.style==='stall').map(({x,z})=>{
  const b=stallPlan(x,z)
  return {...b,name:menus[b.menu],price:prices[b.menu]}
})
export const marketOpen=hour=>hour>=16||hour<2
export function onDuty(b,n){
  return !!n?.hp&&!n.hit&&!n.vehicle&&n.id===b.id&&n.role==='vendor'&&
    Math.abs(n.x-b.owner.x)<.23&&Math.abs(n.z-b.z)<.28&&Math.abs(n.y)<.15&&
    (n.intent==='trade'||n.intent==='work'||n.intent==='greet')
}

// Only the public face of a counter accepts orders. A customer may stand
// just to either side of the queue, never on top of a canopy or a table.
export function boothAt(p){
  if(!p.hp||p.vehicle||p.airborne||Math.abs(p.y)>.24||p.x> -370||p.x< -920||p.z> -302||p.z< -563)return
  for(const b of booths){
    if(Math.abs(b.z-p.z)>1.91)continue
    const side=(p.x-b.x)*b.front
    if(side>=2.24&&side<=3.94)return b
  }
}
