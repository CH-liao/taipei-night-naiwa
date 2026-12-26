import { shops, spawns, spawn, walks, routes, parked, ground, bounds, district, benches, nearbyPoles, deliveries, docks, airBounds } from './public/map.js'
import { weapons, supplies, seatPose, vehicleStats, traceWall, traceScene, traceCar, traceGlass, moveBody, eyeHeight } from './public/rules.js'
import { walkBody, bodyRadius as radius, vehicleContact as contact, maxHealth as health } from './public/rules.js'
import { heavyInput, nearestCar, nearestPickup, canSupply, supplyField, carPrices, craftStats, lockPoint } from './public/rules.js'
import { parkedCraft, navigate, bearing, acquire } from './public/flight.js'
import { isThrowable, throwCount, throwOffer, launchThrow, stepThrow } from './public/rules.js'
import { land, limitCeiling, movePlayer, supportHeight, walkAxes } from './public/locomotion.js'
import { strikePeak } from './public/feedback.js'
import { safeExitSpeed, emptyDamage, repairCost } from './public/rules.js'
import { chassis, drive, resetDrive, velocity, carsTouch, blockedByWall, impact } from './public/driving.js'
import { signalAt, cityTime, vendors, businessOpen } from './public/urban.js'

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
const idle = ['tilt', 'chin', 'cheeks', 'belly', 'laugh', 'point', 'wave', 'stretch', 'cross', 'sit', 'jump', 'cheer', 'idle']
const plain = ({ _, ...data }) => data
const eyes = (a, height) => ({ x: a.x, y: a.y + height, z: a.z })
const direction = (yaw, pitch) => ({ x: sin(yaw) * cos(pitch), z: cos(yaw) * cos(pitch), y: sin(pitch) })
const along = (o, d, t) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t })
const stack = n => ({ ammo: n ? 1 : 0, reserve: max(0, n - 1) })
const stock = w => isThrowable(w) ? stack(weapons[w].pack) : { ammo: weapons[w].clip, reserve: weapons[w].clip * 2 }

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
    yaw: pos.yaw, hp: vehicleStats[kind].hp, seats: [null, null], respawn: 0, siren: false, roll: 0, broken: 0,
    mod: 0, damage: emptyDamage,
    _: { home: pos, path, next: pos.next, crash: 0, abandoned: 0 }
  }
  resetDrive(v)
  return v
}

function atPath(path, fraction) {
  const i = Math.floor(fraction * path.length)
  const a = path[i], b = path[(i + 1) % path.length]
  const t = fraction * path.length - i
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), yaw: angle(a, b), next: (i + 1) % path.length }
}

export class World {
  players = new Map()
  npcs = []
  vehicles = []
  craft = docks.map(parkedCraft)
  items = []
  shops = []
  projectiles = []
  poles = new Map()
  events = []
  nextId = 0
  time = 0

