import {wetAt,west,depthMargin} from './public/world-coast.js'
import {transferPlan,transferScale,transferPose,driverPose,planDriverPull,planDetour,pullAt,doorRemaining} from './public/boarding.js'
import {parkStep,parkAction,exitAttraction} from './park-operations.js'
import {flies,nitrous,helicopter} from './public/flight-input.js'
import {deckTick,steerLink,endLink} from './deck-link.js'
import {formationPoint} from './public/formation.js'
import {bumpWalker,slideWalker,walkerReach} from './pedestrian-impact.js'
import {escortStep,armor,spendHeavy,absorption,mountedInput,paneHits,confirmArmor,stationStep} from './mounted-guns.js'
import {stations,saucer,guided,fighter,seeker,gunPose,barrelClearance} from './public/gunnery.js'
import {busStop,crewTask,crewTitles,installCrew} from './public/fleet-crew.js'
import {stepDeck,deckPose} from './public/fleet-craft-deck.js'
import {roadHeight} from './public/powertrain.js'
import {roadConditions,roadSweep,roadSample,postImpact,postFall} from './public/road-step.js'
import {handover,operate,serviceTick,endTrials,trailerBlocked} from './fleet-operations.js'
import {cityLife} from './world-life.js'
import {journey,behindCounter} from './street-life.js'
import {markStride,strideSlice} from './walk-timing.js'
import {boothAt,marketOpen,onDuty} from './public/market-sites.js'
import {airportOperations} from './airport-operations.js'
import {regionSpawns} from './public/world-regions.js'
import {groups,riderWeapon,categoryOf,isMelee,isGun,isLauncher,defaultSlots,spool,smokeBetween,dispersion} from './public/arsenal.js'
import {reloadSpeed,reloadDuration,pendingLoads,fireInterval,fistHoldDelay} from './public/arsenal.js'
import { stepSupplies, markSpawnSupply } from './supply-system.js'
import {callCraft,stepSummons,resetFleetCondition} from './summon-system.js'
import {submerged} from './public/world-regions.js'
import { shops, spawns, spawn, walks, routes, parked, ground, bounds, district, benches, nearbyPoles, deliveries, docks, airBounds } from './public/map.js'
import { weapons, contactRange, supplies, craftPanes, marine, riding, twoWheeler, riderEye, fleetPrices, fleetSpecs, atShelf, seatPose, seatSide, roadSpecs as vehicleStats, traceWall, traceScene, traceCar, moveBody, eyeHeight } from './public/rules.js'
import { carTop, walkBody, bodyRadius as radius, vehicleContact as contact, maxHealth as health } from './public/rules.js'
import { heavyInput, entrySeat, nearestCar, nearestPickup, canSupply, ammoCapacity, ammoOffer, supplyField, carPrices, craftSpecs as craftStats, lockPoint } from './public/rules.js'
import { parkedCraft, navigate, bearing, acquire, dentCraft } from './public/flight.js'
import { isThrowable, throwCount, throwOffer, launchThrow, stepThrow, dropSurface } from './public/rules.js'
import { crossing } from './public/obstacles.js'
import { jumpBufferMs, fly, touchdownSpeed, descentGravity, land, limitCeiling, movePlayer, supportHeight, walkAxes } from './public/locomotion.js'
import { strikePeak } from './public/feedback.js'
import { frogBelly, frogParts } from './public/shape.js'
import { pvpDamage,mitigate } from './public/balance.js'
import { advanceStride } from './public/stance.js'
import { safeExitSpeed, emptyDamage, repairCost, vehicleHealth, setVehicleHealth } from './public/rules.js'
import { drive, resetDrive, velocity, carsTouch, blockedByWall, impact } from './public/driving.js'
import { signalAt, cityTime, vendors, businessOpen } from './public/urban.js'
import { arcades, busStops, marketRows } from './public/map.js'
import { recoveryInput, switchSeat, craftExit, atRestHeight, requestRescue, specialMovement, emergencyExit, enterWater } from './recovery.js'
import { shore, motorBounds, nearbyProps, streetProps, healthParts, deflate, suspension, roadJump } from './public/roadside.js'
import { wheelContact, carShell, doorAngle } from './public/rules.js'
import { water } from './public/map.js'

const { PI, abs, sin, cos, min, max, hypot, atan2 } = Math
const clamp = (v, lo, hi) => min(hi, max(lo, v))
const axis = v => Number.isFinite(v) ? clamp(v, -1, 1) : 0
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z)
const angle = (a, b) => atan2(b.x - a.x, b.z - a.z)
const wrap = a => atan2(sin(a), cos(a))
const cop = a => a.role === 'cop' || a.role === 'swat'
const traffic = ['sedan', 'bike', 'patrol', 'suv', 'apex', 'patrol', 'taxi',
  'rally', 'sport', 'gt', 'taxi', 'nova', 'viper', 'bike']
const wardrobe = { '西門街區': 0, '信義街區': 12, '河濱公路': 24, '大稻埕': 36 }
const grid = x => Math.round(x / 48) * 48
const directed = (v, ahead, side = 0) => ({
  x: v.x + ahead * sin(v.yaw) + side * cos(v.yaw),
  z: v.z + ahead * cos(v.yaw) - side * sin(v.yaw), y: v.y
})
// Don't leave a sub-nanosecond timer active when peers already see zero.
const down = (value, dt) => value > dt + 1e-9 ? value - dt : 0
const idle = ['tilt', 'chin', 'cheeks', 'belly', 'laugh', 'point', 'wave', 'stretch', 'cross', 'sit', 'jump', 'cheer', 'yawn']
const roofs = [...arcades.map(a=>a.canopy), ...busStops.map(a=>a.roof), ...marketRows.map(a=>a.roof)]
const covered = n => roofs.some(r=>abs(n.x-r.x)<r.w/2 && abs(n.z-r.z)<r.d/2)
const shelterSpots = [
  ...arcades.flatMap(({canopy:c})=>[-9,-4,4,9].map(dx=>({x:c.x+dx,z:c.z+.42,y:0,yaw:PI}))),
  ...busStops.flatMap(b=>[-1,1].map(d=>({x:b.x-b.back*.52,z:b.z+1.76*d,y:0,yaw:-b.back*PI/2}))),
  ...marketRows.flatMap(m=>[-1,1].map(d=>({x:m.x,z:m.z+1.6*d,y:0,yaw:d<0?PI:0})))
]
const plain = ({ _, ...data }) => data
const eyes = (a, height) => ({ x: a.x, y: a.y + height, z: a.z })
const direction = (yaw, pitch) => ({ x: sin(yaw) * cos(pitch), z: cos(yaw) * cos(pitch), y: sin(pitch) })
const along = (o, d, t) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t })
const stack = n => ({ ammo: n ? 1 : 0, reserve: max(0, n - 1) })
const stock = w => isThrowable(w) ? stack(weapons[w].pack) : { ammo: weapons[w].clip, reserve: min(ammoCapacity(weapons[w]), weapons[w].clip * 2) }
const starterInventory = () => weapons.map(w => w.throwable ? stack(ammoCapacity(w)) :
  { ammo: w.clip, reserve: ammoCapacity(w) })

// A firearm and its ammunition drop together. Buying rounds as a guest
// binds that weapon, while loose throwables can be tracked individually.
function bindGuestStock(p, weapon, count = 1) {
  const issued = p._.issued
  if (issued) issued[weapon] = isThrowable(weapon) ? issued[weapon] + count : 1
}

function selectArms(p,k) {
  const old=p.weapon
  if (isGun(old) && p.inventory[old]) {
    if (categoryOf(old)===1) p.holster=old
    else p.sling=old
  }
  if (k===p.sling || !p.inventory[p.sling]) p.sling=null
  if (k===p.holster || !p.inventory[p.holster]) p.holster=null
  p.slots[categoryOf(k)]=k
  p.weapon=k
  p._.fistRepeatAt=undefined
  p.loaded=!!p.inventory[k].ammo
  p.spin=0
  p.reload=0
}

function cancelThrow(p, animate = false) {
  if (!isThrowable(p.weapon)) return
  if (animate && p.primed) action(p, 'cancel', true)
  p.primed = false
  p.charge = 0
  p._.press = null
  p._.cancelAim = !!p._.input.aim
  p._.blockFire = !!p._.input.fire
  p._.input.fire = false
}

function clear(a, b, from = 1.1, to = 1.1) {
  const dy = b.y + to - a.y - from
  const d = distance(a, b)
  return traceWall(eyes(a, from), direction(angle(a, b), atan2(dy, d))) >= hypot(d, dy)
}

function nearest(a, candidates, range, test) {
  let result
  for (const b of candidates) {
    if (abs(b.x - a.x) > range || abs(b.z - a.z) > range) continue
    const d = distance(a, b)
    if (d <= range && (!test || test(b))) {
      range = d
      result = b
    }
  }
  return result
}

function action(a, name, restart = false) {
  if (restart || a.action !== name) {
    a.action = name
    a.age = 0
  }
}

const regionalJobs={airport:'機場地勤',port:'貨運人員',commuter:'通勤族',hiker:'登山客',courier:'外送員'}
const professions={ped:'路人',driver:'駕駛',passenger:'乘客',clerk:'店員',dealer:'店員',vendor:'攤販',cop:'巡警',swat:'特勤',rider:'騎士'}
function identity(a) {
  if (!a) return '環境'
  if (a.role) return '奶蛙'+(crewTitles[a.job]??(a.garageShop?'車行店員':(a.role==='ped'?regionalJobs[a.job]:null)??professions[a.role]??'市民'))
  return a.name+(a.number?' #'+a.number:'')
}
const separation=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const torso=part=>part==='chest'||part==='belly'
const priority={head:4,neck:3,chest:2,belly:1}

function actor(id, pos, role, variant) {
  const a = {
    id, role, variant, x: pos.x, y: ground(pos.x, pos.z), z: pos.z, yaw: pos.yaw ?? 0,
    action: 'idle', age: 0, vehicle: null, seat: -1, kind: null, speed: 0,
    hit: 0, impact: 0, look: 0, respawn: 0,
    _: { home: pos, cooldown: 0, fear: 0, wait: 0, shots: 0 }
  }
  a.hp = health(a)
  return a
}

function makeVehicle(id, kind, pos, path) {
  const v = {
    id, kind, x: pos.x, y: ground(pos.x, pos.z), z: pos.z,
    yaw: pos.yaw, hp: vehicleStats[kind].hp, seats: Array(vehicleStats[kind].seats).fill(null), respawn: 0, siren: false, roll: 0, broken: 0,
    mod: 0, damage: emptyDamage, ...healthParts,
    _: { home: pos, path, next: pos.next, crash: 0, abandoned: 0 }
  }
  if(vehicleStats[kind].axles.length>4)v.pressure=Array(vehicleStats[kind].axles.length).fill(1)
  resetDrive(v)
  return v
}

function storeCondition(p,v) {
  if(v._.freshOnRecall)return
  p._.storedCars ??= {}
  const {hp,depleted,broken,damage,pressure,punctures,lightsBroken,frontWing}=v
  p._.storedCars[v.kind]={warningSmoke:v.warningSmoke,hp,depleted,broken,damage,pressure,punctures,lightsBroken,frontWing}
}

function atPath(path, fraction) {
  const i = Math.floor(fraction * path.length)
  const a = path[i], b = path[(i + 1) % path.length]
  const t = fraction * path.length - i
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), yaw: angle(a, b), next: (i + 1) % path.length }
}

export const bikeMissileDamage=(distance,radius)=>100*clamp(2*(1-distance/radius),0,1)

export class World {
  players = new Map()
  npcs = []
  vehicles = []
  craft = docks.map(parkedCraft)
  items = []
  supplyTimers = new Map()
  shops = []
  projectiles = []
  poles = new Map()
  vaporized = []
  debris = new Map()
  events = []
  eventSeq = 0
  hazards = []
  nextId = 0
  time = 0

  constructor(airportRandom) {
    const npc = (role, pos, path) => {
      const i = this.npcs.length
      const a = actor('n' + i, pos, role, i % 12)
      Object.assign(a._, { path, homePath:path, next: pos.next ?? 0, cycle: i, walkTime: 2 + i % 7 })
      this.npcs.push(a)
      return a
    }
    const car = (kind, pos, path) => {
      const v = makeVehicle('v' + this.vehicles.length, kind, pos, path)
      this.vehicles.push(v)
      return v
    }
    const staff = s => {
      const clerk = npc(s.type === 'food' ? 'clerk' : 'dealer', s)
      if (s.type === 'garage') clerk.garageShop = true
      this.shops.push({ id: s.id, type: s.type, name:s.name, x: s.x, z: s.z, clerk: clerk.id, robber: null, progress: 0, cooldown: 0 })
    }
    for (const s of shops) if (s.type !== 'garage' && !s.name) staff(s)
    for (const p of parked) car(p.kind, p)
    walks.forEach((path, i) => {
      const count = i === 0 ? 8 : i < 4 ? 3 : 1
      for (let j = 0; j < count; j++) {
        const pos = atPath(path, (j + .12 + i * .17 % .7) / count)
        const a = npc('ped', pos, path)
        a.variant += wardrobe[district(pos.x, pos.z)] || 0
        if (i === 0 && j === 0) {
          Object.assign(a, { x: 12, z: -8.3, yaw: PI / 2 })
          Object.assign(a._, { home: { x: 12, z: -8.3, yaw: PI / 2 }, wait: 5, cycle: 0 })
          action(a, 'chin')
        }
      }
    })
    for (const bench of benches) {
      const a = nearest(bench, this.npcs, 24, n => n.role === 'ped' && !n._.bench)
      if (a) a._.bench = bench
    }
    for (const i of [0, 7, 11]) {
      const officer = npc('cop', atPath(walks[i], .23), i ? walks[i] : walks[i].slice(0, 2))
      officer._.reserve = i !== 0
    }
    routes.forEach((path, i) => {
      const pos = atPath(path, (.12 + i * .27) % 1)
      const kind = traffic[i]
      if (i === 2) Object.assign(pos, { x: 28, z: -90.7, yaw: PI / 2 })
      if (i === 5) Object.assign(pos, { x: -5.3, z: 70, yaw: 0 })
      const v = car(kind, pos, path)
      const role = kind === 'patrol' ? (i === 2 ? 'cop' : 'swat') : kind === 'bike' ? 'rider' : 'driver'
      const driver = npc(role, pos, path)
      this.board(driver, v, 0, true)
      if (kind === 'patrol' || i === 0 || i === 6 || i === 12) {
        this.board(npc(kind === 'patrol' ? role : 'passenger', pos, path), v, 1, true)
      }
    })
    for (const s of shops) if (s.type === 'garage') staff(s)
    for (const stall of vendors) {
      const seller = npc('vendor', stall)
      seller._.stall = stall
      // Shop along the pavement. Leave a clear strip on the street side for through traffic.
      const path = walks.find(path => path.includes(nearest(stall.customer, walks.flat(), Infinity)))
      for (let i = 0; i < (stall.id === 'grill' ? 2 : 1); i++) {
        const spot = { x: stall.x + 2.8 + i * 1.32, z: stall.customer.z, yaw: -PI / 2, y: 0 }
        if (!this.free(seller, spot)) continue
        const a = npc('ped', spot, path)
        a.variant += wardrobe[district(spot.x, spot.z)] || 0
        if (stall.id==='grill' && !i) {
          a.variant = 48 + a.variant % 12
          a.job = 'courier'
        }
        Object.assign(a._, { visit: seller.id, joined: i * .1, next: path.indexOf(nearest(a, path, Infinity)) })
      }
    }
    // Friends set out from the shopping arcade and the old tea district
    // together. They split up at crossings rather than following on red.
    for (const path of [walks[0], walks[4]]) {
      const lead = this.npcs.find(n => n.role === 'ped' && n._.path === path && !n._.wait && !n._.bench)
      if (!lead) continue
      const spot = { ...directed(lead,-1.7), yaw: lead.yaw, next: lead._.next }
      if (!this.free(lead,spot)) continue
      const friend = npc('ped', spot, path)
      friend.variant += wardrobe[district(spot.x, spot.z)] || 0
      friend._.partner = lead.id
      lead._.friend = friend.id
      friend._.friend = lead.id
      friend._.partUntil = 12
    }
    this.regionalLife=airportOperations(this,npc,cityLife(this,npc,car,atPath),airportRandom)
    this.fleetCrew=installCrew(this,npc,car,atPath)
    // Append district clerks after the original roster to preserve the ids of existing staff.
    for (const s of shops) if (s.name) staff(s)
    this.seed = [
      { x: spawn.x, z: spawn.z + .5, weapon: 2 }, { x: 20, z: -9, weapon: 1 },
      { x: 26, z: -9, weapon: 8 },
      ...walks.slice(1,20).flatMap((path, i) => {
        if(i%2)return []
        const { x, z } = atPath(path, .37)
        return [{x,z,weapon:1+i%7}]
      })
    ]
    for (const item of this.seed) this.spawnItem(item)
  }

  spawnItem(item) {
    const drop = { ...item, id: 'i' + this.nextId++, y: ground(item.x, item.z), _: { seed: item } }
    if (isThrowable(item.weapon)) drop.count = weapons[item.weapon].pack
    this.items.push(drop)
  }

  find(id) {
    if (id == null) return
    return this.players.get(id) ?? this.npcs.find(a => a.id === id)
  }

  add(id, name) {
    if (this.players.has(id)) return this.players.get(id)
    const pos = this.entrySpot()
    const p = actor(id, pos ?? spawn)
    Object.assign(p, {
      name, armor: 100, helmet:50, death:null, money: 1_000_000, wanted: 0, weapon: 0, inventory: starterInventory(),
      slots:defaultSlots.slice(),loaded:false,spin:0,heat:0,overheat:false,holster:null,sling:null,
      protect: 3, pitch: 0, reload: 0, aim: false, crouch: false, dispatch: 0, combo: 0,
      airborne: false, vy: 0, garage: [], mods: {}, primed: false, charge: 0,
      waitingSpawn: false, swimming: false, parachute: false, rescue: 0,
      exitConfirm: 0, bail: 0, threat: 0, lockedBy: null, lockProgress: 0, jam: 0, jamCooldown: 0
    })
    Object.assign(p._, { input: {}, last: 0, dodge: 0, counter: 0, lock: 0, stun: 0, heat: 0, rounds: [] })
    if (!pos) this.waitForSpace(p)
    else markSpawnSupply(p)
    this.players.set(id, p)
    return p
  }

  remove(id) {
    this.disconnect(id)
  }

  // Every unsaved guest starts with personal gear. The ledger stays with
  // the actor across reconnects, so ordinary loot remains transferable.
  markGuestKit(p) {
    p._.issued ??= p.inventory.map((slot,k) => isThrowable(k) ? throwCount(p,k) : k && slot ? 1 : 0)
  }

  disconnect(id) {
    const p = this.players.get(id)
    if (!p) return
    if(p.transfer)this.endTransfer(p,true)
    if(p.attraction||p.arcade)exitAttraction(this,p,true)
    p._.queueRide=null
    if (p.vehicle) {
      const v = this.vehicles.find(v => v.id === p.vehicle)
      this.leave(p, null, true)
      // Reconnecting is not a way to get a free stop at highway speed.
      if (v && distance(p,v) <= 5 && hypot(v.speed,v.lateral) > safeExitSpeed)
        this.bailOut(p, v, hypot(v.speed,v.lateral))
    }
    cancelThrow(p)
    for (const s of this.shops) if (s.robber === id) this.cancelRobbery(s)
    for (const n of this.npcs) if (n._.suspect === id) n._.suspect = n._.lastSeen = null
    this.players.delete(id)
    if (this.actors) this.actors = this.actors.filter(a => a !== p)
    // The room owns shots after release, including their original attribution.
    // Disconnect only cancels an uncommitted throw or wind-up.
    // Impact effects need a visible actor. Kill messages have self-contained names.
    this.events = this.events.filter(e => e.id !== id || e.type !== 'hit')
    if (p.hp && !p.bail) action(p, 'idle')
    Object.assign(p, { speed: 0, protect: 0, aim: false, crouch: false, combo: 0, ack: 0,
      exitConfirm: 0, threat: 0, lockedBy: null, lockProgress: 0 })
    p._.swing = null
    Object.assign(p._, { offlineSince: this.time, input: {}, press: null, jump: false, dodge: 0, counter: 0 })
    p._.buffer=null;p.walkX=p.walkZ=p.grace=p.rollLeft=0
    p._.walkPhase=p.walkTime=null
    delete p._.lastPunch
    return p
  }

  restore(p) {
    if (!p || p._.offlineSince === undefined || this.players.has(p.id)) return
    // Someone may have moved onto the old position or taken the vehicle.
    if (p.hp && !this.safeAt(p, p)) {
      let spot
      if (!p.swimming && !p.parachute) spot = this.nearSpawn(p, p, 5)
      spot ??= this.safeSpawn(p)
      if (!spot) return
      Object.assign(p, { x: spot.x, z: spot.z, swimming: false, parachute: false, rescue: 0 })
      land(p, spot.y)
    }
    // Relative timers were frozen while absent. Keep the same age for recorded shots.
    for (const r of p._.rounds) r.time += this.time - p._.offlineSince
    delete p._.offlineSince
    markSpawnSupply(p)
    this.players.set(p.id, p)
    this.actors?.push(p)
    return p
  }

  input(id, raw) {
    const p = this.players.get(id)
    if (!p?.hp || !raw || p._.wreckUntil || p.transfer || p.attraction || p.arcade) return
    const i = p.vehicle ? { x: axis(raw.x), z: axis(raw.z) } : walkAxes(raw)
    if (!p.vehicle && !p.bail && Number.isFinite(raw.yaw)) {
      p._.controlYaw=wrap(raw.yaw)
      if(!p.parachute)p.yaw=p._.controlYaw
    }
    if(p.parachute&&Number.isFinite(raw.glideX)&&Number.isFinite(raw.glideZ)){
      i.glideX=axis(raw.glideX);i.glideZ=axis(raw.glideZ)
    }
    if (Number.isFinite(raw.pitch)) p.pitch = clamp(raw.pitch, -1.45, 1.45)
    for (const key of ['sprint', 'crouch', 'jump', 'aim', 'fire', 'brake', 'footBrake']) i[key] = raw[key] === true
    if(p.vehicle&&flies(p.kind)){
      // Legacy inputs used Space for climb and brake simultaneously.
      if(raw.flight!==true&&i.jump)i.brake=false
      // Older pilots rolled with lateral input + sprint at neutral throttle.
      // Map to the same chord as current clients, retaining the safety gates in canRollJet.
      if(p.kind==='jet'&&raw.flight!==true&&i.sprint&&!i.z&&Math.abs(i.x)>.15&&
         !i.jump&&!i.crouch&&!i.brake&&!raw.safe&&!raw.wheel&&!p.seat)i.jump=i.crouch=true
      if(saucer(p.kind)&&Number.isFinite(raw.moveYaw??raw.yaw))i.moveYaw=wrap(raw.moveYaw??raw.yaw)
      i.flight=true
      if(helicopter(p.kind))i.rotorStart=!raw.safe&&!raw.wheel&&i.z>0&&(raw.rotorStart??!i.sprint)===true
      // Flight throttle comes from W/S. X uses its own charge and cooldown.
      i.sprint=false
      i.nitro=i.z>=0&&!p.seat&&nitrous(p.kind)&&raw.nitro===true&&!raw.safe&&!raw.wheel
    }
    // Accept only the direction of a shot. No client-supplied origin, hit
    // point or target. Keep the press bearing even if released in one tick.
    if(p.rideGun){
      p.gunYaw=Number.isFinite(raw.yaw)?wrap(raw.yaw):p.yaw
      i.bearing={yaw:p.gunYaw,pitch:p.pitch,weapon:p.weapon}
      if(raw.safe===true||raw.wheel===true){
        i.fire=i.aim=false
        p._.press=null
      }
    }
    if((i.fire||raw.heavy===true)&&(!p.vehicle||p.rideGun)&&(isGun(p.weapon)||isMelee(p.weapon)&&i.aim)&&Array.isArray(raw.zero)&&raw.zero.length===2){
      const [x,y]=raw.zero
      if(Number.isFinite(x)&&Number.isFinite(y)&&abs(x)<=PI&&abs(y)<.6){
        const pitch=clamp(p.pitch+y,-PI/2,PI/2)
        if(cos(p.pitch)*cos(pitch)*cos(x)+sin(p.pitch)*sin(pitch)>.83)
          i.bearing={yaw:(i.bearing?.yaw??p.yaw)+x,pitch,weapon:p.weapon}
      }
    }
    if (!i.aim) p._.cancelAim = false
    if (!i.fire) p._.blockFire = false
    if (p._.blockFire) i.fire = false
    mountedInput(p,i,raw)
    i.heavy = heavyInput(p, raw.heavy)
    // Tab can land between an input edge and its simulation step. Keep
    // locomotion and cooldowns, discard only uncommitted attacks.
    if(raw.safe||raw.wheel){p._.buffer=null;p._.press=null;p._.jump=false}
    if(raw.wheel===true&&!p.vehicle){
      i.aim=i.fire=i.heavy=false
      cancelThrow(p,true)
      p._.press=p._.swing=null
    }
    if(!i.fire&&!i.heavy)p._.fistRepeatAt=undefined
    // Correlate local sound/flash only. Input ids never authorize a shot.
    if((i.fire||i.heavy)&&Number.isSafeInteger(raw.seq)&&raw.seq>0)
      i.trigger=(p._.input.fire||p._.input.heavy)&&p._.input.trigger||raw.seq
    if (i.jump && !p._.jumpHeld && (!p.airborne || p.vy < 0 || p.grace>0) &&
        !p.vehicle && !p.bail && !p.swimming && !p.parachute && !(p._.dodge>.145) && !(p._.stun>.145)) {
      p._.jump = true
      p._.jumpUntil = this.time + jumpBufferMs / 1000
    }
    if(p.skydive&&i.jump&&!p._.jumpHeld&&!raw.safe&&!raw.wheel)p._.deploy=true
    p._.jumpHeld = i.jump
    if ((i.fire || i.heavy) && !p._.input.fire && !heavyInput(p, p._.input.heavy)) {
      p._.pressUntil=this.time+.145
      p._.empty = null
      p._.press = isThrowable(p.weapon) ? { ...i, yaw: p.yaw, pitch: p.pitch } : i
    }
    markStride(p,i,raw.walkAt)
    p._.input = i
    p._.last = this.time
  }

