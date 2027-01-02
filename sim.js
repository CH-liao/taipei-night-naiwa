import {responseStep} from './response.js'
import {cargoStep,wakeStep} from './carrier-operations.js'
import {railStep} from './venue-games.js'
import {launchStep,eclipseStep,eclipseUse,pilotRange} from './eclipse-operations.js'
import {operateKraken,krakenStep} from './kraken-combat.js'
import {onSurfaceDeck,surfaceDeck,inDiveBerth,hatchTravel} from './public/abyss.js'
import {abyssStep,diveStep,abyssUse,dockExit,openLock} from './abyss-operations.js'
import {sampleFields,fieldStep} from './experimental-craft.js'
import {beginGates,finishGates} from './wormhole.js'
import {explorationLife,visit,resortStep,waterRide,liftContact,liftPassenger} from './site-operations.js'
import {poolAt,deepPool} from './public/exploration.js'
import {scenicCrew,onPost,clearAscent} from './scenic-crew.js'
import {amusementLife,easeIntoBay} from './park-life.js'
import {watchDistrict} from './east-watch.js'

import {botAction,clearBots,stepBots,yieldBotSeat} from './pvp-bot.js'
import {inBounds,wetAt,west,left as riverWest,right as riverEast,mouth,island} from './public/world-coast.js'
import {transferPlan,transferPose,driverPose,planDriverPull,planDetour,pullAt,doorRemaining} from './public/boarding.js'
import {parkStep,parkAction,exitAttraction} from './park-operations.js'
import {flies,nitrous,helicopter} from './public/flight-input.js'
import {deckTick} from './deck-link.js'
import {bumpWalker,slideWalker,walkerReach} from './pedestrian-impact.js'
import {escortStep,mountedInput,stationStep,reloadMounted} from './mounted-guns.js'
import {stations,guided,fighter} from './public/gunnery.js'
import {installCrew} from './public/fleet-crew.js'
import {stepDeck,deckPose} from './public/fleet-craft-deck.js'
import {spiderStep} from './public/spider-climb.js'
import {roadHeight} from './public/powertrain.js'
import {roadConditions,roadSweep,roadSample} from './public/road-step.js'
import {handover,operate,serviceTick,endTrials,trailerBlocked} from './fleet-operations.js'
import {cityLife} from './world-life.js'
import {markStride,strideSlice} from './walk-timing.js'
import {boothAt,marketOpen,onDuty} from './public/market-sites.js'
import {airportOperations,runwayStand} from './airport-operations.js'
import {regionSpawns,submerged} from './public/world-regions.js'
import {WEAPON,groups,riderWeapon,categoryOf,isMelee,isGun,defaultSlots,spool,reloadDuration,pendingLoads} from './public/arsenal.js'
import {stepSupplies,markSpawnSupply} from './supply-system.js'
import {callCraft,stepSummons} from './summon-system.js'
import {shops,spawns,spawn,walks,routes,parked,ground,bounds,district,benches,nearbyPoles,docks,airBounds,water} from './public/map.js'
import {traceWall,terrainHit,weapons,supplies,marine,riding,twoWheeler,canUseRiderGun,fleetPrices,fleetSpecs,atShelf,seatPose,seatSide,roadSpecs as vehicleStats,moveBody,carTop,walkBody,bodyRadius as radius,vehicleContact as contact,maxHealth as health,heavyInput,entrySeat,vehicleActionTarget,nearestPickup,canSupply,ammoCapacity,ammoOffer,supplyField,carPrices,craftSpecs as craftStats,isThrowable,throwCount,throwOffer,dropSurface,safeExitSpeed,emptyDamage,repairCost,setVehicleHealth,carShell} from './public/rules.js'
import {parkedCraft,navigate,bearing} from './public/flight.js'
import {crossing} from './public/obstacles.js'
import {jumpBufferMs,fly,touchdownSpeed,descentGravity,land,limitCeiling,movePlayer,supportHeight,walkAxes} from './public/locomotion.js'
import {advanceStride,swingDuration} from './public/stance.js'
import {drive,resetDrive,velocity,carsTouch,blockedByWall,impact} from './public/driving.js'
import {cityTime,vendors,businessOpen} from './public/urban.js'
import {recoveryInput,switchSeat,craftExit,atRestHeight,requestRescue,specialMovement,emergencyExit,enterWater} from './recovery.js'
import {cooling,restoreEngine} from './public/failure.js'
import {healthParts,shore,motorBounds,deflate,suspension,roadJump} from './public/roadside.js'
import {eyes,clamp,axis,distance,angle,wrap,cop,directed,down,direction,along,selectArms,cancelThrow,clear,nearest,action,storeCondition} from './simulation-common.js'
import {Combat} from './combat.js'
import {withVehicleCollisions} from './vehicle-collision.js'
import {withNpcAI} from './npc-ai.js'
export {bikeMissileDamage} from './combat.js'

const {PI,abs,sin,cos,min,max,hypot,atan2} = Math
const traffic = ['sedan', 'bike', 'patrol', 'suv', 'apex', 'patrol', 'taxi',
  'rally', 'sport', 'gt', 'taxi', 'nova', 'viper', 'bike']
