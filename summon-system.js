import { parkedCraft } from './public/flight.js'
import { docks } from './public/map.js'
import { emptyDamage,craftSpecs as craftStats, fleetSpecs, roadSpecs } from './public/rules.js'
import { findCraftSite, airSeaSlot, sameSlot } from './public/summon-sites.js'
import { gap } from './public/contracts.js'

const replaceDelay = 7.5
const heavyWreck=new Set(['frigate','mirage','hive','salvo','mammoth','fang','tank','railtank','apc','mech','spider','gunship','skyfort','ufo2','jet','stealth','vtol','b2'])
const occupied = v => v.seats.some(Boolean)
const stopped = v => Math.hypot(v.speed,v.lateral,v.vy||0) < .2
const remaining = (fleet,time) => Math.max(0,Math.ceil((fleet.ready-time-1e-8)*2)/2)

// The room keeps this small service record in the player's private fields.
// Restoring a reserved session resumes the same record. An empty pilot
// seat or passenger takeover never changes the identity of the summoner.
function syncCooldowns(p,time){
  const {fleet,airSeaFleet}=p._
  p.roadCooldown=fleet?remaining(fleet,time):0
  p.airSeaCooldown=airSeaFleet?remaining(airSeaFleet,time):0
  p.callCooldown=Math.max(p.roadCooldown,p.airSeaCooldown)
}
function findRecall(world,id,kind,ordered=false) {
  return [world.craft,world.vehicles].find(list=>list.some(v=>sameSlot(v,id,kind,ordered)))
}
import {restoreEngine} from './public/failure.js'
function resetHull(v,kind){
  restoreEngine(v)
  v.hp=fleetSpecs[kind].hp
  Object.assign(v,{warningSmoke:false,depleted:false,broken:0,damage:roadSpecs[kind]?emptyDamage:null})
  if(v.gearBent)v.gearBent=0
  if(roadSpecs[kind])Object.assign(v,{pressure:Array(Math.max(4,roadSpecs[kind].axles.length)).fill(1),
    punctures:0,lightsBroken:0,frontWing:0})
}

export function resetFleetCondition(world,p){
  delete p._.storedCars
  for(const fleet of [p._.fleet,p._.airSeaFleet,p._.specialOrder]){
    if(!fleet)continue
    if(fleet.wreckDelay){
      fleet.ready=0
      fleet.wreckDelay=false
    }
    for(const [kind,stock] of Object.entries(fleet.stock))resetHull(stock,kind)
  }
  for(const list of [world.vehicles,world.craft])for(const v of list){
    if(v.owner!==p.id||v.practice)continue
    if(!v.hp||v.destroyed){
      if(v.summoned)wreck(world,v)
      continue
    }
    // Do not heal another occupant mid-fight. Carry the repair through
    // the last write-back, while keeping spent ammunition and timers.
    // An explosion can kill a rider before applying the hull hit.
    // Finish that impact before servicing the vacated vehicle.
    v._.freshOnRecall=true
    if(!occupied(v)&&!v.sinking)resetHull(v,v.kind)
  }
  syncCooldowns(p,world.time)
}
function remember(world,v) {
  if (!v.hp) return
  // Hoverbike missiles use a launch timer, not a finite ammunition pack.
  // Neither reordering the same model nor alternating models repairs it.
  v._.fleet.stock[v.kind] = {
    deckReady:v._.deckReady,forceReady:v._.forceReady,readyWing:v._.readyWing,venom:v._.venom,heavyReady:v._.heavyReady,charge:v.charge,warningSmoke:v.warningSmoke,hp:v.hp, depleted:v.depleted, broken:v.broken, damage:v.damage, gearBent:v.gearBent, reloadAt:world.time+(v.cooldown||0),
    ...(v.rounds!=null||v.belt!=null?{mount:{reloadSlot:v.reloadSlot,rounds:v.rounds,belt:v.belt,gunSpan:v.gunSpan,
      ready:world.time+(v.gunWait||0)}}:{}),
    coolant:v.coolant,tempGauge:v.tempGauge,seized:v.seized,struts:v.struts,airDamage:v.airDamage,
    pressure:v.pressure,punctures:v.punctures,lightsBroken:v.lightsBroken,frontWing:v.frontWing
  }
  if(v._.freshOnRecall)resetHull(v._.fleet.stock[v.kind],v.kind)
}

function wreck(world,v) {
  const m = v._
  if (m.wreckAt !== undefined) return
  const destroyedDelay=heavyWreck.has(v.kind)?30:15
  m.wreckAt = world.time
  delete m.fleet.stock[v.kind]
  // The hull and the summoner can die in either order in a single tick.
  // Mark the wreck processed even when no cooldown should be issued.
  m.fleet.wreckDelay=world.players.get(v.owner)?.hp!==0
  m.fleet.ready=m.fleet.wreckDelay?world.time+destroyedDelay:0
  if(!m.fleet.wreckDelay)return
  world.notice(v.owner, '召喚載具已損毀，'+destroyedDelay+' 秒後可重新召喚')
}