  snapshot() {
    const events = this.events
    this.events = []
    return {
      players: Array.from(this.players.values(), ({_,...p})=>{p.jumpQueued=!!_.jump;p.stunned=_.stun||0;p.rollLeft=_.dodge||0;p.rollYaw=_.roll??0;p.attackWait=_.cooldown||0;return p}), npcs: this.npcs.filter(a=>!a._.asleep).map(plain),
      vehicles: this.vehicles.filter(v=>!v._.asleep).map(plain), craft: this.craft.map(plain), shops: this.shops.map(plain), items: this.items.map(plain),
      supplyTimers: Array.from(this.supplyTimers.values()),
      projectiles: this.projectiles.map(plain), poles: Array.from(this.poles.values(), plain),
      debris: Array.from(this.debris.values(), plain), events
    }
  }

  notice(id, text) {
    this.events.push({ type: 'notice', id, text })
  }

  act(id, op, value) {
    const p = this.players.get(id)
    if (!p?.hp || p._.wreckUntil || p.transfer) return
    if(parkAction(this,p,op))return
    if(this.recovery&&((op==='equip'||op==='buy')&&Number.isInteger(value)&&value>=9||
      p.weapon>=9&&(op==='reload'||op==='drop'||op==='buy'&&value==='ammo'))){
      return this.notice(id,'維護模式 · 新增裝備暫停使用，庫存已保留')
    }
    if(op==='equipment')return operate(this,p,value)
    if (op === 'jam') return this.jam(p)
    if(!p.vehicle&&!p.bail&&!p.swimming&&!p.parachute&&['equip','reload','dodge'].includes(op)){
      const wait=max(p._.stun||0,p._.dodge||0,op==='dodge'?p._.cooldown||0:0)
      if(wait||op==='dodge'&&p.airborne){
        if(wait<=.145)p._.buffer={op,value,until:this.time+.145}
        return
      }
      p._.buffer=null
    }
    if (p._.stun > 0 || p.bail) return
    if (op === 'takeOver' && craftStats[p.kind]) return switchSeat(this, p)
    if (op === 'rescue') return requestRescue(this, p)
    if (p.parachute || p.climb || p.swimming && op !== 'enter') return
    if(op==='callCraft')return callCraft(this,p,value)
    if (op === 'cancel') return cancelThrow(p, true)
    if (op === 'drop') return this.drop(p)
    if (op === 'repair') return this.repair(p)
    if (op === 'vehicle') {
      const air=helicopter(p.kind)
      if(air&&value!=='engine')return
      const v = (air?this.craft:this.vehicles).find(v => v.id === p.vehicle)
      if(air&&!v?.grounded)return this.notice(id,'請降落停穩再熄火')
      if (!v?.hp || v.seats[0] !== id || v.sinking || v.roll) return
      if (value === 'horn' && !(v._.hornAt > this.time)) {
        v._.hornAt = this.time + .6
        this.events.push({type:'horn',id:v.id,kind:v.kind,...eyes(v,.6)})
      }
      if (value === 'beam') v.beam = ((v.beam ?? 1) + 1) % 3
      if (value === 'engine' || value === 'park') {
        if (hypot(v.speed,v.lateral) > 1) return this.notice(id,'請先停穩')
        if (value === 'engine') {
          v.ignition = v.ignition === false
          this.events.push({type:'motor',id:v.id,start:v.ignition,...eyes(v,.6)})
        } else v.park = !v.park
      }
      if (Number.isInteger(value) && value > 0 && value <= 3) v.blink = v.blink === value ? 0 : value
      return
    }
    if (op === 'enter') {
      if (p.vehicle && !craftStats[p.kind]) {
        const sinking = this.vehicles.find(v => v.id === p.vehicle && v.sinking)
        if (sinking) {
          if (!emergencyExit(this, p, sinking)) this.notice(id, '車門受阻，正在協助脫困')
          return
        }
      }
      if (p._.lock > 0) return
      if (p.vehicle) {
        if (craftStats[p.kind]) return craftExit(this, p, false, true)
        const v = this.vehicles.find(v => v.id === p.vehicle)
        const speed = hypot(v.speed, v.lateral)
        if (speed > safeExitSpeed) {
          if (!p.exitConfirm) {
            p.exitConfirm = 1.8
            return this.notice(id, '高速中，再按 F 跳車會受傷')
          }
          // Ignore a repeated keydown or duplicated action in the same packet.
          if (p.exitConfirm > 1.67) return
        }
        p.exitConfirm = 0
        const spot = this.exitSpot(p, v)
        if (!spot) {
          this.openDoor(v,seatSide(v.kind,p.seat)>0?1:0,true,p.seat)
          return this.notice(id, '車門被擋住，請移至空曠處')
        }
        if (speed <= safeExitSpeed) return this.beginTransfer(p,v,p.seat,spot)
        this.leave(p, spot)
        this.bailOut(p, v, speed)
        return
      }
      const v = nearestCar(p, this.vehicles, this.craft, this.players, value)
      if (p.swimming && !marine(v?.kind) && v?.kind!=='amphibian') return this.notice(id, '游向碼頭，或按 U 請求救援')
      if (!v) return this.notice(id, '靠近車門後再試')
      const seat = entrySeat(p, v, this.players, value)
      if (seat >= v.seats.length) return this.notice(id, '此載具沒有乘客座位')
      if (!seat && v.owner && v.owner !== id) return this.notice(id, '私人車輛，只有車主可以駕駛')
      if (v._.boarding?.[seat]) return this.notice(id, '此座位有人正在上車')
      const occupant = this.find(v.seats[seat])
      if (craftStats[v.kind]) {
        if (occupant) return this.notice(id, '座位已有人')
        return this.beginTransfer(p,v,seat)
      }
      if (occupant?.transfer) return this.notice(id, '乘員正在離座')
      if (seat && occupant && !occupant.role) return this.notice(id, '乘客座已有人')
      const driver=!seat&&occupant?.role?occupant:null
      if (driver) {
        if(!this.beginTransfer(p,v,seat,null,driver))return
      }else if (occupant) {
        const spot = this.exitSpot(occupant, v, p)
        if (!spot) return this.notice(id, '車門被擋住')
        this.leave(occupant, spot)
        if (occupant.role) this.alarm(occupant, p)
      }
      const passenger = this.find(v.seats[1])
      if (!seat && passenger?.role) this.alarm(passenger, p)
      if (!seat && !v.owner && (occupant || v.kind === 'patrol' || v._.owner !== id)) this.crime(p, v.kind === 'patrol' ? 2 : 1)
      if(!driver)this.beginTransfer(p,v,seat)
      return
    }
    if (op === 'reset' && !p.vehicle) {
      const v = nearest(p, this.vehicles, 4, v => v.roll && v.hp && v._.owner === id && !v.seats.some(Boolean) && clear(p, v))
      if (v) {
        resetDrive(v)
        v.roll = 0
      }
      return
    }
    if (p.vehicle) {
      if(twoWheeler(p.kind)){
        if(op==='equip'&&Number.isInteger(value)&&p.inventory[value]&&(value===0||riderWeapon(value))){
          if(value===p.weapon&&p.rideGun===!!value)return
          if(value!==p.weapon)selectArms(p,value)
          p.rideGun=!!value
          p.gunYaw=p.yaw
          p.aim=false
          Object.assign(p._,{press:null,mountPress:null,launch:false})
          Object.assign(p._.input,{fire:false,aim:false,bearing:null})
          return
        }
        if(op==='reload'&&p.rideGun&&!p.reload)
          p.reloadSpan=p.reload=reloadDuration(p.weapon,p.inventory[p.weapon])
      }
      if (craftStats[p.kind]) return
      if (op === 'reset' && !p.seat) {
        const v = this.vehicles.find(v => v.id === p.vehicle)
        if (v.sinking) return
        if (hypot(v.speed, v.lateral) < 1) {
          const aligned = { ...v, yaw: Math.round(v.yaw * 2 / PI) * PI / 2 }
          if (blockedByWall(aligned, vehicleStats[v.kind]) || this.poleContact(aligned, true) ||
              this.craft.some(u => carsTouch(aligned,u)) ||
              this.vehicles.some(u => u !== v && carsTouch(aligned, u))) return this.notice(id, '空間不足，請駛離障礙物再試')
          resetDrive(v)
          v.yaw = aligned.yaw
          v.y = ground(v.x, v.z, v.y)
        }
      }
      return
    }
    switch (op) {
      case 'dodge':
        if (!p.airborne && !p._.jump && !p.webbed && !p._.dodge && !p._.cooldown) {
          cancelThrow(p)
          const { x, z } = p._.input
          p._.roll = x || z ? atan2(x, z) : p.yaw + PI / 2
          p._.dodge = .34
          p.rollLeft=.34;p.rollYaw=p._.roll
          p.reload=p.reloadSpan=0
          p._.press=null
          p._.swing=null
          action(p,'dodge',true)
          this.events.push({type:'dodge',id,seq:++this.eventSeq,at:this.time,heading:p.rollYaw})
        }
        break
      case 'equip':
        if (Number.isInteger(value) && p.inventory[value] && value !== p.weapon) {
          cancelThrow(p)
          p._.press = null
          p._.swing = null
          selectArms(p,value)
        }
        break
      case 'reload': {
        if (isThrowable(p.weapon)) return
        if (!p.reload){
          p.reloadSpan=p.reload=reloadDuration(p.weapon,p.inventory[p.weapon])
          if(p.reload)this.events.push({type:'reload',id,seq:++this.eventSeq,at:this.time,weapon:p.weapon,span:p.reloadSpan})
        }
        break
      }
      case 'use': {
        const item = nearestPickup(p, this.items)
        if (!item) return
        if(this.recovery&&(item.weapon>=9||item.supply==='ammo'&&p.weapon>=9))return
        if (item.supply) {
          if (!this.supply(p, item.supply)) return
        } else if (isThrowable(item.weapon)) {
          const take = min(item.count, weapons[item.weapon].max - throwCount(p, item.weapon))
          if (!(take > 0)) return
          this.give(p, item.weapon, stack(take))
          if (item.bound) bindGuestStock(p, item.weapon, take)
          item.count -= take
          this.notice(id, '拾取 ' + weapons[item.weapon].name + ' ×' + take)
          if (item.count) return
        } else {
          this.give(p, item.weapon, item._.ammo)
          if (item.bound) bindGuestStock(p, item.weapon)
        }
        this.items.splice(this.items.indexOf(item), 1)
        if (item._.seed) item._.seed.ready = this.time + 20
        if (!isThrowable(item.weapon)) this.notice(id, '拾取 ' + (item.supply ? supplies[item.supply] : weapons[item.weapon]).name)
        break
      }
      case 'taste':
      case 'buy':
      case 'order':
      case 'trial':
      case 'deliver':
      case 'rob': {
        if(op==='taste'||op==='buy'&&typeof value==='string'&&value.startsWith('nStall')){
          const b=boothAt(p)
          if(!b||b.id!==value)return this.notice(id,'請到原攤位的點餐口')
          const n=this.find(b.id)
          if(!marketOpen(cityTime(this.time).hour))return this.notice(id,'夜市休息中 · 下午四點開攤')
          if(!onDuty(b,n)||n._.fear||n._.asleep)return this.notice(id,'攤主暫停接單')
          const site=n._.worksite
          if(site.handoff>this.time||p._.nextMeal>this.time)return
          const free=op==='taste'||p.hp>=100
          if(!free&&p.money<b.price)return this.notice(id,'金幣不足 · '+b.name+' 要 '+b.price+' 元')
          const healed=free?0:min(30,100-p.hp)
          if(!free){p.money-=b.price;p.hp+=healed}
          p._.nextMeal=site.handoff=this.time+2.32
          site.customer={x:p.x,z:p.z}
          n.intent='trade'
          action(n,free?'wave':'register',true)
          this.voice(n,'thanks')
          return this.notice(id,free?'招待試吃 · '+b.name+'（免費）':b.name+' －'+b.price+' 元 · 生命 ＋'+healed)
        }
        const s = nearest(p, this.shops, op==='buy'?6:3.3, s => this.atShop(p, s,op==='buy'))
        if (!s || s.robber) return this.notice(id, '店員暫時無法服務')
        const n = this.find(s.clerk)
        if (op === 'rob') {
          if (atShelf(p,s)) return this.notice(id,'請前往櫃檯')
          if (s.cooldown) return this.notice(id, '商店警戒中，剩餘 ' + Math.ceil(s.cooldown) + ' 秒')
          s.robber = id
          action(n, 'scared')
          this.notice(null, p.name + ' 正在搶劫' + (s.name??(s.type === 'food' ? '便利商店' : s.type === 'garage' ? '車行' : '武器店')))
          return
        }
        if (s.type === 'garage') {
          if(this.recovery)return this.notice(id,'維護模式 · 車行交易暫停，持有車輛已保留')
          if(op==='buy'&&(typeof value!=='string'||!Object.hasOwn(carPrices,value)))return
          return this.deliver(p,n,value,op==='buy'||op==='order',op==='trial')
        }
        if(op==='trial'||op==='order')return
        if (op === 'deliver') return
        const gun = Number.isInteger(value) && value > 0 && value < weapons.length
        const consumable = typeof value === 'string' && Object.hasOwn(supplies, value)
        if (!gun && !consumable) return
        if (s.type !== ((gun || value === 'armor' || value === 'helmet' || value === 'ammo') ? 'arms' : 'food')) return
        const product = gun ? weapons[value] : supplies[value]
        const offer = gun && isThrowable(value) ? throwOffer(p, value) : null
        const refill = value === 'ammo' ? ammoOffer(p) : null
        const price = offer?.price ?? refill?.price ?? product.price
        if (p.money < price) return this.notice(id, '餘額不足')
        if (offer) {
          if (!offer.count) return this.notice(id, '攜帶數量已滿')
          this.give(p, value, stack(offer.count))
        } else if (gun) {
          if (p.inventory[value]) return this.notice(id, '已持有這把武器')
          this.give(p, value)
        } else if (!this.supply(p, value)) return
        p.money -= price
        action(n, 'trade', true)
        const count = offer?.count ?? refill?.count ?? 1
        if (gun || refill) bindGuestStock(p, p.weapon, count)
        this.events.push({ type: 'buy', id, price, count, value })
        this.notice(id, '購買 ' + product.name + ' ×' + count + '　−＄' + price)
        break
      }
    }
  }

  deliver(p, clerk, kind, purchase, trial=false) {
    if (typeof kind !== 'string' || !Object.hasOwn(fleetPrices, kind)) return
    const id = p.id, price = purchase ? fleetPrices[kind] : 0
    if (trial && (p.garage.includes(kind) || this.time < (p._.trialAt||0))) return this.notice(id,'試駕限未持有款式，每兩分鐘一次')
    if (!trial && p.garage.includes(kind) === purchase) return this.notice(id, purchase ? '已擁有這輛車' : '尚未購買此車')
    if (p.money < price) return this.notice(id, '餘額不足')
    if (this.time < p._.deliveryAt) return this.notice(id, '請稍候再取車')
    const special=craftStats[kind]
    const v = special?callCraft(this,p,kind,true):this.placeCar(p, kind, handover(kind))
    if(v && trial){
      v.trialPickup=this.time+300
      p._.trialAt=this.time+120
    }
    if (!v) return this.notice(id, '請先清空交車位，並確認原車已停妥、無人乘坐且可行駛')
    if (purchase) p.garage = [...p.garage, kind]
    p.money -= price
    p._.deliveryAt = this.time + 2
    action(clerk, 'trade', true)
    this.events.push({ type: 'delivery', id, vehicle: v.id, kind, price, x: v.x, y: v.y, z: v.z })
    if(special)return
    const side = v.x < clerk.x ? '西側' : '東側'
    this.notice(id, vehicleStats[kind].name + (abs(v.x-clerk.x)>25?' 已送達大型車位，請依白色菱形取車':' 已在店外' + side + '車位交車'))
  }

  repair(p) {
    if (!p?.hp || p.seat !== 0 || !p.vehicle) return
    const v = (craftStats[p.kind]?this.craft:this.vehicles).find(v => v.id === p.vehicle)
    if(craftStats[p.kind]&&!atRestHeight(v))return
    if (!v?.hp || v.roll || v.sinking || v.seats[0] !== p.id) return
    if (hypot(v.speed, v.lateral) >= 1 || abs(v.spin) > .2) return this.notice(p.id, '請先停穩再修車')
    const price = repairCost(v)
    if (!price) return this.notice(p.id, '車況良好')
    if (p.money < price) return this.notice(p.id, '餘額不足')
    p.money -= price
    v.warningSmoke=false
    setVehicleHealth(v,fleetSpecs[v.kind].hp)
    Object.assign(v, { broken: 0, damage: emptyDamage,
      punctures: 0, lightsBroken: 0, pressure: Array(Math.max(4,vehicleStats[v.kind]?.axles.length??0)).fill(1), frontWing:0, service: 1.25 })
    if(v.gearBent)v.gearBent=0
    this.events.push({ type: 'repair', id: p.id, vehicle: v.id, price, ...eyes(v, .6) })
    this.notice(p.id, '維修完成，花費 $' + price)
  }

  applyMods(p, kind) {
    if (!p.garage.includes(kind)) return
    const v = (craftStats[kind]?this.craft:this.vehicles).find(v => !v.loan && v.owner === p.id && v.kind === kind)
    if (v) {
      v.mod = [1,2].includes(p.mods?.[kind]) ? p.mods[kind] : 0
      v.style = p.styles?.[kind] ?? 0
      v.kit = p.kits?.[kind] ?? 0
    }
    return v
  }

  callCar(p, kind, bays) {
    if (!p?.hp || p.vehicle || p.bail || !p.garage.includes(kind) || !Object.hasOwn(fleetPrices, kind)||!vehicleStats[kind]) return null
    return this.placeCar(p, kind, bays)
  }

  loanVehicle(kind, place, previous) {
    const v=makeVehicle('g'+this.nextId,kind,place)
    v.y=place.y
    if(trailerBlocked(this,v,previous)||blockedByWall(v,vehicleStats[kind])||this.poleContact(v,true))return
    if(['taxi','sedan','patrol','suv'].includes(kind))v.seats.push(null,null)
    this.nextId++
    return v
  }

  placeCar(p, kind, bays) {
    const id = p.id, previous = this.vehicles.find(v => !v.summoned && v.owner === id)
    if (previous && (!previous.hp || previous.sinking || previous.seats.some(Boolean) || hypot(previous.speed, previous.lateral) >= 1)) return null
    // Reserve space for the body and opening doors. Validate before replacing
    // the old vehicle or debiting the wallet, including same-tick purchases.
    for (const bay of bays) {
      if (![bay.x, bay.z, bay.yaw].every(Number.isFinite)) continue
      const v = makeVehicle('g' + this.nextId, kind, bay)
      if (trailerBlocked(this,v,previous)||blockedByWall(v, vehicleStats[kind]) || this.poleContact(v, true) || this.craft.some(u => carsTouch(v,u)) ||
          this.vehicles.some(u => u !== previous && carsTouch(v, u))) continue
      const inWay = a => a.hp && !a.vehicle && abs(a.y - v.y) < 2 && contact(v, a, radius(a) + .7)
      if (this.npcs.some(inWay) || [...this.players.values()].some(inWay)) continue
      if (previous) {
        this.vehicles.splice(this.vehicles.indexOf(previous), 1)
        storeCondition(p,previous)
      }
      Object.assign(v, p._.storedCars?.[kind])
      if (p._.storedCars) delete p._.storedCars[kind]
      if(['taxi','sedan','patrol','suv'].includes(kind))v.seats.push(null,null)
      v.owner = v._.owner = id
      this.nextId++
      this.vehicles.push(v)
      this.applyMods(p, kind)
      return v
    }
    return null
  }

  give(p, w, ammo = stock(w)) {
    cancelThrow(p)
    p._.swing = null
    p._.press = null
    p.inventory[w] = isThrowable(w)
      ? stack(min(weapons[w].max, throwCount(p,w) + ammo.ammo + ammo.reserve))
      : ammo
    selectArms(p,w)
  }

  dropSpot(p) {
    const v = p.vehicle && (craftStats[p.kind] ? this.craft : this.vehicles).find(a => a.id === p.vehicle)
    // Parked vehicles use the same reachable door or landing as dismounts.
    // In flight, cast vertically to the actual walkable level below the craft.
    const flying = v && craftStats[v.kind] && !v.grounded && v.kind !== 'boat'
    const origin = v && !flying ? this.exitSpot(p,v) : p
    if (!origin) return
    for (const d of [0,.28,.6,1.1,1.65]) {
      for (let i=0; i < (d ? 12 : 1); i++) {
        const yaw = p.yaw + i*PI/6
        const q = dropSurface(origin.x + sin(yaw)*d, origin.z + cos(yaw)*d, origin.y)
        if (!q || !clear(origin,q,1,.3)) continue
        if (nearbyPoles(q.x,q.z).some(a => abs(a.y-q.y)<1.8 && distance(a,q)<.55 && !this.poles.has(a.id))) continue
        if (this.vehicles.some(a => abs(a.y-q.y)<1.8 && contact(a,q,.36))) continue
        if (this.craft.some(a => abs(a.y-q.y)<1.8 && contact(a,q,.36))) continue
        return q
      }
    }
  }

  drop(p) {
    if(!p.hp)return
    if(this.recovery&&p.weapon>=9)return
    if (!p.weapon || !p.inventory[p.weapon]) return
    const count = throwCount(p)
    const stocked = !isThrowable(p.weapon) || count > 0
    const spot = stocked && this.dropSpot(p)
    if (stocked && !spot) {
      if (p.hp) this.notice(p.id,'附近沒有可拾取的位置，已保留裝備')
      return
    }
    p._.swing = null
    cancelThrow(p)
    if (stocked) {
      const item = { id: 'i' + this.nextId++, ...spot, weapon: p.weapon,
        _: { expires: this.time + 60 } }
      const issued=p._.issued?.[p.weapon] || 0
      if (isThrowable(p.weapon)) {
        // Keep independently acquired units transferable even in a mixed stack.
        if (issued && count>issued)
          this.items.push({...item,id:'i'+this.nextId++,count:count-issued})
        item.count=issued ? min(count,issued) : count
      } else item._.ammo = p.inventory[p.weapon]
      if (issued) item.bound=p.id
      this.items.push(item)
    }
    if (p._.issued) p._.issued[p.weapon]=0
    const lastMelee=p.slots[0],lost=categoryOf(p.weapon)
    p.inventory[p.weapon] = null
    selectArms(p,0)
    if(lost!==0)p.slots[0]=lastMelee
    p.slots[lost]=groups[lost].find(k=>p.inventory[k]&&(!isThrowable(k)||throwCount(p,k)))??defaultSlots[lost]
  }

  supply(p, key) {
    if (!canSupply(p, key)) return this.notice(p.id, key === 'ammo' ? '請先裝備需要補給的槍械' : '目前無需補充')
    if (key === 'ammo') {
      if (isThrowable(p.weapon)) {
        p.inventory[p.weapon] = stack(throwCount(p) + 1)
        return true
      }
      p.inventory[p.weapon].reserve += ammoOffer(p).count
    } else {
      const field = supplyField(key)
      p[field] = min(key==='helmet'?50:100, p[field] + (key === 'food' ? 30 : key === 'drink' ? 15 : 100))
    }
    return true
  }

  atShop(p, s, browsing=false) {
    const clerk = this.find(s.clerk)
    return p?.hp && !p.vehicle && Math.abs(p.y-(s.y??0))<1.9 && clerk.hp && !clerk._.fear && businessOpen(s.id,this.time) && (distance(p, s) <= 3.3 || browsing && atShelf(p,s)) && clear(p, clerk)
  }

  cancelRobbery(s) {
    s.robber = null
    s.progress = 0
  }

  shopStep(s, dt) {
    s.closed = !businessOpen(s.id,this.time)
    s.paused = s.closed || !!this.find(s.clerk)?._.fear
    s.cooldown = down(s.cooldown, dt)
    if (!s.robber) return
    const p = this.players.get(s.robber)
    if (!this.atShop(p, s)) {
      const clerk=this.find(s.clerk)
      const why=!p?.hp?'玩家倒地':!clerk.hp?'店員倒地':clerk._.fear?'店員受驚':s.closed?'店家打烊':
        p.vehicle?'進入載具':distance(p,s)>3.3?'離開櫃檯 '+distance(p,s).toFixed(1)+' m':'與櫃檯之間有遮擋'
      this.notice(s.robber, '搶劫中斷 '+Math.floor(s.progress*100)+'% · '+why+' · '+(s.cooldown?'警戒 '+Math.ceil(s.cooldown)+' 秒':'可重新嘗試'))
      return this.cancelRobbery(s)
    }
    s.progress += dt / 4
    if (s.progress >= 1) {
      this.cancelRobbery(s)
      s.cooldown = 45
      p.money += 650
      this.crime(p, 2)
      this.events.push({ type: 'rob', id: p.id })
      this.notice(p.id, '搶劫得手 ＋650')
    }
  }

  doorLimit(v,seat,limit=1.31) {
    const shell=vehicleStats[v.kind]?.cab??carShell(v.kind),{hingeX}=shell
    const doorStart=seat<2?shell.doorStart:shell.quarter
    const doorEnd=seat<2?shell.doorEnd:shell.doorStart
    const side=seat&1?1:-1,span=doorEnd-doorStart
    // Sweep the actual hinge, allowing for the thickness of the panel.
    // A wall, a post or the neighbouring car can stop it part-way through.
    for (let i=1;i<=12;i++) {
      const a=limit*i/12
      for (let j=1;j<=9;j++) {
        const r=span*j/9
        const q=directed(v,doorEnd-cos(a)*r,side*(hingeX+sin(a)*r))
        q.y+=.2
        if (!moveBody(q,0,0,.096,1.18,this.poles) || this.vehicles.some(u=>u!==v &&
             abs(q.x-u.x)<3.5 && abs(q.z-u.z)<3.5 && abs(q.y-u.y)<1.6 && contact(u,q,.096)) ||
             this.craft.some(u=>abs(q.y-u.y)<1.6 && contact(u,q,.096)))return limit*(i-1)/12
      }
    }
    return limit
  }

  openDoor(v,side,blocked=false,occupant=0) {
    const spec=vehicleStats[v.kind]
    if ((spec?.price&&!spec.cab)||v.kind==='bike'||craftStats[v.kind]||!v.hp||v.roll) return
    const seat=side+(occupant>=2?2:0)
    if(spec?.cab&&seat>=spec.cab.count)return
    const limit=this.doorLimit(v,seat,blocked?.095:1.31)
    v['limit'+seat]=limit
    v['stuck'+seat]=blocked?.33:0
    v['door'+seat]=blocked?0:.49
  }

