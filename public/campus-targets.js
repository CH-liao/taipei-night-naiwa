import {colleges} from './college-plan.js'
import {campusPOIs,schools} from './campus.js'
import {techHalls,techWings,techPOIs,techCourts,techPlazas,track} from './tech-campus.js'
import {lake,lakeSurface} from './ntu-lake.js'
import {decor} from './world-regions.js'

// Hit the actual footprints, independently of zoom, text decluttering and
// marker visibility. Only the arrival point is redirected to a walkable door.
const grounds=decor.filter(o=>o.kind==='campus')
const library=grounds.find(o=>o.part==='library')
const garden=grounds.find(o=>o.tech&&o.part==='garden')
const techDoors=new Map(techPOIs.map(p=>[p.id,p]))
const libraryDoor=campusPOIs.find(p=>p.name==='台大總圖')
const lakeDoor=campusPOIs.find(p=>p.name===schools.lake)
const field=grounds.find(o=>o.part==='athletics')
export const athletics={x:field.x,z:field.z,w:41,d:76}
export const farmPlots=grounds.filter(o=>o.part==='crop').map(({x,z,w})=>({x,z,w,d:z<590?13:10}))
export const greenhouses=grounds.filter(o=>o.part==='glasshouse').map(o=>o.b)
export const gardenPond={x:garden.x,z:garden.z,w:16,d:14}
const sport={name:'臺大運動場',x:field.x,z:field.z}
const farm={name:schools.farm,x:greenhouses[1].x,z:greenhouses[1].z-5}
const pond={name:'工程一館水池',x:garden.x,z:garden.z-9}
export const campusSights=[sport,farm,pond]
const areas=[
  ...colleges.map(b=>[b,b.door]),
  ...[...techHalls,...techWings,...techCourts,...techPlazas].map(b=>[b,techDoors.get(b.id)]),
  ...[library.b,library.portal,...library.wings].map(b=>[b,libraryDoor]),
  ...greenhouses.map(b=>[b,farm]),
  [gardenPond,pond],[athletics,sport]
]
const waypoint=({name,x,z})=>({name,x,z})
export function campusTarget(x,z){
  if(!(x>=-96&&x<=480&&z>=299&&z<=840))return null
  if(lakeSurface(x,z)<lake.water)return waypoint(lakeDoor)
  for(const [b,door] of areas){
    const dx=Math.abs(x-b.x),dz=Math.abs(z-b.z)
    if(dx>b.w/2||dz>b.d/2)continue
    if(b.id==='fountain'&&(dx*2/b.w)**2+(dz*2/b.d)**2>1)continue
    // The rostrum approach sits exactly on the outer track edge.
    if(b.id==='field'&&Math.hypot(Math.max(0,dx-track.straight/2),dz)>=track.r)continue
    return waypoint(door)
  }
  return null
}