export function callCraft(world,p,kind,order=false) {
  if (!p?.hp || world.players.get(p.id)!==p || p._.offlineSince!==undefined ||
      typeof kind!=='string' || !Object.hasOwn(order?craftStats:fleetSpecs,kind)) return
  if(fleetSpecs[kind]?.facility)return world.notice(p.id,'機密載具限在'+fleetSpecs[kind].facility+'現場取得')
  const groundCar=!!roadSpecs[kind]
  const tell = text => world.notice(p.id,text)
  if (p.vehicle || p.parachute || p.swimming || p.bail || p.airborne || p._.stun ||
      p.primed || p.rescue || p.waitingSpawn) return tell('請先在地面站穩再召喚')
  const key=order?'specialOrder':airSeaSlot(kind)?'airSeaFleet':'fleet'
  const fleet = p._[key] ??= {ready:0, stock:{}}
  const list=findRecall(world,p.id,kind,order)
  const previous=list?.find(v=>sameSlot(v,p.id,kind,order))
  if (previous && !previous.hp) wreck(world,previous)
  const cooldown=remaining(fleet,world.time)
  if(!order)syncCooldowns(p,world.time)
  if (cooldown) return tell('召喚冷卻中，還有 ' + cooldown + ' 秒')
  if (previous && (occupied(previous) || !stopped(previous)))
    return tell('原載具仍有人搭乘或尚未停穩')
  // Bound repeated unsuccessful searches even when all stands are full.
  if (fleet.retryAt > world.time) return
  fleet.retryAt = world.time+.5
  const site = findCraftSite(p,kind,world,order)
  if (!site) return tell(groundCar?'附近車門、道路或車身空間不足，請移到路旁開闊處':'沒有足夠淨空，請靠近碼頭或機場再試')

  const craft = groundCar ? world.loanVehicle(kind,site.place,previous) : parkedCraft(site.place, docks.length + world.nextId++)
  if(!craft)return tell('交車位置受阻，請移至開闊處再試')
  if (previous) remember(world,previous)
  const saved = fleet.stock[kind]
  if (saved) {
    craft.hp = saved.hp
    craft._.venom=saved.venom
    if(saved.deckReady)craft._.deckReady=saved.deckReady
    if(saved.forceReady)craft._.forceReady=saved.forceReady
    if(saved.readyWing)craft._.readyWing=saved.readyWing
    craft._.heavyReady=saved.heavyReady
    if(saved.charge!=null)craft.charge=saved.charge
    if(saved.warningSmoke)craft.warningSmoke=true
    if(saved.depleted)craft.depleted=true
    craft.broken = saved.broken
    if(saved.damage)craft.damage=saved.damage
    if(saved.airDamage)craft.airDamage=saved.airDamage
    if(saved.gearBent)craft.gearBent=saved.gearBent
    if(groundCar){
      for(const k of ['pressure','punctures','lightsBroken','frontWing','coolant','tempGauge','seized','struts'])if(saved[k]!=null)craft[k]=saved[k]
    }
    craft.cooldown = Math.max(0,saved.reloadAt-world.time)
    if(saved.mount){
      const {ready,...stock}=saved.mount
      Object.assign(craft,stock,{gunWait:Math.max(0,ready-world.time)})
    }
  }
  Object.assign(craft, {owner:p.id, summoned:true,loan:!order})
  Object.assign(craft._, {fleet, owner:p.id, idle:0, closest:gap(craft,p)})
  // Commit only after all checks. Subsequent requests on this tick see the
  // occupied site, and a failed replacement cannot lose an existing craft.
  if (previous) list.splice(list.indexOf(previous),1)
  const target=groundCar?world.vehicles:world.craft
  target.push(craft)
  if(order)world.applyMods(p,kind)
  fleet.wreckDelay=false
  fleet.ready = world.time + replaceDelay
  if(!order)syncCooldowns(p,world.time)
  world.events.push({type:'craftDelivery',id:p.id,vehicle:craft.id,kind,...site.point})
  return craft
}

// Explicit leave or expiration of the room's reconnect reservation. An
// occupied craft may remain in service until its last passenger is safe.
export function releaseSummon(world,id) {
  for(const list of [world.craft,world.vehicles])for(let i=list.length-1;i>=0;i--){
    const v=list[i]
    if(!v.summoned||v.owner!==id)continue
    if(occupied(v))v._.orphan=true
    else list.splice(i,1)
  }
}

export function stepSummons(world,dt) {
  for(const list of [world.craft,world.vehicles])for(const v of list){
    if(!v._?.freshOnRecall||!v.hp||v.destroyed||v.sinking||occupied(v))continue
    resetHull(v,v.kind)
    delete v._.freshOnRecall
  }
  for(const list of [world.craft,world.vehicles])for (let i=list.length-1; i>=0; i--) {
    const v = list[i]
    if (!v.summoned) continue
    const m = v._, owner = world.players.get(v.owner)
    if (!v.hp) {
      wreck(world,v)
      v.respawn = Math.max(0,v.respawn-dt)
      if (v.respawn>1e-8 || occupied(v)) continue
    } else if (occupied(v)) {
      m.idle = 0
      m.closest = Infinity
      continue
    } else if (!m.orphan) {
      // Reservation expiry is decided in network.js, not by a simulation
      // timer. Allow long trips to distant runways while making progress.
      if (!owner) continue
      const d = gap(owner,v)
      if (d<125 || d+8<m.closest || !stopped(v)) {
        m.idle = 0
        m.closest = d
        continue
      }
      m.idle += dt
      if (m.idle < 180) continue
      remember(world,v)
      world.notice(v.owner,'遠處無人使用的召喚載具已回收')
    }
    list.splice(i,1)
  }
  for (const p of world.players.values()) {
    if (p._.fleet||p._.airSeaFleet) syncCooldowns(p,world.time)
  }
}