const wardrobe = { '西門街區': 0, '信義街區': 12, '河濱公路': 24, '大稻埕': 36 }
const plain = ({ _, ...data }) => data
function activeSnapshot(list){
  const rows=[]
  for(const a of list)if(!a._.asleep)rows.push(plain(a))
  return rows
}

// The outer flight envelope is a turn-back buffer beyond the playable city.
// A single deadline survives seat changes and emergency parachute exits.
function flightExpired(body,now){
  if(inBounds(body)){
    if(body.flightDeadline)body.flightDeadline=0
    return false
  }
  if(!body.flightDeadline)body.flightDeadline=now+5
  return now>body.flightDeadline+1e-8
}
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

function atPath(path, fraction) {
  const i = Math.floor(fraction * path.length)
  const a = path[i], b = path[(i + 1) % path.length]
  const t = fraction * path.length - i
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), yaw: angle(a, b), next: (i + 1) % path.length }
}

const spawnProtection = 5

export class World extends withNpcAI(withVehicleCollisions(Combat)) {
  players = new Map()
  npcs = []
  vehicles = []
  items = []
  supplyTimers = new Map()
  shops = []
  bots = new Map()
  botTick = 5
  projectiles = []
  poles = new Map()
  vaporized = []
  debris = new Map()
  events = []
  eventSeq = 0
  hazards = []
  nextId = 0
  time = 0