  beginTransfer(p,v,seat,spot,driver) {
    const out=!!spot
    const plan=transferPlan(v,seat,spot??p,out,this.time)
    if(driver)planDriverPull(plan,v,driver.id)
    if((v.kind==='b2'||fighter(v.kind))&&plan.lead){
      for(let t=.04;t<=plan.lead.seconds*transferScale(v.kind,out);t+=.04){
        const q=transferPose(plan,v,plan.start+(out?plan.duration-t:t))
        if(!this.free(p,q,v)||abs(supportHeight(q,v.y,this.poles)-v.y)>.5){
          this.notice(p.id,'機翼旁通道受阻，請改從另一側靠近')
          return false
        }
      }
    }
    if(plan.route){
      const open=()=>{
        for(let dt=.05;dt<plan.route.seconds;dt+=.05){
          const q=transferPose(plan,v,plan.start+(out?plan.duration-dt:dt))
          if(!this.free(p,q)||abs((craftStats[v.kind]?supportHeight(q,v.y,this.poles):ground(q.x,q.z,v.y))-v.y)>.5)return false
        }
        return true
      }
      if(!open()){
        if(driver)planDriverPull(plan,v,driver.id,-plan.route.bumper)
        else planDetour(plan,v,-plan.route.bumper)
        if(!open()){
          this.notice(p.id,'車輛兩側通道受阻')
          return false
        }
      }
    }
    if(driver){
      // Reserve both the opening and a nearby walkable place to stagger
      // back to. Don't begin a pull through a wall or an adjacent car.
      const room=[1.85,1.78,2.08].some(offset=>{
        plan.retreat=offset
        const landing=driverPose(plan,v,plan.start+pullAt(plan,1))
        const step=driverPose(plan,v,plan.start+pullAt(plan,.78))
        return abs(ground(landing.x,landing.z,v.y)-v.y)<.5&&this.free(driver,landing,p)&&
          this.free(driver,step,p)&&clear(v,step,.32,.32)&&clear(step,landing,.32,.32)
      })
      const door=plan.side>0?1:0
      if(!room||plan.swing!=null&&this.doorLimit(v,door)<.87){
        this.notice(p.id,'駕駛側空間不足')
        return false
      }
      driver.dragged=plan
    }
    if(!out){
      v._.boarding??=[]
      v._.boarding[seat]=p.id
    }
    v._.abandoned=0
    cancelThrow(p)
    Object.assign(p,{protect:0,transfer:plan,aim:false,crouch:false,reload:0,speed:0,exitConfirm:0})
    Object.assign(p._,{input:out?{brake:true}:{},jump:false,press:null,mountPress:null,
      swing:null,buffer:null,launch:false,dodge:0,walkPhase:null,queueRide:null,
      boarding:{v,driver,x:v.x,y:v.y,z:v.z}})
    action(p,out?'exit':'enter',true)
    return true
  }

  // Vehicle updates put an exiting passenger back at the seat before each
  // transfer tick. Recover the actual last footfall, checking it again in
  // case a moving blocker now overlaps it. Try a short step back first.
  transferStop(p,step) {
    const {x,y,z,yaw}=step
    const landing=(dx,dz)=>{
      const at={x:x+dx,z:z+dz,y:supportHeight({x:x+dx,z:z+dz,y},y,this.poles),yaw}
      if(abs(at.y-y)<.5&&this.free(p,at)&&clear(step,at,.28,.28))return at
    }
    let dest=landing(0,0)
    for(let i=1;!dest&&i<=12;i++){
      for(let j=0;j<12&&!dest;j++){
        const a=step.direction+j*PI/6
        dest=landing(-.1*i*sin(a),-.1*i*cos(a))
      }
    }
    return dest
  }

  endTransfer(p,restore=false) {
    const t=p.transfer
    if(!t)return
    const {v,driver,step}=p._.boarding
    if(driver){
      driver.dragged=driver._.dragPose=null
      if(driver.vehicle===v.id)Object.assign(driver,seatPose(v,0))
    }
    if(v._.boarding?.[t.seat]===p.id)v._.boarding[t.seat]=null
    p.transfer=p._.boarding=null
    p._.input={}
    if(!restore)return
    if(t.out){
      const dest=step&&this.transferStop(p,step)
      if(dest&&this.leave(p,dest,false,true)){
        p.yaw=dest.yaw
        return
      }
      Object.assign(p,seatPose(v,t.seat),{speed:v.speed})
      action(p,riding(v.kind)?'ride':'drive')
    }else{
      if(!(t.route||t.lead)||!this.free(p,p)||abs(supportHeight(p,p.y,this.poles)-p.y)>.5){
        const dest=step&&this.transferStop(p,step)
        Object.assign(p,dest??(this.free(p,t.foot)?t.foot:this.exitSpot(p,v)??t.foot))
      }
      action(p,p.swimming?'swim':'idle')
    }
  }

  transferStep(p) {
    const t=p.transfer,anchor=p._.boarding,{v}=anchor
    const fleet=craftStats[v.kind]?this.craft:this.vehicles
    const n=anchor.driver
    const occupied=t.out?v.seats[t.seat]!==p.id:n&&!anchor.released?
      !n.hp||n.vehicle!==v.id||v.seats[0]!==n.id:v.seats[t.seat]!=null
    if(!p.hp||!v.hp||!fleet.includes(v)||v.roll||v.sinking||v.expired||occupied||
       distance(v,anchor)>1.8||abs(v.y-anchor.y)>1.1||t.style==='ramp'&&(!v.mode||v.deploy<.7)){
      this.endTransfer(p,true)
      if(p.hp)this.notice(p.id,'載具已移動或無法使用')
      return
    }
    v._.abandoned=0
    const pose=transferPose(t,v,this.time)
    const blocked=pose.approaching ? !marine(v.kind)&&!this.free(p,pose,v) :
      pose.routeTravel!=null ? !this.free(p,pose) :
      !marine(v.kind)&&!moveBody(pose,0,0,.21,1.22,this.poles)
    if(blocked){
      this.endTransfer(p,true)
      return this.notice(p.id,'上下車路徑受阻')
    }
    // Synchronize the actual door ray, pane and hinge with the hand motion.
    const door=(t.side>0?1:0)+(t.seat>=2?2:0)
    if(t.swing!=null&&doorRemaining(pose.phase,t.kind)>0){
      const key='door'+door
      if(!v[key])this.openDoor(v,door%2,false,t.seat)
      if(v[key]){
        v[key]=doorRemaining(pose.phase,t.kind)
      }
    }
    if(n){
      const drag=driverPose(t,v,this.time)
      if(!anchor.released&&drag.pull>=.76){
        if(!this.free(n,drag,p)||!this.free(n,driverPose(t,v,t.start+pullAt(t,1)),p)){
          this.endTransfer(p,true)
          return this.notice(p.id,'駕駛側被擋住了')
        }
        this.leave(n,drag,true,true)
        this.alarm(n,p)
        anchor.released=true
      }
      if(n.hp){
        n._.dragPose=drag
        Object.assign(n,{x:drag.x,y:drag.y,z:drag.z,yaw:drag.yaw,speed:0})
      }
      if(drag.pull===1||!n.hp){
        n.dragged=n._.dragPose=null
        anchor.driver=null
        if(n.hp)action(n,'surprise',true)
      }
    }
    if(pose.progress<1-1e-8){
      const {x,y,z,yaw}=pose
      if((t.route||t.lead)&&(pose.routeTravel!=null||pose.phase<=.1)){
        anchor.step={x,y,z,yaw,direction:pose.routeYaw??yaw}
      }
      Object.assign(p,{x,y,z,yaw})
      action(p,t.out?'exit':'enter')
      return
    }
    if(t.out){
      // Recheck late arrivals, obstacles and drift before releasing the seat.
      const dest=this.free(p,t.foot)&&clear(v,t.foot)?t.foot:anchor.step?null:this.exitSpot(p,v)
      if(!dest||distance(dest,t.foot)>1.85){
        this.endTransfer(p,true)
        return this.notice(p.id,'出口受阻，請移動載具再試')
      }
      this.endTransfer(p)
      this.leave(p,dest,false,true)
      p.yaw=t.foot.yaw
    }else{
      if(v.owner&&!t.seat&&v.owner!==p.id||v.summoned&&t.seat&&!v.seats[0]&&v.owner!==p.id)
        return this.endTransfer(p,true)
      this.endTransfer(p)
      this.board(p,v,t.seat,false,true)
    }
  }

  board(a, v, seat, initial = false, transitioned = false) {
    if (a.transfer || v._.boarding?.[seat]) return
    if (!a.hp || a.vehicle || !v.hp || v.roll || v.sinking || v.seats[seat] !== null) return
    if (v.owner && !seat && v.owner !== a.id) return
    if(v.summoned && seat && !v.seats[0] && v.owner!==a.id)return
    if(v.expired)return
    if(!seat&&v.trialPickup){v.trialUntil=this.time+90;v.trialPickup=0}
    v.seats[seat] = a.id
    if(!seat&&helicopter(v.kind)&&v.grounded)v.ignition=true
    if (!seat && !craftStats[v.kind]) {
      v.ignition = true
      v.park = false
    }
    if (!initial && !transitioned) this.openDoor(v,seatSide(v.kind,seat)>0?1:0,false,seat)
    v._.abandoned = 0
    Object.assign(a, seatPose(v, seat), { vehicle: v.id, kind: v.kind, seat, speed: v.speed })
    if (initial) Object.assign(a._, { car: v.id, seat })
    if (!a.role) {
      cancelThrow(a)
      a._.descent=null;a.chuteTime=a.canopy=null;a.skydive=a.parachute = a.swimming = false
      if(a.climb){a.climb=0;a._.ascent=null}
      a.rescue = 0
      if (seat === 0) v._.owner = a.id
      land(a, a.y)
      a.reload = a.protect = a._.dodge = 0
      a._.swing = null
      a.exitConfirm = 0
      a._.jump = false
      a.rideGun=twoWheeler(v.kind)&&!stations[v.kind]&&riderWeapon(a.weapon)
      if(a.rideGun)a.gunYaw=v.yaw
      if (twoWheeler(v.kind)||craftStats[v.kind]||stations[v.kind]) Object.assign(a._, { input: {}, press: null, launch: false, mountPress:null })
      if(stations[v.kind])v._.servo=null
      a.crouch = a.aim = false
      a._.lock = transitioned ? 0 : .4
    }
    action(a, initial || transitioned ? (riding(v.kind) ? 'ride' : 'drive') : 'enter')
  }

  free(a, dest, ignore, r = radius(a)) {
    if (!moveBody(dest, 0, 0, r, a.role ? 1.55 : 1.83, this.poles)) return false
    if (nearbyPoles(dest.x, dest.z).some(p => !this.poles.has(p.id) && abs(p.y-dest.y) < 1.8 && distance(p,dest) < r + .2)) return false
    // Conservative bounds include the longest rotated car / aircraft plus
    // the widest frog. Only nearby obstacles need an oriented contact test.
    if (this.vehicles.some(v => v !== ignore && abs(v.x-dest.x) < 4 && abs(v.z-dest.z) < 4 &&
        abs(v.y-dest.y) < 1.65 && contact(v, dest, r))) return false
    if (this.craft.some(v => v !== ignore && abs(v.x-dest.x) < 6 && abs(v.z-dest.z) < 6 &&
        abs(v.y-dest.y) < 1.8 && contact(v, dest, r))) return false
    for (const list of [this.players.values(), this.npcs]) {
      for (const b of list) if (a !== b && b !== ignore && b.hp && !b.vehicle && abs(b.x-dest.x) < 1 &&
        abs(b.z-dest.z) < 1 && abs(b.y - dest.y) < 1.3 && distance(b, dest) < radius(b) + r) return false
    }
    return true
  }

  exitSpot(a, v, incoming) {
    if (marine(v.kind)) {
      for (const dz of [0, 1, -1, 2, -2]) {
        const spot = { x: v.x <= west ? west+1.4 : v.x < water[0].x ? water[0].x-water[0].w/2-1.4 : shore+2.4, y: 0, z: v.z + dz }
        if (!wetAt(spot.x,spot.z) && distance(v, spot) <= Math.max(5.5,craftStats[v.kind].w/2+4) && clear(v, spot) && this.free(a, spot)) return spot
      }
      return
    }
    const side = seatSide(v.kind,a.seat)
    const { w, d } = vehicleStats[v.kind] ?? craftStats[v.kind]
    if (vehicleStats[v.kind]) {
      // Probe along the full ramp, then the landing. A pedestrian or curb
      // blocking the back still leaves the regular side exits available.
      if (v.kind === 'apc' && a.seat >= 2 && v.mode && v.deploy > .7 &&
          !v.roll && hypot(v.speed, v.lateral) <= 1) {
        for (const offset of [side*.46, 0, -side*.46]) {
          let dest
          for (const step of [.53, 1.14, 1.72, 2.16]) {
            dest = directed(v, -d/2-step, offset)
            dest.y = ground(dest.x, dest.z, v.y)
            if (abs(dest.y-v.y) > .55 || !clear(v,dest,.28,.28) || !this.free(a,dest,incoming)) {
              dest = null
              break
            }
          }
          if (dest) return dest
        }
      }
      // Probe the actual door opening, not just a free endpoint on the far
      // side of a thin wall. A vacant adjacent seat allows crossing the cabin.
      const seatZ = vehicleStats[v.kind].seatOffsets?.[a.seat]?.[2] ?? vehicleStats[v.kind].seatZ ?? 0
      // Boarded commuters share the two open kerb doors. Try the nearer door
      // first and allow two staggered positions across each double door.
      if (v.kind==='bus' && a.seat>0 && v.deploy>.7 && hypot(v.speed,v.lateral)<=1) {
        for (const z of (seatZ>1.97?[4.501,-.548]:[-.548,4.501])) {
          for (const dz of [-.485,.485,0]) {
            const dest=directed(v,z+dz,-w/2-.68)
            dest.y=ground(dest.x,dest.z,v.y)
            if (abs(dest.y-v.y)<=.55 && clear(v,dest,.28,.28) && this.free(a,dest,incoming)) return dest
          }
        }
      }
      const opposite = v.seats[a.seat ^ 1]
      for (const sign of [side, -side]) {
        if (sign !== side && opposite && v.kind !== 'bike') continue
        for (const dz of [0, -.42, .42, .85, -.85]) {
          let dest
          for (const offset of [radius(a) + .02, .68]) {
            const x = sign * (w / 2 + offset), z = seatZ + dz
            dest = { x: v.x + cos(v.yaw)*x + sin(v.yaw)*z, z: v.z - sin(v.yaw)*x + cos(v.yaw)*z }
            dest.y = ground(dest.x, dest.z, v.y)
            if (abs(dest.y - v.y) > .55 || !clear(v, dest, .28, .28) || !this.free(a, dest, incoming)) {
              dest = null
              break
            }
          }
          if (dest) return dest
        }
      }
      // If both doors are pinned, climb clear over an end of a stopped
      // vehicle. Never cross an occupied seat or emerge in front at speed.
      if ((!opposite || v.kind === 'bike') && hypot(v.speed,v.lateral) <= 1) {
        for (const end of [-1,1]) {
          for (const offset of [0,side*.48,-side*.48]) {
            const edge = directed(v,end*(d/2+radius(a)+.02),offset)
            const dest = directed(v,end*(d/2+.68),offset)
            edge.y = ground(edge.x,edge.z,v.y)
            dest.y = ground(dest.x,dest.z,v.y)
            if (abs(dest.y-v.y) < .55 && clear(v,dest,.28,.28) && this.free(a,edge,incoming) && this.free(a,dest,incoming))
              return dest
          }
        }
      }
      return
    }
    const offset = side * (w / 2 + .68)
    for (const [x, z] of [[offset, 0], [offset, -.98], [offset, .98], [-offset, 0], [0, -d / 2 - .68], [0, d / 2 + .68]]) {
      const dest = { x: v.x + cos(v.yaw) * x + sin(v.yaw) * z, z: v.z - sin(v.yaw) * x + cos(v.yaw) * z, y: v.y }
      if(v.grounded&&v.y>2&&v.kind!=='maglev'){
        const floor=supportHeight(dest,v.y,this.poles)
        if(abs(floor-v.y)>.55)continue
        dest.y=floor
      }
      if (clear(v, dest) && this.free(a, dest)) return dest
    }
  }

  leave(a, spot, forced = !!a.role || !a.hp, transitioned = false) {
    const special = craftStats[a.kind]
    const v = (special ? this.craft : this.vehicles).find(v => v.id === a.vehicle)
    if (!v || v.seats[a.seat] !== a.id) return false
    let dest = spot || ((!special || v.grounded) && this.exitSpot(a, v))
    if (!dest && !forced) {
      this.openDoor(v,seatSide(v.kind,a.seat)>0?1:0,true,a.seat)
      this.notice(a.id, '車門被擋住，請移至空曠處')
      return false
    }
    // Forced ejections, including rollovers, must not leave a body inside
    // the chassis even if the cabin door is pinned shut.
    if (!dest && !special) {
      for (let ring = 2; ring <= 5 && !dest; ring++) {
        for (let i = 0; i < 16; i++) {
          const x = v.x + ring * sin(i*PI/8), z = v.z + ring * cos(i*PI/8)
          const at = { x, z, y: ground(x, z, v.y) }
          if (abs(at.y - v.y) < 1 && clear(v, at, .28, .28) && this.safeAt(a, at)) {
            dest = at
            break
          }
        }
      }
    }
    const door = dest && (dest.x-v.x)*cos(v.yaw) - (dest.z-v.z)*sin(v.yaw) > 0 ? 1 : 0
    if(a.transfer)this.endTransfer(a)
    v.seats[a.seat] = null
    if (!transitioned && !special && dest && abs((dest.x-v.x)*cos(v.yaw)-(dest.z-v.z)*sin(v.yaw))>vehicleStats[v.kind].w/2)
      this.openDoor(v,door,false,a.seat)
    if (a.role) {
      const near = nearest(v, walks.flat(), Infinity)
      a._.path = walks.find(path => path.includes(near))
      a._.next = a._.path.indexOf(near)
    } else Object.assign(a._, { input: {}, jump: false, press: null })
    if (!a.role) a.exitConfirm = 0
    else if (v.kind==='bus') {
      a._.shuttle=undefined
      a.brace=0
    }
    if(a.rideGun){
      a.aim=false
      a._.press=null
      a._.input={}
    }
    if(!a.role){a.rideGun=false;a.gunYaw=null}
    Object.assign(a, { seat: -1, kind: null, vehicle: null, speed: 0, steer: 0, braking: 0 })
    if (!dest) dest = this.safeSpawn(a)
    if (!dest) {
      this.waitForSpace(a)
      return true
    }
    Object.assign(a, {x:dest.x,z:dest.z,y:spot?.y ?? ground(dest.x,dest.z,v.y)})
    a._.lock = transitioned ? 0 : .5
    action(a, transitioned ? 'idle' : 'exit')
    return true
  }

  bailOut(p, v, speed) {
    const vel = velocity(v), side = angle(v,p)
    const x = vel.x * .64 + sin(side) * 2.4, z = vel.z * .64 + cos(side) * 2.4
    p._.bailVel = { x, z, speed, impact: atan2(vel.x, vel.z), landed: false }
    p.bail = .95
    p.airborne = true
    p.vy = 2.1
    p.speed = hypot(x,z)
    const from = p.y
    p.y += .24
    limitCeiling(p, from)
    p.yaw = atan2(x,z)
    action(p, 'jump')
    this.events.push({ type: 'bail', id: p.id, vehicle: v.id, speed, ...eyes(p, 0) })
  }

  bailStep(p, dt) {
    const m = p._, vel = m.bailVel
    m.press = null
    m.jump = false
    p.bail = down(p.bail, dt)
    const from = p.y
    if (p.airborne) {
      fly(p,dt)
    }
    const steps = max(1, Math.ceil(hypot(vel.x, vel.z) * dt / .18))
    for (let i = 0; i < steps; i++) {
      if (!this.walk(p, vel.x * dt/steps, vel.z * dt/steps)) {
        vel.speed += hypot(vel.x, vel.z) * .35
        vel.x = vel.z = 0
        break
      }
    }
    if(p.y<=water[0].y&&submerged(p.x,p.z,p.y)){
      p.bail=0;m.bailVel=null
      return enterWater(this,p,1.2)
    }
    const floor = submerged(p.x,p.z,max(from,p.y))?water[0].y:supportHeight(p,max(from,p.y),this.poles,this.mobile)
    if (p.y <= floor || !p.airborne && p.y-floor < .2) {
      const drop = p.airborne ? touchdownSpeed(p,floor) : 0
      land(p, floor)
      this.fallImpact(p,drop,vel.landed?0:max(0,(vel.speed-4)*1.68),vel.impact)
      if(!p.hp)return
      if (!vel.landed) {
        vel.landed = true
        vel.x *= .46
        vel.z *= .46
      }
      action(p, p.bail > .21 ? 'dodge' : 'hurt')
    } else p.airborne = true
    if (!p.airborne) this.slideDownhill(p, dt)
    const drag = Math.exp(-dt * (p.airborne ? .9 : 8.5))
    vel.x *= drag
    vel.z *= drag
    p.speed = hypot(vel.x,vel.z)
    if (!p.bail) {
      p.speed = 0
      m.bailVel = null
    }
  }

  // Only excess vertical energy hurts. The normal jump, a dropped curb and
  // an opened canopy all have impact speed well below this threshold.
  fallImpact(p,rate,exitDamage=0,impact=p.yaw) {
    if(p.protect||!p.hp)return
    // Three metres of unbraked descent are safe. Eighteen metres
    // cost 100 HP. A moving dismount adds its separate horizontal cost
    // to the same contact, avoiding duplicate hits and duplicate deaths.
    const fall=max(0,(rate*rate/(2*descentGravity)-3)*100/15)
    const damage=min(200,Math.round(fall)+Math.ceil(exitDamage))
    if(!damage)return
    this.hurt(p,damage,null,impact,{cause:fall>=exitDamage?'fall':'bail'})
    if (!p.hp || p.bail || damage<15) return
    p.bail=min(1.2,.34+damage*.012)
    p._.bailVel={x:0,z:0,speed:0,impact:p.yaw,landed:true}
    p._.press=p._.swing=null
  }

  slideDownhill(a, dt) {
    if (a.vehicle || abs(a.y-ground(a.x,a.z,a.y))>.03) return
    const grade=ground(a.x,a.z-.5,a.y)-ground(a.x,a.z+.5,a.y)
    if (abs(grade)<.035 || abs(grade)>.25) return
    const speed=min(1.36,19*max(0,abs(grade)-.054)*min(a.age,.56))
    if (this.walk(a,0,Math.sign(grade)*speed*dt))a.y=ground(a.x,a.z,a.y)
  }

  crime(p, levels) {
    if (!p?.hp || p.role) return
    p.protect = 0
    p.wanted = min(5, p.wanted + levels)
    p._.heat = 16
  }

  // Count trigger pulls with confirmed actor hits, independently of wanted stars.
  gunfire(shooter, hit) {
    const now = this.time
    shooter._.rounds.push({ x: shooter.x, z: shooter.z, time: now, hit })
    const participants = []
    for (const p of this.players.values()) {
      const rounds = p._.rounds
      if (!p.hp || rounds.length < 6 || distance(p, shooter) > 45) continue
      let first = now, count = 0, hits = 0
      for (const r of rounds) if (distance(r, shooter) <= 45) {
        first = min(first, r.time)
        count++
        if (r.hit) hits++
      }
      if (count >= 6 && hits >= 2) participants.push({ p, first, count, hits, last: rounds.at(-1).time })
    }
    const own = participants.find(s => s.p === shooter)
    if (!own) return
    const total = participants.reduce((sum, s) => sum + s.count, 0)
    const group = participants.length >= 2 && total >= 45 && participants.some(s => now - s.first >= 6 - 1e-8)
    if (!group && !(own.count >= 75 && own.hits >= 6 && now - own.first >= 8 - 1e-8)) return
    for (const {p, last} of group ? participants : [own]) {
      if (!p.dispatch) this.notice(p.id, '大規模槍戰，警方出動')
      p.dispatch = 8 - (now - last)
      p._.zone = { x: shooter.x, z: shooter.z }
      p.wanted = max(p.wanted, (group ? total >= 60 : own.count >= 90) ? 5 : 4)
      p._.heat = 16
    }
  }

  voice(n, cue) {
    if (this.time < n._.vocalAt && cue !== 'panic' && cue !== 'thanks') return
    n._.vocalAt = this.time + 3 + n.variant % 3
    this.events.push({ type: 'voice', id: n.id, role: n.role, voice: n.variant % 4,
      cue, x: n.x, y: n.y + 1, z: n.z })
  }

  seesDanger(n, source, height = 1.15) {
    const o = eyes(n, n.vehicle ? .98 : 1.31)
    const dx = source.x-o.x, dz = source.z-o.z, dy = source.y+height-o.y
    const range = hypot(dx,dy,dz)
    if (range < .01) return true
    const ray = { x:dx/range, y:dy/range, z:dz/range }
    if (traceWall(o,ray) < range||smokeBetween(this.projectiles,o,eyes(source,height))) return false
    for (const v of this.vehicles) {
      if (v.id === n.vehicle || v.id === source.vehicle || v.id === source.id) continue
      if (v.x < min(o.x,source.x)-3 || v.x > max(o.x,source.x)+3 ||
          v.z < min(o.z,source.z)-3 || v.z > max(o.z,source.z)+3) continue
      if (traceCar(o,ray,v) < range) return false
    }
    return true
  }

  // Keep perception separate from damage. A distant shout behind a wall is
  // different from seeing a fight or hearing a gunfire burst at close range.
  witnesses(source, kind) {
    const blast = kind === 'blast', quiet = !blast && (isMelee(source.weapon) || weapons[source.weapon]?.silent || isThrowable(source.weapon))
    const reach = blast ? 28 : quiet ? 6 : 20
    for (const n of this.npcs) {
      if (!n.hp || cop(n) || n === source || n.hit || abs(n.x-source.x) > reach || abs(n.z-source.z) > reach) continue
      const range = hypot(distance(n, source), n.y - source.y)
      if (range > reach) continue
      const open = this.seesDanger(n, source, blast ? .2 : 1.16)
      const seen = open && cos(angle(n, source) - n.yaw - n.look) > .15
      const hearing = (quiet ? 2.1 : reach * .83) * (open ? 1 : .29) * (n.vehicle ? .68 : 1)
      if (!seen && range > hearing) continue
      if (n.vehicle) {
        // Startled occupants brace but do not abandon a moving vehicle.
        n._.startle = max(n._.startle || 0, .5)
        continue
      }
      const delay = .045 + range / 58 + ((n.variant * 7 + n._.cycle) % 11) * .022
      if (!n._.fear && !n._.alert) n._.alert = { at: this.time + delay, x: source.x, y: source.y, z: source.z }
      else if (n._.fear && range < reach * .67) this.alarm(n, source)
    }
  }

