import { parkedCraft } from './public/flight.js'
import { docks } from './public/map.js'
import { craftSpecs as craftStats } from './public/rules.js'
import { findCraftSite } from './public/summon-sites.js'
import { gap } from './public/contracts.js'

const replaceDelay = 15, destroyedDelay = 30
const occupied = v => v.seats.some(Boolean)
const stopped = v => Math.hypot(v.speed,v.lateral,v.vy) < .2
const remaining = (fleet,time) => Math.max(0,Math.ceil(fleet.ready-time-1e-8))

// The room keeps this small service record in the player's private fields.
// Restoring a reserved session resumes the same record. An empty pilot
// seat or passenger takeover never changes the identity of the summoner.
function remember(world,v) {
  if (!v.hp) return
  // Hoverbike missiles use a launch timer, not a finite ammunition pack.
  // Neither reordering the same model nor alternating models repairs it.
  v._.fleet.stock[v.kind] = {
    hp:v.hp, broken:v.broken, damage:v.damage, gearBent:v.gearBent, reloadAt:world.time+v.cooldown
  }
}

function wreck(world,v) {
  const m = v._
  if (m.wreckAt !== undefined) return
  m.wreckAt = world.time
  m.fleet.ready = world.time + destroyedDelay
  delete m.fleet.stock[v.kind]
  world.notice(v.owner, '召喚載具已損毀，30 秒後可重新召喚')
}

export function callCraft(world,p,kind,order=false) {
  if (!p?.hp || world.players.get(p.id)!==p || p._.offlineSince!==undefined ||
      typeof kind!=='string' || !Object.hasOwn(craftStats,kind)) return
  if (craftStats[kind].price && !order && !p.garage.includes(kind)) return world.notice(p.id,'請先至夜線車行選購')
  const tell = text => world.notice(p.id,text)
  if (p.vehicle || p.parachute || p.swimming || p.bail || p.airborne || p._.stun ||
      p.primed || p.rescue || p.waitingSpawn) return tell('請先在地面站穩再召喚')
  const fleet = p._.fleet ??= {ready:0, stock:{}}
  const previous = world.craft.find(v => v.summoned && v.owner===p.id)
  if (previous && !previous.hp) wreck(world,previous)
  p.callCooldown = remaining(fleet,world.time)
  if (p.callCooldown) return tell('召喚冷卻中，還有 ' + p.callCooldown + ' 秒')
  if (previous && (occupied(previous) || !stopped(previous)))
    return tell('原載具仍有人搭乘或尚未停穩')
  // Bound repeated unsuccessful searches even when all stands are full.
  if (fleet.retryAt > world.time) return
  fleet.retryAt = world.time+.5
  const site = findCraftSite(p,kind,world)
  if (!site) return tell('目前沒有可安全交付的空位，請稍後再試')

  const craft = parkedCraft(site.place, docks.length + world.nextId++)
  if (previous) remember(world,previous)
  const saved = fleet.stock[kind]
  if (saved) {
    craft.hp = saved.hp
    craft.broken = saved.broken
    if(saved.damage)craft.damage=saved.damage
    if(saved.gearBent)craft.gearBent=saved.gearBent
    craft.cooldown = Math.max(0,saved.reloadAt-world.time)
  }
  Object.assign(craft, {owner:p.id, summoned:true})
  Object.assign(craft._, {fleet, owner:p.id, idle:0, closest:gap(craft,p)})
  // Commit only after all checks. Subsequent requests on this tick see the
  // occupied site, and a failed replacement cannot lose an existing craft.
  if (previous) world.craft.splice(world.craft.indexOf(previous),1)
  world.craft.push(craft)
  world.applyMods(p,kind)
  fleet.ready = world.time + replaceDelay
  p.callCooldown = replaceDelay
  world.events.push({type:'craftDelivery',id:p.id,vehicle:craft.id,kind,...site.point})
  return craft
}

// Explicit leave or expiration of the room's reconnect reservation. An
// occupied craft may remain in service until its last passenger is safe.
export function releaseSummon(world,id) {
  const i = world.craft.findIndex(v=>v.summoned && v.owner===id)
  if (i < 0) return
  const v = world.craft[i]
  if (occupied(v)) v._.orphan = true
  else world.craft.splice(i,1)
}

export function stepSummons(world,dt) {
  for (let i=world.craft.length-1; i>=0; i--) {
    const v = world.craft[i]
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
    world.craft.splice(i,1)
  }
  for (const p of world.players.values()) {
    if (p._.fleet) p.callCooldown = remaining(p._.fleet,world.time)
  }
}
