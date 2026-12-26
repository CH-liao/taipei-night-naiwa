import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {flyoverX} from '../public/map.js'
import {dropSurface,nearestPickup,throwCount,useTarget,vehicleContact} from '../public/rules.js'
import {unpack} from '../public/sync.js'

const stock={ammo:5,reserve:13}
function armed(){
  const w=new World(), p=w.add('p1','甲')
  w.items=[]
  w.give(p,2,{...stock})
  return {w,p}
}
function verifyPickup(w,p,item){
  const state=unpack({...structuredClone(w.snapshot()),full:true},{})
  assert.equal(useTarget(state.players.get(p.id),state).item?.id,item.id)
  assert.equal(nearestPickup(p,w.items),item)
  assert.equal(item._.ammo?.ammo,stock.ammo)
  w.act(p.id,'use')
  w.act(p.id,'use')
  assert.equal(p.weapon,2)
  assert.deepEqual(p.inventory[2],stock)
  assert.equal(w.items.length,0)
}

for(const [name,x,y,z,expected] of [
  ['counter',16,.8,-13.65,.8],
  ['above counter',16,1.82,-13.65,.8],
  ['jump above runway',-74,1.04,139,0],
  ['on viaduct',flyoverX,5.6,0,5.6],
  ['beneath viaduct',flyoverX,0,0,0],
  ['ramp',flyoverX,1.8,80,1.8]
])test(name+' supports one dropped gun with the original ammunition and matching pickup prompt',()=>{
  const {w,p}=armed()
  Object.assign(p,{x,y,z,airborne:y>expected})
  w.act(p.id,'drop')
  w.act(p.id,'drop')
  assert.equal(w.items.length,1)
  const [item]=w.items
  assert.ok(Math.abs(item.y-expected)<1e-7)
  assert.equal(p.inventory[2],null)
  assert.equal(p.weapon,0)
  p.y=expected
  verifyPickup(w,p,item)
})

test('a gun dropped on death on a shop counter is reachable by a second player on the floor',()=>{
  const {w,p}=armed(), b=w.add('p2','乙')
  b.inventory[2]=null
  Object.assign(p,{x:16,y:.8,z:-13.65,protect:0})
  Object.assign(b,{x:16,y:0,z:-12.6})
  w.hurt(p,150,b,0)
  w.hurt(p,150,b,0)
  assert.equal(w.items.length,1)
  assert.equal(w.items[0].y,.8)
  assert.equal(p.inventory[2],null)
  verifyPickup(w,b,w.items[0])
})

for(const death of [false,true])test('vehicle '+(death?'death':'manual drop')+' places the item outside the chassis, on an accessible surface',()=>{
  const {w,p}=armed(), v=w.vehicles[0]
  Object.assign(v,{x:0,y:0,z:144,yaw:0})
  w.board(p,v,0,true)
  if(death)w.hurt(p,200,null,0)
  else w.act(p.id,'drop')
  assert.equal(w.items.length,1)
  const [item]=w.items
  assert.equal(item.y,0)
  assert.equal(vehicleContact(v,item,.34),null)
  assert.equal(p.inventory[2],null)
  let picker=p
  if(!death){
    assert.equal(p.vehicle,v.id)
    w.leave(p)
  }else{
    picker=w.add('p2','乙')
    picker.inventory[2]=null
    Object.assign(picker,{x:item.x,y:item.y,z:item.z})
  }
  verifyPickup(w,picker,item)
})

test('airborne launch above dry land drops to the runway, inaccessible water keeps the item equipped',()=>{
  const {w,p}=armed(),v=w.craft.find(v=>v.kind==='heli')
  Object.assign(v,{x:0,z:143,y:12,grounded:false})
  w.board(p,v,0,true)
  w.act(p.id,'drop')
  assert.equal(w.items.length,1)
  assert.equal(w.items[0].y,0)
  assert.equal(p.vehicle,v.id)
  assert.equal(p.inventory[2],null)
  w.give(p,8)
  Object.assign(p,{x:-150,z:0})
  Object.assign(v,{x:-150,z:0})
  w.act(p.id,'drop')
  assert.equal(throwCount(p),30)
  assert.equal(w.items.length,1)
  assert.equal(p.weapon,8)
  assert.equal(dropSurface(-150,0,12),undefined)
})