  alarm(n, source) {
    if (!n.hp || cop(n)) return
    const m = n._
    m.alert = m.visit = m.paid = m.crossing = m.partner = m.roof = m.focus = null
    m.threat = { x: source.x, y: source.y ?? n.y, z: source.z }
    if (!m.fear) {
      if (n.action === 'chair') this.unseat(n)
      m.wait = n.vehicle ? .62 : .41 + ((n.variant * 5 + m.cycle) % 8) * .057
      m.turn = m.planAt = 0
      n.intent = 'alarm'
      if (!n.hit && n.action !== 'exit') action(n, 'surprise')
      this.voice(n, 'panic')
    }
    m.fear = max(m.fear, 3.9 + (n.variant % 5) * .47)
  }

  hurt(a, damage, by, impact, contact, zones) {
    if (a.arcade || a.attraction || a._.wreckUntil || (a._.offlineSince !== undefined && contact?.cause!=='buildingImpact')) return
    const melee = isMelee(contact?.weapon)
    if (!a.hp || a.protect > 0 || (melee && a._.dodge) || (by && cop(by) && !a.dispatch)) return
    if(a.vehicle&&!a.transfer?.out&&(contact?.blast!=null||contact?.cause==='crash'||contact?.cause==='bolt'||contact?.cause==='mounted'||isGun(contact?.weapon))){
      const body=this.vehicles.find(v=>v.id===a.vehicle)??this.craft.find(v=>v.id===a.vehicle)
      const factor=absorption(body,'crew')
      damage*=factor
      if(factor!==1&&zones)zones={head:(zones.head||0)*factor,torso:(zones.torso||0)*factor}
    }
    const guard = melee && a.aim && isMelee(a.weapon) && !a._.swing && !a.bail && !a._.stun &&
      cos(impact - a.yaw) < -.3
    if (guard) {
      damage *= .18
      a._.counter = .65
    }
    const part=contact?.part
    const direct=!a.role && (melee||isGun(contact?.weapon))
    const protection=direct ? mitigate(a,damage,
      zones?.head??(part==='head'?damage:0),zones?.torso??(torso(part)?damage:0)) : null
    const {absorbed=0,helmetLoss=0,vestLoss=0}=protection??{}
    damage=protection?.damage??Math.ceil(damage)
    if(helmetLoss)a.helmet-=helmetLoss
    if(vestLoss)a.armor-=vestLoss
    const lost = min(a.hp, damage)
    if(!lost&&!absorbed)return
    // Weak keys keep departed people out of the room's combat history.
    if(by&&by!==a){
      const taken=a._.taken??=new WeakMap()
      taken.set(by,(taken.get(by)??0)+lost)
    }
    a.hp -= lost
    a.hit = .36
    a.impact = impact
    a.hitPart = contact?.part ?? 'body'
    a.blockedHit = !!guard
    this.events.push({ type: 'hit', seq:++this.eventSeq, id: a.id, by: by?.id, damage: lost, absorbed, hp: a.hp,
      vestLoss,helmetLoss,vestBroken:!!vestLoss&&!a.armor,helmetBroken:!!helmetLoss&&!a.helmet,
      impact, guard: !!guard, counter: false, combo: 0, ...contact })
    if (by !== a && by && !by.role) {
      if (!by._.crimeDelay || !a.hp || cop(a)) this.crime(by, cop(a) ? 2 : 1)
      by._.crimeDelay = 1.3
    }
    if (a.hp) {
      if (a.role) this.alarm(a, by || a)
      else if (a.primed) cancelThrow(a)
      if (!a.role && melee && damage >= 30) {
        a._.stun = .54
        a._.swing = null
      }
      if (!a._.swing) action(a, 'hurt', true)
      return
    }
    const enemy=by&&by!==a
    const report={type:'kill',pvp:!!(enemy&&!a.role&&!by.role),seq:++this.eventSeq,id:a.id,by:by?.id,source:by?.name,attacker:identity(by),
      victim:identity(a),weapon:contact?.weapon??contact?.blast,cause:contact?.cause,part:part??'body',
      distance:enemy?Math.round((contact?.distance??separation(a,by))*10)/10:0,
      taken:enemy?a._.taken.get(by):lost,dealt:enemy?by._.taken?.get(a)??0:0,
      killerHp:enemy?by.hp:null,streak:0}
    if(!a.role){
      resetFleetCondition(this,a)
      a.death=report
      a._.streak=0
      if(enemy&&!by.role){
        if(by.hp&&by._.offlineSince===undefined){
          by._.streak=this.time-by._.lastKill<=5?by._.streak+1:1
          by._.lastKill=this.time
          report.streak=by._.streak
        }
        // A previously launched projectile can finish a trade in the same broadcast.
        if(by.death?.by===a.id&&this.events.includes(by.death)){
          by.death.killerHp=0
          by.death.dealt=report.taken
        }
      }
    }
    const wreck=contact?.cause==='wreck'&&flies(a.kind)&&this.craft.find(v=>v.id===a.vehicle)
    if (a.transfer)this.endTransfer(a,true)
    if (a.vehicle) this.leave(a,wreck)
    if (a.action === 'chair') this.unseat(a)
    a.respawn = a.role ? 10 : 4
    a.speed = 0
    if (!a.role) {
      land(a,wreck ? wreck.y : undefined)
      cancelThrow(a)
      a._.pendingKit=true
      a.dispatch = a.wanted = a.reload = 0
      a._.rounds.length = 0
      a._.buffer=null;a.walkX=a.walkZ=a.grace=a.rollLeft=0
      a._.walkPhase=a.walkTime=null
      a._.input = {}
      a._.press = null
      a._.swing = a._.bailVel = null
      a.bail = a.exitConfirm = a.jam = 0
      a._.descent=null;a.chuteTime=a.canopy=null;a.skydive=a.parachute = a.swimming = false
      if(a.climb){a.climb=0;a._.ascent=null}
      a.rescue = 0
    }
    action(a, 'dead')
    this.events.push(report)
  }

  facadeStrike(v,driver,speed,normal){
    if(!driver||driver.role||!v.hp||speed<3)return false
    // Normal closing velocity excludes travel parallel to the wall. Only
    // suppress solver chatter during a single continuous compression.
    const m=v._
    const repeated=this.time-(m.lastWall??-Infinity)<.13
    m.lastWall=this.time
    if(repeated)return true
    const s=fleetSpecs[v.kind]
    const rating=v.kind==='bike'||s.bike?32:flies(v.kind)?46:s.tracks?57:s.mass>5000?48:41
    const severity=(speed/rating)**2
    const damage=s.hp*severity
    const warning=v.hp-damage*absorption(v,'collision')<=s.hp*.45
    const warn=warning&&!v.warningSmoke
    v.warningSmoke=warning
    m.crash=.26
    this.events.push({type:'crash',id:v.id,face:'front',speed,warning,...eyes(v,.65),nx:normal?.nx,nz:normal?.nz})
    this.dent(v,damage,null,undefined,'collision',undefined,true)
    if(warn&&v.hp)this.notice(driver.id,'車體嚴重受損，停穩按 B 維修')
    return true
  }

  destroyHull(v,by,highImpact=false,ash=false){
    if(v.destroyed||!v.hp)return
    const s=fleetSpecs[v.kind]
    Object.assign(v,{hp:0,depleted:true,spoolActive:false,warningSmoke:false,destroyed:true,respawn:18,ignition:false,park:true,beam:0,
      lightsBroken:15,broken:max(65535,2**craftPanes(v.kind).length-1),punctures:15,siren:false,blink:0,speed:0,spin:0,lateral:0,vy:0,
      rpm:0,gunWait:0,recoil:0,lock:0,target:null,boost:0,damage:{front:1,rear:1,left:1,right:1}})
    if(flies(v.kind)){
      // A destroyed airframe no longer runs the powered flight controller.
      // Resolve the surface below once, including decks and rooftops.
      const floor=supportHeight(v)
      const river=water.find(r=>abs(v.x-r.x)<r.w/2&&abs(v.z-r.z)<r.d/2&&r.y>=floor)
      v._.impactY=river?.y??floor
      v._.wetImpact=!!river
      v.grounded=v.y<=v._.impactY+.01
    }
    const shotDown=flies(v.kind)&&!highImpact&&!!by&&!by.role&&!v.seats.includes(by.id)
    if(v.pressure)v.pressure=v.pressure.map(()=>0)
    // Capture all occupants before ejection. The wreck event is audiovisual,
    // only the existing crew loop applies damage and credits the attacker.
    const crew=[...new Set(v.seats.filter(Boolean))]
    this.events.push({type:'boom',wreck:v.id,crew,...(ash&&{forceWreck:true}),id:by?.id,metal:true,x:v.x,y:v.y+s.height*.45,z:v.z,
      shotDown,radius:shotDown?12:highImpact?10:min(8,max(3.2,s.d*.94)),kind:v.kind})
    for(const id of crew){
      const a=this.find(id)
      if(!a)continue
      if(highImpact&&!a.role){
        // Start the fade while the fireball and debris are still animated.
        v._.blastUntil=a._.wreckUntil=this.time+.6
        Object.assign(a._,{input:{},press:null,jump:false})
        a.speed=0
        continue
      }
      if(ash||shotDown&&!a.role&&a._.offlineSince===undefined){
        // Resolve the kill at the wreck before forced ejection can pick a street spawn.
        a.protect=0
        this.hurt(a,a.hp,by,v.yaw,{cause:'wreck'})
        continue
      }
      this.leave(a,null,true)
      this.hurt(a,72*absorption(v,'crew'),by,v.yaw,{cause:'wreck'})
    }
    if(!highImpact)v.seats.fill(null)
    this.blastProps(v,highImpact?8:4,this.vehicles.concat(this.craft).filter(u=>u!==v),.8)
  }

  dent(v, damage, by, point, channel, structural, building=false) {
    v._.lastStructuralLoss=0
    if(!v.hp||!(damage>0))return
    const before=v.hp
    // Per-round mounted damage is already calibrated for the firing cadence.
    const protection=({tank:.63,apc:.74,armored:.81,military:.91,gunship:.86})[v.kind]??1
    const light=channel==='bullet'&&(armor[v.kind]||stations[v.kind])
    const amount=structural!=null?structural*protection:
      damage*(channel==='gatling'?.75*absorption(v,'bullet'):absorption(v,channel))*(light?.35:1)
    const lost=min(before,amount)
    v._.lastStructuralLoss=lost
    const remaining=before-lost<.0005?0:Math.round((before-lost)*1e6)/1e6
    if(remaining>0)setVehicleHealth(v,remaining)
    else if(by)this.crime(by,1)
    const spec = vehicleStats[v.kind]
    if (!spec && craftStats[v.kind] && lost>0) dentCraft(v,point,lost)
    if (spec && lost > 0) {
      const dx = point ? point.x - v.x : 0, dz = point ? point.z - v.z : 0
      const x = (dx * cos(v.yaw) - dz * sin(v.yaw)) / spec.w
      const z = (dx * sin(v.yaw) + dz * cos(v.yaw)) / spec.d
      const zone = abs(z) >= abs(x) ? z >= 0 ? 'front' : 'rear' : x < 0 ? 'left' : 'right'
      v.damage = { ...v.damage, [zone]: min(1, v.damage[zone] + 2 * lost / spec.hp) }
      if(v.kind==='f1'&&zone==='front'&&lost>35&&(!channel||channel==='collision'))v.frontWing=min(1,(v.frontWing||0)+lost/160)
      const wheel = wheelContact(v, point)
      if (wheel >= 0 && !(v.punctures & (1 << wheel))) {
        v.punctures |= 1 << wheel
        this.events.push({ type:'tyre', id:v.id, wheel, x:point.x, y:point.y, z:point.z })
      }
      const bike = v.kind === 'bike'
      const lampHit = point && abs(z) >= .39 && (bike || abs(x) > .19) &&
        point.y - v.y >= spec.belt * .37 && point.y - v.y <= spec.belt * 1.14
      if (lampHit || abs(z) > abs(x) && lost > spec.hp * .13) {
        const side = bike || abs(x) < .1 ? 3 : x < 0 ? 1 : 2
        v.lightsBroken |= side << (z >= 0 ? 0 : 2)
      }
    }
    if(remaining<=0)this.destroyHull(v,by,building)
  }

  trace(source, origin, dir, range) {
    return traceScene(source, origin, dir, range, this.vehicles, this.actors, this.craft, this.poles)
  }

  shot(a, weapon, origin, end, target, first = true, heavy = false, projectile, swing, post, part, trigger, rewind, salvo) {
    this.events.push({ type: 'shot', id: a.id, weapon, first, heavy, targetId: target?.id, projectile, post, part,
      ...(isGun(weapon)&&{seq:++this.eventSeq,trigger:first?trigger:undefined}),
      ...origin, tx: end.x, ty: end.y, tz: end.z, ...(swing && { strike: swing.strike, combo: swing.combo }) })
    if (isThrowable(weapon)||isLauncher(weapon)) return 1
    return paneHits(this,origin,end,this.vehicles,{craft:this.craft,target,rewind,salvo})
  }

  // Only confirmed direct player strikes pass through this rule. Explosions,
  // falling, collisions and police return fire retain their own damage.
  directDamage(target,part,k,metres) {
    if (!target.role&&!target.seats) return pvpDamage(k,part,metres)
    const base=weapons[k].damage
    if (target.role && (part==='head' || part==='chest')) return max(target.hp,base)
    if (isGun(k) && (part==='leg' || part==='arm')) return base*.8
    return base
  }

  attack(p, i) {
    if(!p.hp||p.bail||p._.offlineSince!==undefined)return
    if(p.vehicle&&!(p.rideGun&&twoWheeler(p.kind)&&riderWeapon(p.weapon)))return
    if(this.recovery&&p.weapon>=9)return
    const k = p.weapon, w = weapons[k], mag = p.inventory[k]
    if(!w||!mag)return
    const melee = isMelee(k)
    // A queued melee press can outlive the equipped weapon.
    if (!melee && !i.fire) return
    if (p._.dodge || p._.cooldown || p._.stun) return
    if (p.reload) {
      // A new press may interrupt between shells. Holding the trigger through
      // an automatic reload must not cancel it as soon as one round goes in.
      if (!w.individual || !mag.ammo || !p._.press?.fire) return
      p.reload = 0
    }
    if (w.throwable && (!p._.press?.fire || p._.cancelAim)) return
    if (!melee && !mag.ammo) {
      if (!w.throwable && p._.empty !== k) {
        p._.empty = k
        this.events.push({ type:'empty', id:p.id, weapon:k, ...eyes(p,1.25) })
      }
      return this.act(p.id, 'reload')
    }
    p._.empty = null
    if(k===19&&(p.spin<1||p.overheat))return
    if(k===0){
      // Ignore repeated held packets during a tap, even on a slow client.
      if(this.time+1e-8<p._.fistRepeatAt)return
      if(p._.input.fire||p._.input.heavy)p._.fistRepeatAt??=this.time+fistHoldDelay
    }
    const heavy = melee && i.heavy
    p.protect = 0
    p._.lastShotAt=this.time
    p._.cooldown = fireInterval(k,heavy)
    p._.lastWeapon = k
    if(k===19){
      p.heat=min(1,p.heat+w.heatPerShot)
      if(p.heat>=1-1e-8){
        p.overheat=true
        this.events.push({type:'overheat',id:p.id,...eyes(p,1.25)})
      }
    }
    if (!melee) p._.recent = 4
    action(p, melee ? heavy ? 'heavy' : 'punch' : w.throwable ? 'throw' : 'shoot', true)
    const origin = eyes(p, p.rideGun?riderEye:eyeHeight(p))
    if (!melee) mag.ammo--
    if (w.throwable) {
      if (p._.issued?.[k]) p._.issued[k]--
      const g = { id: 'g' + this.nextId++, ...launchThrow(p, i), _: { owner: p } }
      this.projectiles.push(g)
      this.shot(p, k, origin, along(origin, direction(g.yaw, min(PI/2, i.pitch + .24)), .8), null, true, false, g.id)
      p.primed = false
      p.charge = 0
      return
    }
    if (melee) {
      p.combo = this.time - p._.lastPunch < .85 ? (p.combo + 1) % 3 : 0
      p._.lastPunch = this.time
      const peak = strikePeak(k, heavy, p.combo), strike = 'm' + this.nextId++
      const swing = { strike, weapon: k, heavy, combo: p.combo, peak }
      // A follow-up can start before the previous contact runs at the end
      // of this physics step. Keep the pending chain cancellable as one.
      const contact = { ...swing, yaw: p.yaw, aim: !!(i.aim || p.aim), bearing:i.bearing, at: this.time + peak, counter: !!p._.counter }
      let last=p._.swing
      if(!last)p._.swing=contact
      else {
        while(last.next)last=last.next
        last.next=contact
      }
      p._.counter = 0
      this.events.push({ type: 'swing', id: p.id, seq:++this.eventSeq,at:this.time,trigger:i.trigger, ...origin, ...swing })
      return
    }
    if(!mag.ammo&&mag.reserve>0)p.reloadSpan=p.reload=reloadDuration(k,mag)
    if(w.launcher){
      const aim=i.bearing?.weapon===k?i.bearing:p
      const dir=direction(aim.yaw,aim.pitch)
      const motion=k===20?{kind:'rocket',weapon:k,by:p.id,...origin,yaw:aim.yaw,
        vx:dir.x*w.speed,vy:dir.y*w.speed,vz:dir.z*w.speed,fuse:w.fuse}:
        launchThrow(p,{weapon:k,yaw:aim.yaw,pitch:aim.pitch})
      this.gunfire(p,false)
      const g={id:'g'+this.nextId++,...motion,_:{owner:p,dir,round:p._.rounds.at(-1)}}
      this.projectiles.push(g)
      this.shot(p,k,origin,along(origin,dir,.7),null,true,false,g.id,undefined,undefined,undefined,i.trigger)
      return
    }
    const hits = new Map()
    const count = k === 4 ? 7 : w.pellets??1
    const salvo=count>1?new Map():null
    const rays=this.lag?.prepare(this,p)??this
    const bearing=i.bearing?.weapon===k?i.bearing:p
    // A click and a release can arrive between the same two world steps.
    // Keep the sight mode that produced the sampled ray, even if the
    // player has released the aim button or raised the sights since.
    const aimed=bearing===p?p.aim:i.aim
    for (let j = 0; j < count; j++) {
      const spread = dispersion(p,k,aimed,j>0)
      const yaw = bearing.yaw + (Math.random() - .5) * spread, pitch = bearing.pitch + (Math.random() - .5) * spread
      const { target, part, end, post } = rays.trace(p, origin, direction(yaw, pitch), w.range)
      const glass=this.shot(p,k,origin,end,target,!j,false,undefined,undefined,post,part,i.trigger,rays,salvo)
      if (target) {
        // A later pellet can be the vital hit. Keep its actual point and
        // direction, apply armour once and produce one hit/kill per victim.
        const metres=separation(origin,end)
        const hit=hits.get(target)??{damage:0,head:0,torso:0}
        const value=this.directDamage(target,part,k,metres)*glass
        hit.damage+=value
        if(part==='head')hit.head+=value
        if(torso(part))hit.torso+=value
        if(!hit.point||(priority[part]??0)>(priority[hit.part]??0))
          Object.assign(hit,{point:end,impact:wrap(yaw),part,distance:metres})
        hits.set(target,hit)
      }
    }
    let injured = false
    for (const [target, hit] of hits) {
      const {damage,point,impact,part,distance}=hit
      if (target.seats) this.dent(target, damage*(w.vehicleMultiplier??1), p, point,k===19?'gatling':'bullet')
      else if (target.hp && !target.protect) {
        this.hurt(target, damage, p, impact, { weapon: k, point, part, distance },hit)
        injured = true
      }
    }
    this.gunfire(p, injured)
  }

  // Resolve once on the nearest simulation tick to the animated strike, after
  // everyone has moved. No target id or point is reserved on button press.
  resolveSwing(p, dt) {
    while(p._.swing && this.time + dt / 2 >= p._.swing.at){
      const s=p._.swing
      p._.swing=s.next??null
      this.swingContact(p,s)
    }
  }

  swingContact(p,s) {
    const { weapon, heavy, combo, counter, strike } = s
    if (!p.hp || p.vehicle || p.weapon !== weapon || p._.stun || p._.dodge || p.bail) return
    p._.recent = 4
    const w = weapons[weapon], origin = eyes(p, eyeHeight(p))
    // A quick turn cannot leave a second contact arc behind the player.
    if (cos(p.yaw-s.yaw) < .3) return
    const yaw = s.yaw + clamp(wrap(p.yaw - s.yaw), -.32, .32)
    let dir
    if (s.aim || p.aim) dir=s.bearing&&s.bearing.weapon===weapon?
      direction(s.bearing.yaw,s.bearing.pitch):direction(p.yaw,p.pitch)
    else {
      const a = nearest(p, this.actors, w.range, a => a !== p && a.hp && !a._.dodge &&
        abs(a.y - p.y) < 1.1 && cos(angle(p, a) - yaw) > .48)
      if (a?.role && (!a.vehicle || a.kind==='bike')) {
        const at=frogBelly(a)
        dir=direction(angle(p,at),atan2(at.y-origin.y,max(.08,distance(p,at)-at.radius)))
      } else if (a?.role) {
        // A door covers the belly. Aim at the lower exposed shoulder, still
        // tracing the whole ray against the sill, pillars and window.
        const d=distance(p,a), spec=vehicleStats[a.kind]
        if(spec&&!spec.performance&&spec.seatY<.4){
          const side=seatSide(a.kind,a.seat)
          const volumes=frogParts(a)
          const near=volumes.find(b=>b.part==='arm'&&b.x*side>0)??volumes.find(b=>b.part==='body')
          const point={x:a.x+near.x*cos(a.yaw)+near.z*sin(a.yaw),z:a.z-near.x*sin(a.yaw)+near.z*cos(a.yaw)}
          dir=direction(angle(p,point),atan2(a.y+near.y+near.ry*.79-origin.y,max(.1,distance(p,point))))
        }else dir=direction(angle(p,a),atan2(a.y+(spec?.performance?.73:.69)-origin.y,max(.1,d-.2)))
      } else dir = a ? direction(angle(p,a),atan2(a.y+(a.crouch?.79:1.2)-origin.y,distance(p,a))) : direction(yaw,-.25)
    }
    const { target, end, part, post } = this.trace(p, origin, dir, contactRange(weapon))
    this.shot(p, weapon, origin, end, target?._.dodge ? null : target, true, heavy, undefined, s, post,
      target?._.dodge ? undefined : part)
    const strength = counter ? 2 : heavy ? 1.8 : combo===2&&(target?.role||target?.seats) ? 1.5 : 1
    if (target?.seats) this.dent(target, w.damage*strength, p, end,'bullet')
    else if (target) this.hurt(target, this.directDamage(target,part,weapon,separation(origin,end))*strength, p, atan2(dir.x, dir.z),
      { weapon, point: end, heavy, counter, combo, strike, part })
    this.witnesses(p)
  }

  // Apply the impulse only after the same line-of-sight test as damage. Keep
  // seated actors with the vehicle and sweep short steps through walkBody.
  blastPush(g, a, strength) {
    if (!a.hp || a.protect || a.vehicle || a._.offlineSince !== undefined || !(strength > 0)) return
    const yaw = angle(g, a)
    if (a.seats) {
      if (a.roll || a.sinking || craftStats[a.kind]) return
      const side = sin(yaw - a.yaw), impulse = strength * absorption(a,'impulse') * (a.kind === 'bike' ? 3.1 : 1.55)
      a.speed += impulse * cos(yaw - a.yaw)
      a.lateral += impulse * side
      a.spin += impulse * side * .19
    } else {
      const step = strength * .115
      for (let i = 0; i < 3; i++) this.walk(a, sin(yaw) * step, cos(yaw) * step)
    }
  }

  blastProps(g, radius, bodies, scale) {
    if (abs(g.y) > radius) return
    for (const prop of streetProps) {
      const debris = this.debris.get(prop.id), pos = debris || prop
      if(debris?.ashed)continue
      if (distance(g, pos) > radius) continue
      const d = bearing(g, eyes(pos, .26))
      if (d.dist >= radius || traceWall(g, d) < d.dist ||
          bodies.some(v => abs(g.x-v.x) < d.dist+6 && abs(g.z-v.z) < d.dist+6 && traceCar(g, d, v) < d.dist)) continue
      const yaw = angle(g, pos), impulse = (prop.kind === 'bin' ? 5 : 8) * scale * (1-d.dist/radius)
      if (impulse < .33) continue
      this.debris.set(prop.id, { id:prop.id, x:pos.x, y:pos.y, z:pos.z, yaw, tilt:debris?.tilt || 0,
        _:{ prop, vx:sin(yaw)*impulse, vz:cos(yaw)*impulse, vy:impulse*.49, age:0 } })
      this.events.push({type:'prop',id:g.id,kind:prop.kind,x:pos.x,y:pos.y+.26,z:pos.z})
    }
  }

  pullWell(g,owner,radius,dt){
    // Apply impulses through the normal collision solver. Seated actors
    // travel with the hull, never as a second independent body.
    for(const a of [...this.actors,...this.vehicles,...this.craft]){
      if(a.vehicle||a.protect||a.destroyed||a.expired||a.returning||a.sinking||
        (!a.seats&&(!a.hp||a===owner||a.id===g.by||owner?.team&&owner.team===a.team))||
        abs(a.x-g.x)>radius||abs(a.z-g.z)>radius)continue
      const pt=lockPoint(a),d=bearing(g,pt)
      if(d.dist>=radius||d.dist<.12||traceWall(g,d)<d.dist-.01)continue
      const dx=g.x-pt.x,dz=g.z-pt.z,len=hypot(dx,dz)
      const weight=Math.min(1,(radius-d.dist)/2.4)
      if(a.seats){
        const sn=sin(a.yaw),cs=cos(a.yaw)
        const gain=Math.min(1,dt*3.6*weight)
        const scale=Math.min(3,8/Math.max(.1,d.dist))
        a.speed+=((sn*dx+cs*dz)*scale-a.speed)*gain
        a.lateral??=0
        a.lateral+=((cs*dx-sn*dz)*scale-a.lateral)*gain
        if(craftStats[a.kind]&&!marine(a.kind)&&!a.grounded)a.vy+=((g.y-pt.y)*scale-a.vy)*gain
      }else if(len>.22){
        const step=Math.min(len-.22,dt*3.9*weight)
        this.walk(a,dx*step/len,dz*step/len)
      }
    }
  }

