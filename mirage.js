import {formation,formationPoint} from './public/formation.js'
import {traceCar} from './public/rules.js'

export function endDecoys(world,v){
  v.wingLeft=0
  v._.readyWing=world.time+formation.mirage.cooldown
  v.wingWait=formation.mirage.cooldown
  delete v._.wingEnd
}

// Only test the unobstructed portion of the original shot. Ghosts share the
// fighter hull but have no seats, physics, rewards or persistent damage.
export function interceptDecoy(world,source,o,d,hit){
  let distance=Math.hypot(hit.end.x-o.x,hit.end.y-o.y,hit.end.z-o.z),victim
  for(const v of world.craft){
    if(v.kind!=='mirage'||!v.wingLeft||v.id===source||v.seats[0]===source)continue
    if(Math.abs(v.x-o.x)>distance+50||Math.abs(v.z-o.z)>distance+50)continue
    for(let i=0;i<formation.mirage.count;i++){
      const t=traceCar(o,d,{...v,...formationPoint(v,i)})
      if(t>=0&&t<distance){distance=t;victim=v}
    }
  }
  if(!victim)return hit
  endDecoys(world,victim)
  const end={x:o.x+d.x*distance,y:o.y+d.y*distance,z:o.z+d.z*distance}
  world.events.push({type:'burst',...end,radius:2.5,metal:true})
  return {end}
}
