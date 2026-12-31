import {parkedCraft} from '../public/flight.js'
import {craftSpecs} from '../public/rules.js'
// Unit fixtures for fire controls, flight and hull damage. Real facility
// acquisition and denial of remote pickup are tested in solo-abyss.
export function testHull(w,p,kind){
  if(!craftSpecs[kind]?.facility)return w.act(p.id,'callCraft',kind)
  const v=parkedCraft({x:1619,y:0,z:-1444,yaw:0,kind},'fixture')
  w.craft.push(v)
  return v
}