  corrosion(a,owner,damage,point){
    if(a.seats){
      const before=a.hp
      this.dent(a,damage,owner,point,'corrosion')
      confirmArmor(this,a,owner,before)
    }else this.hurt(a,damage,owner,angle(owner,a),{cause:'venom',point:point&&eyes(point,0)})
  }

  tickPoison(a){
    const stacks=a._.poisons
    if(!stacks)return
    for(const dose of stacks){
      while(a.hp&&dose.left&&dose.next<=this.time+1e-8){
        this.corrosion(a,dose.owner,dose.damage)
        dose.left--
        dose.next++
      }
    }
    a._.poisons=stacks.filter(d=>a.hp&&d.left)
    a.poisoned=a._.poisons.length
    if(!a.poisoned)delete a._.poisons
  }

  igniteRunway(g,owner){
    // Reuse the impact's replicated id. Only a horizontal support can burn.
    // A vertical wall, sky detonation or a water impact leaves no fire behind.
    if(water.some(r=>abs(g.x-r.x)<r.w/2&&abs(g.z-r.z)<r.d/2&&g.y<r.y+.3))return false
    const floor=supportHeight(g,g.y+.04,this.poles)
    if(abs(g.y-floor)>.055)return false
    const queue=this.projectiles.filter(a=>a.kind==='flame'&&a.source===g.source&&a._.carpet&&!a._.expired)
    if(queue.length>=8){
      const oldest=queue.reduce((a,b)=>a._.born<=b._.born?a:b)
      oldest._.expired=true
      this.retireFlames=true
    }
    Object.assign(g,{kind:'flame',weapon:23,bomb:false,rest:true,y:floor+.045,vx:0,vy:0,vz:0,
      fuse:18,fieldRadius:3.8,_:{owner,carpet:true,born:this.time,pulse:.5}})
    this.events.push({type:'flame',id:g.by,source:g.source,projectile:g.id,weapon:23,...eyes(g,0),radius:g.fieldRadius})
    return true
  }

  burnRunway(g,dt){
    if(g._.expired)return false
    g.fuse=down(g.fuse,dt)
    g._.pulse-=dt
    while(g._.pulse<=1e-7){
      g._.pulse+=.5
      for(const a of this.actors){
        if(!a.hp||a.vehicle||a.swimming||a.protect||distance(a,g)>g.fieldRadius||abs(a.y-g.y)>1.15)continue
        const ray=bearing(g,eyes(a,.48))
        if(traceWall(g,ray)<ray.dist-.01)continue
        this.hurt(a,7,g._.owner,angle(g,a),{blast:23})
      }
    }
    return g.fuse>1e-7
  }

  projectileStep(g, dt, rewind) {
    if(g.remote&&!steerLink(this,g,dt))return false
    if(g._?.carpet)return this.burnRunway(g,dt)
    if (g.kind === 'bolt') return this.boltStep(g, dt)
    const p=g._?.owner??this.players.get(g.by),w=g._?.gun??weapons[g.weapon]
    let direct,material,ignite=false
    if(g.field){
      g.fuse=down(g.fuse,dt)
      if(w.gravity)this.pullWell(g,p,w.pullRadius,dt)
      if(g.fuse>1e-7)return true
    }else if(g.kind==='rocket'){
      const d=g._.dir
      let step=(w.gravity||w.plasma||w.tankShell||w.salvoRocket?min(dt,g.fuse):dt)*w.speed
      if(g.bomb){
        const dy=g.vy-4.905*dt
        g.vy-=9.81*dt
        const speed=max(.0001,hypot(g.vx,dy,g.vz))
        step=dt*speed
        Object.assign(d,{x:g.vx/speed,y:dy/speed,z:g.vz/speed})
        g.pitch=atan2(dy,hypot(g.vx,g.vz))
      }
      const peers=g.source?this.vehicles.concat(this.craft).filter(v=>v.id!==g.source):null
      const {target,end}=rewind?rewind.trace(p,g,d,step):peers?traceScene(p,g,d,step,peers,this.actors.filter(a=>a.vehicle!==g.source),null,this.poles):this.trace(p,g,d,step)
      paneHits(this,g,end,peers??this.vehicles,{craft:peers?null:this.craft,rewind})
      const impact=target||separation(end,g)<step-1e-6
      g.fuse=down(g.fuse,dt)
      if(!impact&&g.fuse){Object.assign(g,end);return true}
      if(g.remote)endLink(g._.hull)
      direct=target
      ignite=!!(g.bomb&&impact&&!direct&&d.y<0)
      Object.assign(g,along(end,d,-.012))
      if(w.venom){
        if(direct?.hp&&!direct.protect&&direct!==p&&!(p?.team&&p.team===direct.team)){
          this.corrosion(direct,p,w.damage,g)
          if(direct.hp){
            const stacks=direct._.poisons??=[]
            stacks.push({owner:p,next:this.time+1,left:w.ticks,damage:w.tickDamage})
            direct.poisoned=stacks.length
          }
        }
        return false
      }
      if(w.web){
        // A net can wrap multiple exposed walkers but cannot bind through
        // a wall, reach a crew through armour or chain-root someone.
        for(const a of this.actors){
          if(!a.hp||a.vehicle||a.protect||a===p||a.bail||a.swimming||a.parachute||
             a._.webReady>this.time||p?.team&&p.team===a.team)continue
          const ray=bearing(g,lockPoint(a))
          if(a!==direct&&(ray.dist>w.radius||traceWall(g,ray)<ray.dist||
            peers?.some(v=>traceCar(g,ray,v)<ray.dist)))continue
          a.webbed=w.stun
          a._.webReady=this.time+w.stun+1.25
          a._.dodge=0;a._.jump=false;a.speed=0
        }
        this.events.push({type:'web',radius:w.radius,id:p.id,projectile:g.id,...eyes(g,0)})
        return false
      }
      if(w.delay){
        Object.assign(g,{field:w.gravity?'gravity':'strike',fieldRadius:w.radius,rest:true,fuse:w.delay,vx:0,vy:0,vz:0})
        return true
      }
    }else if(g.kind==='smoke'||g.kind==='flame'){
      g.fuse=down(g.fuse,dt)
      if(!g.fuse)return false
      if(g.kind==='smoke'||this.time<g._.pulse)return true
    }else{
      material=stepThrow(g,this,dt)
      if(material&&g.weapon!==23)this.events.push({type:'bounce',id:g.by,projectile:g.id,weapon:g.weapon,...eyes(g,0),material})
      if(g.fuse>0)return true
    }
    const fire=g.weapon===23
    if(g.kind!=='flame'){
      const type=g.weapon===22?'smoke':fire?material==='water'?'douse':'flame':'boom'
      this.events.push({type,id:g.by,projectile:g.id,weapon:g.weapon,...eyes(g,0),radius:w.radius,
        vx:g.vx,vz:g.vz,material,metal:!!direct?.seats,...(w.plasma&&{plasma:true}),...(w.salvoRocket&&{salvoRocket:true}),...(g.source&&{source:g.source})})
      if(g.source&&water.some(r=>abs(g.x-r.x)<r.w/2&&abs(g.z-r.z)<r.d/2&&abs(g.y-r.y)<.3))
        this.events.push({type:'splash',id:g.by,...eyes(g,0),speed:16})
      if(type==='douse')return false
      if(type==='smoke'||fire){
        Object.assign(g,{kind:type,fuse:fire?5:9,vx:0,vy:0,vz:0,rest:true})
        if(!fire)return true
      }
      this.witnesses(g,'blast')
    }
    if(fire)g._.pulse=this.time+.49999
    const bodies=this.vehicles.concat(this.craft)
    const impulse = w.stun ? .37 : (w.impulse??1)
    if(!fire)this.blastProps(g,w.radius,bodies,impulse)
    let hit=false
    for (const a of [...this.actors, ...bodies]) {
      if (!a.hp || a!==direct&&distance(g,a)>w.radius) continue
      const d=bearing(g,lockPoint(a))
      if(a!==direct){
        if(d.dist>=w.radius||traceWall(g,d)<d.dist)continue
        if(bodies.some(v=>v!==a&&v.id!==a.vehicle&&abs(g.x-v.x)<d.dist+6&&
          abs(g.z-v.z)<d.dist+6&&traceCar(g,d,v)<d.dist))continue
      }
      // Direct impact replaces splash for that entity. A wall blocks both fire and blast.
      const dmg=a===direct?w.damage:(w.blast??w.damage)*min(1,(w.launcher?1.25:2)*(1-d.dist/w.radius))
      if(a.seats){
        const hp=vehicleHealth(a)
        const channel=w.gravity&&d.dist<=6?'heavy':a!==direct?'blast':w.piercing?'piercing':'heavy'
        this.dent(a,dmg*(w.vehicleMultiplier??1),p,g,channel,a===direct&&!w.piercing?g._?.gun?.structure:undefined)
        if(g.source)confirmArmor(this,a,p,hp)
      }
      else{
        const before=a.hp
        this.hurt(a,w.tankShell&&!a.vehicle?dmg*.85:dmg,p,angle(g,a),{blast:g.weapon})
        if(a!==p&&a.hp<before)hit=true
        if(w.stun&&a.hp&&!a.protect)a._.stun=max(a._.stun||0,w.stun)
      }
      if(!fire)this.blastPush(g,a,impulse*(1-d.dist/w.radius))
    }
    if(g._?.round)g._.round.hit=hit
    return ignite?this.igniteRunway(g,p):fire
  }

  canLock(pilot, a) {
    if(a?.kind==='mirage'&&a.wingLeft>0)return false
    if(!pilot||!a?.seats||!a.hp||a.destroyed||smokeBetween(this.projectiles,pilot,lockPoint(a)))return false
    const protectedPeer = p => p && (p.jam || (pilot.team && pilot.team === p.team))
    return !a.seats.some(id => protectedPeer(this.players.get(id)))
  }

  threats() {
    for (const p of this.players.values()) {
      p.threat = p.lockProgress = 0
      p.lockedBy = null
      if (!p.hp) continue
      const targeted = id => id && id === p.vehicle
      for (const v of this.craft) if (targeted(v.target) && v.lock > p.lockProgress) {
        p.threat = 1
        p.lockedBy = v.id
        p.lockProgress = v.lock
      }
      for (const g of this.projectiles) if (g.kind === 'bolt' && targeted(g.target)) {
        p.threat = 2
        p.lockedBy = g.source
        p.lockProgress = 1
        break
      }
    }
  }

  jam(p) {
    if (p.jamCooldown) return
    // Validate current seat/target links, never a target id from the client.
    this.threats()
    if (!p.threat) return
    p.jam = 1.6
    p.jamCooldown = 10
    const aimedAtUs = id => id && id === p.vehicle
    for (const v of this.craft) if (aimedAtUs(v.target)) {
      this.events.push({ type: 'lost', id: v.id, by: v.seats[0], target: v.target, ...eyes(v,.88) })
      v.lock = 0
      v.target = null
    }
    this.projectiles = this.projectiles.filter(g => g.kind !== 'bolt' || !aimedAtUs(g.target))
    this.events.push({ type: 'jam', id: p.id, ...eyes(p, .9) })
    this.threats()
  }

  flightLock(v, pilot, bodies, dt) {
    if(!guided(v.kind))return
    if(pilot?.rideGun||pilot?._.offlineSince!==undefined||pilot&&this.time-pilot._.last>.6)pilot=null
    const input = pilot?._.input
    const jet=fighter(v.kind)
    const fire = !!pilot?._.launch||(jet?input?.coax:input?.aim)&&input.fire
    if (pilot) pilot._.launch = false
    const origin = eyes(v, .88)
    const target = pilot && acquire(v, origin, jet?(input?.aim&&input.coax?input.lockRay:null):input?.lockRay??input, null, bodies,
      a => this.canLock(pilot, a),
      a => a.seats.some(id=>id&&id!==pilot.id&&this.players.get(id)?.vehicle===a.id)?2:a.seats.some(Boolean)?1:0)
    const id = target?.id ?? null
    const event = (type, projectile) => this.events.push({
      type, id: v.id, by: pilot?.id, target: v.target, projectile, ...origin
    })
    if (id !== v.target) {
      if (v.target) event('lost')
      v.target = id
      v.lock = 0
    }
    if (target && v.lock < 1) {
      v.lock = min(1, v.lock + dt / (jet?.55:.85))
      if (v.lock === 1) event('locked')
    }
    // No acquired target means a ballistic launch. Never let the missile
    // inherit a partial lock or acquire a target after leaving the rail.
    if (!fire || v.ignition===false || v.destroyed || !v.hp || v.returning || v.sinking || v.roll) return
    const tracking=v.lock>=1?id:null
    const pose=gunPose(v)
    if(barrelClearance(v,pose,bodies.filter(a=>a!==v),this.poles)<1)return
    if(!spendHeavy(this,v,seeker))return
    Object.assign(origin,pose.muzzle)
    const dir = pose.dir
    const bolt = { id: 'b' + this.nextId++, kind: 'bolt', source: v.id, by: pilot.id,
      target: tracking, ...origin, yaw: atan2(dir.x, dir.z), pitch: Math.asin(dir.y), _: { dir, life: 3, owner: pilot, bike:v.kind==='hoverbike',fighter:jet,thermal:jet||v.kind==='hovercar' } }
    this.projectiles.push(bolt)
    v.target=tracking
    event('launch', bolt.id)
    v.cooldown = 0
    v.lock = 0
    v.target = null
  }

  boltStep(g, dt) {
    const pilot = g._.owner ?? this.players.get(g.by)
    const bodies = this.vehicles.concat(this.craft).filter(v => v.id !== g.source)
    const target = bodies.find(v => v.id === g.target)
    const m = g._
    m.life -= dt
    if(target?.kind==='mirage'&&target.wingLeft>0){
      // Commit an incoming seeker to a single decoy. It can still hit
      // intervening geometry or another craft during the swept movement.
      m.ghost??=Number(g.id.replace(/\D/g,''))%3
      const bait=formationPoint(target,m.ghost)
      if(Math.hypot(g.x-bait.x,g.z-bait.z,g.y-bait.y)<4)m.life=0
    }else if(m.ghost!=null)g.target=null
    if (target?.hp && !target.vehicle && !target.protect && g.target && (m.ghost!=null||this.canLock(pilot, target))) {
      let next = bearing(g, m.ghost!=null?formationPoint(target,m.ghost):lockPoint(target))
      // Blend the game projectile's heading, then sweep its whole travelled
      // segment. The selected target cannot override an intervening collider.
      // The coupe's seeker has limited steering authority. A late sidestep
      // can leave its tracking cone. It coasts straight after losing lock.
      const aligned=m.dir.x*next.x+m.dir.y*next.y+m.dir.z*next.z
      if(m.ghost==null&&m.thermal&&(aligned<(m.fighter?.65:.78)||traceWall(g,next)<next.dist))g.target=null
      if(m.fighter&&g.target&&m.ghost==null&&target.speed){
        // Check visibility against the current hull, then lead the game sprite.
        // Re-evaluate every tick so a turn never leaves a stale aim point.
        const vel=velocity({...target,lateral:target.lateral||0}),vy=target.vy||0
        const dot=next.x*vel.x+next.y*vy+next.z*vel.z
        const approach=Math.sqrt(max(0,184**2-vel.x**2-vel.z**2-vy**2+dot**2))-dot
        const lead=min(next.dist/max(1,approach),.95)/ (1+abs(target.spin||0)*.62)
        const point=lockPoint(target)
        next=bearing(g,{x:point.x+vel.x*lead,y:point.y+vy*lead,z:point.z+vel.z*lead})
      }
      const u = m.thermal ? (g.target ? 1-Math.exp(-dt*(m.fighter?7.5:4)) : 0) :
        max(1 - Math.exp(-dt * 11), clamp((9 - next.dist) / 7, 0, 1))
      const x = m.dir.x + u * (next.x - m.dir.x)
      const y = m.dir.y + u * (next.y - m.dir.y)
      const z = m.dir.z + u * (next.z - m.dir.z)
      const length = hypot(x, y, z)
      if (length > .001) m.dir = { x: x/length, y: y/length, z: z/length }
    } else g.target = null
    const d = m.dir, travel = dt * (m.fighter?184:m.thermal?42:52)
    g.yaw = atan2(d.x, d.z)
    g.pitch = Math.asin(clamp(d.y, -1, 1))
    const { target: struck, end } = traceScene(pilot, g, d, travel, bodies, this.actors.filter(a=>a.vehicle!==g.source), null, this.poles)
    const blocked = hypot(distance(g, end), g.y - end.y) < travel - 1e-6
    Object.assign(g, end)
    if (!struck && !blocked && m.life > 0) return true
    const radius=m.fighter?4.2:m.thermal?2.4:4
    this.events.push({ type: 'burst', projectile: g.id, id: g.source, by: g.by, target: struck?.id ?? null, metal:!!struck?.seats,vx:d.x,vz:d.z,radius, ...end })
    if (!struck && !blocked) return false
    this.witnesses(g, 'blast')
    this.blastProps(g, radius, bodies, 1)
    // Process actors first: a destroyed hull may immediately unseat them.
    for (const a of [...this.actors, ...bodies]) {
      if (a === pilot || !a.hp) continue
      const point = lockPoint(a)
      const range = a === struck ? 0 : hypot(distance(g, point), g.y - point.y)
      if (range >= radius || (range && traceWall(along(g, d, -.06), bearing(g, point)) < range)) continue
      const damage = m.bike?bikeMissileDamage(range,radius)*(a.vehicle?38/110:1):
        (a.seats ? m.fighter?220:180 : a.vehicle ? 38 : 110) * (1 - range / radius)
      if (a.seats) {
        const before=vehicleHealth(a)
        this.dent(a,damage,pilot,g,a===struck?'heavy':'blast')
        confirmArmor(this,a,pilot,before)
      }
      else this.hurt(a, damage, pilot, a === struck ? g.yaw : angle(g, a), {cause:'bolt'})
      this.blastPush(g, a, 1 - range / radius)
    }
    return false
  }

  craftStep(v, bodies, dt) {
    const m = v._
    m.crash = down(m.crash, dt)
    v.cooldown = down(v.cooldown, dt)
    if(m.blastUntil>this.time)return
    if(v.destroyed&&!v.grounded&&m.impactY!=null){
      v.vy-=9.81*dt
      v.y=max(m.impactY,v.y+v.vy*dt)
      if(v.y===m.impactY){
        if(v.vy < -2)this.events.push({type:m.wetImpact?'splash':'crash',id:v.id,x:v.x,y:v.y,z:v.z,
          force:min(4,-v.vy*.15),speed:-v.vy,face:'bottom'})
        v.grounded=true
        v.vy=0
      }
    }
    if(v.summoned && !v.hp)return
    if (!v.summoned && (!v.hp || m.abandoned > 70 && !v.seats.some(Boolean))) {
      v.respawn = down(v.respawn, dt)
      if (v.respawn) return
      const home = parkedCraft(m.home, m.index)
      if (blockedByWall(home, craftStats[v.kind], null, airBounds) ||
          bodies.some(u => u !== v && carsTouch(home, u)) ||
          this.actors.some(a => a.hp && !a.vehicle && abs(a.y - home.y) < 2 && contact(home, a, radius(a) + .6))) return
      Object.assign(v, home,{punctures:0,lightsBroken:0,park:false,destroyed:false,warningSmoke:false,depleted:false,ignition:true,boost:0})
      return
    }
    const driver = this.find(v.seats[0])
    if (!v.seats.some(Boolean)) {
      if (m.owner) m.abandoned += dt
      if (!v.rpm && !v.speed && !v.lateral && !v.spin && v.grounded) {
        if (v.target) this.flightLock(v, null, bodies, dt)
        return
      }
    } else m.abandoned = 0
    const crash = (speed, other, landing, building,normal) => {
      // Only the incoming component normal to a facade counts, never tangential speed.
      if(building&&this.facadeStrike(v,driver,speed,normal))return
      if (landing && v.hp) {
        const { part, damage, gear, x, y, z } = landing
        this.events.push({ type:'crash', id:v.id, landing:landing.landing, part, speed, damage, gear,
          face:landing.landing==='scrape'?'scrape':'bottom', x, y, z })
        if (damage) this.dent(v, damage, null)
        return
      }
      if (m.crash || speed < 4 || !v.hp) return
      m.crash = .5
      this.events.push({ type: 'crash', id: v.id, other: other?.id, face: 'front', speed, ...eyes(v, .65) })
      if (other?.hp) this.dent(other, speed * 2, driver,undefined,'collision')
      this.dent(v, speed * 2.2, driver,undefined,'collision')
    }
    const command = v.expired?{crouch:true,z:0,brake:true}:recoveryInput(this, v, driver)
    if(driver&&(!helicopter(v.kind)||v.rpm>=1)&&nitrous(v.kind)&&command?.nitro&&!v.boostHeld&&(v.charge??1)>=1&&!command.brake&&
       (v.kind!=='skycar'||v.deploy>=.99)){
      this.events.push({type:'nitro',id:driver.id,...eyes(v,0)})
    }
    navigate(v, command, dt, bodies, crash, prev => {
      if (!marine(v.kind) && v.y < 7) {
        const pole = this.poleContact(v)
        if (!v.hp) return false
        if (pole) {
          const speed = hypot(v.speed, v.lateral, v.vy)
          Object.assign(v, prev, { speed: 0, lateral: 0, vy: 0 })
          crash(speed)
          return false
        }
      }
      for (const a of this.actors) {
        if(a.role){
          if(!bumpWalker(this,v,a,driver)){
            Object.assign(v,prev,{speed:0,lateral:0,vy:0})
            return false
          }
          continue
        }
        if (!a.hp || a.vehicle || a.transfer?.id===v.id || a.y >= v.y + craftStats[v.kind].height || a.y + 1.65 <= v.y ||
            abs(v.x - a.x) > walkerReach(v) || abs(v.z - a.z) > walkerReach(v)) continue
        const push = contact(v, a, radius(a))
        if (!push) continue
        const speed = hypot(v.speed, v.lateral, v.vy)
        if (!a.hit && speed > 3) this.hurt(a, speed * 6, driver, atan2(push.x,push.z), {cause:'vehicle'})
        if (a.hp && !moveBody(a, push.x, push.z, radius(a),1.75,this.poles)) {
          Object.assign(v, prev, { speed: 0, lateral: 0, vy: 0 })
          return false
        }
      }
      return true
    },this.poles,hit=>this.poleContact(v,false,hit))
    if (!v.hp) return
    if(v.kind==='yacht')v.deck=stepDeck(v,id=>this.find(id)?._.input,dt)
    for (const [seat, id] of v.seats.entries()) {
      const a = this.find(id)
      if (!a||a.transfer?.out) continue
      Object.assign(a, seatPose(v, seat), { speed: v.speed, steer: v.steer })
      if (a.action === 'enter' && a.age < .38 || a.action === 'hurt' && a.hit > .14) continue
      action(a,deckPose(v,seat)?'walk':riding(v.kind)?'ride':'drive')
    }
    if (guided(v.kind)) this.flightLock(v, driver, bodies, dt)
  }

  walk(a, dx, dz) {
    return walkBody(a, dx, dz, this.actors, this.mobile ?? this.vehicles.concat(this.craft),null,this.poles)
  }

  playerStep(p, dt) {
    const m = p._
    if (p.combo && this.time - m.lastPunch >= .85) p.combo = 0
    if (!p.transfer && this.time - m.last > .6) {m.input = {}; m.walkPhase=null}
    for (const key of ['dodge', 'counter', 'stun', 'lock', 'heat', 'recent', 'crimeDelay']) m[key] = down(m[key] || 0, dt)
    if (!m.heat && p.wanted) {
      p.wanted--
      m.heat = 7
    }
    p.protect = down(p.protect, dt)
    if(parkStep(this,p))return
    p.exitConfirm = down(p.exitConfirm, dt)
    p.jam = down(p.jam, dt)
    p.jamCooldown = down(p.jamCooldown, dt)
    if(p.webbed)p.webbed=p.hp&&!p.vehicle?down(p.webbed,dt):0
    p.rollLeft=m.dodge;p.rollYaw=m.roll??0
    if(p.transfer)return
    if(m.buffer){
      const {op,value,until}=m.buffer
      if(this.time>until||p.vehicle||p.bail||p.webbed||p.parachute||p.swimming)m.buffer=null
      else if(!m.stun&&!m.dodge&&(op!=='dodge'||!p.airborne&&!m.cooldown))this.act(p.id,op,value)
    }
    const tail=strideSlice(p,dt)
    if (p.bail) return this.bailStep(p, dt)
    if (p.vehicle&&!p.rideGun) {
      p.walkX=p.walkZ=p.grace=0
      m.press = m.jump = null
      return
    }
    if (!p.vehicle&&specialMovement(this, p, dt)) return
    if(!p.reload&&!m.dodge&&isGun(p.weapon)){
      const mag=p.inventory[p.weapon]
      if(mag?.ammo===0&&mag.reserve>0)p.reloadSpan=p.reload=reloadDuration(p.weapon,mag)
    } else if (p.reload) {
      const k=p.weapon,w=weapons[k],mag=p.inventory[k]
      const before=pendingLoads(k,p.reload)
      p.reload = down(p.reload, dt)
      const completed=before-pendingLoads(k,p.reload)
      if (completed) {
        const amt=min(mag.reserve,w.clip-mag.ammo,w.individual?completed:w.clip)
        mag.ammo += amt
        mag.reserve -= amt
        if (!mag.reserve || mag.ammo === w.clip) p.reload = 0
      }
    }
    const i = m.input
    if(p.vehicle){
      p.aim=!!i.aim
      if(!m.cooldown&&(m.press||i.fire)){
        this.attack(p,m.press||i)
        if(m.cooldown)m.cooldown=down(m.cooldown,m.carry||0)
        if(m.recent===4)this.witnesses(p)
      }
      m.press=m.jump=null
      return
    }
    m.touchdown=0
    const descent=p.airborne?-p.vy:0
    const run = movePlayer(p, i, dt, this.actors, this.mobile ?? this.vehicles.concat(this.craft), m, this.poles,tail)
    // Retain a fresh downward-phase press through contact, never through
    // takeoff. Neither a held key nor a late packet can extend its deadline.
    m.jump=!!m.jump&&this.time<=m.jumpUntil+1e-8&&(!!m.dodge||!!m.stun||descent>0&&p.vy<=0)
    if(!p.airborne&&p.y<=water[0].y&&submerged(p.x,p.z,p.y)){
      cancelThrow(p)
      return enterWater(this,p,.78+descent*.1+p.speed*.04)
    }
    if (m.touchdown && !p.airborne) {
      this.fallImpact(p,m.touchdown)
      if(!p.hp||p.bail)return
    }
    if (p.airborne) m.dodge = 0
    if (isThrowable(p.weapon)) {
      const slot = p.inventory[p.weapon]
      if (!slot.ammo && slot.reserve && (p.action !== 'throw' || p.age >= .46)) {
        slot.ammo = 1
        slot.reserve--
      }
      if (m.stun || m.dodge) cancelThrow(p)
      else if (i.aim && !m.cancelAim && slot.ammo && !m.cooldown && !m.press?.fire) {
        p.primed = true
        p.charge += dt/.8
        if (p.charge > 1 - 1e-8) p.charge = 1
      } else if (p.primed && !m.press?.fire) cancelThrow(p, true)
    }
    if (!m.cooldown && (m.press || i.fire || i.heavy)) {
      // At 30 Hz two rotary rounds can fall in the same step. Run the full
      // validation, ray, ammo, heat and event path for each. Never replay a
      // rejected shot, a released trigger or a click buffered across a tick.
      let spare=m.carry
      this.attack(p, m.press || i)
      while (spare>0 && m.cooldown>0) {
        const interval=m.cooldown
        m.cooldown=down(interval,spare)
        if(m.cooldown || !i.fire || m.press)break
        const rotary=p.weapon===19&&p.inventory[19]?.ammo&&!p.overheat
        if(!rotary&&!isMelee(p.weapon))break
        spare-=interval
        this.attack(p,i)
      }
    }
    // Alert witnesses only after all pellets have been tested against the visible poses.
    if (m.recent === 4 && !isMelee(p.weapon)) this.witnesses(p)
    const waiting=max(m.dodge,m.cooldown,m.stun,p.reload||0)
    if(i.fire||i.heavy||!waiting||waiting>.145||this.time>=m.pressUntil||isThrowable(p.weapon)||m.lastShotAt===this.time)m.press=null
    if(m.dodge)return action(p,'dodge')
    if (p.primed) return action(p, 'prime')
    if (p.action === 'throw' && p.age < .46 || p.action === 'cancel' && p.age < .28) return
    if (['punch', 'heavy', 'shoot', 'exit'].includes(p.action) && p.age < .26) return
    action(p, m.stun || p.hit > .24 ? 'hurt' : m.dodge ? 'dodge' : p.airborne ? 'jump' : p.reload ? 'reload' :
      p.aim && isMelee(p.weapon) ? 'block' : p.crouch ? 'crouch' : run ? 'run' : p.speed ? 'walk' : p.aim ? 'aim' : 'idle')
  }

