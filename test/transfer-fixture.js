import assert from 'node:assert/strict'
import {stepSeconds} from '../public/sync.js'

// In tests isolating combat or driving, other actors and vehicles are held
// stationary during setup. Still sample the actual transition, including
// each intermediate collision, seat reservation and final clearance check.
export function settleDoor(world,person,onTick){
  const plan=person.transfer
  if(!plan)return
  const ticks=Math.ceil(plan.duration/stepSeconds)+1
  for(let n=0;person.transfer&&n<ticks;n++){
    world.time+=stepSeconds
    world.transferStep(person)
    onTick?.()
  }
  assert.ok(!person.transfer,'unfinished transfer for '+plan.kind)
}