  constructor() {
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
      this.shops.push({ id: s.id, type: s.type, x: s.x, z: s.z, clerk: clerk.id, robber: null, progress: 0, cooldown: 0 })
    }
    for (const s of shops) if (s.type !== 'garage') staff(s)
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
      friend._.partUntil = 12
    }
    this.seed = [
      { x: spawn.x, z: spawn.z + .5, weapon: 2 }, { x: 20, z: -9, weapon: 1 },
      { x: 15, z: -9, supply: 'ammo' },
      { x: 26, z: -9, weapon: 8 },
      ...walks.slice(1).map((path, i) => {
        const { x, z } = atPath(path, .37)
        return { x, z, ...(i % 2 ? { supply: ['med', 'armor', 'ammo'][i % 3] } : { weapon: 1 + i % 7 }) }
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
    let pos
    if (!this.projectiles.length && ![...this.players.values()].some(a => a._.recent)) {
      for (const s of spawns) {
        if (nearest(s, this.players.values(), 1)) continue
        for (const dx of [0,1,-1,2,-2]) {
          const at = { ...s, x: s.x+dx, y: ground(s.x+dx,s.z) }
          if (nearest(at, this.players.values(), 1) || !this.free({},at)) continue
          pos = at
          break
        }
        if (pos) break
      }
    }
    pos ??= this.safeSpawn() ?? spawn
    const p = actor(id, pos)
    Object.assign(p, {
      name, armor: 0, stamina: 100, money: 1200, wanted: 0, weapon: 0, inventory: weapons.map((w, i) => i ? null : stock(0)),
      protect: 3, pitch: 0, reload: 0, aim: false, crouch: false, dispatch: 0, combo: 0,
      airborne: false, vy: 0, garage: [], mods: {}, primed: false, charge: 0,
      exitConfirm: 0, bail: 0, threat: 0, lockedBy: null, lockProgress: 0, jam: 0, jamCooldown: 0
    })
    Object.assign(p._, { input: {}, last: 0, dodge: 0, counter: 0, lock: 0, stun: 0, heat: 0, rounds: [] })
    this.players.set(id, p)
    return p
  }

  remove(id) {
    this.disconnect(id)
  }

  disconnect(id) {
    const p = this.players.get(id)
    if (!p) return
    if (p.vehicle) {
      const v = this.vehicles.find(v => v.id === p.vehicle)
      this.leave(p)
      // Reconnecting is not a way to get a free stop at highway speed.
      if (v && distance(p,v) <= 5 && hypot(v.speed,v.lateral) > safeExitSpeed)
        this.bailOut(p, v, hypot(v.speed,v.lateral))
    }
    cancelThrow(p)
    for (const s of this.shops) if (s.robber === id) this.cancelRobbery(s)
    for (const n of this.npcs) if (n._.suspect === id) n._.suspect = n._.lastSeen = null
    this.players.delete(id)
    if (this.actors) this.actors = this.actors.filter(a => a !== p)
    this.projectiles = this.projectiles.filter(g => g.by !== id)
    // Pending hit effects need a victim in the same snapshot.
    this.events = this.events.filter(e => e.id !== id || (e.type !== 'hit' && e.type !== 'kill'))
    if (p.hp && !p.bail) action(p, 'idle')
    Object.assign(p, { speed: 0, protect: 0, aim: false, crouch: false, combo: 0, ack: 0,
      exitConfirm: 0, threat: 0, lockedBy: null, lockProgress: 0 })
    p._.swing = null
    Object.assign(p._, { offlineSince: this.time, input: {}, press: null, jump: false, dodge: 0, counter: 0 })
    delete p._.lastPunch
    return p
  }

  restore(p) {
    if (!p || p._.offlineSince === undefined || this.players.has(p.id)) return
    // Someone may have moved onto the old position or taken the vehicle.
    if (p.hp && !this.free(p, p)) {
      let spot
      for (let ring = 1; ring <= 5 && !spot; ring++) {
        for (let i = 0; i < 12; i++) {
          const x = p.x + .9 * ring * sin(i * PI / 6), z = p.z + .9 * ring * cos(i * PI / 6)
          const at = { x, z, y: ground(x, z, p.y) }
          if (abs(p.y - at.y) > 1.3 || !clear(p, at) || !this.free(p, at)) continue
          spot = at
          break
        }
      }
      if (!spot) return
      Object.assign(p, spot)
      land(p, spot.y)
    }
    // Relative timers were frozen while absent. Keep the same age for recorded shots.
    for (const r of p._.rounds) r.time += this.time - p._.offlineSince
    delete p._.offlineSince
    this.players.set(p.id, p)
    this.actors?.push(p)
    return p
  }

  input(id, raw) {
    const p = this.players.get(id)
    if (!p?.hp || !raw) return
    const i = p.vehicle ? { x: axis(raw.x), z: axis(raw.z) } : walkAxes(raw)
    if (!p.vehicle && !p.bail && Number.isFinite(raw.yaw)) p.yaw = wrap(raw.yaw)
    if (Number.isFinite(raw.pitch)) p.pitch = clamp(raw.pitch, -1.45, 1.45)
    for (const key of ['sprint', 'crouch', 'jump', 'aim', 'fire', 'brake']) i[key] = raw[key] === true
    if (!i.aim) p._.cancelAim = false
    if (!i.fire) p._.blockFire = false
    if (p._.blockFire) i.fire = false
    if (p.kind === 'hoverbike' && p.vehicle) {
      i.yaw = Number.isFinite(raw.yaw) ? wrap(raw.yaw) : p.yaw
      i.pitch = p.pitch
      if (i.fire && !p._.input.fire) p._.launch = true
    }
    i.heavy = heavyInput(p, raw.heavy)
    if (i.jump && !p._.jumpHeld && !p.airborne && !p.vehicle && !p._.dodge && !p._.stun) p._.jump = true
    p._.jumpHeld = i.jump
    if ((i.fire || i.heavy) && !p._.input.fire && !heavyInput(p, p._.input.heavy)) {
      p._.press = isThrowable(p.weapon) ? { ...i, yaw: p.yaw, pitch: p.pitch } : i
    }
    p._.input = i
    p._.last = this.time
  }

  snapshot() {
    const events = this.events
    this.events = []
    return {
      players: Array.from(this.players.values(), plain), npcs: this.npcs.map(plain),
      vehicles: this.vehicles.map(plain), craft: this.craft.map(plain), shops: this.shops.map(plain), items: this.items.map(plain),
      projectiles: this.projectiles.map(plain), poles: Array.from(this.poles.values(), plain), events
    }
  }

  notice(id, text) {
    this.events.push({ type: 'notice', id, text })
  }

  act(id, op, value) {
    const p = this.players.get(id)
    if (!p?.hp) return
    if (op === 'jam') return this.jam(p)
    if (p._.stun > 0 || p.bail) return
    if (op === 'cancel') return cancelThrow(p, true)
    if (op === 'repair') return this.repair(p)
    if (op === 'enter') {
      if (p._.lock > 0) return
      if (p.vehicle) {
        if (craftStats[p.kind]) {
          const v = this.craft.find(u => u.id === p.vehicle)
          if (!v.grounded || abs(v.speed) > 3 || !this.exitSpot(p, v)) {
            return this.notice(id, v.kind === 'boat' ? '請先減速靠岸' : '請先降落並停穩')
          }
          return this.leave(p)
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
        if (!spot) return this.notice(id, '車門被擋住，請移至空曠處')
        this.leave(p, spot)
        if (speed > safeExitSpeed) this.bailOut(p, v, speed)
        return
      }
      const v = nearestCar(p, this.vehicles, this.craft)
      if (!v) return this.notice(id, '靠近車門後再試')
      const driver = this.find(v.seats[0])
      const seat = value === 'passenger' || (driver && !driver.role && value !== 'steal') ? 1 : 0
      if (seat >= v.seats.length) return this.notice(id, '此載具沒有乘客座位')
      if (!seat && v.owner && v.owner !== id) return this.notice(id, '私人車輛，只有車主可以駕駛')
      const occupant = this.find(v.seats[seat])
      if (craftStats[v.kind]) {
        if (occupant) return this.notice(id, '座位已有人')
        return this.board(p, v, seat)
      }
      if (seat && occupant && !occupant.role) return this.notice(id, '乘客座已有人')
      if (occupant) {
        const spot = this.exitSpot(occupant, v, p)
        if (!spot) return this.notice(id, '車門被擋住')
        this.leave(occupant, spot)
        if (occupant.role) this.alarm(occupant, p)
      }
      const passenger = this.find(v.seats[1])
      if (!seat && passenger?.role) this.alarm(passenger, p)
      if (!seat && !v.owner && (occupant || v.kind === 'patrol' || v._.owner !== id)) this.crime(p, v.kind === 'patrol' ? 2 : 1)
      this.board(p, v, seat)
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
      if (craftStats[p.kind]) return
      if (op === 'reset' && !p.seat) {
        const v = this.vehicles.find(v => v.id === p.vehicle)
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
        if (!p.airborne && !p._.jump && p.stamina >= 24 && !p._.dodge && !p._.cooldown) {
          cancelThrow(p)
          const { x, z } = p._.input
          p._.roll = x || z ? atan2(x, z) : p.yaw + PI / 2
          p._.dodge = .34
          p.stamina -= 24
        }
        break
      case 'equip':
        if (Number.isInteger(value) && p.inventory[value] && value !== p.weapon) {
          cancelThrow(p)
          p._.press = null
          p._.swing = null
          p.weapon = value
          p.reload = 0
        }
        break
      case 'drop': return this.drop(p)
      case 'reload': {
        if (isThrowable(p.weapon)) return
        const w = weapons[p.weapon], mag = p.inventory[p.weapon]
        if (!p.reload && mag.reserve > 0 && mag.ammo < w.clip) p.reload = w.reload
        break
      }
      case 'use': {
        const item = nearestPickup(p, this.items)
        if (!item) return
        if (item.supply) {
          if (!this.supply(p, item.supply)) return
        } else if (isThrowable(item.weapon)) {
          const take = min(item.count, weapons[item.weapon].max - throwCount(p, item.weapon))
          if (!(take > 0)) return
          this.give(p, item.weapon, stack(take))
          item.count -= take
          this.notice(id, '拾取 ' + weapons[item.weapon].name + ' ×' + take)
          if (item.count) return
        } else this.give(p, item.weapon, item._.ammo)
        this.items.splice(this.items.indexOf(item), 1)
        if (item._.seed) item._.seed.ready = this.time + 20
        if (!isThrowable(item.weapon)) this.notice(id, '拾取 ' + (item.supply ? supplies[item.supply] : weapons[item.weapon]).name)
        break
      }
      case 'buy':
      case 'deliver':
      case 'rob': {
        const s = nearest(p, this.shops, 3.3, s => this.atShop(p, s))
        if (!s || s.robber) return this.notice(id, '店員暫時無法服務')
        const n = this.find(s.clerk)
        if (op === 'rob') {
          if (s.cooldown) return this.notice(id, '商店警戒中，請稍後再試')
          s.robber = id
          action(n, 'scared')
          this.notice(null, p.name + ' 正在搶劫' + (s.type === 'food' ? '便利商店' : s.type === 'garage' ? '車行' : '武器店'))
          return
        }
        if (s.type === 'garage') return this.deliver(p, n, value, op === 'buy')
        if (op === 'deliver') return
        const gun = Number.isInteger(value) && value > 0 && value < weapons.length
        const consumable = typeof value === 'string' && Object.hasOwn(supplies, value)
        if (!gun && !consumable) return
        if (s.type !== ((gun || value === 'armor' || value === 'ammo') ? 'arms' : 'food')) return
        const product = gun ? weapons[value] : supplies[value]
        const offer = gun && isThrowable(value) ? throwOffer(p, value) : null
        const price = offer?.price ?? product.price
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
        this.events.push({ type: 'buy', id })
        this.notice(id, '購買 ' + product.name + (offer ? ' ×' + offer.count : ''))
        break
      }
    }
  }

  deliver(p, clerk, kind, purchase) {
    if (typeof kind !== 'string' || !Object.hasOwn(carPrices, kind)) return
    const id = p.id, price = purchase ? carPrices[kind] : 0
    if (p.garage.includes(kind) === purchase) return this.notice(id, purchase ? '已擁有這輛車' : '尚未購買此車')
    if (p.money < price) return this.notice(id, '餘額不足')
    if (this.time < p._.deliveryAt) return this.notice(id, '請稍候再取車')
    const v = this.placeCar(p, kind, deliveries)
    if (!v) return this.notice(id, '請先清空交車位，並確認原車已停妥、無人乘坐且可行駛')
    if (purchase) p.garage = [...p.garage, kind]
    p.money -= price
    p._.deliveryAt = this.time + 2
    action(clerk, 'trade', true)
    this.events.push({ type: 'delivery', id, vehicle: v.id, kind, price, x: v.x, y: v.y, z: v.z })
    const side = v.x < clerk.x ? '西側' : '東側'
    this.notice(id, vehicleStats[kind].name + ' 已在店外' + side + '車位交車')
  }

  repair(p) {
    if (!p?.hp || p.seat !== 0 || !p.vehicle || craftStats[p.kind]) return
    const v = this.vehicles.find(v => v.id === p.vehicle)
    if (!v?.hp || v.roll || v.seats[0] !== p.id) return
    if (hypot(v.speed, v.lateral) >= 1 || abs(v.spin) > .2) return this.notice(p.id, '請先停穩再修車')
    const price = repairCost(v)
    if (!price) return this.notice(p.id, '車況良好')
    if (p.money < price) return this.notice(p.id, '餘額不足')
    p.money -= price
    Object.assign(v, { hp: vehicleStats[v.kind].hp, broken: 0, damage: emptyDamage })
    this.events.push({ type: 'repair', id: p.id, vehicle: v.id, price, ...eyes(v, .6) })
    this.notice(p.id, '維修完成，花費 $' + price)
  }

  applyMods(p, kind) {
    if (!p.garage.includes(kind)) return
    const v = this.vehicles.find(v => v.owner === p.id && v.kind === kind)
    if (v) v.mod = [1,2].includes(p.mods?.[kind]) ? p.mods[kind] : 0
    return v
  }

  callCar(p, kind, bays) {
    if (!p?.hp || p.vehicle || p.bail || !p.garage.includes(kind) || !Object.hasOwn(carPrices, kind)) return null
    return this.placeCar(p, kind, bays)
  }

  placeCar(p, kind, bays) {
    const id = p.id, previous = this.vehicles.find(v => v.owner === id)
    if (previous && (!previous.hp || previous.seats.some(Boolean) || hypot(previous.speed, previous.lateral) >= 1)) return null
    // Reserve space for the body and opening doors. Validate before replacing
    // the old vehicle or debiting the wallet, including same-tick purchases.
    for (const bay of bays) {
      if (![bay.x, bay.z, bay.yaw].every(Number.isFinite)) continue
      const v = makeVehicle('g' + this.nextId, kind, bay)
      if (blockedByWall(v, vehicleStats[kind]) || this.poleContact(v, true) || this.craft.some(u => carsTouch(v,u)) ||
          this.vehicles.some(u => u !== previous && carsTouch(v, u))) continue
      const inWay = a => a.hp && !a.vehicle && abs(a.y - v.y) < 2 && contact(v, a, radius(a) + .7)
      if (this.npcs.some(inWay) || [...this.players.values()].some(inWay)) continue
      if (previous) {
        this.vehicles.splice(this.vehicles.indexOf(previous), 1)
        p._.storedCars ??= {}
        const { hp, broken, damage } = previous
        p._.storedCars[previous.kind] = { hp, broken, damage }
      }
      Object.assign(v, p._.storedCars?.[kind])
      if (p._.storedCars) delete p._.storedCars[kind]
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
    p.weapon = w
    p.reload = 0
  }

  drop(p) {
    if (!p.weapon) return
    p._.swing = null
    cancelThrow(p)
    const count = throwCount(p)
    if (!isThrowable(p.weapon) || count) {
      const item = { id: 'i' + this.nextId++, x: p.x, y: ground(p.x, p.z, p.y), z: p.z, weapon: p.weapon,
        _: { expires: this.time + 60 } }
      if (isThrowable(p.weapon)) item.count = count
      else item._.ammo = p.inventory[p.weapon]
      this.items.push(item)
    }
    p.inventory[p.weapon] = null
    p.weapon = p.reload = 0
  }

  supply(p, key) {
    if (!canSupply(p, key)) return this.notice(p.id, key === 'ammo' ? '請先裝備需要補給的槍械' : '目前無需補充')
    if (key === 'ammo') {
      if (isThrowable(p.weapon)) {
        p.inventory[p.weapon] = stack(throwCount(p) + 1)
        return true
      }
      const mag = p.inventory[p.weapon], size = weapons[p.weapon].clip
      mag.reserve = min(size * 6, mag.reserve + size * 2)
    } else {
      const field = supplyField(key)
      p[field] = min(100, p[field] + (key === 'food' ? 30 : 100))
    }
    return true
  }

  atShop(p, s) {
    const clerk = this.find(s.clerk)
    return p?.hp && !p.vehicle && clerk.hp && !clerk._.fear && businessOpen(s.id,this.time) && distance(p, s) <= 3.3 && clear(p, clerk)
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
    if (!this.atShop(p, s)) return this.cancelRobbery(s)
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

  board(a, v, seat, initial = false) {
    if (!a.hp || a.vehicle || !v.hp || v.roll || v.seats[seat] !== null) return
    if (v.owner && !seat && v.owner !== a.id) return
    v.seats[seat] = a.id
    if (!initial && v.kind !== 'bike' && !craftStats[v.kind]) v[seat ? 'door1' : 'door0'] = .49
    v._.abandoned = 0
    Object.assign(a, seatPose(v, seat), { vehicle: v.id, kind: v.kind, seat, speed: v.speed })
    if (initial) Object.assign(a._, { car: v.id, seat })
    if (!a.role) {
      cancelThrow(a)
      if (seat === 0) v._.owner = a.id
      land(a, a.y)
      a.reload = a.protect = a._.dodge = 0
      a._.swing = null
      a.exitConfirm = 0
      a._.jump = false
      if (craftStats[v.kind]) Object.assign(a._, { input: {}, press: null, launch: false })
      a.crouch = a.aim = false
      a._.lock = .4
    }
    action(a, initial ? (v.kind === 'bike' ? 'ride' : 'drive') : 'enter')
  }

  free(a, dest, ignore) {
    const r = radius(a)
    if (!moveBody(dest, 0, 0, r, a.role ? 1.55 : 1.83)) return false
    if (nearbyPoles(dest.x, dest.z).some(p => !this.poles.has(p.id) && abs(p.y-dest.y) < 1.8 && distance(p,dest) < r + .2)) return false
    if (this.vehicles.some(v => abs(v.y - dest.y) < 1.65 && contact(v, dest, r))) return false
    if (this.craft.some(v => abs(v.y - dest.y) < 1.8 && contact(v, dest, r))) return false
    for (const list of [this.players.values(), this.npcs]) {
      for (const b of list) if (a !== b && b !== ignore && b.hp && !b.vehicle && abs(b.y - dest.y) < 1.3 && distance(b, dest) < radius(b) + r) return false
    }
    return true
  }

  exitSpot(a, v, incoming) {
    if (v.kind === 'boat') {
      for (const dz of [0, 1, -1, 2, -2]) {
        const spot = { x: bounds.minX + .9, y: 0, z: v.z + dz }
        if (distance(v, spot) <= 5.5 && clear(v, spot) && this.free(a, spot)) return spot
      }
      return
    }
    const side = a.seat ? 1 : -1
    const { w, d } = vehicleStats[v.kind] ?? craftStats[v.kind]
    if (vehicleStats[v.kind]) {
      // Probe the actual door opening, not just a free endpoint on the far
      // side of a thin wall. A vacant adjacent seat allows crossing the cabin.
      const seatZ = vehicleStats[v.kind].seatZ ?? 0
      for (const sign of [side, -side]) {
        if (sign !== side && v.seats[1 - a.seat] && v.kind !== 'bike') continue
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
      return
    }
    const offset = side * (w / 2 + .68)
    for (const [x, z] of [[offset, 0], [offset, -.98], [offset, .98], [-offset, 0], [0, -d / 2 - .68], [0, d / 2 + .68]]) {
      const dest = { x: v.x + cos(v.yaw) * x + sin(v.yaw) * z, z: v.z - sin(v.yaw) * x + cos(v.yaw) * z, y: v.y }
      if (clear(v, dest) && this.free(a, dest)) return dest
    }
  }

  leave(a, spot) {
    const special = craftStats[a.kind]
    const v = (special ? this.craft : this.vehicles).find(v => v.id === a.vehicle)
    let dest = spot || ((!special || v.grounded) && this.exitSpot(a, v))
    // Forced ejections, including rollovers, must not leave a body inside
    // the chassis even if the cabin door is pinned shut.
    if (!dest && !special) {
      for (let ring = 2; ring <= 5 && !dest; ring++) {
        for (let i = 0; i < 16; i++) {
          const x = v.x + ring * sin(i*PI/8), z = v.z + ring * cos(i*PI/8)
          const at = { x, z, y: ground(x, z, v.y) }
          if (abs(at.y - v.y) < 1 && clear(v, at, .28, .28) && this.free(a, at)) {
            dest = at
            break
          }
        }
      }
    }
    const door = dest && (dest.x-v.x)*cos(v.yaw) - (dest.z-v.z)*sin(v.yaw) > 0 ? 1 : 0
    v.seats[a.seat] = null
    if (!special && v.kind !== 'bike' && v.hp) v[door ? 'door1' : 'door0'] = .49
    if (a.role) {
      const near = nearest(v, walks.flat(), Infinity)
      a._.path = walks.find(path => path.includes(near))
      a._.next = a._.path.indexOf(near)
    } else Object.assign(a._, { input: {}, jump: false, press: null })
    if (!a.role) a.exitConfirm = 0
    if (dest) Object.assign(a, dest)
    else {
      // Forced departure (destruction, death or disconnect) over water or
      // in flight must not strand a player outside the walkable city.
      Object.assign(a, spawns.find(s => this.free(a, { ...s, y: 0 })) ?? spawn)
    }
    a.y = ground(a.x, a.z, v.y)
    Object.assign(a, { seat: -1, kind: null, vehicle: null, speed: 0, steer: 0 })
    a._.lock = .5
    action(a, 'exit')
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
      p.y += p.vy * dt
      p.vy -= 19 * dt
      limitCeiling(p, from)
    }
    const steps = max(1, Math.ceil(hypot(vel.x, vel.z) * dt / .18))
    for (let i = 0; i < steps; i++) {
      if (!this.walk(p, vel.x * dt/steps, vel.z * dt/steps)) {
        vel.speed += hypot(vel.x, vel.z) * .35
        vel.x = vel.z = 0
        break
      }
    }
    const floor = supportHeight(p, max(from,p.y))
    if (p.y <= floor || !p.airborne && p.y-floor < .2) {
      land(p, floor)
      if (!vel.landed) {
        vel.landed = true
        vel.x *= .46
        vel.z *= .46
        p.stamina = max(0, p.stamina - min(60, vel.speed*1.4))
        this.hurt(p, min(100, (vel.speed - 4) * 1.68), null, vel.impact)
        if (!p.hp) return
      }
      action(p, p.bail > .21 ? 'dodge' : 'hurt')
    } else p.airborne = true
    const drag = Math.exp(-dt * (p.airborne ? .9 : 8.5))
    vel.x *= drag
    vel.z *= drag
    p.speed = hypot(vel.x,vel.z)
    if (!p.bail) {
      p.speed = 0
      m.bailVel = null
    }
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
    if (traceWall(o,ray) < range) return false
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
    const blast = kind === 'blast', quiet = !blast && (source.weapon < 2 || isThrowable(source.weapon))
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
    m.alert = m.visit = m.paid = m.crossing = m.partner = null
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

  hurt(a, damage, by, impact, contact) {
    if (a._.offlineSince !== undefined) return
    const melee = contact?.weapon < 2
    if (!a.hp || a.protect > 0 || (melee && a._.dodge) || (by && cop(by) && !a.dispatch)) return
    const guard = melee && a.aim && a.weapon < 2 && !a._.swing && !a.bail && !a._.stun &&
      a.stamina >= 10 && cos(impact - a.yaw) < -.3
    if (guard) {
      damage *= .18
      a._.counter = .65
      a.stamina -= 10
    }
    damage = Math.ceil(damage)
    const absorbed = min(a.armor || 0, damage)
    if (absorbed) a.armor -= absorbed
    const lost = min(a.hp, damage - absorbed)
    a.hp -= lost
    a.hit = .36
    a.impact = impact
    this.events.push({ type: 'hit', id: a.id, by: by?.id, damage: lost, absorbed, hp: a.hp,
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
    if (a.vehicle) this.leave(a)
    if (a.action === 'chair') this.unseat(a)
    a.respawn = a.role ? 10 : 4
    a.speed = 0
    if (!a.role) {
      land(a)
      this.drop(a)
      a.dispatch = a.wanted = a.reload = 0
      a._.rounds.length = 0
      a._.input = {}
      a._.press = null
      a._.swing = a._.bailVel = null
      a.bail = a.exitConfirm = a.jam = 0
    }
    action(a, 'dead')
    this.events.push({ type: 'kill', id: a.id, by: by?.id })
  }

  dent(v, damage, by, point) {
    if (!v.hp) return
    const lost = min(v.hp, Math.ceil(damage))
    v.hp -= lost
    const spec = vehicleStats[v.kind]
    if (spec && lost > 0) {
      const dx = point ? point.x - v.x : 0, dz = point ? point.z - v.z : 0
      const x = (dx * cos(v.yaw) - dz * sin(v.yaw)) / spec.w
      const z = (dx * sin(v.yaw) + dz * cos(v.yaw)) / spec.d
      const zone = abs(z) >= abs(x) ? z >= 0 ? 'front' : 'rear' : x < 0 ? 'left' : 'right'
      v.damage = { ...v.damage, [zone]: min(1, v.damage[zone] + 2 * lost / spec.hp) }
    }
    if (!v.hp) {
      if (by) this.crime(by, 1)
      v.respawn = 16
      resetDrive(v)
      if (craftStats[v.kind]) Object.assign(v, { vy: 0, bank: 0, pitch: 0, rpm: 0, target: null, lock: 0 })
      v.siren = false
      this.events.push({ type: 'boom', ...eyes(v, .8) })
      for (const id of v.seats) {
        const a = this.find(id)
        if (a) {
          this.leave(a)
          this.hurt(a, 85, by, angle(v, a))
        }
      }
    }
  }

  trace(source, origin, dir, range) {
    return traceScene(source, origin, dir, range, this.vehicles, this.actors, this.craft)
  }

  shot(a, weapon, origin, end, target, first = true, heavy = false, projectile, swing) {
    this.events.push({ type: 'shot', id: a.id, weapon, first, heavy, targetId: target?.id, projectile,
      ...origin, tx: end.x, ty: end.y, tz: end.z, ...(swing && { strike: swing.strike, combo: swing.combo }) })
    if (isThrowable(weapon)) return
    for (const { car, pane, angle, x, y, z, dx, dy, dz } of traceGlass(origin, end, this.vehicles, this.craft)) {
      car.broken |= 1 << pane
      this.events.push({ type: 'glass', id: car.id, pane, angle: angle || undefined, x, y, z, dx, dy, dz })
    }
  }

  attack(p, i) {
    const k = p.weapon, w = weapons[k], mag = p.inventory[k]
    const melee = k < 2
    // A queued melee press can outlive the equipped weapon.
    if (!melee && !i.fire) return
    if (p.reload || p._.dodge || p._.cooldown || p._.stun) return
    if (w.throwable && (!p._.press?.fire || p._.cancelAim)) return
    if (!melee && !mag.ammo) return this.act(p.id, 'reload')
    const heavy = melee && i.heavy
    const cost = melee ? heavy ? 22 : 8 : 0
    if (p.stamina < cost) return
    p.stamina -= cost
    p.protect = 0
    p._.cooldown = w.rate * (heavy ? 1.6 : 1)
    if (!melee) p._.recent = 4
    action(p, melee ? heavy ? 'heavy' : 'punch' : w.throwable ? 'throw' : 'shoot', true)
    const origin = eyes(p, eyeHeight(p))
    if (!melee) mag.ammo--
    if (w.throwable) {
      const g = { id: 'g' + this.nextId++, ...launchThrow(p, i) }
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
      p._.swing = { ...swing, yaw: p.yaw, at: this.time + peak, counter: !!p._.counter }
      p._.counter = 0
      this.events.push({ type: 'swing', id: p.id, ...origin, ...swing })
      return
    }
    const hits = new Map()
    const count = k === 4 ? 7 : 1
    for (let j = 0; j < count; j++) {
      const spread = p.aim && !j ? 0 : w.spread
      const yaw = p.yaw + (Math.random() - .5) * spread, pitch = p.pitch + (Math.random() - .5) * spread
      const { target, part, end } = this.trace(p, origin, direction(yaw, pitch), w.range)
      this.shot(p, k, origin, end, target, !j)
      if (target) {
        const factor = part === 'head' ? 1.55 : part === 'leg' || part === 'arm' ? .8 : 1
        // Keep the first contact per victim, but round only the total pellet damage.
        if (!hits.has(target)) hits.set(target, { damage: 0, point: end, impact: wrap(yaw) })
        hits.get(target).damage += w.damage * factor
      }
    }
    let injured = false
    for (const [target, {damage, point, impact}] of hits) {
      if (target.seats) this.dent(target, damage, p, point)
      else if (target.hp && !target.protect) {
        this.hurt(target, damage, p, impact, { weapon: k, point })
        injured = true
      }
    }
    this.gunfire(p, injured)
  }

  // Resolve once on the nearest simulation tick to the animated strike, after
  // everyone has moved. No target id or point is reserved on button press.
  resolveSwing(p, dt) {
    const s = p._.swing
    if (!s || this.time + dt / 2 < s.at) return
    p._.swing = null
    const { weapon, heavy, combo, counter, strike } = s
    if (!p.hp || p.vehicle || p.weapon !== weapon || p._.stun || p._.dodge || p.bail) return
    p._.recent = 4
    const w = weapons[weapon], origin = eyes(p, eyeHeight(p))
    // A quick turn cannot leave a second contact arc behind the player.
    if (cos(p.yaw-s.yaw) < .3) return
    const yaw = s.yaw + clamp(wrap(p.yaw - s.yaw), -.32, .32)
    const a = nearest(p, this.actors, w.range, a => a !== p && a.hp && !a._.dodge &&
      abs(a.y - p.y) < 1.1 && cos(angle(p, a) - yaw) > .48)
    const dir = a ? direction(angle(p, a), atan2(a.y + .79 - origin.y, distance(p, a))) : direction(yaw, -.25)
    const { target, end } = this.trace(p, origin, dir, w.range + .17)
    this.shot(p, weapon, origin, end, target?._.dodge ? null : target, true, heavy, undefined, s)
    const strength = w.damage * (counter ? 2 : heavy ? 1.8 : combo === 2 ? 1.5 : 1)
    if (target?.seats) this.dent(target, strength, p, end)
    else if (target) this.hurt(target, strength, p, atan2(dir.x, dir.z),
      { weapon, point: end, heavy, counter, combo, strike })
    this.witnesses(p)
  }

  projectileStep(g, dt) {
    if (g.kind === 'bolt') return this.boltStep(g, dt)
    const material = stepThrow(g, this, dt)
    const event = { id: g.by, projectile: g.id, weapon: g.weapon, ...eyes(g, 0) }
    if (material) this.events.push({ type: 'bounce', ...event, material })
    if (g.fuse > 0) return true
    const p = this.players.get(g.by)
    const w = weapons[g.weapon], bodies = this.vehicles.concat(this.craft)
    this.events.push({ type: 'boom', ...event, radius: w.radius })
    this.witnesses(g, 'blast')
    for (const a of [...this.actors, ...bodies]) {
      if (!a.hp || distance(g, a) > w.radius) continue
      const d = bearing(g, lockPoint(a))
      if (d.dist >= w.radius || traceWall(g, d) < d.dist) continue
      if (bodies.some(v => v !== a && v.id !== a.vehicle && abs(g.x-v.x) < d.dist+6 &&
          abs(g.z-v.z) < d.dist+6 && traceCar(g, d, v) < d.dist)) continue
      const dmg = w.damage * min(1, 2*(1-d.dist/w.radius))
      if (a.seats) this.dent(a, dmg, p, g)
      else {
        this.hurt(a, dmg, p, angle(g, a))
        if (w.stun && a.hp && !a.protect) a._.stun = max(a._.stun || 0, w.stun)
      }
    }
    return false
  }

  canLock(pilot, a) {
    const protectedPeer = p => p && (p.jam || (pilot.team && pilot.team === p.team))
    return a.seats ? !a.seats.some(id => protectedPeer(this.players.get(id))) : !protectedPeer(a)
  }

  threats() {
    for (const p of this.players.values()) {
      p.threat = p.lockProgress = 0
      p.lockedBy = null
      if (!p.hp) continue
      const targeted = id => id && (id === p.id || id === p.vehicle)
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
    const aimedAtUs = id => id && (id === p.id || id === p.vehicle)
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
    const input = pilot?._.input
    const fire = !!pilot?._.launch
    if (pilot) pilot._.launch = false
    const origin = eyes(v, .88)
    const target = !v.cooldown && pilot && acquire(v, origin, input, this.actors, bodies, a => this.canLock(pilot, a))
    const id = target?.id ?? null
    const event = (type, projectile) => this.events.push({
      type, id: v.id, by: pilot?.id, target: v.target, projectile, ...origin
    })
    if (id !== v.target) {
      if (v.target) event('lost')
      v.target = id
      v.lock = 0
    }
    if (!target) return
    if (v.lock < 1) {
      v.lock = min(1, v.lock + dt / .85)
      if (v.lock === 1) event('locked')
    }
    if (!fire || v.lock < 1) return
    const dir = bearing(origin, lockPoint(target))
    const bolt = { id: 'b' + this.nextId++, kind: 'bolt', source: v.id, by: pilot.id,
      target: id, ...origin, yaw: atan2(dir.x, dir.z), pitch: Math.asin(dir.y), _: { dir, life: 3 } }
    this.projectiles.push(bolt)
    event('launch', bolt.id)
    v.cooldown = 2.6
    v.lock = 0
    v.target = null
  }

  boltStep(g, dt) {
    const pilot = this.players.get(g.by)
    if (!pilot) return false
    const bodies = this.vehicles.concat(this.craft).filter(v => v.id !== g.source)
    const target = this.find(g.target) ?? bodies.find(v => v.id === g.target)
    const m = g._
    m.life -= dt
    if (target?.hp && !target.vehicle && !target.protect && this.canLock(pilot, target)) {
      const next = bearing(g, lockPoint(target))
      // Blend the game projectile's heading, then sweep its whole travelled
      // segment. The selected target cannot override an intervening collider.
      const u = max(1 - Math.exp(-dt * 11), clamp((9 - next.dist) / 7, 0, 1))
      const x = m.dir.x + u * (next.x - m.dir.x)
      const y = m.dir.y + u * (next.y - m.dir.y)
      const z = m.dir.z + u * (next.z - m.dir.z)
      const length = hypot(x, y, z)
      if (length > .001) m.dir = { x: x/length, y: y/length, z: z/length }
    } else g.target = null
    const d = m.dir, travel = dt * 52
    g.yaw = atan2(d.x, d.z)
    g.pitch = Math.asin(clamp(d.y, -1, 1))
    const { target: struck, end } = traceScene(pilot, g, d, travel, bodies, this.actors)
    const blocked = hypot(distance(g, end), g.y - end.y) < travel - 1e-6
    Object.assign(g, end)
    if (!struck && !blocked && m.life > 0) return true
    this.events.push({ type: 'burst', projectile: g.id, id: g.source, by: g.by, target: struck?.id ?? null, ...end })
    if (!struck && !blocked) return false
    this.witnesses(g, 'blast')
    // Process actors first: a destroyed hull may immediately unseat them.
    for (const a of [...this.actors, ...bodies]) {
      if (a === pilot || !a.hp) continue
      const point = lockPoint(a)
      const range = a === struck ? 0 : hypot(distance(g, point), g.y - point.y)
      if (range >= 4 || (range && traceWall(along(g, d, -.06), bearing(g, point)) < range)) continue
      const damage = (a.seats ? 180 : a.vehicle ? 38 : 110) * (1 - range / 4)
      if (a.seats) this.dent(a, damage, pilot, g)
      else this.hurt(a, damage, pilot, a === struck ? g.yaw : angle(g, a))
    }
    return false
  }

  craftStep(v, bodies, dt) {
    const m = v._
    m.crash = down(m.crash, dt)
    v.cooldown = down(v.cooldown, dt)
    if (!v.hp || m.abandoned > 70) {
      v.respawn = down(v.respawn, dt)
      if (v.respawn) return
      const home = parkedCraft(m.home, m.index)
      if (blockedByWall(home, craftStats[v.kind], null, airBounds) ||
          bodies.some(u => u !== v && carsTouch(home, u)) ||
          this.actors.some(a => a.hp && !a.vehicle && abs(a.y - home.y) < 2 && contact(home, a, radius(a) + .6))) return
      Object.assign(v, home)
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
    const crash = (speed, other) => {
      if (m.crash || speed < 4 || !v.hp) return
      m.crash = .5
      this.events.push({ type: 'crash', id: v.id, other: other?.id, face: 'front', speed, ...eyes(v, .65) })
      if (other?.hp) this.dent(other, speed * 2, driver)
      this.dent(v, speed * 2.2, driver)
    }
    navigate(v, driver?._.input, dt, bodies, crash, prev => {
      if (v.kind !== 'boat' && v.y < 7) {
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
        if (!a.hp || a.vehicle || a.y >= v.y + craftStats[v.kind].height || a.y + 1.65 <= v.y ||
            abs(v.x - a.x) > 6 || abs(v.z - a.z) > 6) continue
        const push = contact(v, a, radius(a))
        if (!push) continue
        const speed = hypot(v.speed, v.lateral, v.vy)
        if (!a.hit && speed > 3) this.hurt(a, speed * 6, driver, atan2(push.x,push.z))
        if (a.hp && !moveBody(a, push.x, push.z, radius(a))) {
          Object.assign(v, prev, { speed: 0, lateral: 0, vy: 0 })
          return false
        }
      }
      return true
    })
    if (!v.hp) return
    for (const [seat, id] of v.seats.entries()) {
      const a = this.find(id)
      if (!a) continue
      Object.assign(a, seatPose(v, seat), { speed: v.speed, steer: v.steer })
      if (a.action === 'enter' && a.age < .38 || a.action === 'hurt' && a.hit > .14) continue
      action(a, v.kind === 'hoverbike' ? 'ride' : 'drive')
    }
    if (v.kind === 'hoverbike') this.flightLock(v, driver, bodies, dt)
  }

  walk(a, dx, dz) {
    return walkBody(a, dx, dz, this.actors, this.vehicles, this.craft)
  }

  playerStep(p, dt) {
    const m = p._
    if (p.combo && this.time - m.lastPunch >= .85) p.combo = 0
    if (this.time - m.last > .6) m.input = {}
    for (const key of ['dodge', 'counter', 'stun', 'lock', 'heat', 'recent', 'crimeDelay']) m[key] = down(m[key] || 0, dt)
    if (!m.heat && p.wanted) {
      p.wanted--
      m.heat = 7
    }
    p.protect = down(p.protect, dt)
    p.exitConfirm = down(p.exitConfirm, dt)
    p.jam = down(p.jam, dt)
    p.jamCooldown = down(p.jamCooldown, dt)
    if (p.bail) return this.bailStep(p, dt)
    if (p.vehicle) {
      m.press = m.jump = null
      return
    }
    if (p.reload) {
      p.reload = down(p.reload, dt)
      if (!p.reload) {
        const mag = p.inventory[p.weapon], amt = min(mag.reserve, weapons[p.weapon].clip - mag.ammo)
        mag.ammo += amt
        mag.reserve -= amt
      }
    }
    const i = m.input
    const recovery = min(100 - p.stamina, dt * 15)
    const run = movePlayer(p, i, dt, this.actors, this.vehicles.concat(this.craft), m)
    if (run) p.stamina = max(0, p.stamina - dt * 13)
    else if (!m.dodge && !m.cooldown && !p.aim) p.stamina += recovery
    if (p.airborne) m.dodge = 0
    m.jump = false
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
    if (m.press || i.fire || i.heavy) this.attack(p, m.press || i)
    // Alert witnesses only after all pellets have been tested against the visible poses.
    if (m.recent === 4 && p.weapon >= 2) this.witnesses(p)
    m.press = null
    if (p.primed) return action(p, 'prime')
    if (p.action === 'throw' && p.age < .46 || p.action === 'cancel' && p.age < .28) return
    if (['punch', 'heavy', 'shoot', 'exit'].includes(p.action) && p.age < .26) return
    action(p, m.stun || p.hit > .24 ? 'hurt' : m.dodge ? 'dodge' : p.airborne ? 'jump' : p.reload ? 'reload' :
      p.aim && p.weapon < 2 ? 'block' : p.crouch ? 'crouch' : run ? 'run' : p.speed ? 'walk' : p.aim ? 'aim' : 'idle')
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
      action(n, m.fear < .6 ? 'chin' : 'cover')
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
        if (!moveBody(q, 0, 0, .46, 1.55) ||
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
    n.intent = ahead ? 'queue' : 'shop'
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
    } else if (this.time > m.paid - 1) action(n, 'cheer')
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
    const near = nearest(n, this.players.values(), 5, p => p.hp && clear(n, p))
    n.look = near ? clamp(wrap(angle(n, near) - n.yaw), -.6, .6) : 0
    if (!cop(n) && near && (near.action === 'jump' || near.action === 'dodge') && (!m.laughed || this.time > m.laughed + 6)) {
      m.laughed = this.time
      m.greeting = true
      m.wait = 2.4
      action(n, n.variant % 2 ? 'laugh' : 'point')
    } else if (near && !m.greeting && !cop(n)) {
      m.greeting = true
      m.wait = 2.1
      action(n, ['tilt', 'wave', 'chin', 'belly'][n.variant % 4])
      if (n.action === 'wave') this.voice(n, 'greet')
    } else if (!near) m.greeting = false
    if (m.wait > 0) {
      if (near) n.yaw = wrap(n.yaw + clamp(wrap(angle(n, near) - n.yaw), -dt * 3, dt * 3))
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
      m.wait = n.action === 'jump' ? .65 : 2.4
      m.walkTime = 3 + m.cycle % 5
      const friend = nearest(n, this.npcs, 2.6, a => a !== n && a.role === 'ped' && a.action === 'walk' &&
        !a.intent && !a._.partner && !a._.fear && a._.path === m.path && clear(n, a))
      if (friend) {
        n.yaw = angle(n, friend)
        friend.yaw = angle(friend, n)
        friend._.wait = m.wait = 2
        action(n, 'wave')
        action(friend, 'laugh')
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
    const jog = !cop(n) && (runner && m.cycle % 3 || m.cycle % 5 === 2 || this.weather.rain > .56 && office)
    const pace = 1.12 + (office ? .38 : n.variant >= 36 ? -.09 : 0) + .054 * (n.variant % 5) + this.weather.rain * .24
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
    const { target, end } = this.trace(n, origin, dir, 35)
    if (target && target !== wanted && target.id !== wanted.vehicle) {
      this.moveNpc(n, heading + PI / 2, 1.8, dt, 'sidestep')
      return true
    }
    if (target === wanted && !wanted.vehicle && d < 1.7) {
      action(n, 'punch', true)
      this.shot(n, 0, origin, end, target)
      this.hurt(wanted, n.role === 'swat' ? 16 : 10, n, atan2(dir.x, dir.z), { weapon: 0, point: end, heavy: false })
      m.cooldown = .85
      return true
    }
    action(n, 'shoot', true)
    this.shot(n, 2, origin, end, target)
    if (target === wanted) this.hurt(wanted, n.role === 'swat' ? 12 : 7, n, atan2(dir.x, dir.z), { weapon: 2, point: end })
    else if (target?.seats && wanted.vehicle === target.id) this.dent(target, 14, n)
    m.shots = (m.shots + 1) % 6
    m.cooldown = !m.shots ? 1.8 : n.role === 'swat' ? .68 : 1.18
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
      action(n, customer ? 'wave' : n.role === 'dealer' ? 'cross' : (this.time + n.variant) % 9 < 1.2 ? 'register' : 'idle')
    }
  }

  resetNpc(n) {
    Object.assign(n, { intent:'', look:0, brace:0, steer:0 })
    Object.assign(n._, { alert:null, crossing:null, visit:null, paid:null, partner:null, startle:0,
      escapeYaw:null, threat:null, greeting:false, suspect:null, lastSeen:null, stun:0, planAt:0 })
    if (!n._.car && n._.homePath) n._.path = n._.homePath
  }

  npcStep(n, dt) {
    const m = n._
    if (this.weatherAt !== this.time) {
      this.weatherAt = this.time
      this.weather = cityTime(this.time)
    }
    if (m.alert?.at <= this.time) this.alarm(n, m.alert)
    if (m.stun) m.stun = down(m.stun, dt)
    m.wait = down(m.wait, dt)
    const recovering = m.fear > 0 && m.fear <= dt + 1e-9
    m.fear = down(m.fear, dt)
    n.speed = n.look = 0
    if (n.vehicle) {
      const v = this.vehicles.find(v => v.id === n.vehicle)
      if (!v) return
      m.startle = down(m.startle, dt)
      const shock = v._.crash || m.startle ? 1 : clamp((-v.accel - 5.8) / 8, 0, 1)
      if (shock > .62 && !(n.brace > .25) && n.seat) this.voice(n, 'panic')
      n.brace = max(shock, down(n.brace,dt * 1.9))
      n.look = n.seat ? n.brace ? -.45 : Math.round(.34 * sin(this.time * .86 + n.variant)*10) / 10 : clamp(v.steer * .41,-.45,.45)
      n.intent = n.brace > .1 ? 'brace' : n.seat ? 'passenger' : v._.reason || 'drive'
      return
    }
    if (n.brace) n.brace = 0
    if (m.stun) return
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
    if (n.role === 'clerk' || n.role === 'dealer' || n.role === 'vendor') return this.staffStep(n, dt)
    if (m.fear) return this.evade(n, dt)
    if (n.action === 'flee') action(n, 'brake')
    if (n.action === 'brake' && n.age < .35) return
    if (m.car) {
      const v = this.vehicles.find(v => v.id === m.car)
      if (v.hp && !v.roll && !v._.owner && !v.seats[m.seat] && abs(v.speed) < 1 && (!m.seat || v.seats[0])) {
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
      const lateral = sign * (spec.w / 2 + vehicleStats[obstacle.kind].w / 2 + 1.05)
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
    for (const a of this.actors) {
      if (!a.hp || a.vehicle || abs(a.y - v.y) > 1.6) continue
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
      const side = sin(a.yaw - v.yaw) * a.speed
      const projected = offset + side * min(1.35,ahead / max(v.speed,3))
      const width = spec.w / 2 + radius(a) + .21
      if (abs(offset) <= width || abs(projected) < width || offset * projected < 0)
        brake(ahead - front - radius(a) - .65,'yield')
    }
    for (const u of this.vehicles) {
      if (u === v || abs(u.y - v.y) > 1.65) continue
      const dx = u.x-v.x, dz = u.z-v.z
      if (abs(dx)>16 || abs(dz)>16) continue
      const ahead = dx * sx + dz * sz
      if (ahead <= 0) continue
      const other = vehicleStats[u.kind]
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
    const turn = wrap(angle(v, goal) - v.yaw)
    if (abs(turn) > .5) speed *= .52
    v.yaw = wrap(v.yaw + clamp(turn, -dt * 2.7, dt * 2.7))
    speed = this.trafficSpeed(v,driver,speed,dt,emergency)
    v.speed += clamp(speed - v.speed, -dt * 16, dt * 6)
    if (m.reason === 'yield' && speed === 0) v.speed = 0
  }

  poleContact(v, probe = false) {
    const aircraft = craftStats[v.kind]
    for (const pole of nearbyPoles(v.x, v.z, aircraft ? Math.hypot(aircraft.w,aircraft.d)/2 + .2 : 0)) {
      if (this.poles.has(pole.id)) continue
      const lamp = pole.kind === 'lamp'
      if (aircraft ? v.y >= pole.y + (lamp ? 5.6 : 7) : abs(pole.y - v.y) > 1.6) continue
      const push = contact(v, pole, lamp ? .16 : .20)
      if (!push) continue
      if (probe) return true
      const depth = hypot(push.x, push.z), nx = -push.x / depth, nz = -push.z / depth
      const vel = velocity(v), speed = -(vel.x * nx + vel.z * nz)
      const energy = .5 * (aircraft ?? chassis[v.kind]).mass * max(0, speed) ** 2
      const resistance = lamp ? 16000 : 42000
      if (energy < resistance) return { nx, nz, depth }
      this.poles.set(pole.id, { id: pole.id, fallYaw: atan2(vel.x, vel.z), tilt: .015,
        respawn: 30, _: { pole, spin: min(2.4, .55 + speed * .07) } })
      this.events.push({ type: 'pole', id: v.id, pole: pole.id, x: pole.x, y: pole.y, z: pole.z })
      const retained = Math.sqrt(max(.25, 1 - resistance / energy))
      v.speed *= retained
      v.lateral *= retained
      this.dent(v, lamp ? 7 : 14, this.find(v.seats[0]), pole)
      if (!v.hp) return
    }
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
        if (struck && !scrape) this.hurt(a, min(100, closing + force * 1.7), driver, bearing)
        else if (force > 4) {
          a.hit = .36
          a.impact = bearing
        }
      }
      const sign = struck ? 1 : -1
      this.dent(car, force * (1.3 + .021 * force), driver,
        { x: car.x + sign * hit.nx, z: car.z + sign * hit.nz })
      if (car.hp && effect.flip && car.kind !== 'bike' && !scrape && closing >= 18) {
        car.roll = effect.flip * .01
        car._.rollRate = clamp(force * .15, 3.6, 6)
        car.siren = false
        resetDrive(car)
        for (const id of car.seats) if (id) this.leave(this.find(id))
        if (car._.owner) this.notice(car._.owner, '車輛翻覆，靠近後按 V 扶正')
      }
    }
    if (dynamic) damage(dynamic, second, true)
    if (other?.hp && craftStats[other.kind]) this.dent(other, first.delta * 1.5, driver)
    damage(v, first, false)
  }

  carStep(v, dt) {
    const m = v._, stats = vehicleStats[v.kind]
    if (v.door0) v.door0 = down(v.door0, dt)
    if (v.door1) v.door1 = down(v.door1, dt)
    if (v.owner) {
      m.vacant = this.players.has(v.owner) ? 0 : (m.vacant || 0) + dt
      // Hold the car throughout the room's reconnect window. Afterwards a
      // returned or wrecked car goes to storage, never back into a busy bay.
      if (!v.hp) v.respawn = down(v.respawn, dt)
      if ((!v.hp && !v.respawn) || m.abandoned > 70 || m.vacant > 16) {
        for (const id of v.seats) if (id) this.leave(this.find(id))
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
      Object.assign(v, home, { hp: stats.hp, speed: 0, roll: 0, broken: 0, damage: emptyDamage })
      resetDrive(v)
      Object.assign(m, { owner: null, next: m.home.next, abandoned: 0, crash: 0, blocked: 0, detour: null, backing: 0 })
    }
    if (v.roll) {
      v.roll = Math.sign(v.roll) * min(PI, abs(v.roll) + dt * (m.rollRate || 4))
      m.abandoned += dt
      return
    }
    m.crash = down(m.crash, dt)
    if (!v.speed && !v.lateral && !v.spin && !v.seats[0] && !v.seats[1]) {
      resetDrive(v)
      v.siren = false
      if (m.owner || m.path) m.abandoned += dt
      return
    }
    const old = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }
    let driver = this.find(v.seats[0])
    v.siren = false
    if (driver?.role && driver._.fear && driver._.wait < .26) {
      resetDrive(v)
      this.leave(driver)
      driver = null
    }
    if (driver?.role) {
      const before = v.speed
      this.autopilot(v, driver, dt)
      v.accel = clamp((v.speed - before) / dt, -20, 10)
      v.braking = v.accel < -2 ? 1 : 0
      v.spin = wrap(v.yaw - old.yaw) / dt
      v.steer = v.spin / 2.7
      v.lateral *= Math.exp(-dt * 6)
      if (abs(v.lateral) < .03) v.lateral = 0
      v.slip = 0
    } else if (driver) drive(v, driver._.input, dt)
    else {
      drive(v, {}, dt)
      v.speed *= Math.exp(-dt * 1.6)
    }
    m.abandoned = !v.seats.some(Boolean) && (m.owner || m.path) ? m.abandoned + dt : 0
    if (abs(v.speed) < .03) v.speed = 0
    // Bound each sweep well below the narrowest vehicle's width.
    const steps = max(v.yaw !== old.yaw ? 1 : 0, Math.ceil(hypot(v.speed, v.lateral) * dt / .4))
    for (let i = 0; i < steps; i++) {
      const safe = i ? { x: v.x, y: v.y, z: v.z } : old
      const vel = velocity(v)
      v.x += vel.x * dt / steps
      v.z += vel.z * dt / steps
      v.y = ground(v.x, v.z, safe.y)
      let obstacle, hit = blockedByWall(v, stats, safe)
      if (!hit) for (const u of this.vehicles) {
        if (u !== v && (hit = carsTouch(v, u, safe))) {
          obstacle = u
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
        if (hit.depth > .7 || blockedByWall(v, stats) || this.poleContact(v, true) || this.craft.some(u => carsTouch(v,u)) ||
            this.vehicles.some(u => u !== v && carsTouch(v, u))) Object.assign(v, safe)
        m.blocked = (m.blocked || 0) + dt
        this.crash(v, obstacle, hit, driver)
        if (driver?.role) resetDrive(v)
        if (!v.hp || v.roll) return
        break
      } else m.blocked = 0
      for (const a of this.actors) {
        if (!a.hp || a.vehicle || abs(a.y - v.y) > 1.65 || abs(a.x - v.x) > 4 || abs(a.z - v.z) > 4) continue
        const push = contact(v, a, radius(a))
        if (!push) continue
        const contactSpeed = hypot(v.speed, v.lateral)
        if (contactSpeed > 3 && !a.hit) {
          this.hurt(a, contactSpeed * 6, driver, atan2(push.x, push.z))
          v.speed *= .8
          v.lateral *= .8
        }
        if (!moveBody(a, push.x, push.z, radius(a))) {
          Object.assign(v, safe)
          resetDrive(v)
          break
        }
      }
    }
    for (let seat = 0; seat < v.seats.length; seat++) {
      const a = this.find(v.seats[seat])
      if (!a) continue
      Object.assign(a, seatPose(v, seat), { speed: v.speed, steer: clamp(wrap(v.yaw - old.yaw) / (dt * 2.7), -1, 1) })
      if (seat && a.role && a._.fear && a._.wait < .26) {
        this.leave(a)
        continue
      }
      if ((a.action === 'enter' && a.age < .38) || (a.action === 'hurt' && a.hit > .14)) continue
      action(a, a._.fear ? 'scared' : v.kind === 'bike' ? 'ride' : 'drive')
    }
  }

  safeSpawn(a = {}) {
    const bodies = this.vehicles.concat(this.craft)
    let best, low = Infinity
    const consider = s => {
      const at = { ...s, y: ground(s.x, s.z) }
      if (!this.free(a, at)) return
      let score = 0
      for (const p of this.players.values()) {
        if (p === a || !p.hp || (a.team && p.team === a.team)) continue
        const d = distance(at,p), sight = clear(p,at)
        if (d < 8) score += 180
        score += (p._.recent ? 200 : 12)/max(1,d)
        if (sight) {
          score += 8
          if (p._.recent || p.aim && cos(p.yaw - angle(p,at)) > .88) score += 145
        }
      }
      for (const g of this.projectiles) {
        const vel = g.kind === 'bolt' ? g._.dir : g
        const t = g.kind === 'bolt' ? 52 : 1
        const vx = t*(vel.vx ?? vel.x), vz = t*(vel.vz ?? vel.z)
        const time = clamp(((at.x-g.x)*vx + (at.z-g.z)*vz) / max(1,vx*vx+vz*vz),0,1)
        if (hypot(g.x + time*vx - at.x, g.z + time*vz - at.z) < 9) score += 220
      }
      for (const v of bodies) {
        if (abs(v.y-at.y) > 3) continue
        const vel = velocity(v)
        const t = clamp(((at.x-v.x)*vel.x + (at.z-v.z)*vel.z) / max(1,vel.x**2+vel.z**2),0,1)
        if (hypot(v.x + t*vel.x - at.x, v.z + t*vel.z - at.z) < 3.2) score += 130
      }
      if (score < low) { low = score; best = at }
    }
    for (const s of spawns) consider(s)
    // A camper can cover every fixed spawn on a small block. Try other
    // pedestrian paths before accepting any unobstructed line of fire.
    if (low >= 100) for (const path of walks) for (const s of path) consider(s)
    return best
  }

  revive(a) {
    const m = a._
    let pos = m.home
    if (!a.role) {
      pos = this.safeSpawn(a)
      if (!pos) { a.respawn = .3; return }
      Object.assign(a, { protect: 3, armor: 0, stamina: 100, aim: false, crouch: false, airborne: false, vy: 0 })
      Object.assign(m, { stun: 0, dodge: 0, jump: false })
    }
    Object.assign(a, { x: pos.x, y: ground(pos.x, pos.z), z: pos.z, yaw: pos.yaw || 0, hp: health(a), hit: 0, speed: 0 })
    Object.assign(m, { fear: 0, wait: 0, cooldown: 0, next: pos.next ?? 0, turn: 0 })
    if (a.role) this.resetNpc(a)
    if (m.car) {
      const v = this.vehicles.find(v => v.id === m.car)
      if (!v.seats[m.seat] && v.hp && !v.roll && !v._.owner) return this.board(a, v, m.seat)
      const sidewalk = nearest(pos, walks.flat(), Infinity)
      a.x = sidewalk.x
      a.z = sidewalk.z
    }
    action(a, a.role ? 'stand' : 'idle')
  }

  step(dt) {
    this.time += dt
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
    for (const a of this.actors) {
      a.age += dt
      a.hit = down(a.hit, dt)
      a._.cooldown = down(a._.cooldown, dt)
      if (!a.hp) {
        a.respawn = down(a.respawn, dt)
        if (!a.respawn) this.revive(a)
      } else if (a.role) this.npcStep(a, dt)
      else this.playerStep(a, dt)
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i]
      this.carStep(v, dt)
      if (v._.stored) this.vehicles.splice(i--, 1)
    }
    const bodies = this.vehicles.concat(this.craft)
    for (const v of this.craft) this.craftStep(v, bodies, dt)
    for (const p of this.players.values()) if (p._.swing) this.resolveSwing(p, dt)
    this.poleStep(dt)
    for (const s of this.shops) this.shopStep(s, dt)
    this.projectiles = this.projectiles.filter(g => this.projectileStep(g, dt))
    this.threats()
    for (const item of this.seed) if (item.ready && item.ready <= this.time) {
      delete item.ready
      this.spawnItem(item)
    }
    this.items = this.items.filter(i => !i._.expires || i._.expires > this.time)
  }
}