  moveNpc(n, heading, speed, dt, name) {
    const m = n._
    if (m.turn > 0 && name !== 'flee') {
      heading = m.detour
      m.turn -= dt
      name = 'sidestep'
      speed = 1.8
    }
    const side = name === 'sidestep'
    if (side) n.side = Math.sign(sin(heading - n.yaw)) || 1
    else n.yaw = wrap(n.yaw + clamp(wrap(heading - n.yaw), -dt * 11, dt * 11))
    const travel = side ? heading : n.yaw
    // Face a new route before stepping. In particular a fleeing actor must
    // not run into the threat during its about-face.
    if (!side && cos(travel - heading) < .48) {
      n.speed = 0
      action(n, m.fear ? 'scared' : 'idle')
      return
    }
    const x = n.x, z = n.z
    if (!this.walk(n, sin(travel) * speed * dt, cos(travel) * speed * dt) ||
        (n.x-x)*sin(travel)+(n.z-z)*cos(travel) < .47 * speed * dt) {
      // Probe both shoulders, favouring pavement over parked vehicles and
      // the kerb. Repeating a blind left/right choice traps a crowd at a pole.
      m.turn = 0
      let score = -Infinity
      const p = { x:n.x, z:n.z, y:n.y, yaw:heading }
      for (const turn of [1.22,-1.22,1.76,-1.76,2.58,-2.58]) {
        p.yaw = heading + turn
        const q = directed(p,.48)
        if (!this.free(n,q)) continue
        const sidewalk = min(abs(q.x-grid(q.x)),abs(q.z-grid(q.z)))
        const value = min(sidewalk,8.3) + .55 * cos(turn) + (this.free(n,directed(p,.95)) ? .65 : 0)
        if (value > score) {
          m.detour = wrap(p.yaw)
          m.turn = .46
          score = value
        }
      }
      m.planAt = 0
      n.speed = 0
      name = m.fear ? 'scared' : 'idle'
    } else n.speed = Math.round(min(speed, hypot(n.x-x,n.z-z) / dt) * 100) / 100
    n.y = ground(n.x, n.z, n.y)
    const step = crossing(n.x,n.z,radius(n),this.poles,n.y)
    if (Number.isFinite(step)) n.y = max(n.y,step)
    action(n, name)
  }

  evade(n, dt) {
    const m = n._, threat = m.threat
    if (m.wait) {
      n.yaw = wrap(n.yaw + clamp(wrap(angle(n, threat)-n.yaw), -dt * 9, dt * 9))
      action(n, 'scared')
      return
    }
    if (this.time >= m.planAt) {
      const away = angle(threat, n), biased = n.variant % 2 ? 1 : -1
      let best = -Infinity
      m.escape = null
      // Probe actual body clearance, not just a centre ray. Prefer shelter
      // and a clear pavement over dashing into a moving traffic lane.
      for (const delta of [0,.54,-.54,1.08,-1.08,1.58,-1.58,2.18,-2.18,PI]) {
        const yaw = away + delta * biased
        const p = { x: n.x, z: n.z, y: n.y, yaw }
        let length = 0
        for (let i = 1; i <= 6; i++) {
          const q = directed(p, i * .58)
          if (!this.free(n, q)) break
          length = i * .58
        }
        if (!length) continue
        const q = directed(p, length)
        const lane = min(abs(q.x-grid(q.x)), abs(q.z-grid(q.z))) < 6
        const cover = !this.seesDanger(q, threat)
        const score = length * (1 + .61 * cos(delta)) + (cover ? 2 : 0) - (lane ? 1.5 : 0) +
          (m.escapeYaw == null ? 0 : cos(m.escapeYaw - yaw) * .42)
        if (score > best) {
          best = score
          m.escape = yaw
        }
      }
      m.escapeYaw = m.escape
      m.planAt = this.time + .32 + (n.variant % 3) * .035
    }
    const shelter = m.fear < 1.2 || (distance(n, threat) > 6 && !this.seesDanger(n, threat))
    if (m.escape == null || shelter) {
      n.intent = 'shelter'
      action(n, n.action==='flee'||n.action==='brake'&&n.age<.34?'brake':m.fear<.72?'recover':'cover')
      n.look = clamp(wrap(angle(n, threat) - n.yaw), -.6, .6)
    } else {
      n.intent = 'escape'
      this.moveNpc(n, m.escape, min(4.4 + .16 * (n.variant % 4), m.fear * 2.2), dt, 'flee')
    }
  }

  // Each crossing connects actual corners of neighbouring sidewalk loops.
  // Cars already committed at yellow have priority before the pedestrian enters.
  crosswalk(n, dt) {
    const m = n._, c = m.crossing
    const d = distance(n, c.lane)
    // The final metre lies on the far pavement. Waiting pedestrians may
    // occupy the marker, so release the lane once the entire body is clear.
    const remaining = (c.goal.x-n.x) * sin(c.yaw) + (c.goal.z-n.z) * cos(c.yaw)
    if (remaining < 1.18 || !c.started && this.time > c.until) {
      if (c.started) {
        m.path = c.path
        m.next = (c.path.indexOf(c.goal) + 1) % c.path.length
      }
      m.crossing = null
      m.nextCross = this.time + 18
      m.walkTime = 5
      n.intent = ''
      return
    }
    const yaw = angle(n, c.lane)
    const light = signalAt(this.time, c.x, c.z)
    if (!c.started) {
      const conflict = this.vehicles.some(v => abs(v.y-n.y) < 1.6 && abs(v.speed) > 2 &&
        distance(v,c) < 14 && cos(angle(v,c)-v.yaw) > .1)
      if (!light.walk || light.remaining < d / 2.78 + .55 || conflict ||
          !this.free(n,directed({...n,yaw},.9))) {
        n.intent = 'wait'
        n.yaw = wrap(n.yaw + clamp(wrap(yaw-n.yaw), -dt * 5, dt * 5))
        n.look = Math.round(sin(n.age * 2.2) * 5) * .11
        action(n, n.variant % 2 ? 'tilt' : 'cross')
        return
      }
      c.started = true
      m.turn = 0
    }
    n.intent = 'cross'
    const heading = d > 2 ? angle(n,{x:n.x+sin(c.yaw)*1.5+(c.lane.x-n.x)*abs(cos(c.yaw)),
      z:n.z+cos(c.yaw)*1.5+(c.lane.z-n.z)*abs(sin(c.yaw))}) : yaw
    const speed = light.walk ? clamp(d / max(.1,light.remaining-.2),2.78,3.9) : 3.9
    this.moveNpc(n, heading, speed, dt, speed > 3.15 ? 'run' : 'jog')
  }

  crossingFrom(n, corner) {
    const x = grid(corner.x), z = grid(corner.z)
    if (abs(abs(x-corner.x)-8.3) > .01 || abs(abs(z-corner.z)-8.3) > .01) return
    for (const path of walks) for (const goal of path) {
      if (abs(distance(corner,goal)-16.6) > .01) continue
      // Don't send a pedestrian through parked cars, dividers or a delivery bay.
      const yaw = angle(corner,goal)
      const route = { ...directed({ ...corner,yaw,y:n.y },0,.58), yaw }
      let safe = true
      for (let i = 1; i < 24; i++) {
        const q = directed(route, i * .69)
        if (!moveBody(q, 0, 0, .46, 1.55, this.poles) ||
            this.vehicles.some(v => !v._.path && abs(v.y-q.y) < 1.6 && contact(v,q,.55))) {
          safe = false
          break
        }
      }
      if (safe) return { x, z, goal, path, yaw, lane: directed(route,16.6), until: this.time + 29 }
    }
  }

  shopping(n, dt) {
    const m = n._, seller = this.find(m.visit), stall = seller?._.stall
    if (!seller?.hp || seller._.fear || !businessOpen(stall.id, this.time) ||
        this.time - m.joined > 16 || (m.paid && this.time >= m.paid)) {
      m.paid = m.visit = null
      m.shopAt = this.time + 32
      m.walkTime = 6
      n.intent = ''
      return
    }
    let ahead = 0
    for (const other of this.npcs) if (other !== n && other.hp && other._.visit === m.visit &&
        (other._.joined < m.joined || other._.joined === m.joined && other.id < n.id)) ahead++
    const goal = { x: stall.customer.x + 1.16 * ahead, z: stall.customer.z }
    n.intent = ahead ? 'queue' : n.job==='courier' ? 'collect' : 'shop'
    if (distance(n, goal) > .25) {
      this.moveNpc(n, angle(n, goal), 1.45, dt, 'walk')
      return
    }
    n.yaw = angle(n,seller)
    if (ahead) {
      action(n, n.variant % 2 ? 'chin' : 'cross')
    } else if (!m.paid) {
      m.paid = this.time + 2.2
      action(n, 'wave')
      action(seller, 'trade', true)
      this.voice(n, 'chat')
    } else if (this.time > m.paid - 1) {
      n.carry = stall.id==='coffee'||stall.id==='herbs'?'drink':'bag'
      m.carryUntil = this.time + (n.job==='courier'?23:14)
      action(n, 'cheer')
    }
  }

  unseat(n) {
    const { x, z } = n._.bench
    for (const dx of [0, 1, -1, 1.7, -1.7]) {
      const dest = { x: x + dx, y: ground(x + dx, z + 1), z: z + 1 }
      if (this.free(n, dest)) {
        Object.assign(n, dest)
        break
      }
    }
    n._.restAfter = this.time + 45
  }

  rainStop(n, dt) {
    const m=n._
    if (this.weather.rain<.22 || m.roof && m.until<=this.time) {
      if (m.roof) m.shelterAt=this.time+29
      m.roof=null
      return false
    }
    if (!m.roof && this.time>=(m.shelterAt||0)) {
      m.shelterAt = this.time + 1.2 + n.variant%3*.19
      m.roof = nearest(n,shelterSpots,6.8,q=>clear(n,q) && this.free(n,q) &&
        !this.npcs.some(o=>o._.roof===q))
      m.until = this.time+6.8+n.variant%3
    }
    if (!m.roof) return false
    n.intent='rain'
    if (distance(n,m.roof)>.27) this.moveNpc(n,angle(n,m.roof),1.93,dt,'jog')
    else {
      n.yaw=m.roof.yaw
      action(n,n.variant%2?'cross':'chin')
    }
    return true
  }

  observe(n, dt) {
    const m=n._
    // Select a small number of witnesses. They can look from the pavement
    // but must leave room for pedestrians and never enter a live road.
    if(!m.focus && this.time>=(m.observeAt||0)) {
      m.observeAt=this.time+.36+n.variant%4*.07
      const friend=this.find(m.partner || m.friend)
      const helped=friend && !friend.vehicle && (!friend.hp || friend.hit || friend._.stun) &&
        distance(n,friend)<6 && clear(n,friend)
      const wreck=helped?null:nearest(n,this.vehicles,10,v=>(v._.crash || v.roll || !v.hp) &&
        abs(v.speed)<1.5 && clear(n,v) && !this.npcs.some(a=>a._.focus===v))
      if (!helped && !wreck) return false
      m.focus = helped ? friend : wreck
      m.focusUntil = this.time+(helped?2.45:1.6)+n.variant%4*.17
      m.observeAt = this.time+14
      if (helped) this.voice(n,'panic')
    }
    const q=m.focus
    if(!q) return false
    const care=!!q.role
    if(this.time>=m.focusUntil || !clear(n,q) || abs(q.speed)>2.4 ||
      min(abs(n.x-grid(n.x)),abs(n.z-grid(n.z)))<6.8) {
      m.focus=null
      return false
    }
    n.intent=care?'care':'watch'
    n.look=clamp(wrap(angle(n,q)-n.yaw),-.59,.59)
    n.yaw=wrap(n.yaw+clamp(wrap(angle(n,q)-n.yaw),-dt*4,dt*4))
    const next=directed(n,.46)
    if(care && distance(n,q)>1.5 && this.free(n,next) &&
      min(abs(next.x-grid(next.x)),abs(next.z-grid(next.z)))>6.8) this.moveNpc(n,angle(n,q),1.41,dt,'walk')
    else action(n,care?'check':'chin')
    return true
  }

  patrol(n, dt) {
    const m = n._
    n.intent = ''
    if (n.action === 'chair') {
      n.intent = 'rest'
      if (n.age < 3.6) return
      this.unseat(n)
      action(n, 'idle')
    }
    if (m.crossing) return this.crosswalk(n, dt)
    if (m.visit) return this.shopping(n, dt)
    if (n.role==='ped' && this.observe(n,dt)) return
    const near = nearest(n, this.players.values(), 5, p => p.hp && clear(n, p))
    n.look = near ? clamp(wrap(angle(n, near) - n.yaw), -.6, .6) : 0
    const watching=near && !near.vehicle && abs(wrap(angle(near,n)-near.yaw))<.17 &&
      abs((near.pitch || 0)-atan2(n.y-near.y-.15,distance(n,near)))<.32
    m.watched=watching ? (m.watched||0)+dt : 0
    if (!cop(n) && m.watched>.67 && this.time>=(m.shyAt||0)) {
      m.shyAt=this.time+7
      m.wait=1.45
      n.intent='noticed'
      action(n,['cheeks','wave','tilt','point'][n.variant%4])
    } else if (!cop(n) && near && (near.action === 'jump' || near.action === 'dodge') && (!m.laughed || this.time > m.laughed + 6)) {
      m.laughed = this.time
      m.greeting = true
      m.wait = 2.4
      action(n, n.variant % 2 ? 'laugh' : 'point')
    } else if (near && !m.greeting && !cop(n)) {
      m.greeting = true
      m.greetAt = this.time
      m.wait = 2.1
      action(n, ['tilt', 'wave', 'chin', 'belly'][n.variant % 4])
      if (n.action === 'wave') this.voice(n, 'greet')
    } else if (!near) m.greeting = false
    if (m.wait > 0) {
      if (m.watched>.67 && this.time<m.shyAt-5.56) n.intent='noticed'
      if (near && this.time>=(m.greetAt||0)+.12) n.yaw = wrap(n.yaw + clamp(wrap(angle(n, near) - n.yaw), -dt * 3, dt * 3))
      return
    }
    if (m.partner) {
      const a = this.find(m.partner), d = a ? distance(n,a) : Infinity
      if (d > 5 || !a.hp || a._.fear || a._.crossing || this.time > m.partUntil || !clear(n,a)) m.partner = null
      else {
        n.intent = 'pair'
        if (d > 1.18 && (d > 1.55 || a.speed > 0)) this.moveNpc(n, angle(n,a), clamp(a.speed + (d-1.46)*2,.3,2.55), dt, 'walk')
        else {
          n.look = clamp(wrap(angle(n,a)-n.yaw), -.58, .58)
          action(n, a.speed ? 'idle' : 'tilt')
        }
        return
      }
    }
    if (n.role==='ped' && n.variant%3!==1 && this.rainStop(n,dt)) return
    if (n.role === 'ped' && this.time >= (m.shopAt || 1)) {
      m.shopAt = this.time + 1 + (n.variant % 3) * .4
      const seller = nearest(n, this.npcs, 5, a => a._.stall && a.hp && !a._.fear &&
        businessOpen(a._.stall.id,this.time) && clear(n, { ...a._.stall.customer, y: 0 }) &&
        abs(n.z-a._.stall.customer.z) < 1.2)
      if (seller) {
        m.visit = seller.id
        m.joined = this.time
        return this.shopping(n,dt)
      }
    }
    if (m.bench && this.time > (m.restAfter || 2)) {
      const approach = { x: m.bench.x, y: 0, z: m.bench.z + 1 }
      const d = distance(n, approach)
      if (d < 6 && clear(n, approach) && this.free(n, approach)) {
        if (d > .39) this.moveNpc(n, angle(n, approach), 1.24, dt, 'walk')
        else {
          Object.assign(n, m.bench)
          action(n, 'chair')
        }
        return
      }
    }
    if (!cop(n) && m.walkTime <= 0) {
      action(n, idle[m.cycle++ % idle.length])
      const {rush,lull}=this.weather
      m.wait = n.action === 'jump' ? .65 : 2.4 + 3.7*lull - 1.28*rush
      m.walkTime = 3 + m.cycle % 5 + rush*3 - lull
      const friend = nearest(n, this.npcs, 2.6, a => a !== n && a.role === 'ped' && a.action === 'walk' &&
        !a.intent && !a._.partner && !a._.fear && a._.path === m.path && clear(n, a))
      if (friend) {
        n.yaw = angle(n, friend)
        friend.yaw = angle(friend, n)
        friend._.wait = m.wait = 2
        action(n, 'chat')
        action(friend, n.variant%2?'chat':'laugh')
        friend._.friend = n.id
        m.friend = friend.id
        friend._.partner = n.id
        friend._.partUntil = this.time + 9
        this.voice(n,'chat')
      }
      return
    }
    let goal = m.path[m.next]
    if (distance(n, goal) < .47) {
      m.next = (m.next + 1) % m.path.length
      if (n.role === 'ped' && this.time >= (m.nextCross || 0) && (m.cycle + n.variant) % 3 !== 2 &&
          !this.npcs.some(a => a !== n && a._.crossing && distance(a, n) < 2.1)) {
        m.crossing = this.crossingFrom(n, goal)
        if (m.crossing) return this.crosswalk(n, dt)
      }
      goal = m.path[m.next]
    }
    m.walkTime -= dt
    const runner = n.variant >= 24 && n.variant < 36, office = n.variant >= 12 && n.variant < 24
    const jog = !cop(n) && (runner && m.cycle % 3 || m.cycle % 5 === 2 || this.weather.rain > .56 && office || n.job==='courier'&&n.carry)
    const pace = 1.12 + (office ? .38 : n.variant >= 36 ? -.09 : 0) + .054 * (n.variant % 5) +
      this.weather.rain * .24 + this.weather.rush*(office?.43:.17) - this.weather.lull*.11
    this.moveNpc(n, angle(n, goal), jog ? 2.55 : cop(n) ? 1.68 : pace, dt, jog ? 'jog' : 'walk')
  }

  police(n, dt) {
    const m = n._
    const wanted = nearest(n, this.players.values(), 75, p => p.hp && p.dispatch > 0)
    if (!wanted) {
      m.lastSeen = null
      m.suspect = null
      return false
    }
    const visible = clear(n, wanted, 1.13, 1)
    if (visible) {
      m.lastSeen = { x: wanted.x, z: wanted.z }
      wanted._.heat = max(wanted._.heat, 3)
      if (m.suspect !== wanted.id) {
        m.suspect = wanted.id
        m.cooldown = .65
        action(n, 'angry')
      }
    }
    const dest = m.lastSeen || wanted
    const heading = angle(n, dest)
    const d = distance(n, dest)
    if (!visible || d > 18 + wanted.wanted * 1.4) {
      if (d < 1) {
        m.lastSeen = null
        action(n, 'idle')
        n.look = sin(n.age * 4) * .6
      } else this.moveNpc(n, heading, 4.1 + wanted.wanted * .45, dt, 'run')
      return true
    }
    n.yaw = heading
    if (m.cooldown) {
      if (n.action === 'punch') {
        if (n.age < .28) return true
        action(n, 'aim')
      }
      if ((n.action === 'shoot' || n.action === 'angry') && n.age < .2) return true
      if (n.action === 'angry') {
        action(n, 'warn')
        this.voice(n,'warn')
      }
      if (n.action === 'warn') {
        if (n.age < .24) return true
        action(n, 'aim')
      }
      if (n.action === 'aim') return true
      if (m.shots === 0) {
        action(n, 'reload')
      } else if (m.cooldown > .45 && d > 7) {
        const cover = nearest(n, this.vehicles, 5)
        if (cover && distance(n, cover) > 1.85) this.moveNpc(n, angle(n, cover), 2.1, dt, 'run')
        else action(n, 'cover')
      } else action(n, 'aim')
      return true
    }
    const origin = eyes(n, 1.13)
    const pitch = atan2(wanted.y + (wanted.crouch ? .65 : .98) - origin.y, d)
    const dir = direction(heading + sin(m.shots * 13) * .027, pitch)
    const { target, end, part } = this.trace(n, origin, dir, 35)
    if (target && target !== wanted && target.id !== wanted.vehicle) {
      this.moveNpc(n, heading + PI / 2, 1.8, dt, 'sidestep')
      return true
    }
    if (target === wanted && !wanted.vehicle && d < 1.7) {
      action(n, 'punch', true)
      this.shot(n, 0, origin, end, target)
      this.hurt(wanted, n.role === 'swat' ? 16 : 10, n, atan2(dir.x, dir.z), { weapon: 0, point: end, part, heavy: false })
      m.cooldown = .85
      return true
    }
    action(n, 'shoot', true)
    const glass=this.shot(n, 2, origin, end, target)
    if (target === wanted) this.hurt(wanted, (n.role === 'swat' ? 12 : 7)*glass, n, atan2(dir.x, dir.z), { weapon: 2, point: end, part })
    else if (target?.seats && wanted.vehicle === target.id) this.dent(target, 14, n,undefined,'bullet')
    m.shots = (m.shots + 1) % 6
    m.cooldown = !m.shots ? 1.8/reloadSpeed : n.role === 'swat' ? .68 : 1.18
    return true
  }

  staffStep(n, dt) {
    const m = n._, s = m.stall || this.shops.find(shop => shop.clerk === n.id) || m.home
    const homeYaw = m.stall?.yaw ?? 0
    if (s.robber || m.fear) {
      n.intent = 'shelter'
      n.yaw = homeYaw
      const sideways = m.stall && s.side < 0
      const dx = sideways ? dt * (n.variant % 2 ? 1.5 : -1.5) : 0
      if (m.fear && distance(n,s) < (m.stall ? 1.1 : 1.6) && this.walk(n, dx, sideways ? 0 : -dt * 1.7)) {
        n.speed = 1.7
        n.side = -Math.sign(dx)
        action(n, sideways ? 'sidestep' : 'back')
      } else action(n, 'scared')
      return
    }
    if (distance(n, s) > .1) {
      n.intent = 'return'
      this.moveNpc(n, angle(n, s), 1.4, dt, 'walk')
      return
    }
    n.yaw = homeYaw
    if (!businessOpen(s.id, this.time)) {
      n.intent = 'closed'
      action(n, 'chin')
    } else if (n.action === 'trade' && n.age <= 1.6) {
      if (n.intent !== 'trade') this.voice(n,'thanks')
      n.intent = 'trade'
    } else {
      const customer = nearest(n, this.players.values(), 3.3, p => p.hp && !p.vehicle && clear(n,p))
      if (customer && n.intent !== 'greet') this.voice(n, 'greet')
      n.intent = customer ? 'greet' : 'work'
      n.look = customer ? clamp(wrap(angle(n, customer) - n.yaw), -.56, .56) : 0
      const shelf = (this.time+n.variant*1.67)%19
      action(n, customer ? 'wave' : n.role === 'dealer' ? 'cross' : shelf>4.1 && shelf<5.9 ? 'stock' :
        (this.time + n.variant) % 9 < 1.2 ? 'register' : 'idle')
    }
  }

  resetNpc(n) {
    if(n._.trip)Object.assign(n._.trip,{stop:null,serving:0,exit:0})
    Object.assign(n, { intent:'', look:0, gaze:0, brace:0, steer:0, braking:0, carry:null, umbrella:false })
    Object.assign(n._, { alert:null, crossing:null, visit:null, paid:null, partner:null, startle:0,
      escapeYaw:null, threat:null, greeting:false, suspect:null, lastSeen:null, stun:0, planAt:0,
      watched:0, focus:null, roof:null, delayedLook:0, stumble:0 })
    if (!n._.car && n._.homePath) n._.path = n._.homePath
  }