  constructor(airportRandom,appearanceRandom=Math.random) {
    super()
    this.runways=[]
    this.craft=docks.map((home,index)=>{
      if(home.pad){
        const pad=runwayStand({...home,rotation:home.pad},index,airportRandom)
        this.runways.push(pad)
        return pad.plane
      }
      if(!home.rotation)return parkedCraft(home,index)
      this.runway=runwayStand(home,index,airportRandom)
      this.runways.push(this.runway)
      return this.runway.plane
    })
    // Streaming additional districts must never reuse a retired network identity.
    let nextNpc=0
    const npc = (role, pos, path) => {
      const i = nextNpc++
      const a = actor('n' + i, pos, role, i % 12)
      // Keep one identity for the entire lifetime, including sleep and respawn.
      const draw=role==='ped'?appearanceRandom():1
      if(draw<.16)a.form='mouse'
      else if(draw<.28)a.form='egg'
      else if(appearanceRandom()<.2)a.form='pink'
      Object.assign(a._, { path, homePath:path, next: pos.next ?? 0, cycle: i, walkTime: 2 + i % 7 })
      this.npcs.push(a)
      return a
    }
    let nextVehicle=0
    const car = (kind, pos, path) => {
      const v = makeVehicle('v' + nextVehicle++, kind, pos, path)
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
    this.amusement=amusementLife(this,npc,car)
    this.scenery=scenicCrew(this,npc)
    this.visitSites=explorationLife(this,npc,car,airportRandom)
    this.watch=watchDistrict(this,npc,car,airportRandom)
    const extraTraffic=new Map()
    let nextCommute=0
    this.commute=()=>{
      if(this.time<nextCommute||!this.players.size)return
      nextCommute=this.time+2
      // The longest downtown loop is only 139 m from the spawn.
      // Keep the near field and the forward view clear of new/retiring traffic.
      const near=pos=>nearest(pos,this.players.values(),190,p=>p.hp&&
        (distance(p,pos)<70||(pos.x-p.x)*sin(p.yaw)+(pos.z-p.z)*cos(p.yaw)>-16))
      const rush=this.weather?.rush||0
      for(const [i,{v,n}] of extraTraffic){
        if(!this.vehicles.includes(v)||!this.npcs.includes(n)||v.seats[0]!==n.id){extraTraffic.delete(i);continue}
        if(rush>.17||near(v)||v.hp!==vehicleStats[v.kind].hp||v.seats.slice(1).some(Boolean)||n.hit||n.dragged||v.owner)continue
        this.vehicles.splice(this.vehicles.indexOf(v),1)
        this.npcs.splice(this.npcs.indexOf(n),1)
        extraTraffic.delete(i)
      }
      if(rush<.36)return
      for(const i of [2,7,10,13]){
        if(extraTraffic.has(i)||extraTraffic.size>=Math.ceil(rush*4))continue
        const path=routes[i],pos=atPath(path,(.28+i*.17+this.time*.011)%1)
        const kind=i%2?'bike':'sedan',probe={...pos,kind,y:ground(pos.x,pos.z)}
        if(near(pos)||blockedByWall(probe,vehicleStats[kind])||
          this.vehicles.some(v=>distance(v,pos)<11)||this.craft.some(v=>distance(v,pos)<19)||
          this.npcs.some(n=>distance(n,pos)<6))continue
        const v=car(kind,pos,path)
        v._.commuter=true
        const n=npc(i%2?'rider':'driver',pos,path)
        this.board(n,v,0,true)
        extraTraffic.set(i,{n,v})
        break
      }
    }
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
    const drop = { ...item, id: 'i' + this.nextId++, y: item.y??ground(item.x, item.z), _: { seed: item } }
    if (isThrowable(item.weapon)) drop.count = weapons[item.weapon].pack
    this.items.push(drop)
  }

  find(id) {
    if (id == null) return
    return this.players.get(id) ?? this.npcs.find(a => a.id === id)
  }

  add(id, name) {
    if (this.players.has(id)) return this.players.get(id)
    yieldBotSeat(this)
    const pos = this.entrySpot()
    const p = actor(id, pos ?? spawn)
    Object.assign(p, {
      name, armor: 100, helmet:50, death:null, money: 1_000_000, wanted: 0, weapon: 0, inventory: starterInventory(),
      slots:defaultSlots.slice(),loaded:false,spin:0,heat:0,overheat:false,holster:null,sling:null,
      protect: spawnProtection, pitch: 0, reload: 0, aim: false, crouch: false, dispatch: 0, combo: 0,
      airborne: false, vy: 0, garage: [], mods: {}, primed: false, charge: 0,
      waitingSpawn: false, swimming: false, parachute: false, rescue: 0,
      exitConfirm: 0, bail: 0, threat: 0, lockedBy: null, lockProgress: 0, jam: 0, jamCooldown: 0
    })
    Object.assign(p._, { input: {}, last: 0, dodge: 0, counter: 0, lock: 0, stun: 0, heat: 0 })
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
    if(!p.bot&&this.bots.size&&this.players.size===this.bots.size)clearBots(this)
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
    delete p._.offlineSince
    markSpawnSupply(p)
    yieldBotSeat(this)
    this.players.set(p.id, p)
    this.actors?.push(p)
    return p
  }

  input(id, raw) {
    const p = this.players.get(id)
    if (!p?.hp || !raw || p.transfer || p.attraction || p.arcade) return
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
    if(p.kind==='kraken')i.nitro=raw.nitro===true&&!p.seat&&!raw.safe&&!raw.wheel
    if(p.kind==='kraken'||p.kind==='invert')i.yaw=Number.isFinite(raw.yaw)?wrap(raw.yaw):p.yaw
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
    if(p.swimming&&i.jump&&!p._.jumpHeld&&!raw.safe&&!raw.wheel)p._.grip=true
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
      players: Array.from(this.players.values(), ({_,...p})=>{p.queuedRide=_.queueRide?.id??null;p.jumpQueued=!!_.jump;p.stunned=_.stun||0;p.rollLeft=_.dodge||0;p.rollYaw=_.roll??0;p.attackWait=_.cooldown||0;return p}), npcs:activeSnapshot(this.npcs),
      vehicles:activeSnapshot(this.vehicles), craft: this.craft.map(plain), shops: this.shops.map(plain), items: this.items.map(plain),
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
    if(op==='clearBots'&&p&&!p.bot)return clearBots(this)
    if (!p?.hp || p.transfer) return
    if(op==='spawnBot')return botAction(this,p,value)
    if(p.transit){
      if(op==='use'&&['podReady','afloat'].includes(p.transit.type))abyssUse(this,p)
      return
    }
    if(op==='use'&&abyssUse(this,p))return
    if(op==='use'&&eclipseUse(this,p,value))return
    if(op==='use'&&visit(this,p))return
    if(parkAction(this,p,op))return
    if(this.recovery&&((op==='equip'||op==='buy')&&Number.isInteger(value)&&value>=9||
      p.weapon>=WEAPON.BAT&&(op==='reload'||op==='drop'||op==='buy'&&value==='ammo'))){
      return this.notice(id,'維護模式 · 新增裝備暫停使用，庫存已保留')
    }
    if(p.kind==='kraken'&&p.vehicle&&(op==='equipment'||op==='reload'))
      return operateKraken(this,p,this.craft.find(c=>c.id===p.vehicle),op==='reload'?'reload':value)
    if(op==='reload'&&p.vehicle&&!p.rideGun){
      const v=(craftStats[p.kind]?this.craft:this.vehicles).find(v=>v.id===p.vehicle)
      return reloadMounted(this,p,v)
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
        for(const n of this.npcs)if(n.hp&&n.role==='ped'&&!n.vehicle&&abs(n.y-v.y)<2&&distance(n,v)<13&&this.seesDanger(n,v,1)){
          n._.hornYaw=atan2(v.x-n.x,v.z-n.z)
          n._.hornUntil=this.time+.57+.11*(n.variant%5)
        }
        this.events.push({type:'horn',id:v.id,kind:v.kind,...eyes(v,.6)})
      }
      if (value === 'beam') v.beam = ((v.beam ?? 1) + 1) % 3
      if (value === 'engine' || value === 'park') {
        if (hypot(v.speed,v.lateral) > 1) return this.notice(id,'請先停穩')
        if (value === 'engine') {
          if(v.seized)return this.notice(id,'引擎過熱損壞，請停穩後按 B 維修')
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
      if (p.vehicle) {
        if (p._.lock > 0) return
        if (craftStats[p.kind]) {
          if(dockExit(this,p))return
          return craftExit(this, p, false, true)
        }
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
      const v = vehicleActionTarget(p, this.vehicles, this.craft, this.players, value)
      if (v?.roll) {
        resetDrive(v)
        v.roll = 0
        v._.rollRate = 0
        return
      }
      if (p._.lock > 0) return
      if (p.swimming && !marine(v?.kind) && v?.kind!=='storm'&&v?.kind!=='amphibian') return this.notice(id, '游向碼頭，或按 U 請求救援')
      if (!v) return this.notice(id, '靠近車門後再試')
      if(v.kind==='kraken'){
        if(p.clearance!==v.generation||!this.abyssUnlock)return this.notice(id,'最高機密 · 請先到深淵計畫 B3 解除封鎖')
        if(this.abyssUnlock>this.time)return this.notice(id,'等待八臂解鎖 · '+Math.ceil(this.abyssUnlock-this.time)+' 秒')
      }
      if(v.kind==='voidwalker'&&v.generation){
        if(p.voidAccess!==v.generation||!v.startEnd)return this.notice(id,p.pass?'請先啟動 B4 虛空核心':'最高機密 · 請先取得 B4 通行權限')
        if(v.startEnd>this.time)return this.notice(id,'等待解纜 · '+Math.ceil(v.startEnd-this.time)+' 秒')
      }
      if(v.practice&&v.owner!==id)return this.notice(id,'陪練專用載具')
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
      if (!seat && !v.owner && (occupant?.role || !occupant && v.kind === 'patrol')) this.crime(p, v.kind === 'patrol' ? 2 : 1)
      if(!driver)this.beginTransfer(p,v,seat)
      return
    }
    if (p.vehicle) {
      if(canUseRiderGun(p.kind)){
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
        if(this.recovery&&(item.weapon>=WEAPON.BAT||item.supply==='ammo'&&p.weapon>=WEAPON.BAT))return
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
    if(craftStats[kind]?.facility)return this.notice(p.id,'機密載具僅限現場取得')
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
    restoreEngine(v)
    setVehicleHealth(v,fleetSpecs[v.kind].hp)
    if(v.kind==='kraken')v.canopyHits=0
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
    if(this.recovery&&p.weapon>=WEAPON.BAT)return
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
    const crush=v.damage?.[side<0?'left':'right']||0
    // A distorted hinge can still be forced part-way to allow an emergency exit.
    if(crush>.56)limit=min(limit,1.31-(crush-.56)*1.96)
    // Sweep the actual hinge, allowing for the thickness of the panel.
    // A wall, a post or the neighbouring car can stop it part-way through.
    for (let i=1;i<=12;i++) {
      const a=limit*i/12
      for (let j=1;j<=9;j++) {
        const r=span*j/9
        const q=directed(v,doorEnd-cos(a)*r,side*(hingeX+sin(a)*r))
        q.y+=.2
        if (!moveBody(q,0,0,.096,1.18,this.poles,waterCab(v)) || this.vehicles.some(u=>u!==v &&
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
      for(let t=.028;t<=plan.lead.seconds;t+=.028){
        const q=transferPose(plan,v,plan.start+(out?plan.duration-t:t))
        if(!this.free(p,q,v)||abs(supportHeight(q,v.y,this.poles)-v.y)>.5){
          this.notice(p.id,'機翼旁通道受阻，請改從另一側靠近')
          return false
        }
      }
    }
    if(plan.route){
      const open=()=>{
        for(let dt=.035;dt<plan.route.seconds;dt+=.035){
          const q=transferPose(plan,v,plan.start+(out?plan.duration-dt:dt))
          if(!this.free(p,q,null,radius(p),waterCab(v))||!(waterCab(v)&&submerged(q.x,q.z,q.y))&&abs((craftStats[v.kind]?supportHeight(q,v.y,this.poles):ground(q.x,q.z,v.y))-v.y)>.5)return false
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
      if(!seat&&v.kind==='kraken'&&inDiveBerth(v))openLock(this)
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
    const wetCab=waterCab(v)
    const blocked=pose.approaching ? !marine(v.kind)&&!this.free(p,pose,v,radius(p),wetCab) :
      pose.routeTravel!=null ? !this.free(p,pose,null,radius(p),wetCab) :
      !marine(v.kind)&&!moveBody(pose,0,0,.21,1.22,this.poles,wetCab)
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
      const swimExit=(wetCab||marine(v.kind))&&t.foot.y< -1&&submerged(t.foot.x,t.foot.z,t.foot.y)
      const dest=this.free(p,t.foot,null,radius(p),swimExit)&&clear(v,t.foot)?t.foot:anchor.step?null:this.exitSpot(p,v)
      if(!dest||distance(dest,t.foot)>1.85){
        this.endTransfer(p,true)
        return this.notice(p.id,'出口受阻，請移動載具再試')
      }
      this.endTransfer(p)
      this.leave(p,dest,false,true)
      if(swimExit&&dest===t.foot)enterWater(this,p,.58)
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
    if(v.generation&&(v.kind==='voidwalker'?a.voidAccess!==v.generation||!v.startEnd||v.startEnd>this.time:a.clearance!==v.generation||!this.abyssUnlock||this.abyssUnlock>this.time))return
    if(!seat&&v.trialPickup){v.trialUntil=this.time+90;v.trialPickup=0}
    v.seats[seat] = a.id
    if(transitioned&&!seat&&v.kind==='kraken'&&inDiveBerth(v)&&abs(v.x+1455)<1&&cos(v.yaw)>.999){
      v.departure=1
      v._.castOff=this.time+1.65
      v._.departureLimit=this.time+16
    }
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
      a.rideGun=canUseRiderGun(v.kind)&&!stations[v.kind]&&riderWeapon(a.weapon)
      if(a.rideGun)a.gunYaw=v.yaw
      if (twoWheeler(v.kind)||craftStats[v.kind]||stations[v.kind]) Object.assign(a._, { input: {}, press: null, launch: false, mountPress:null })
      if(stations[v.kind])v._.servo=null
      a.crouch = a.aim = false
      a._.lock = transitioned ? 0 : .4
    }
    action(a, initial || transitioned ? (riding(v.kind) ? 'ride' : 'drive') : 'enter')
  }

  free(a, dest, ignore, r = radius(a), allowWater = false) {
    if (!moveBody(dest, 0, 0, r, a.role ? 1.55 : 1.83, this.poles, allowWater)) return false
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
    if (marine(v.kind)&&!(v.kind==='kraken'&&!submerged(v.x,v.z,v.y))) {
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
      if(waterCab(v)&&hypot(v.speed,v.lateral)<=1){
      const at=directed(v,vehicleStats[v.kind].seatOffsets[a.seat][2],side*(w/2+1.18))
      at.y=water[0].y-1.18
      if(submerged(at.x,at.z,at.y)&&clear(v,at)&&this.free(a,at,incoming,radius(a),true))return at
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
      if(onSurfaceDeck(v.x,v.z)&&v.y>=.39&&v.y<=1.1){
        if(!onSurfaceDeck(dest.x,dest.z))continue
        dest.y=surfaceDeck.y
      }else if(v.grounded&&v.y>2&&v.kind!=='maglev'){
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
    if(p.y<=0&&deepPool(p.x,p.z)||p.y<=water[0].y&&submerged(p.x,p.z,p.y)){
      p.bail=0;m.bailVel=null
      return enterWater(this,p,1.2)
    }
    const floor = !poolAt(p.x,p.z)&&submerged(p.x,p.z,max(from,p.y))?water[0].y:supportHeight(p,max(from,p.y),this.poles,this.mobile)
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
    // Don't round a survivable, sub-18 m contact up to a lethal fall.
    const injury=fall<100?min(99,Math.round(fall)):Math.round(fall)
    const damage=min(200,injury+Math.ceil(exitDamage))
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

  craftBayClear(home,bodies,ignore) {
    return !blockedByWall(home,craftStats[home.kind],null,airBounds) &&
      !bodies.some(u=>u!==ignore&&carsTouch(home,u)) &&
      !this.actors.some(a=>a.hp&&!a.vehicle&&abs(a.y-home.y)<2&&contact(home,a,radius(a)+.6))
  }

  craftStep(v, bodies, dt) {
    if(v.service)v.service=down(v.service,dt)
    const m = v._
    m.crash = down(m.crash, dt)
    v.cooldown = down(v.cooldown, dt)
    if(v.launchAt&&launchStep(this,v,bodies))return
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
    if((v.summoned||v.practice) && !v.hp)return
    if (!v.summoned && !v.practice && (!v.hp || !craftStats[v.kind].facility&&m.abandoned > 70 && !v.seats.some(Boolean))) {
      v.respawn = down(v.respawn, dt)
      if (v.respawn) return
      if(m.runway){
        if(!this.actors.some(a=>a.transfer?.id===v.id))m.stored=true
        return
      }
      const home = parkedCraft(m.home, m.index)
      if(!this.craftBayClear(home,bodies,v))return
      if(craftStats[v.kind].facility){
        // The linked pair owns its remaining lifetime even if the issuing hull is rebuilt.
        if(!v.portals?.b){delete v.portals;delete v.gateActive}
        for(const key of ['field','ink','previousInk','inkWait','shockWait','gripping','jumpCharge','jumpWait','portalWait','armDamage','shock','smash','drain','canopyHits','departure','breach'])delete v[key]
        if(v.kind==='kraken')this.abyssUnlock=0
        v.generation=(v.generation||0)+1
        v.startEnd=v.waking=0
      }
      restoreEngine(v)
      Object.assign(v, home,{sinking:0,punctures:0,lightsBroken:0,park:false,destroyed:false,warningSmoke:false,depleted:false,ignition:true,boost:0})
      return
    }
    const driver = this.find(v.seats[0])
    if (!v.seats.some(Boolean)) {
      // The one metre water clearance is powered flight, never a parking surface.
      if(v.kind==='hoverbike'&&!v.carrier&&!m.float&&!m.boarding?.some(Boolean)&&
        (v.sinking||v.y<=1.001&&submerged(v.x,v.z,v.y))){
        const line=water[0].y,old=v.y
        v.sinking=(v.sinking||0)+dt
        v.ignition=false;v.rpm=v.speed=v.lateral=0
        v.vy=old>line?-4:-1
        v.y+=dt*v.vy
        if(old>line&&v.y<=line)this.events.push({type:'splash',id:v.id,x:v.x,y:line,z:v.z,force:1})
        if(v.y<line-3.5){v.hp=0;v.respawn=16}
        return
      }
      if (m.owner&&(!m.runway||m.departed)) m.abandoned += dt
      if (!v.carrier && !v.flightDeadline && !v.rpm && !v.speed && !v.lateral && !v.spin && v.grounded) {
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
    if(v.kind==='kraken'||v.kind==='sub'){
      v.gateOpen=v.berth?hatchTravel(v,this.time)>=.995:this.gateEnd>this.time
      if(v.drain||!driver&&inDiveBerth(v)){
        v.speed=v.vy=v.spin=v.lateral=0
        return
      }
    }
    const command = v.engineLock?{flight:true,z:0,brake:true}:v.expired?{crouch:true,z:0,brake:true}:recoveryInput(this, v, driver)
    if(driver&&(!helicopter(v.kind)||v.rpm>=1)&&nitrous(v.kind)&&command?.nitro&&!v.boostHeld&&(v.charge??1)>=1&&!command.brake&&
       (v.kind!=='skycar'||v.deploy>=.99)){
      this.events.push({type:'nitro',id:driver.id,...eyes(v,0)})
    }
    v._.rain=this.weather?.wetness??0
    navigate(v, command, dt, bodies, crash, prev => {
      if(v.kind==='kraken')clearAscent(this.surfaceTraffic,v,prev)
      liftContact(this,v,prev)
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
    if(flies(v.kind)&&flightExpired(v,this.time)){
      this.destroyHull(v,null,false,'boundary')
      return
    }
  }

  walk(a, dx, dz) {
    return walkBody(a, dx, dz, this.actors, this.mobile ?? this.vehicles.concat(this.craft),null,this.poles)
  }

  playerStep(p, dt) {
    const m = p._
    if (p.combo && this.time - m.lastPunch >= .85) p.combo = 0
    if (!p.transfer && this.time - m.last > .6) {m.input = {}; m.walkPhase=null}
    for (const key of ['dodge', 'counter', 'stun', 'lock', 'heat', 'recent', 'crimeDelay']) m[key] = down(m[key] || 0, dt)
    if (!m.heat && p.wanted && !p.dispatch) {
      p.wanted--
      m.heat = 7
    }
    p.protect = down(p.protect, dt)
    if(p.flightDeadline&&!p.vehicle&&flightExpired(p,this.time)){
      p.flightDeadline=0
      p.protect=0
      this.events.push({type:'boom',x:p.x,y:p.y,z:p.z,radius:3})
      this.hurt(p,p.hp,null,p.yaw,{cause:'boundary'})
      return
    }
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
    if(p.transit?.type==='metro')return railStep(this,p)
    if(p.transit?.ride)return waterRide(this,p)
    if(diveStep(this,p))return
    liftPassenger(this,p)
    if(resortStep(this,p,dt))return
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
    if(!p.airborne&&(p.y<=0&&deepPool(p.x,p.z)||p.y<=water[0].y&&submerged(p.x,p.z,p.y))){
      cancelThrow(p)
      return enterWater(this,p,.78+descent*.1+p.speed*.04)
    }
    if (m.touchdown && !p.airborne) {
      this.fallImpact(p,m.touchdown)
      if(!p.hp||p.bail)return
    }
    if (p.airborne) m.dodge = 0
    if(this.rangePilot===p.id&&pilotRange(this,p,i))return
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
        const rotary=p.weapon===WEAPON.GATLING&&p.inventory[WEAPON.GATLING]?.ammo&&!p.overheat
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
    if ((p.action==='punch'||p.action==='heavy')&&p.age<swingDuration(p.weapon,p.action==='heavy'))return
    if ((p.action==='shoot'||p.action==='exit')&&p.age<.26)return
    action(p, m.stun || p.hit > .24 ? 'hurt' : m.dodge ? 'dodge' : p.airborne ? 'jump' : p.reload ? 'reload' :
      p.aim && isMelee(p.weapon) ? 'block' : p.crouch ? 'crouch' : run ? 'run' : p.speed ? 'walk' : p.aim ? 'aim' : 'idle')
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
    if (v.summoned||v.practice) {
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
      if(m.clearWreck&&!v.respawn){
        delete m.clearWreck
        m.hiddenWreck=true
        return
      }
      if (v.respawn || nearest(m.home, this.actors, 3, a => a.hp)) return
      const home = { kind: v.kind, x: m.home.x, y: ground(m.home.x, m.home.z), z: m.home.z, yaw: m.home.yaw }
      if (blockedByWall(home, stats) || this.poleContact(home, true) || this.craft.some(u => carsTouch(home,u)) ||
          this.vehicles.some(u => u !== v && carsTouch(home, u))) return
      Object.assign(v, home, { destroyed:false,warningSmoke:false,hp: stats.hp, depleted:false, frontWing:0, speed:0, roll:0, broken:0, damage:emptyDamage, ...healthParts,
        blink:0, beam:1, ignition:true, park:false, service:0, door0:0, door1:0, stuck0:0, stuck1:0 })
      restoreEngine(v)
      m.kick=m.bounce=m.cross=m.dive=0
      resetDrive(v)
      Object.assign(m, { owner: null, next: m.home.next, abandoned: 0, crash: 0, blocked: 0, detour: null, backing: 0 })
    }
    if (v.sinking || v.kind!=='storm'&&v.kind!=='amphibian'&&!poolAt(v.x,v.z)&&submerged(v.x,v.z,v.y)) return this.sink(v, dt)
    deflate(v,dt)
    cooling(v,dt)
    if (v.roll) {
      const motorcycle=v.kind==='bike'||stats.bike
      v.roll = Math.sign(v.roll) * min(motorcycle?1.39:PI, abs(v.roll) + dt * (m.rollRate || 4))
      if(motorcycle&&(v.speed||v.lateral)){
        const speed=hypot(v.speed,v.lateral),vel=velocity(v)
        const steps=Math.ceil(speed*dt/.15)
        for(let i=0;i<steps;i++){
          const next={...v,x:v.x+vel.x*dt/steps,z:v.z+vel.z*dt/steps}
          next.y=roadHeight(next,v.y)
          if(abs(next.y-v.y)>.18||blockedByWall(next,stats,v,motorBounds,this.poles)||this.poleContact(next,true)||
             this.vehicles.some(a=>a!==v&&carsTouch(next,a))||this.craft.some(a=>carsTouch(next,a))||
             this.actors.some(a=>a.hp&&!a.vehicle&&abs(a.y-next.y)<1.6&&contact(next,a,radius(a)))){
            resetDrive(v)
            break
          }
          v.x=next.x;v.y=next.y;v.z=next.z
        }
        const drag=max(0,1-(6.7-1.35*(this.weather?.wetness||0))*dt/speed)
        v.speed*=drag;v.lateral*=drag
      }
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
      roadConditions(v,this.weather?.wetness??this.weather?.rain??0)
    }
    if (driver?.role && !driver.dragged && driver._.fear && driver._.wait < .26) {
      resetDrive(v)
      this.leave(driver)
      driver = null
    }
    const climbing=v.kind==='spider'&&spiderStep(v,driver&&!v.engineLock&&!v.expired&&v.ignition!==false?driver._.input:null,dt,
      q=>this.vehicles.some(u=>u!==v&&carsTouch(q,u))||this.craft.some(u=>carsTouch(q,u)))
    if(!climbing){
      if(v.engineLock)drive(v,{brake:true},dt)
      else if (driver?.role) {
        const before = v.speed
        if(driver.dragged){
          v.speed=down(abs(v.speed)*Math.exp(-5.2*dt),dt*4)*Math.sign(v.speed)
          v.steer=v.spin=0
        }else if(m.parking)easeIntoBay(this,v,driver)
          else this.autopilot(v, driver, dt)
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
        if (v.kind!=='storm'&&v.kind!=='amphibian' && !poolAt(v.x,v.z)&&submerged(v.x,v.z,v.y)) return this.sink(v,dt)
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
    }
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

  openSpawn(a,at){
    if(!this.safeAt(a,at))return false
    const head={x:at.x,y:at.y+1.65,z:at.z},up={x:0,y:1,z:0}
    const ceiling=airBounds.maxY-head.y
    return traceWall(head,up,.36)>=ceiling&&terrainHit(head,up,ceiling)>=ceiling
  }

  entrySpot() {
    for (const s of spawns) {
      if (nearest(s,this.players.values(),1)) continue
      for (const dx of [0,1,-1,2,-2]) {
        const at = { ...s, x: s.x+dx, y: ground(s.x+dx,s.z) }
        if (!nearest(at,this.players.values(),1) && this.openSpawn({},at)) return at
      }
    }
    return this.safeSpawn()
  }

  // Start from the death location. Project offshore deaths onto the closest
  // bank or island before searching, so the cost is independent of sea width.
  respawnNear(a) {
    const x=clamp(a.x,bounds.minX+3,bounds.maxX-3),z=clamp(a.z,bounds.minZ+3,bounds.maxZ-3)
    const origins=wetAt(x,z)?[
      {x:max(x,riverEast+3),z},
      {x:clamp(x,west+3,riverWest-3),z:min(z,mouth-3)},
      {x:clamp(x,island.x-island.w/2+3,island.x+island.w/2-3),
       z:clamp(z,island.z-island.d/2+3,island.z+island.d/2-3)}
    ].sort((p,q)=>distance(a,p)-distance(a,q)):[{x,z}]
    for(const origin of origins){
      for(const r of [12,22,36,56,88,136]){
        for(let i=0;i<12;i++){
          const yaw=i*PI/6+r*.17
          const x=origin.x+r*sin(yaw),z=origin.z+r*cos(yaw)
          if(x<bounds.minX+2||x>bounds.maxX-2||z<bounds.minZ+2||z>bounds.maxZ-2||wetAt(x,z))continue
          const at={x,z,y:ground(x,z),yaw:atan2(a.x-x,a.z-z)}
          if(submerged(x,z,at.y)||nearest(at,this.players.values(),10,p=>p!==a&&p.hp))continue
          if(this.openSpawn(a,at)&&[0,1,2,3].every(j=>{
            const q={x:x+1.5*sin(j*PI/2),z:z+1.5*cos(j*PI/2),y:at.y}
            return !wetAt(q.x,q.z)&&abs(ground(q.x,q.z,q.y)-at.y)<.5&&moveBody(q,0,0,.36,1.83,this.poles)
          }))return at
        }
      }
    }
  }

  safeSpawn(a = {}) {
    let best, low = Infinity
    const consider = s => {
      const at = { ...s, y: ground(s.x, s.z) }
      if (!this.openSpawn(a,at)) return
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
    if(m.stationary)return home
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
    const pos = a.role ? this.npcSpawn(a) : m.waitingHP ? this.entrySpot() : (!a.bot && this.respawnNear(a)) || this.safeSpawn(a)
    if (!pos) return this.waitForSpace(a)
    if (!a.role) {
      if(a.climb){a.climb=0;m.ascent=null}
      Object.assign(a, { protect: spawnProtection, aim: false, crouch: false, airborne: false, vy: 0,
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
    delete a._.tumble;delete a.tumble;delete a.tumblePhase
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
    abyssStep(this)
    eclipseStep(this,dt)
    sampleFields(this)
    beginGates(this)
    stepBots(this,dt)
    this.regionalLife()
    this.commute()
    this.watch()
    this.visitSites()
    this.amusement()
    this.scenery()
    this.fleetCrew()
    endTrials(this)
    const firstEvent = this.events.length
    while (this.hazards.length && this.time-this.hazards[0].time > 1) this.hazards.shift()
    for (const p of this.players.values()) {
      responseStep(this,p,dt)
    }
    this.actors = Array.from(this.players.values())
    for(const n of this.npcs)if(!n._.asleep)this.actors.push(n)
    this.mobile = this.vehicles.concat(this.craft)
    for(const a of this.mobile){
      if(a.poisoned)this.tickPoison(a)
      if(a.engineLock)a.engineLock=down(a.engineLock,dt)
    }
    for (const a of this.actors) {
      if(a.poisoned)this.tickPoison(a)
      if(a._.asleep)continue
      a.age += dt
      a.hit = down(a.hit, dt)
      if(!a.hit&&a.crashRoll)delete a.crashRoll
      if(a._.stationary&&a._.tumble){delete a._.tumble;delete a.tumble;delete a.tumblePhase}
      if(a.role&&a._.tumble)slideWalker(this,a,dt)
      if(!a.role){
        const held=a.weapon===WEAPON.GATLING&&a._.input.fire&&a.hp&&!a.reload&&!a.vehicle&&!a.bail&&
          a.inventory[WEAPON.GATLING]?.ammo&&!a._.stun&&!a._.dodge&&this.time-a._.last<=.6
        const spin=a.spin
        spool(a,held,dt)
        // Only carry the fraction of this step after the same uninterrupted
        // trigger became due. A tap, weapon change or reload starts fresh.
        const m=a._
        m.carry=!isMelee(a.weapon)&&!m.press && (m.input.fire||m.input.heavy) && m.lastWeapon===a.weapon &&
          !a.reload && m.cooldown>0 ? max(0,dt-m.cooldown) : 0
        if(held && spin<1 && a.spin===1)
          m.carry=max(0,dt-max(m.cooldown,(1-spin)*weapons[WEAPON.GATLING].spinUp))
      }
      a._.cooldown = down(a._.cooldown, dt)
      if (!a.hp) {
        if (!a._.tumble && a.age<1.6 && !a.waitingSpawn) this.slideDownhill(a,dt)
        a.respawn = down(a.respawn, dt)
        if (!a.respawn) this.revive(a)
      } else if(a.role&&a._.float)continue // fieldStep owns the suspended actor until touchdown
      else if(a._.stationary)onPost(this,a,dt)
      else if (a.role) {if(!a._.tumble)this.npcStep(a, dt)}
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
      if(!v._.asleep||!v.hp)this.carStep(v, dt)
      if(v._.hiddenWreck){
        delete v._.hiddenWreck
        this.vehicles.splice(i--,1)
        this.vaporized.push({body:v,list:this.vehicles,when:this.time+12})
      }else if (v._.stored) this.vehicles.splice(i--, 1)
    }
    const bodies = this.vehicles.concat(this.craft)
    for(let i=0;i<this.craft.length;i++){
      const v=this.craft[i]
      this.craftStep(v,bodies,dt)
      if(v.kind==='kraken')krakenStep(this,v,bodies,dt)
      if(v.kind==='tandem')cargoStep(this,v,bodies,dt)
      if(v._.stored)this.craft.splice(i--,1)
    }
    for(const v of this.craft)if(v.carrier)for(const [j,id] of v.seats.entries()){
      const rider=id&&this.find(id)
      if(rider&&!rider.transfer)Object.assign(rider,seatPose(v,j))
    }
    wakeStep(this)
    fieldStep(this,bodies,dt)
    finishGates(this,bodies)
    for(const stand of this.runways)stand.step(this,bodies)
    for (const v of bodies) if(stations[v.kind]&&!v._.asleep){
      if(v.kind==='frigate')deckTick(this,v)
      if(v._.readyWing)escortStep(this,v,bodies,dt)
      stationStep(this,v,bodies,dt)
      if(guided(v.kind))this.flightLock(v,this.players.get(v.kind==='falcon'&&v.seats[1]||v.seats[0]),bodies,dt)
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

// A wet approach still checks door sweeps, walls, people and other vehicles.
function waterCab(v){return (v.kind==='storm'||v.kind==='amphibian')&&v.y<=0&&submerged(v.x,v.z,v.y)}