  // Personal space is a steering preference, never a larger hitbox.
  spacePedestrian(n,dt){
    const m=n._
    if(n.jostle)n.jostle=down(n.jostle,dt)
    if(!n.hp||n.vehicle||n.webbed||m.stun||m.fear||m.worksite||m.trip||m.visit||m.partner||
       m.crossing?.started||n.action==='chair'||n.action==='stand'||n.action==='exit')return
    const index=(i,j)=>i*65536+j
    const grid=this.pedGrid??=new Map()
    if(this.spacingAt!==this.time){
      grid.clear()
      this.spacingAt=this.time
      for(const a of this.actors){
        if(a._?.asleep||a.vehicle||!a.hp||a.role&&a.role!=='ped')continue
        const key=index(Math.floor(a.x/2),Math.floor(a.z/2))
        if(!grid.has(key))grid.set(key,[])
        grid.get(key).push(a)
      }
    }
    const col=Math.floor(n.x/2),row=Math.floor(n.z/2)
    let x=0,z=0
    for(let i=col-1;i<=col+1;i++)for(let j=row-1;j<=row+1;j++){
      const neighbours=grid.get(index(i,j))
      if(!neighbours)continue
      for(const a of neighbours){
        if(n===a||abs(a.y-n.y)>.65)continue
        const dx=n.x-a.x,dz=n.z-a.z,d=Math.hypot(dx,dz)
        const gap=(n.umbrella?.95:.55)+(a.umbrella?.95:.55)
        if(d>=gap||!clear(n,a))continue
        const push=(gap-d)*2.6
        x+=d?push*dx/d:(n.id>a.id?push:-push)
        z+=d?push*dz/d:0
        if(!a.role&&d<1.05&&a.speed>5&&(a.walkX*dx+a.walkZ*dz)>0&&!(m.excuseAt>this.time)){
          n.jostle=.75
          m.excuseAt=this.time+2
          m.leanSide=(a.walkZ*dx-a.walkX*dz>=0?1:-1)
        }
      }
    }
    if(n.jostle>.45){
      x+=m.leanSide*cos(n.yaw)*1.2
      z-=m.leanSide*sin(n.yaw)*1.2
    }
    const c=m.crossing
    if(c){
      // Only move parallel to the kerb while waiting at a red light.
      const sx=cos(c.yaw),sz=-sin(c.yaw)
      c.line??=n.x*sx+n.z*sz+((n.variant%5)-2)*.31
      const side=x*sx+z*sz+clamp(c.line-n.x*sx-n.z*sz,-.45,.45)
      x=side*sx;z=side*sz
    }
    const mag=Math.hypot(x,z)
    if(mag<.025)return
    const k=dt*min(1,(n.jostle>.45?1.65:.85)/mag)
    if(abs(ground(n.x+x*k,n.z+z*k,n.y)-n.y)<.18)this.walk(n,x*k,z*k)
  }

  npcStep(n, dt) {
    if(n.dragged)return
    const m = n._
    const prior=n.look
    this.npcTask(n,dt)
    // The server sends the immediate eye target and the slower neck angle.
    // Thus clients looking at the same head also aim at its current hitbox.
    n.gaze=Math.round(n.look*20)/20 || 0
    n.look=Math.round((prior+clamp((m.delayedLook||0)-prior,-dt*2.6,dt*2.6))*100)/100 || 0
    m.delayedLook=n.gaze
    if (n.role==='ped') {
      if (n.carry && this.time>m.carryUntil) n.carry=null
      n.umbrella=!m.fear&&!n.vehicle&&this.weather.rain>.27+.067*(n.variant%5)&&!m.trip?.sheltered&&!covered(n)
      this.spacePedestrian(n,dt)
    }
  }

  npcTask(n, dt) {
    const m = n._
    if (this.weatherAt !== this.time) {
      this.weatherAt = this.time
      this.weather = cityTime(this.time)
    }
    if (m.alert?.at <= this.time) this.alarm(n, m.alert)
    if(n.webbed)n.webbed=n.hp&&!n.vehicle?down(n.webbed,dt):0
    if (m.stun) m.stun = down(m.stun, dt)
    m.wait = down(m.wait, dt)
    const recovering = m.fear > 0 && m.fear <= dt + 1e-9
    m.fear = down(m.fear, dt)
    n.speed = n.look = 0
    if (n.vehicle) {
      const v = this.vehicles.find(v => v.id === n.vehicle)
      if (!v) return
      m.startle = down(m.startle, dt)
      const shock = v._.crash || v.sinking || m.startle ? 1 : clamp((-v.accel - 5.8) / 8, 0, 1)
      if (shock > .62 && !(n.brace > .25) && n.seat) this.voice(n, 'panic')
      n.brace = max(shock, down(n.brace,dt * 1.9))
      n.look = n.seat ? n.brace ? -.45 : Math.round(.52 * sin(this.time * .86 + n.variant)*10) / 10 :
        v._.reason==='hail'?-.55:clamp(v.steer * .41,-.45,.45)
      n.intent = n.brace > .1 ? 'brace' : n.seat ? 'passenger' : v._.reason || 'drive'
      return
    }
    if (n.brace) n.brace = 0
    if (m.stun||n.webbed) return
    if (n.hit > .15 || (n.action === 'exit' && n.age < .3) || (n.action === 'stand' && n.age < .7)) return
    if (n.action === 'surprise' && n.age < .24) return
    if (cop(n) && this.police(n, dt)) return
    if (m.reserve) {
      if (distance(n, m.home) > .6) this.moveNpc(n, angle(n, m.home), 2.4, dt, 'jog')
      else action(n, 'idle')
      return
    }
    if (!cop(n) && !m.fear) {
      const threat = nearest(n, this.vehicles, 6, v => abs(v.speed) > 6 && abs(v.y-n.y) < 1.6 &&
        cos(angle(v,n)-v.yaw) * Math.sign(v.speed) > .87 && clear(v,n))
      if (threat) {
        this.alarm(n, threat)
        return
      }
    }
    if (recovering && !m.fear) {
      this.voice(n,'relief')
      if (m.path) m.next = m.path.indexOf(nearest(n,m.path,Infinity))
    }
    if(m.worksite)return behindCounter(this,n,dt,action)
    if(m.trip){
      if(m.fear){m.trip.stop=null;m.trip.serving=0;n.carry=null;return this.evade(n,dt)}
      return journey(this,n,dt,action)
    }
    if (n.role === 'clerk' || n.role === 'dealer' || n.role === 'vendor') return this.staffStep(n, dt)
    if (m.fear) return this.evade(n, dt)
    if(crewTask(this,n,action))return
    if (n.role==='ped' && (n.job==='airport'||n.job==='port') && !m.crossing) {
      const apron=n.job==='airport'
      const v=nearest(n,this.craft,apron?29:18,v=>v.hp&&v.y<n.y+12&&
        (apron?v.kind!=='boat':v.kind==='boat')&&v.seats[0]&&clear(n,v))
      if(v){
        if(distance(v,n)<7&&Math.abs(v.speed)>4){this.alarm(n,v);return}
        n.intent=apron?'marshal':'mooring'
        n.yaw=angle(n,v)
        action(n,apron?'wave':'stock')
        return
      }
    }
    if (n.role==='ped' && !m.crossing && n.action!=='chair') {
      if(n.action==='stumble') {
        if (n.age<.54) return
        action(n,'idle')
      }
      if(this.time>=(m.stumble||0) && nearest(n,this.players.values(),.87,p=>p.hp&&!p.vehicle &&
        abs(p.y-n.y)<1 && p.speed>2.6 && cos(p.yaw-angle(p,n))>.25)) {
        m.stumble=this.time+1.8
        action(n,'stumble')
        return
      }
    }
    if (n.action === 'flee') action(n, 'brake')
    if (n.action === 'brake' && n.age < .35) return
    if (m.car) {
      const v = this.vehicles.find(v => v.id === m.car)
      if (v?.hp && !v.roll && !v._.owner && !v.seats[m.seat] && abs(v.speed) < 1 && (!m.seat || v.seats[0])) {
        if (distance(n, v) < 3 && clear(n, v)) this.board(n, v, m.seat)
        else this.moveNpc(n, angle(n, v), 2.1, dt, 'jog')
        return
      }
    }
    this.patrol(n, dt)
  }

  // Probe an escape lane with the actual swept chassis before reversing.
  // Never pass a queued driver or back over a pedestrian to escape a jam.
  passBlockage(v, obstacle) {
    const m = v._, spec = vehicleStats[v.kind]
    const side = Math.sign((grid(v.x)-v.x)*cos(v.yaw) - (grid(v.z)-v.z)*sin(v.yaw)) || 1
    const free = (ahead,lateral) => {
      const p = { ...directed(v,ahead,lateral), yaw: v.yaw, kind: v.kind }
      if (blockedByWall(p,spec) || this.poleContact(p,true)) return false
      if (this.actors.some(a => a.hp && !a.vehicle && abs(a.y-v.y)<1.6 && contact(p,a,radius(a)+.4))) return false
      return !this.vehicles.some(u => u !== v && carsTouch(p,u)) && !this.craft.some(u => carsTouch(p,u))
    }
    for (const reverse of [1.9, .82]) for (const sign of [side,-side]) {
      const lateral = sign * (spec.w / 2 + fleetSpecs[obstacle.kind].w / 2 + 1.05)
      const end = distance(v,obstacle) + 3.9
      let ok = true
      for (let i = 0; i <= 12 && ok; i++) {
        const t = i / 12
        ok = free(-reverse*t,0) && free(-reverse + t*(reverse+.3),t*lateral) && free(.3+t*end,lateral)
      }
      if (!ok) continue
      m.detour = directed(v,.3,lateral)
      m.rejoin = directed(v,end,lateral)
      m.backing = reverse / 3
      m.jam = 0
      return
    }
  }

  trafficSpeed(v, driver, speed, dt, emergency) {
    const m = v._, spec = vehicleStats[v.kind]
    const sx = sin(v.yaw), sz = cos(v.yaw), horizontal = abs(sx) > abs(sz)
    const x = grid(v.x), z = grid(v.z), front = spec.d / 2
    const d = (horizontal ? (x-v.x)*Math.sign(sx) : (z-v.z)*Math.sign(sz)) - 10 - front
    const corner = m.path[m.next], toCorner = distance(v,corner)
    const leaving = m.path[(m.next+1) % m.path.length]
    const turn = angle(corner, leaving)
    const rain = this.weather?.rain || 0
    const decel = 5.7 - rain * 1.1
    speed *= 1 - .19 * rain
    if (!emergency && this.weather) {
      // Slower in the commuter peak. On quiet streets cabs cruise for fares.
      speed *= 1 - .18*this.weather.rush + (v.kind==='taxi'?-.21:.06)*this.weather.lull
    }
    if (!emergency && !m.detour && toCorner < 12) speed = min(speed,Math.sqrt(14 + 9 * max(0,toCorner-2)))
    let reason = '', barrier
    const brake = (gap, why, obstacle) => {
      const limit = Math.sqrt(2 * decel * max(0,gap - .14))
      if (limit < speed) {
        speed = limit
        reason = why
        barrier = obstacle
      }
    }
    // Once over the stop line, clear the junction even if the light changes.
    if (!emergency && v.y < 1.35 && d >= -.04 && d < 12 && abs(horizontal ? z-v.z : x-v.x) < 6.8) {
      const phase = signalAt(this.time,x,z)[horizontal ? 'x' : 'z']
      if (phase === 'red' || phase === 'yellow' && d > v.speed*v.speed / 17) brake(d,'signal')
    }
    for (const actor of this.actors) {
      // Yield to the landing point as soon as a passenger starts stepping out.
      if (!actor.hp || actor.vehicle&&!actor.transfer?.out) continue
      const a=actor.transfer?.out?actor.transfer.foot:actor
      if (abs(a.y - v.y) > 1.6) continue
      const dx = a.x - v.x, dz = a.z - v.z
      if (abs(dx) > 14 || abs(dz) > 14) continue
      if (!emergency && !m.detour && toCorner < 10) {
        const lane = (a.x-corner.x) * sin(turn) + (a.z-corner.z) * cos(turn)
        const fromLane = abs((a.x-corner.x) * cos(turn) - (a.z-corner.z) * sin(turn))
        if (lane > 0 && lane < 8.8 && fromLane < spec.w / 2 + radius(a) + .45)
          brake(toCorner-2.3,'yield')
      }
      const ahead = dx * sx + dz * sz
      if (ahead < 0) continue
      const offset = dx * sz - dz * sx
      const side = sin(a.yaw - v.yaw) * (a.speed||0)
      const projected = offset + side * min(1.35,ahead / max(v.speed,3))
      const width = spec.w / 2 + radius(a) + .21
      if (abs(offset) <= width || abs(projected) < width || offset * projected < 0)
        brake(ahead - front - radius(a) - .65,'yield')
    }
    // Include grounded aircraft so traffic brakes during boarding and rotor spin-up.
    for (const list of [this.vehicles,this.craft]) for (const u of list) {
      if (u === v || abs(u.y - v.y) > 1.65) continue
      const dx = u.x-v.x, dz = u.z-v.z
      if (abs(dx)>16 || abs(dz)>16) continue
      const ahead = dx * sx + dz * sz
      if (ahead <= 0) continue
      const other = fleetSpecs[u.kind]
      const skew = abs(sin(u.yaw-v.yaw)), parallel = abs(cos(u.yaw-v.yaw))
      const width = (spec.w + other.w * parallel + other.d * skew) / 2
      const lateral = dx * sz - dz * sx
      if (abs(lateral) > width + .064) continue
      const gap = ahead - front - (other.d * parallel + other.w * skew) / 2
      const queue = u.hp && !u.roll && u.seats[0] && (abs(u.speed) > .3 ||
        ['signal','queue','yield'].includes(u._.reason))
      brake(gap - (queue ? 1.45 : .9), queue ? 'queue' : 'obstacle', u)
    }
    if (driver._.fear) { speed = 0; reason = 'alarm' }
    const stopped = speed < .2 && v.speed < .45
    m.jam = stopped && (reason === 'obstacle' || reason === 'yield') ? (m.jam || 0) + dt : 0
    if (m.jam > (reason === 'yield' ? 3.2 : .85) && !(this.time < m.hornAt)) {
      m.hornAt = this.time + 7
      this.events.push({ type: 'horn', id:v.id, kind:v.kind, x:v.x, y:v.y+.6, z:v.z })
    }
    if (emergency && m.jam > 1.5) m.blocked = m.jam
    if (!emergency && m.jam > 1.09 && reason === 'obstacle' && !m.detour) {
      this.passBlockage(v,barrier)
      m.jam = 0
    }
    m.reason = reason
    return speed
  }

  autopilot(v, driver, dt) {
    const m = v._
    const emergency = cop(driver) && nearest(v, this.players.values(), 160, p => p.hp && p.dispatch > 0)
    let goal = m.path[m.next]
    let speed = v.kind === 'bike' ? 7 : vehicleStats[v.kind].performance ? 9.5 : 8.5
    v.siren = !!emergency
    if (cop(driver) && !emergency && distance(v, m.home) < 2) {
      v.speed = 0
      return
    }
    if (emergency) {
      const d = distance(v, emergency)
      if ((d < 12 && !emergency.vehicle) || m.blocked > 1.5 || d < 5) {
        v.speed = 0
        for (const id of v.seats) {
          const a = this.find(id)
          if (a && cop(a)) this.leave(a)
        }
        return
      }
      // At high alert, cut across the suspect's route instead of following the bumper.
      let target = emergency
      if (emergency.wanted >= 4 && d > 10) {
        const move = emergency._.input
        const bearing = emergency.vehicle ? emergency.yaw : atan2(move.x || 0, move.z || 0)
        const lead = emergency.speed * min(d / 18, emergency.wanted === 5 ? 1.8 : 1)
        target = { x: clamp(emergency.x + sin(bearing) * lead, bounds.minX + 3, bounds.maxX - 3),
          z: clamp(emergency.z + cos(bearing) * lead, bounds.minZ + 3, bounds.maxZ - 3), y: emergency.y }
      }
      // Route to the next street crossing where direct visibility is blocked.
      if (clear(v, target)) goal = target
      else {
        const x = Math.round(v.x / 48) * 48, z = Math.round(v.z / 48) * 48
        const dx = target.x - x, dz = target.z - z
        if (abs(v.x - x) > 5) goal = { x: x + (abs(dx) > 24 ? 48 * Math.sign(dx) : 0), z }
        else if (abs(v.z - z) > 5) goal = { x, z: z + (abs(dz) > 24 ? 48 * Math.sign(dz) : 0) }
        else goal = abs(dx) > abs(dz) ? { x: x + 48 * Math.sign(dx), z } : { x, z: z + 48 * Math.sign(dz) }
      }
      speed = min(18 + 2.5 * emergency.wanted, d * .8 + 4)
    } else if (cop(driver)) {
      goal = m.home
    } else if (m.detour) {
      goal = m.detour
      speed = 5.6
      if (!m.backing && distance(v, goal) < 1) {
        m.detour = m.rejoin
        m.rejoin = null
      }
    } else if (distance(v, goal) < (v.kind === 'bike' ? 1.3 : 1.7)) {
      m.next = (m.next + 1) % m.path.length
      goal = m.path[m.next]
    }
    if (m.backing > 0 && !emergency) {
      const rear = { ...directed(v,-.4), yaw:v.yaw, kind:v.kind }
      if (this.actors.some(a => a.hp && !a.vehicle && abs(a.y-v.y)<1.6 && contact(rear,a,radius(a)+.2)) ||
          this.vehicles.some(u => u !== v && carsTouch(rear,u))) {
        v.speed = 0
        return
      }
      m.backing = down(m.backing, dt)
      m.reason = 'reroute'
      v.speed = m.backing ? -3 : 0
      return
    }
    // Empty cabs pull into the clear shoulder of this block.
    // Do not take the bay if occupied, and release it once a rider boards.
    if (v.kind==='taxi' && !v.seats[1] && !m.detour && !driver._.fear &&
        goal.x===51 && goal.z===-93 && v.z<-59 && v.z>-76 && this.time>=(m.nextFare||0)) {
      const bay={x:52.92,y:0,z:-73.1,yaw:PI,kind:'taxi'}
      if (this.vehicles.some(o=>o!==v&&carsTouch(bay,o)) ||
          this.actors.some(a=>a.hp&&!a.vehicle&&contact(bay,a,radius(a)+.21))) m.nextFare=this.time+18
      else if (v.z>bay.z+.34) {
        goal={x:bay.x,z:bay.z-.32}
        speed=min(speed,Math.sqrt(8*(v.z-bay.z)))
      } else if (!m.fareUntil || this.time<m.fareUntil) {
        m.fareUntil ||= this.time+3.65
        v.speed=max(0,v.speed-dt*8)
        m.reason='hail'
        return
      } else {
        m.fareUntil=0
        m.nextFare=this.time+28
      }
    }
    if(v.kind==='bus'&&busStop(v,driver,this.time,dt,this))return
    const turn = wrap(angle(v, goal) - v.yaw)
    if (abs(turn) > .5) speed *= .52
    v.yaw = wrap(v.yaw + clamp(turn, -dt * 2.7, dt * 2.7))
    speed = this.trafficSpeed(v,driver,speed,dt,emergency)
    v.speed += clamp(speed - v.speed, -dt * 16, dt * 6)
    if (m.reason === 'yield' && speed === 0) v.speed = 0
  }

  poleContact(v, probe = false, signal) {
    if (probe) return !!postImpact(v,this.poles)
    return postImpact(v,this.poles,(vehicle,pole,vel,speed)=>{
      const {fallYaw,tilt,spin}=postFall(vel,speed)
      this.poles.set(pole.id,{id:pole.id,fallYaw,tilt,respawn:30,_:{pole,spin}})
      this.events.push({ type: 'pole', id: vehicle.id, pole: pole.id, x: pole.x, y: pole.y, z: pole.z })
      this.dent(vehicle, pole.kind==='signal'?5:pole.kind==='lamp'?7:14, this.find(vehicle.seats[0]), pole,'collision')
    },signal)
  }

  poleStep(dt) {
    for (const p of this.poles.values()) {
      const { pole } = p._
      if (p.tilt < PI / 2) {
        p._.spin += dt * 14.715 / (pole.kind === 'lamp' ? 5.6 : 7) * sin(p.tilt)
        p.tilt = min(PI / 2, p.tilt + dt * p._.spin)
      }
      p.respawn = down(p.respawn, dt)
      if (!p.respawn && !nearest(pole, this.actors, .8, a => a.hp && !a.vehicle) &&
          !this.craft.some(v => v.y < (pole.kind === 'lamp' ? 5.6 : 7) && contact(v, pole, .3)) &&
          !this.vehicles.some(v => abs(v.y - pole.y) < 1.6 && contact(v, pole, .3))) this.poles.delete(p.id)
    }
  }

  crash(v, other, hit, driver) {
    // Wrecks and overturned shells have no running chassis. Keep them fixed
    // until their normal respawn or the owner's recovery operation.
    const dynamic = other?.hp && !other.roll && !craftStats[other.kind] ? other : null
    const result = impact(v, dynamic, hit)
    if (!result) return
    // The struck car may already have stepped this tick. Update its occupants
    // immediately, including bank angle changes caused by the yaw impulse.
    if (dynamic) for (const id of dynamic.seats) {
      const a = this.find(id)
      if (a) Object.assign(a, seatPose(dynamic, a.seat), { speed: dynamic.speed })
    }
    const { closing, first, second, face } = result
    const scrape = face === 'scrape'
    if(hit.building&&!other&&this.facadeStrike(v,driver,scrape?0:closing,hit))return
    if (closing < (scrape ? .7 : 3) || v._.crash || dynamic?._.crash) return
    const bearing = atan2(-hit.nx, -hit.nz)
    this.events.push({ type: 'crash', id: v.id, other: other?.id, face, speed: closing,
      x: v.x - hit.nx * 1.15, y: v.y + .5, z: v.z - hit.nz * 1.15 })
    const damage = (car, effect, struck) => {
      car._.crash = .45
      const force = effect.delta * (scrape ? .55 : 1)
      for (const id of car.seats) {
        const a = this.find(id)
        if (!a) continue
        if (struck && !scrape) this.hurt(a, min(100, closing + force * 1.7), driver, bearing, {cause:'crash'})
        else if (force > 4) {
          a.hit = .36
          a.impact = bearing
        }
      }
      const sign = struck ? 1 : -1
      this.dent(car, force * (1.3 + .021 * force), driver,
        { x: car.x + sign * hit.nx, z: car.z + sign * hit.nz },'collision')
      if (!scrape && force > 12 && car.kind !== 'bike') {
        const dx=sign*hit.nx, dz=sign*hit.nz, c=cos(car.yaw), s=sin(car.yaw)
        const side=dx*c-dz*s, front=dx*s+dz*c
        const panes=vehicleStats[car.kind].price?craftPanes(car.kind):carShell(car.kind).panes
        const cab=vehicleStats[car.kind].cab
        // Utility cabs have no rear windscreen. Only a side strike breaks
        // the side glass on the actual struck side, including a rear pair.
        const door=(side<0?0:1)+(cab?.count===4&&front<0?2:0)
        const pane=cab?(abs(front)>abs(side)?front>0?0:-1:door+1):
          Math.min(panes.length-1,abs(front)>abs(side) ? front>0?0:1 : side<0?6:7)
        if (pane>=0 && !(car.broken & (1 << pane))) {
          const {points} = panes[pane]
          let [x,y,z] = points[Math.floor(points.length/2)]
          const angle=cab&&pane>0?doorAngle(car['door'+door],door,car):
            pane>=6?doorAngle(pane===6?car.door0:car.door1,pane-6,car):0
          if(cab&&angle){
            const cx=(door&1?1:-1)*cab.hingeX,cz=door<2?cab.doorEnd:cab.doorStart
            const dx=x-cx,dz=z-cz
            x=cx+dx*cos(angle)+dz*sin(angle)
            z=cz+dz*cos(angle)-dx*sin(angle)
          }
          car.broken |= 1 << pane
          this.events.push({ type:'glass', id:car.id, pane,
            angle,
            x:car.x+c*x+s*z, y:car.y+y, z:car.z-s*x+c*z, dx,dy:.23,dz })
        }
      }
      if (car.hp && effect.flip && car.kind !== 'bike' && !scrape && closing >= 18) {
        car.roll = effect.flip * .01
        car._.rollRate = clamp(force * .15, 3.6, 6)
        car.siren = false
        resetDrive(car)
        for (const id of car.seats) if (id) this.leave(this.find(id), null, true)
        if (car._.owner) this.notice(car._.owner, '車輛翻覆，靠近後按 V 扶正')
      }
    }
    if (dynamic) damage(dynamic, second, true)
    if (other?.hp && craftStats[other.kind]) this.dent(other, first.delta * 1.5, driver)
    damage(v, first, false)
  }

  roadsideContact(v, vel) {
    const props=nearbyProps(v)
    if (!props && !this.debris.size || abs(v.y)>.45) return
    const speed=hypot(vel.x,vel.z)
    if (speed<.55) return
    // A second pass only compresses debris under a tyre, never under the
    // centre tunnel. Check the swept wheel path at the car collision cadence.
    if (speed>1.5) for (const obj of this.debris.values()) {
      if (obj.crushed || obj.tilt<1.5 || obj.y>.42 || abs(obj.x-v.x)>4 || abs(obj.z-v.z)>4) continue
      const r=obj._.prop.radius
      const dx=obj.x-v.x+sin(obj.yaw)*r,dz=obj.z-v.z+cos(obj.yaw)*r
      const x=dx*cos(v.yaw)-dz*sin(v.yaw),z=dx*sin(v.yaw)+dz*cos(v.yaw)
      if (!vehicleStats[v.kind].axles.some(([u,,w,t])=>abs(x-u)<r+t/2 && abs(z-w)<r+.21)) continue
      obj.crushed=true
      obj.y=r*.32
      obj._.vy=0
      v._.kick=(r+.04)*min(1,speed/6)
      v.speed*=.985
      this.events.push({type:'prop',id:v.id,kind:obj._.prop.kind,crushed:true,x:obj.x,y:obj.y,z:obj.z})
    }
    if (!props) return
    for (const prop of props) {
      if (this.debris.has(prop.id) || !contact(v, prop, prop.radius)) continue
      const bin=prop.kind==='bin', impulse=min(bin?5:8,speed*(bin?.48:.78))
      const yaw=atan2(vel.x,vel.z)
      this.debris.set(prop.id,{id:prop.id,x:prop.x,y:0,z:prop.z,yaw,tilt:0,
        _:{prop,vx:sin(yaw)*impulse,vz:cos(yaw)*impulse,vy:impulse*.42,age:0}})
      this.events.push({type:'prop',id:v.id,kind:prop.kind,x:prop.x,y:.26,z:prop.z})
      const loss=bin?.94:.988
      v.speed*=loss
      v.lateral*=loss
      v._.kick=(bin?.25:.12)*min(1,speed/4)
    }
  }

  roadsideStep(dt) {
    for (const [id,obj] of this.debris) {
      const m=obj._, prop=m.prop
      m.age+=dt
      if (m.age>24 && !this.vehicles.some(v=>abs(v.y)<1 && contact(v,prop,prop.radius)) &&
          !nearest(prop,this.actors,1,a=>a.hp&&!a.vehicle)) {
        this.debris.delete(id)
        continue
      }
      if (m.age>3) continue
      if(obj.ashed)continue
      const bin=prop.kind==='bin'
      obj.tilt=min(PI/2,obj.tilt+dt*(bin?4.3:6.5))
      m.vy-=dt*12
      const rest=prop.radius*sin(obj.tilt)*(obj.crushed?.32:1)
      obj.y+=m.vy*dt
      if(obj.y<rest){
        obj.y=rest
        m.vy=m.vy<-.6?-m.vy*.26:0
      }
      const drag=Math.exp(-dt*(obj.y>rest?1:4))
      m.vx*=drag
      m.vz*=drag
      if(!moveBody(obj,m.vx*dt,m.vz*dt,prop.radius,.45,this.poles))m.vx=m.vz=0
    }
  }

  sink(v, dt) {
    const m=v._
    if (!v.sinking) {
      const vel=velocity(v), speed=hypot(vel.x,vel.z),scale=min(1,10/max(1,speed))
      const sx=Math.sign(depthMargin(v.x+1,v.z)-depthMargin(v.x-1,v.z))
      const sz=Math.sign(depthMargin(v.x,v.z+1)-depthMargin(v.x,v.z-1))
      m.driftX=sx?sx*max(.8,sx*vel.x*scale):vel.x*scale
      m.driftZ=sz?sz*max(.8,sz*vel.z*scale):vel.z*scale
      m.waterStart=v.y
      m.waterPitch=clamp(v.speed/8,-1,1)
      m.waterRoll=clamp(v.lateral/6,-1,1)
      resetDrive(v)
      v.spring=v.bankRoad=0
      v.siren=v.ignition=false
      this.events.push({ type:'splash', id:v.id, x:v.x,y:water[0].y,z:v.z,force:1.8+min(1.7,speed*.068) })
      for (const id of v.seats) if (this.players.has(id)) this.notice(id,'車輛落水，按 F 或 U 逃生')
    }
    v.sinking+=dt
    const t=v.sinking, drag=Math.exp(-t*1.85)
    const q={...v,x:v.x+m.driftX*drag*dt,z:v.z+m.driftZ*drag*dt}
    if(!blockedByWall(q,vehicleStats[v.kind],v,motorBounds) &&
       !this.craft.some(u=>carsTouch(q,u)) && !this.vehicles.some(u=>u!==v&&carsTouch(q,u))){
      v.x=q.x
      v.z=q.z
    }
    const float=water[0].y-.16,rock=Math.exp(-t*1.2)
    v.y=float+(m.waterStart-float)*Math.exp(-t*5)*cos(t*6)+.14*sin(7*t)*rock-max(0,t-1.4)**1.5*.59
    v.pitchRoad=(m.waterPitch||.65)*(min(.43,t*.14)+.14*sin(t*8)*rock)
    v.bankRoad=(.12*m.waterRoll+.036)*sin(t*6)*rock
    for (const id of v.seats) {
      const a=this.find(id)
      if(!a)continue
      Object.assign(a,seatPose(v,a.seat),{speed:0,steer:0})
      action(a,'scared')
      if(t>=2.4 && (a.role || !emergencyExit(this,a,v) && t>=3))this.leave(a,null,true)
    }
    if(t>=4.5){
      v.hp=0
      v.respawn=16
    }
  }

  carStep(v, dt) {
    if (v.service) v.service = down(v.service, dt)
    const m = v._, stats = vehicleStats[v.kind]
    if (v.door0) v.door0 = down(v.door0, dt)
    if (v.door1) v.door1 = down(v.door1, dt)
    if (v.stuck0) v.stuck0 = down(v.stuck0, dt)
    if (v.stuck1) v.stuck1 = down(v.stuck1, dt)
    if (v.door2) v.door2 = down(v.door2, dt)
    if (v.door3) v.door3 = down(v.door3, dt)
    if (v.stuck2) v.stuck2 = down(v.stuck2, dt)
    if (v.stuck3) v.stuck3 = down(v.stuck3, dt)
    if (v.summoned) {
      if(!v.hp)return
      m.abandoned=0
    } else if (v.owner) {
      m.vacant = this.players.has(v.owner) ? 0 : (m.vacant || 0) + dt
      // Hold the car throughout the room's reconnect window. Afterwards a
      // returned or wrecked car goes to storage, never back into a busy bay.
      if (!v.hp) v.respawn = down(v.respawn, dt)
      if ((!v.hp && !v.respawn) || m.abandoned > 70 || m.vacant > 16) {
        for (const id of v.seats) if (id) this.leave(this.find(id), null, true)
        const owner=this.players.get(v.owner)
        if(v.hp&&owner&&!v.loan&&!v.trialUntil&&!v.trialPickup)storeCondition(owner,v)
        m.stored = true
        return
      }
      if (!v.hp) return
    }
    if (!v.hp || m.abandoned > 70) {
      v.respawn = down(v.respawn, dt)
      if (v.respawn || nearest(m.home, this.actors, 3, a => a.hp)) return
      const home = { kind: v.kind, x: m.home.x, y: ground(m.home.x, m.home.z), z: m.home.z, yaw: m.home.yaw }
      if (blockedByWall(home, stats) || this.poleContact(home, true) || this.craft.some(u => carsTouch(home,u)) ||
          this.vehicles.some(u => u !== v && carsTouch(home, u))) return
      Object.assign(v, home, { destroyed:false,warningSmoke:false,hp: stats.hp, depleted:false, frontWing:0, speed:0, roll:0, broken:0, damage:emptyDamage, ...healthParts,
        blink:0, beam:1, ignition:true, park:false, service:0, door0:0, door1:0, stuck0:0, stuck1:0 })
      m.kick=m.bounce=m.cross=m.dive=0
      resetDrive(v)
      Object.assign(m, { owner: null, next: m.home.next, abandoned: 0, crash: 0, blocked: 0, detour: null, backing: 0 })
    }
    if (v.sinking || v.kind!=='amphibian'&&submerged(v.x,v.z,v.y)) return this.sink(v, dt)
    deflate(v,dt)
    if (v.roll) {
      v.roll = Math.sign(v.roll) * min(PI, abs(v.roll) + dt * (m.rollRate || 4))
      m.abandoned += dt
      return
    }
    m.crash = down(m.crash, dt)
    if (!v.speed && !v.lateral && !v.spin && !v.lift && !v.seats.some(Boolean)) {
      resetDrive(v)
      if ((v.kit&16)||v.punctures||v.spring||v.pitchRoad||v.bankRoad||m.kick) {
        v.y=roadHeight(v,v.y)
        suspension(v,stats,v,1,dt)
      }
      v.siren = false
      if (m.owner || m.path) m.abandoned += dt
      return
    }
    const old = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }
    if(v.kind==='semi')old.hitch=v.hitch||0
    let driver = this.find(v.seats[0])
    v.siren = false
    if(driver&&!driver.role){
      serviceTick(this,v,dt)
      roadConditions(v,this.weather?.rain||0)
    }
    if (driver?.role && !driver.dragged && driver._.fear && driver._.wait < .26) {
      resetDrive(v)
      this.leave(driver)
      driver = null
    }
    if (driver?.role) {
      const before = v.speed
      if(driver.dragged){
        v.speed=down(abs(v.speed)*Math.exp(-5.2*dt),dt*4)*Math.sign(v.speed)
        v.steer=v.spin=0
      }else this.autopilot(v, driver, dt)
      v.accel = clamp((v.speed - before) / dt, -20, 10)
      v.braking = v.accel < -2 ? 1 : 0
      v.handbrake = false
      v.spin = wrap(v.yaw - old.yaw) / dt
      v.steer = v.spin / 2.7
      v.lateral *= Math.exp(-dt * 6)
      if (abs(v.lateral) < .03) v.lateral = 0
      v.slip = 0
    } else if (driver) drive(v, v.expired || v.park || v.ignition===false ? {brake:true} : driver._.input, dt)
    else {
      drive(v, v._.boarding?.[0]?{brake:true}:{}, dt)
      v.speed *= Math.exp(-dt * 1.6)
    }
    m.abandoned = !v.seats.some(Boolean) && (m.owner || m.path) ? m.abandoned + dt : 0
    // The brake solver owns the last centimetres and the reverse interlock.
    if (abs(v.speed) < .03 && !v.braking && !driver?._.input?.z) v.speed = 0
    const sweep=roadSweep(v,old,dt,!!driver&&!driver.role),steps=sweep.steps
    for (let i = 0; i < steps; i++) {
      const vel = velocity(v)
      const safe = roadSample(v,old,sweep,i,dt,vel)
      if (v.kind==='semi'&&trailerBlocked(this,v)){
        Object.assign(v,safe)
        v.speed*=-.38;v.lateral*=.2
        break
      }
      let obstacle, hit = blockedByWall(v, stats, safe, motorBounds,this.poles)
      if(hit?.signal)hit=this.poleContact(v,false,hit)
      if (!hit) for (const u of this.vehicles) {
        if (u !== v && (hit = carsTouch(v, u, safe))) {
          obstacle = hit.trailer?null:u
          break
        }
      }
      if (!hit) for (const u of this.craft) {
        if ((hit = carsTouch(v, u, safe))) {
          obstacle = u
          break
        }
      }
      if (!hit) hit = this.poleContact(v)
      if (!v.hp) return
      if (hit) {
        // Keep tangential travel when brushing a wall. Never resolve into a
        // second vehicle, over the map edge or through another surface.
        v.x += hit.nx * (hit.depth + .003)
        v.z += hit.nz * (hit.depth + .003)
        const wedged=hit.depth > .7 || blockedByWall(v, stats, null, motorBounds,this.poles) || this.poleContact(v, true) ||
            this.craft.some(u => carsTouch(v,u)) || this.vehicles.some(u => u !== v && carsTouch(v, u))
        if (wedged) Object.assign(v,safe)
        m.blocked = (m.blocked || 0) + dt
        this.crash(v, obstacle, hit, driver)
        if (driver?.role) resetDrive(v)
        if (!v.hp || v.roll) return
        // Do not discard the remaining tangent of the tick on a scrape.
        if(!wedged&&!driver?.role&&!obstacle)continue
        break
      } else m.blocked = 0
      if (v.kind!=='amphibian' && submerged(v.x,v.z,v.y)) return this.sink(v,dt)
      this.roadsideContact(v,vel)
      for (const a of this.actors) {
        if(a.role){
          if(!bumpWalker(this,v,a,driver)){
            Object.assign(v,safe)
            resetDrive(v)
            break
          }
          continue
        }
        if (!a.hp || a.vehicle || a.transfer?.id===v.id || a.dragged?.id===v.id || abs(a.y - v.y) > 1.65 || abs(a.x - v.x) > walkerReach(v) || abs(a.z - v.z) > walkerReach(v)) continue
        const push = contact(v, a, radius(a))
        if (!push) continue
        const top=!a.role&&a.y>v.y+.25?carTop(v,a.x,a.z,radius(a)):-Infinity
        if(Number.isFinite(top)&&a.y>=top-.02)continue
        const contactSpeed = hypot(v.speed, v.lateral)
        if (contactSpeed > 3 && !a.hit) {
          this.hurt(a, contactSpeed * 6, driver, atan2(push.x, push.z), {cause:'vehicle'})
          v.speed *= .8
          v.lateral *= .8
        }
        if (!moveBody(a, push.x, push.z, radius(a),1.75,this.poles)) {
          Object.assign(v, safe)
          resetDrive(v)
          break
        }
      }
    }
    v.y=roadHeight(v,v.y)
    suspension(v,stats,old,steps,dt)
    const landing=roadJump(v,old,driver&&!driver.role&&!v.expired?driver._.input:null,dt)
    if(v._.stuntDistance!=null){
      if(driver&&!driver.role)this.notice(driver.id,'特技飛躍 '+v._.stuntDistance.toFixed(1)+' m！')
      delete v._.stuntDistance
    }
    // The graded expressway has a brief 5.5 m/s crest at the stock top
    // speed. Suspension absorbs a normal crest. Hard drops still damage it.
    if(landing>6.15)this.dent(v,Math.ceil((landing-6.15)*8),null,{...v})
    if (steps && v.door0 && v.limit0) v.limit0=this.doorLimit(v,0,v.limit0)
    if (steps && v.door1 && v.limit1) v.limit1=this.doorLimit(v,1,v.limit1)
    if (steps && v.door2 && v.limit2) v.limit2=this.doorLimit(v,2,v.limit2)
    if (steps && v.door3 && v.limit3) v.limit3=this.doorLimit(v,3,v.limit3)
    for (let seat = 0; seat < v.seats.length; seat++) {
      const a = this.find(v.seats[seat])
      if (!a||a.transfer?.out) continue
      Object.assign(a, seatPose(v, seat), { speed: v.speed, braking:v.braking,seatLoad:v.dive==null?null:v.dive*21, steer: clamp(v.steer ?? wrap(v.yaw - old.yaw) / (dt * 2.7), -1, 1) })
      if (seat && a.role && a._.fear && a._.wait < .26) {
        this.leave(a)
        continue
      }
      if ((a.action === 'enter' && a.age < .38) || (a.action === 'hurt' && a.hit > .14)) continue
      action(a, a._.fear ? 'scared' : riding(v.kind) ? 'ride' : 'drive')
    }
  }

  waitForSpace(a) {
    if (a.hp) {
      a._.waitingHP = a.hp
      a.hp = 0
      action(a, 'idle')
    }
    if (!a.role) a.waitingSpawn = true
    a.respawn = .3
  }

  // Distance to a swept path on the horizontal plane. A point behind a car
  // that already passed it is tested against the current footprint only.
  dangerous(at, start, dx, dz, range) {
    const len = dx*dx + dz*dz
    const t = len ? clamp(((at.x-start.x)*dx + (at.z-start.z)*dz) / len, 0, 1) : 0
    return (start.x + dx*t - at.x)**2 + (start.z + dz*t - at.z)**2 < range*range
  }

  safeAt(a, at, seatCar) {
    // A seated rider tucks their feet onto the pegs. Do not reject a safe
    // saddle simply because the standing stride overlaps a parked bumper.
    const reach = seatCar?.kind==='bike' ? Math.min(radius(a), vehicleStats.bike.w/2-.05) : radius(a)
    if (!Number.isFinite(at.x+at.y+at.z) || !this.free(a,at,seatCar,reach)) return false
    for (const {e} of this.hazards) {
      if (e.type === 'shot') {
        if (max(e.y,e.ty) >= at.y && min(e.y,e.ty) < at.y+2 &&
            this.dangerous(at,e,e.tx-e.x,e.tz-e.z,radius(a)+.35)) return false
      } else if (hypot(distance(at,e),at.y-e.y) < (e.radius || 4)+1) return false
    }
    for (const g of this.projectiles) {
      const bolt = g.kind === 'bolt', t = bolt ? 52 : clamp(g.fuse ?? 1,0,1.5)
      const dir = bolt ? g._?.dir : null
      const dx = (dir?.x ?? g.vx ?? 0)*t, dz = (dir?.z ?? g.vz ?? 0)*t
      if (this.dangerous(at,g,dx,dz,(weapons[g.weapon]?.radius || 4)+1)) return false
    }
    for (const fleet of [this.vehicles,this.craft]) for (const v of fleet) {
      if (v === seatCar || abs(v.y-at.y) > 3 || hypot(v.speed,v.lateral) < 4) continue
      const vel = velocity(v), size = vehicleStats[v.kind] ?? craftStats[v.kind]
      if (this.dangerous(at,v,vel.x*1.25,vel.z*1.25,hypot(size.w,size.d)/2+.7)) return false
    }
    for (const p of this.players.values()) {
      if (!p.hp || p === a || p.vehicle) continue
      const d = distance(at,p)
      const firing = p._.recent || p._.input.fire || p._.input.heavy || p._.swing
      if (d < 1 && a._?.offlineSince == null) return false
      if (!(firing || p.aim) || d > max(8,weapons[p.weapon].range)) continue
      if (firing && d < 5 && a._?.offlineSince == null ||
          cos(p.yaw-angle(p,at)) > .88 && clear(p,at)) return false
    }
    return true
  }

  nearSpawn(a, origin, rings) {
    const start = {x: origin.x, z: origin.z, y: origin.y ?? ground(origin.x,origin.z)}
    for (let ring = 1; ring <= rings; ring++) {
      for (let i = 0; i < 12; i++) {
        const x = start.x + .9*ring*sin(i*PI/6), z = start.z + .9*ring*cos(i*PI/6)
        const at = {x,z,y:ground(x,z,start.y),yaw:origin.yaw ?? 0}
        if (abs(start.y-at.y) < 1.3 && clear(start,at,.28,.28) && this.safeAt(a,at)) return at
      }
    }
  }

  entrySpot() {
    for (const s of spawns) {
      if (nearest(s,this.players.values(),1)) continue
      for (const dx of [0,1,-1,2,-2]) {
        const at = { ...s, x: s.x+dx, y: ground(s.x+dx,s.z) }
        if (!nearest(at,this.players.values(),1) && this.safeAt({},at)) return at
      }
    }
    return this.safeSpawn()
  }

  safeSpawn(a = {}) {
    let best, low = Infinity
    const consider = s => {
      const at = { ...s, y: ground(s.x, s.z) }
      if (!this.safeAt(a,at)) return
      let score = 0
      for (const p of this.players.values()) {
        if (p === a || !p.hp || (a.team && p.team === a.team)) continue
        const d = distance(at,p), sight = clear(p,at)
        if (d < 8) score += 180
        score += (p._.recent ? 200 : 12)/max(1,d) + (sight ? 8 : 0)
      }
      if (nearest(at,this.vehicles,3.2,v=>abs(v.y-at.y)<2)) score += 130
      if (score < low) { low = score; best = at }
    }
    if(a.x< -110||a.x>302||a.z< -302||a.z>310){
      for(const s of regionSpawns)if(distance(a,s)<330)consider(s)
    }
    if(!best||low>=100)for (const s of spawns) consider(s)
    if (low >= 100) for (const path of walks) for (const s of path) consider(s)
    return best
  }

  npcSpawn(a) {
    const m = a._, home = m.home
    if (m.car) {
      const v = this.vehicles.find(v => v.id === m.car)
      if (v?.hp && !v.seats[m.seat] && !v.roll && !v.sinking && !v._.owner) {
        const pose = seatPose(v,m.seat)
        if (this.safeAt(a,pose,v)) return { ...pose, car: v }
      }
      const sidewalk = nearest(v ?? home, walks.flat(), Infinity)
      const pos = { ...sidewalk, y:ground(sidewalk.x,sidewalk.z) }
      if (this.safeAt(a,pos)) return pos
      return this.nearSpawn(a,pos,5)
    }
    const pos = { ...home, y:ground(home.x,home.z) }
    if (this.safeAt(a,pos)) return pos
    if(m.worksite)return // Never substitute the customer aisle for a blocked work station.
    const staff = a.role === 'clerk' || a.role === 'dealer' || a.role === 'vendor'
    // Keep workers behind their own counter. If an aisle is completely
    // blocked, retry there instead of respawning on another street.
    return this.nearSpawn(a,pos,staff ? 2 : 5)
  }

  revive(a) {
    const m = a._
    const pos = a.role ? this.npcSpawn(a) : m.waitingHP ? this.entrySpot() : this.safeSpawn(a)
    if (!pos) return this.waitForSpace(a)
    if (!a.role) {
      if(a.climb){a.climb=0;m.ascent=null}
      Object.assign(a, { protect: 3, aim: false, crouch: false, airborne: false, vy: 0,
        swimming: false, parachute: false, skydive:false,canopy:null,chuteTime:null,rescue: 0, waitingSpawn: false })
      if(!m.waitingHP){a.armor=100;a.helmet=50}
      if(m.pendingKit&&!m.waitingHP){
        delete m.pendingKit
        a.inventory=starterInventory()
        if(m.issued){
          delete m.issued
          this.markGuestKit(a)
        }
        Object.assign(a,{heat:0,spin:0,overheat:false,reload:0,reloadSpan:0,loaded:!!a.inventory[a.weapon]?.ammo})
        this.notice(a.id,'已重生 · 武器、彈藥與護具已補滿')
      }
      a.death=null
      Object.assign(m, { stun: 0, dodge: 0, jump: false })
    }
    delete a._.tumble;delete a.tumble
    delete a.ashed
    Object.assign(a, { x: pos.x, y: pos.y, z: pos.z, yaw: pos.yaw || 0, hp: m.waitingHP || health(a), hit: 0, speed: 0, respawn: 0 })
    delete m.waitingHP
    delete m.taken
    for(const other of this.actors??[])other._.taken?.delete(a)
    Object.assign(m, { fear: 0, wait: 0, cooldown: 0, next: pos.next ?? 0, turn: 0 })
    if (a.role) this.resetNpc(a)
    else markSpawnSupply(a)
    if (pos.car) return this.board(a,pos.car,m.seat)
    action(a, a.role ? 'stand' : 'idle')
  }

  step(dt) {
    this.time += dt
    this.regionalLife()
    this.fleetCrew()
    endTrials(this)
    const firstEvent = this.events.length
    while (this.hazards.length && this.time-this.hazards[0].time > 1) this.hazards.shift()
    for (const p of this.players.values()) {
      const rounds = p._.rounds
      const outside = p.dispatch && distance(p, p._.zone) > 45
      // Allow for the rounding error in 240 consecutive steps of 1/30 second.
      const stopped = rounds.length && this.time - rounds.at(-1).time >= 8 - 1e-8
      if (outside || stopped) rounds.length = 0
      while (rounds.length && this.time - rounds[0].time > 18 + 1e-8) rounds.shift()
      p.dispatch = outside || stopped ? 0 : down(p.dispatch, dt)
    }
    this.actors = [...this.players.values(), ...this.npcs]
    this.mobile = this.vehicles.concat(this.craft)
    for(const a of this.mobile)if(a.poisoned)this.tickPoison(a)
    for (const a of this.actors) {
      if(a.poisoned)this.tickPoison(a)
      if(a._.asleep)continue
      if(a._.wreckUntil){
        if(this.time+1e-8>=a._.wreckUntil){
          delete a._.wreckUntil
          a.protect=0
          this.hurt(a,a.hp,null,a.yaw,{cause:'buildingImpact'})
        }
        continue
      }
      a.age += dt
      a.hit = down(a.hit, dt)
      if(a.role&&a._.tumble)slideWalker(this,a,dt)
      if(!a.role){
        const held=a.weapon===19&&a._.input.fire&&a.hp&&!a.reload&&!a.vehicle&&!a.bail&&
          a.inventory[19]?.ammo&&!a._.stun&&!a._.dodge&&this.time-a._.last<=.6
        const spin=a.spin
        spool(a,held,dt)
        // Only carry the fraction of this step after the same uninterrupted
        // trigger became due. A tap, weapon change or reload starts fresh.
        const m=a._
        m.carry=!isMelee(a.weapon)&&!m.press && (m.input.fire||m.input.heavy) && m.lastWeapon===a.weapon &&
          !a.reload && m.cooldown>0 ? max(0,dt-m.cooldown) : 0
        if(held && spin<1 && a.spin===1)
          m.carry=max(0,dt-max(m.cooldown,(1-spin)*weapons[19].spinUp))
      }
      a._.cooldown = down(a._.cooldown, dt)
      if (!a.hp) {
        if (!a._.tumble && a.age<1.6 && !a.waitingSpawn) this.slideDownhill(a,dt)
        a.respawn = down(a.respawn, dt)
        if (!a.respawn) this.revive(a)
      } else if (a.role) {if(!a._.tumble)this.npcStep(a, dt)}
      else {
        const before=a.reload
        this.playerStep(a,dt)
        if(a.reload>before)this.events.push({type:'reload',id:a.id,seq:++this.eventSeq,at:this.time,weapon:a.weapon,span:a.reloadSpan})
        advanceStride(a,dt)
      }
    }
    this.mobile = null
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i]
      if(!v._.asleep)this.carStep(v, dt)
      if (v._.stored) this.vehicles.splice(i--, 1)
    }
    const bodies = this.vehicles.concat(this.craft)
    for (const v of this.craft) this.craftStep(v, bodies, dt)
    for (const v of bodies) if(stations[v.kind]&&!v._.asleep){
      if(v.kind==='frigate')deckTick(this,v)
      if(v._.readyWing)escortStep(this,v,bodies,dt)
      stationStep(this,v,bodies,dt)
    }
    for (const p of this.players.values()) if (p.transfer) this.transferStep(p)
    for (const p of this.players.values()) if (p._.swing) this.resolveSwing(p, dt)
    this.poleStep(dt)
    this.roadsideStep(dt)
    for (const s of this.shops) this.shopStep(s, dt)
    this.projectiles = this.projectiles.filter(g => this.projectileStep(g, dt))
    if(this.retireFlames){
      this.projectiles=this.projectiles.filter(g=>!g._?.expired)
      this.retireFlames=false
    }
    // Events are drained every broadcast. Retain a short, bounded record
    // of live firing lanes and blasts even after their owner disconnects.
    for (let i = firstEvent; i < this.events.length; i++) {
      const e = this.events[i]
      if (e.type === 'boom' || e.type === 'burst' || e.type === 'shot' && e.first && isGun(e.weapon))
        this.hazards.push({ time: this.time, e })
    }
    this.threats()
    stepSummons(this,dt)
    // No invisible wreck collision. Keep normal traffic's home and timer
    // outside the active collections, then reuse its usual clear-bay check.
    for(let i=this.vaporized.length-1;i>=0;i--){
      const {body,list,when}=this.vaporized[i]
      if(this.time<when)continue
      if(list===this.craft)this.craftStep(body,this.vehicles.concat(this.craft),dt)
      else this.carStep(body,dt)
      if(body.hp||body._.stored){
        delete body.ashed
        if(body.hp)list.push(body)
        this.vaporized.splice(i,1)
      }
    }
    for (const item of this.seed) if (item.ready && item.ready <= this.time+1e-8) {
      delete item.ready
      this.spawnItem(item)
    }
    this.items = this.items.filter(i => !i._.expires || i._.expires > this.time)
    stepSupplies(this)
    for(const p of this.players.values())p.loaded=!!p.inventory[p.weapon]?.ammo
  }
}
