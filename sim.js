import { shops, spawns, spawn, walks, routes, parked, ground, walls, bounds } from './public/map.js'
import { weapons, supplies, seatPose, vehicleStats, traceWall, traceActor, traceCar, moveBody, eyeHeight } from './public/rules.js'
import { FROG_RADIUS } from './public/shape.js'

const { PI, abs, sin, cos, min, max, hypot, atan2 } = Math
const clamp = (v, lo, hi) => min(hi, max(lo, v))
const axis = v => Number.isFinite(v) ? clamp(v, -1, 1) : 0
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z)
const angle = (a, b) => atan2(b.x - a.x, b.z - a.z)
const wrap = a => atan2(sin(a), cos(a))
const cop = a => a.role === 'cop' || a.role === 'swat'
const health = a => a.role === 'swat' ? 150 : cop(a) ? 125 : 100
const radius = a => a.role ? FROG_RADIUS : .34
const down = (value, dt) => max(0, value - dt)
const idle = ['tilt', 'chin', 'cheeks', 'belly', 'laugh', 'point', 'wave', 'stretch', 'cross', 'sit', 'jump', 'idle']
const plain = ({ _, ...data }) => data
const eyes = (a, height) => ({ x: a.x, y: a.y + height, z: a.z })
const direction = (yaw, pitch) => ({ x: sin(yaw) * cos(pitch), z: cos(yaw) * cos(pitch), y: sin(pitch) })
const along = (o, d, t) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t })
const stock = w => ({ ammo: weapons[w].clip || 0, reserve: (weapons[w].clip || 0) * 2 })

function clear(a, b, from = 1.1, to = 1.1) {
  const dy = b.y + to - a.y - from
  const d = distance(a, b)
  return traceWall(eyes(a, from), direction(angle(a, b), atan2(dy, d))) >= hypot(d, dy)
}

function nearest(a, candidates, range, test) {
  let result
  for (const b of candidates) {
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
    _: { home: pos, cooldown: 0, fear: 0, vy: 0, wait: 0, shots: 0 }
  }
  a.hp = health(a)
  return a
}

function atPath(path, fraction) {
  const i = Math.floor(fraction * path.length)
  const a = path[i], b = path[(i + 1) % path.length]
  const t = fraction * path.length - i
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z), yaw: angle(a, b), next: (i + 1) % path.length }
}

// Local contact vector from the vehicle surface to a circular character.
function contact(v, a, r) {
  const { w, d } = vehicleStats[v.kind]
  const c = cos(v.yaw), s = sin(v.yaw)
  const dx = a.x - v.x, dz = a.z - v.z
  const x = dx * c - dz * s, z = dx * s + dz * c
  const ox = w / 2 + r - abs(x), oz = d / 2 + r - abs(z)
  if (ox <= 0 || oz <= 0) return null
  const u = ox < oz ? (x < 0 ? -ox : ox) : 0
  const k = ox >= oz ? (z < 0 ? -oz : oz) : 0
  return { x: u * c + k * s, z: k * c - u * s }
}

function carsTouch(a, b) {
  if (abs(a.y - b.y) > 1.7 || distance(a, b) > 6) return false
  const projected = (v, yaw) => {
    const { w, d } = vehicleStats[v.kind]
    return (abs(cos(yaw - v.yaw)) * w + abs(sin(yaw - v.yaw)) * d) / 2
  }
  for (const yaw of [a.yaw, b.yaw, a.yaw + PI / 2, b.yaw + PI / 2]) {
    if (abs((b.x - a.x) * cos(yaw) - (b.z - a.z) * sin(yaw)) >= projected(a, yaw) + projected(b, yaw)) return false
  }
  return true
}

export class World {
  players = new Map()
  npcs = []
  vehicles = []
  items = []
  shops = []
  projectiles = []
  events = []
  nextId = 0
  time = 0

  constructor() {
    const npc = (role, pos, path) => {
      const i = this.npcs.length
      const a = actor('n' + i, pos, role, i % 12)
      Object.assign(a._, { path, next: pos.next ?? 0, cycle: i, walkTime: 2 + i % 7 })
      this.npcs.push(a)
      return a
    }
    const car = (kind, pos, path) => {
      const v = {
        id: 'v' + this.vehicles.length, kind, x: pos.x, y: ground(pos.x, pos.z), z: pos.z,
        yaw: pos.yaw, hp: vehicleStats[kind].hp, speed: 0, seats: [null, null], respawn: 0, siren: false, roll: 0,
        _: { home: pos, path, next: pos.next, drift: 0, crash: 0, abandoned: 0 }
      }
      this.vehicles.push(v)
      return v
    }
    for (const s of shops) {
      const clerk = npc(s.type === 'food' ? 'clerk' : 'dealer', s)
      this.shops.push({ id: s.id, type: s.type, x: s.x, z: s.z, clerk: clerk.id, robber: null, progress: 0, cooldown: 0 })
    }
    for (const p of parked) car(p.kind, p)
    walks.forEach((path, i) => {
      const count = i === 0 ? 8 : i < 4 ? 3 : 1
      for (let j = 0; j < count; j++) {
        const pos = atPath(path, (j + .12 + i * .17 % .7) / count)
        const a = npc('ped', pos, path)
        if (i === 0 && j === 0) {
          Object.assign(a, { x: 12, z: -8.3, yaw: PI / 2 })
          Object.assign(a._, { home: { x: 12, z: -8.3, yaw: PI / 2 }, wait: 5, cycle: 0 })
          action(a, 'chin')
        }
      }
    })
    for (let i = 0; i < min(3, walks.length); i++) {
      const path = walks[i]
      npc('cop', atPath(path, .23 + i * .21), path)
    }
    routes.forEach((path, i) => {
      const pos = atPath(path, (.12 + i * .27) % 1)
      const kind = i === 2 || i === 5 ? 'patrol' : ['sedan', 'bike', 'sport'][i % 3]
      const v = car(kind, pos, path)
      const role = kind === 'patrol' ? (i === 2 ? 'cop' : 'swat') : kind === 'bike' ? 'rider' : 'driver'
      const driver = npc(role, pos, path)
      this.board(driver, v, 0, true)
      if (kind === 'patrol' || (kind === 'sedan' && i % 2 === 0)) {
        this.board(npc(kind === 'patrol' ? role : 'passenger', pos, path), v, 1, true)
      }
    })
    this.seed = [
      { x: spawn.x, z: spawn.z + .5, weapon: 2 }, { x: 20, z: -9, weapon: 1 },
      { x: 15, z: -9, supply: 'ammo' },
      ...walks.slice(1).map((path, i) => {
        const { x, z } = atPath(path, .37)
        return { x, z, ...(i % 2 ? { supply: ['med', 'armor', 'ammo'][i % 3] } : { weapon: 1 + i % 7 }) }
      })
    ]
    for (const item of this.seed) this.spawnItem(item)
  }

  spawnItem(item) {
    this.items.push({ ...item, id: 'i' + this.nextId++, y: ground(item.x, item.z), _: { seed: item } })
  }

  find(id) {
    return this.players.get(id) ?? this.npcs.find(a => a.id === id)
  }

  add(id, name) {
    if (this.players.has(id)) return this.players.get(id)
    const pos = spawns.find(s => !nearest(s, this.players.values(), 1)) ?? spawn
    const p = actor(id, pos)
    Object.assign(p, {
      name, armor: 0, stamina: 100, money: 1200, wanted: 0, weapon: 0, inventory: weapons.map((w, i) => i ? null : stock(0)),
      protect: 3, pitch: 0, reload: 0, aim: false, crouch: false
    })
    Object.assign(p._, { input: {}, last: 0, dodge: 0, combo: 0, counter: 0, lock: 0, stun: 0, heat: 0 })
    this.players.set(id, p)
    return p
  }

  remove(id) {
    const p = this.players.get(id)
    if (!p) return
    this.disconnect(id)
    if (p.vehicle) this.leave(p)
    this.players.delete(id)
  }

  disconnect(id) {
    const p = this.players.get(id)
    if (p) Object.assign(p._, { input: {}, press: null, jump: false })
    for (const s of this.shops) if (s.robber === id) this.cancelRobbery(s)
  }

  input(id, raw) {
    const p = this.players.get(id)
    if (!p?.hp || !raw) return
    const i = { x: axis(raw.x), z: axis(raw.z) }
    if (!p.vehicle && Number.isFinite(raw.yaw)) p.yaw = wrap(raw.yaw)
    if (Number.isFinite(raw.pitch)) p.pitch = clamp(raw.pitch, -1.45, 1.45)
    for (const key of ['sprint', 'crouch', 'jump', 'aim', 'fire', 'heavy', 'brake']) i[key] = raw[key] === true
    if (i.jump && !p._.input.jump) p._.jump = true
    if ((i.fire || i.heavy) && !p._.input.fire && !p._.input.heavy) p._.press = i
    p._.input = i
    p._.last = this.time
  }

  snapshot() {
    const events = this.events
    this.events = []
    return {
      players: Array.from(this.players.values(), plain), npcs: this.npcs.map(plain),
      vehicles: this.vehicles.map(plain), shops: this.shops.map(plain), items: this.items.map(plain),
      projectiles: this.projectiles.map(plain), events
    }
  }

  notice(id, text) {
    this.events.push({ type: 'notice', id, text })
  }

  act(id, op, value) {
    const p = this.players.get(id)
    if (!p?.hp || p._.stun > 0) return
    if (op === 'enter') {
      if (p._.lock > 0) return
      if (p.vehicle) return this.leave(p)
      const v = nearest(p, this.vehicles, 3.4, v => v.hp && !v.roll && abs(v.speed) <= 11 && abs(p.y - v.y) < 1.5 && clear(p, v))
      if (!v) return this.notice(id, '靠近車門後再試')
      const driver = this.find(v.seats[0])
      const seat = value === 'passenger' || (driver && !driver.role && value !== 'steal') ? 1 : 0
      const occupant = this.find(v.seats[seat])
      if (seat && occupant && !occupant.role) return this.notice(id, '乘客座已有人')
      if (occupant) {
        this.leave(occupant)
        if (occupant.role) this.alarm(occupant, p)
      }
      const passenger = this.find(v.seats[1])
      if (!seat && passenger?.role) this.alarm(passenger, p)
      if (!seat && (occupant || v.kind === 'patrol' || v._.owner !== id)) this.crime(p, v.kind === 'patrol' ? 2 : 1)
      this.board(p, v, seat)
      return
    }
    if (op === 'reset' && !p.vehicle) {
      const v = nearest(p, this.vehicles, 4, v => v.roll && v.hp && v._.owner === id && !v.seats.some(Boolean) && clear(p, v))
      if (v) v.roll = 0
      return
    }
    if (p.vehicle) {
      if (op === 'reset' && !p.seat) {
        const v = this.vehicles.find(v => v.id === p.vehicle)
        if (abs(v.speed) < 1) {
          v.speed = v._.drift = 0
          v.yaw = Math.round(v.yaw * 2 / PI) * PI / 2
          v.y = ground(v.x, v.z, v.y)
        }
      }
      return
    }
    switch (op) {
      case 'dodge':
        if (p.stamina >= 24 && !p._.dodge && !p._.cooldown) {
          const { x, z } = p._.input
          p._.roll = x || z ? atan2(x, z) : p.yaw + PI / 2
          p._.dodge = .34
          p.stamina -= 24
        }
        break
      case 'equip':
        if (Number.isInteger(value) && p.inventory[value] && value !== p.weapon) {
          p.weapon = value
          p.reload = 0
        }
        break
      case 'drop': return this.drop(p)
      case 'reload': {
        const w = weapons[p.weapon], mag = p.inventory[p.weapon]
        if (!p.reload && mag.reserve > 0 && mag.ammo < w.clip) p.reload = w.reload
        break
      }
      case 'use': {
        const item = nearest(p, this.items, 2, i => abs(i.y - p.y) < 1.9 && clear(p, i, 1, .3))
        if (!item) return
        if (item.supply) {
          if (!this.supply(p, item.supply)) return
        } else {
          if (p.inventory[item.weapon]) return this.notice(id, '已持有這把武器')
          this.give(p, item.weapon, item._.ammo)
        }
        this.items.splice(this.items.indexOf(item), 1)
        if (item._.seed) item._.seed.ready = this.time + 20
        this.notice(id, '拾取 ' + (item.supply ? supplies[item.supply] : weapons[item.weapon]).name)
        break
      }
      case 'buy':
      case 'rob': {
        const s = nearest(p, this.shops, 3.3, s => this.atShop(p, s))
        if (!s || s.robber) return this.notice(id, '店員暫時無法服務')
        const n = this.find(s.clerk)
        if (op === 'rob') {
          if (s.cooldown) return this.notice(id, '商店警戒中，請稍後再試')
          s.robber = id
          action(n, 'scared')
          this.notice(null, p.name + ' 正在搶劫' + (s.type === 'food' ? '便利商店' : '武器店'))
          return
        }
        const gun = Number.isInteger(value) && value > 0 && value < weapons.length
        const consumable = typeof value === 'string' && Object.hasOwn(supplies, value)
        if (!gun && !consumable) return
        if (s.type !== ((gun || value === 'armor' || value === 'ammo') ? 'arms' : 'food')) return
        const product = gun ? weapons[value] : supplies[value]
        if (p.money < product.price) return this.notice(id, '餘額不足')
        if (gun) {
          if (p.inventory[value]) return this.notice(id, '已持有這把武器')
          this.give(p, value)
        } else if (!this.supply(p, value)) return
        p.money -= product.price
        action(n, 'trade', true)
        this.events.push({ type: 'buy', id })
        this.notice(id, '購買 ' + product.name)
        break
      }
    }
  }

  give(p, w, ammo = stock(w)) {
    p.inventory[w] = ammo
    p.weapon = w
    p.reload = 0
  }

  drop(p) {
    if (!p.weapon) return
    this.items.push({
      id: 'i' + this.nextId++, x: p.x, y: ground(p.x, p.z, p.y), z: p.z, weapon: p.weapon,
      _: { ammo: p.inventory[p.weapon], expires: this.time + 60 }
    })
    p.inventory[p.weapon] = null
    p.weapon = p.reload = 0
  }

  supply(p, key) {
    if (key === 'ammo') {
      const mag = p.inventory[p.weapon], size = weapons[p.weapon].clip
      if (!size || mag.reserve >= size * 6) return this.notice(p.id, '請先裝備需要補給的槍械')
      mag.reserve = min(size * 6, mag.reserve + size * 2)
    } else {
      const field = key === 'armor' ? 'armor' : key === 'drink' ? 'stamina' : 'hp'
      if (p[field] >= 100) return this.notice(p.id, '目前無需補充')
      p[field] = min(100, p[field] + (key === 'food' ? 30 : 100))
    }
    return true
  }

  atShop(p, s) {
    const clerk = this.find(s.clerk)
    return p?.hp && !p.vehicle && clerk.hp && !clerk._.fear && distance(p, s) <= 3.3 && clear(p, clerk)
  }

  cancelRobbery(s) {
    s.robber = null
    s.progress = 0
  }

  shopStep(s, dt) {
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
    v.seats[seat] = a.id
    v._.abandoned = 0
    Object.assign(a, seatPose(v, seat), { vehicle: v.id, kind: v.kind, seat, speed: v.speed })
    if (initial) Object.assign(a._, { car: v.id, seat })
    if (!a.role) {
      if (seat === 0) v._.owner = a.id
      a.reload = a.protect = a._.vy = 0
      a.crouch = a.aim = false
      a._.lock = .4
    }
    action(a, initial ? (v.kind === 'bike' ? 'ride' : 'drive') : 'enter')
  }

  leave(a) {
    const v = this.vehicles.find(v => v.id === a.vehicle)
    v.seats[a.seat] = null
    if (a.role) {
      const near = nearest(v, walks.flat(), Infinity)
      a._.path = walks.find(path => path.includes(near))
      a._.next = a._.path.indexOf(near)
    } else Object.assign(a._, { input: {}, jump: false, press: null })
    const side = a.seat ? 1 : -1
    const { w, d } = vehicleStats[v.kind]
    for (const [x, z] of [[side * (w / 2 + .68), 0], [-side * (w / 2 + .68), 0], [0, -d / 2 - .68], [0, d / 2 + .68]]) {
      const dest = { x: v.x + cos(v.yaw) * x + sin(v.yaw) * z, z: v.z - sin(v.yaw) * x + cos(v.yaw) * z, y: v.y }
      if (!clear(v, dest) || !moveBody(dest, 0, 0, radius(a))) continue
      if (this.vehicles.some(u => u !== v && contact(u, dest, radius(a)))) continue
      Object.assign(a, dest)
      break
    }
    a.y = ground(a.x, a.z, v.y)
    Object.assign(a, { seat: -1, kind: null, vehicle: null, speed: 0 })
    a._.lock = .5
    action(a, 'exit')
  }

  crime(p, levels) {
    if (!p?.hp || p.role) return
    p.protect = 0
    p.wanted = min(5, p.wanted + levels)
    p._.heat = 16
  }

  alarm(n, source) {
    if (!n.hp) return
    if (cop(n)) {
      if (this.players.has(source.id)) n._.attacker = source.id
      return
    }
    if (!n._.fear) {
      n._.threat = { x: source.x, z: source.z }
      n._.fear = 4 + n.variant % 3
      n._.wait = .62
      if (!n.hit && n.action !== 'exit') action(n, 'scared')
    }
  }

  hurt(a, damage, by, impact, melee = false) {
    if (!a.hp || a.protect > 0 || (melee && a._.dodge)) return
    if (melee && a.aim && a.weapon < 2 && a.stamina >= 10 && cos(impact - a.yaw) < -.3) {
      damage *= .18
      a._.counter = .65
      a.stamina -= 10
    }
    damage = Math.ceil(damage)
    const blocked = min(a.armor || 0, damage)
    if (blocked) a.armor -= blocked
    a.hp = max(0, a.hp - damage + blocked)
    a.hit = .36
    a.impact = impact
    this.events.push({ type: 'hit', id: a.id, by: by?.id, damage, hp: a.hp })
    if (by !== a && by && !by.role) {
      if (!by._.crimeDelay || !a.hp || cop(a)) this.crime(by, cop(a) ? 2 : 1)
      by._.crimeDelay = 1.3
    }
    if (a.hp) {
      if (a.role) this.alarm(a, by || a)
      if (!a.role && melee && damage >= 30) a._.stun = .54
      action(a, 'hurt', true)
      return
    }
    if (a.vehicle) this.leave(a)
    a.respawn = a.role ? 10 : 4
    a.speed = 0
    if (!a.role) {
      this.drop(a)
      a.wanted = a.reload = 0
      a._.input = {}
      a._.press = null
    }
    action(a, 'dead')
    this.events.push({ type: 'kill', id: a.id, by: by?.id })
  }

  dent(v, damage, by) {
    if (!v.hp) return
    v.hp = max(0, v.hp - Math.ceil(damage))
    if (!v.hp) {
      if (by) this.crime(by, 1)
      v.respawn = 16
      v.speed = v._.drift = 0
      v.siren = false
      this.events.push({ type: 'boom', ...eyes(v, .8) })
      for (const id of v.seats) {
        const a = this.find(id)
        if (a) {
          this.leave(a)
          this.hurt(a, 85, by, v.yaw)
        }
      }
    }
  }

  trace(source, origin, dir, range) {
    let d = min(range, traceWall(origin, dir)), target, part
    for (const v of this.vehicles) {
      const t = traceCar(origin, dir, v)
      if (t < d) {
        target = v
        d = t
      }
    }
    for (const a of this.actors) {
      if (!a.hp || a === source || distance(origin, a) > d + 1) continue
      const across = (a.x - origin.x) * dir.z - (a.z - origin.z) * dir.x
      if (abs(across) > 1.1) continue
      const hit = traceActor(origin, dir, a)
      if (hit.dist < d) {
        d = hit.dist
        part = hit.part
        target = a
      }
    }
    return { target, part, end: along(origin, dir, d) }
  }

  shot(a, weapon, origin, end) {
    this.events.push({ type: 'shot', id: a.id, weapon, ...origin, tx: end.x, ty: end.y, tz: end.z })
  }

  attack(p, i) {
    const k = p.weapon, w = weapons[k], mag = p.inventory[k]
    const melee = k < 2
    if (p.reload || p._.dodge || p._.cooldown || p._.stun) return
    if (!melee && !mag.ammo) return this.act(p.id, 'reload')
    const heavy = melee && i.heavy
    const cost = melee ? heavy ? 22 : 8 : 0
    if (p.stamina < cost) return
    p.stamina -= cost
    p.protect = 0
    p._.cooldown = w.rate * (heavy ? 1.6 : 1)
    p._.recent = 4
    action(p, melee ? heavy ? 'heavy' : 'punch' : 'shoot', true)
    const origin = eyes(p, eyeHeight(p))
    if (!melee) mag.ammo--
    if (k === 7) {
      const dir = direction(p.yaw, p.pitch + .24)
      this.projectiles.push({ id: 'g' + this.nextId++, by: p.id, ...origin, _: { velocity: along({ x: 0, y: 0, z: 0 }, dir, 17), fuse: 1.5 } })
      this.shot(p, k, origin, along(origin, dir, .8))
      return
    }
    if (melee) {
      const a = nearest(p, this.actors, w.range, a => a !== p && a.hp && abs(a.y - p.y) < 1.1 && cos(angle(p, a) - p.yaw) > .48)
      const dir = a ? direction(angle(p, a), atan2(a.y + .79 - origin.y, distance(p, a))) : direction(p.yaw, -.25)
      const { target, end } = this.trace(p, origin, dir, w.range + .17)
      this.shot(p, k, origin, end)
      p._.combo = this.time - p._.lastPunch < .85 ? (p._.combo + 1) % 3 : 0
      p._.lastPunch = this.time
      const strength = w.damage * (p._.counter ? 2 : heavy ? 1.8 : p._.combo === 2 ? 1.5 : 1)
      p._.counter = 0
      if (target?.seats) this.dent(target, strength, p)
      else if (target) this.hurt(target, strength, p, p.yaw, true)
      return
    }
    const hits = new Map()
    const count = k === 4 ? 7 : 1
    for (let j = 0; j < count; j++) {
      const spread = w.spread * (p.aim && !j ? .24 : 1)
      const yaw = p.yaw + (Math.random() - .5) * spread, pitch = p.pitch + (Math.random() - .5) * spread
      const { target, part, end } = this.trace(p, origin, direction(yaw, pitch), w.range)
      this.shot(p, k, origin, end)
      if (target) {
        const factor = part === 'head' ? 1.55 : part === 'leg' || part === 'arm' ? .8 : 1
        hits.set(target, (hits.get(target) || 0) + w.damage * factor)
      }
    }
    for (const [target, dmg] of hits) {
      if (target.seats) this.dent(target, dmg, p)
      else this.hurt(target, dmg, p, p.yaw)
    }
  }

  projectileStep(g, dt) {
    const v = g._.velocity
    v.y -= 16 * dt
    const speed = hypot(v.x, v.y, v.z)
    if (speed > 0) {
      const dir = { x: v.x / speed, y: v.y / speed, z: v.z / speed }
      const travel = speed * dt
      const hit = min(traceWall(g, dir), ...this.vehicles.map(car => traceCar(g, dir, car)))
      Object.assign(g, along(g, dir, min(travel, max(0, hit - .06))))
      const floor = ground(g.x, g.z, g.y) + .08
      if (hit < travel || g.y <= floor) {
        g.y = max(floor, g.y)
        v.x = v.y = v.z = 0
      }
    }
    g._.fuse -= dt
    if (g._.fuse > 0) return true
    const p = this.players.get(g.by)
    this.events.push({ type: 'boom', ...eyes(g, 0) })
    for (const a of [...this.actors, ...this.vehicles]) {
      const d = hypot(distance(g, a), a.y + .7 - g.y)
      if (d >= 6 || !clear(g, a, 0, .7)) continue
      const dmg = weapons[7].damage * min(1, (6 - d) / 3)
      if (a.seats) this.dent(a, dmg, p)
      else this.hurt(a, dmg, p, angle(g, a))
    }
    return false
  }

  walk(a, dx, dz) {
    const prev = { x: a.x, z: a.z }, r = radius(a)
    const ok = moveBody(a, dx, dz, r, a.role ? 1.55 : a.crouch ? 1.25 : 1.75)
    for (const b of this.actors) {
      if (a === b || !b.hp || b.vehicle || abs(a.y - b.y) > 1.3) continue
      const gap = r + radius(b)
      if (abs(a.x - b.x) >= gap || abs(a.z - b.z) >= gap) continue
      const d = distance(a, b)
      if (d >= gap || d >= distance(prev, b)) continue
      const yaw = angle(b, a)
      moveBody(a, sin(yaw) * (gap - d), cos(yaw) * (gap - d), r)
    }
    for (const v of this.vehicles) {
      if (abs(a.x - v.x) > 4 || abs(a.z - v.z) > 4 || abs(a.y - v.y) > 1.55) continue
      const push = contact(v, a, r)
      if (push) moveBody(a, push.x, push.z, r)
    }
    return ok && distance(prev, a) > hypot(dx, dz) * .25
  }

  playerStep(p, dt) {
    const m = p._
    if (this.time - m.last > .6) m.input = {}
    for (const key of ['dodge', 'counter', 'stun', 'lock', 'heat', 'recent', 'crimeDelay']) m[key] = down(m[key] || 0, dt)
    if (!m.heat && p.wanted) {
      p.wanted--
      m.heat = 7
    }
    p.protect = down(p.protect, dt)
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
    p.crouch = !!i.crouch
    p.aim = !!i.aim && !p.reload && !m.stun
    const mag = hypot(i.x || 0, i.z || 0)
    const run = mag && i.sprint && !p.crouch && !p.aim && p.stamina > 1
    p.speed = m.stun ? 0 : m.dodge ? 10 : !mag ? 0 : p.crouch ? 2.2 : p.aim ? 2.7 : run ? 7.5 : 4.5
    if (run) p.stamina = max(0, p.stamina - dt * 13)
    else if (!m.dodge && !m.cooldown && !p.aim) p.stamina = min(100, p.stamina + dt * 15)
    if (m.jump && !m.vy && !m.stun && !m.dodge && p.stamina >= 12) {
      m.vy = 6.5
      p.stamina -= 12
    }
    m.jump = false
    const prevY = p.y
    if (m.vy) {
      p.y += m.vy * dt
      m.vy -= dt * 19
    }
    if (p.speed) {
      const heading = m.dodge ? m.roll : atan2(i.x, i.z)
      this.walk(p, sin(heading) * p.speed * dt, cos(heading) * p.speed * dt)
    }
    let floor = ground(p.x, p.z, p.y)
    if (prevY > floor + .2) {
      for (const b of walls) {
        const top = b.base + b.h
        if (top <= prevY && abs(b.x - p.x) < b.w / 2 + .34 && abs(b.z - p.z) < b.d / 2 + .34) floor = max(floor, top)
      }
      if (floor < prevY - .2 && !m.vy) m.vy = -.1
    }
    if (p.y <= floor || !m.vy) {
      p.y = floor
      m.vy = 0
    }
    if (m.press || i.fire || i.heavy) this.attack(p, m.press || i)
    // Alert witnesses only after all pellets have been tested against the visible poses.
    if (m.recent === 4) for (const n of this.npcs) {
      if (distance(n, p) < (p.weapon < 2 ? 4 : 13) && !n.vehicle && clear(p, n)) this.alarm(n, p)
    }
    m.press = null
    if (['punch', 'heavy', 'shoot', 'exit'].includes(p.action) && p.age < .26) return
    action(p, m.stun || p.hit > .24 ? 'hurt' : m.dodge ? 'dodge' : m.vy ? 'jump' : p.reload ? 'reload' :
      p.aim && p.weapon < 2 ? 'block' : p.crouch ? 'crouch' : run ? 'run' : mag ? 'walk' : p.aim ? 'aim' : 'idle')
  }

  moveNpc(n, heading, speed, dt, name) {
    const m = n._
    if (m.turn > 0) {
      heading = m.detour
      m.turn -= dt
    }
    n.yaw = wrap(n.yaw + clamp(wrap(heading - n.yaw), -dt * 11, dt * 11))
    n.speed = speed
    if (!this.walk(n, sin(n.yaw) * speed * dt, cos(n.yaw) * speed * dt)) {
      m.detour = wrap(heading + (n.variant % 2 ? 1.7 : -1.7))
      m.turn = .75
    }
    n.y = ground(n.x, n.z, n.y)
    action(n, name)
  }

  patrol(n, dt) {
    const m = n._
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
    } else if (!near) m.greeting = false
    if (m.wait > 0) {
      if (near) n.yaw = wrap(n.yaw + clamp(wrap(angle(n, near) - n.yaw), -dt * 3, dt * 3))
      return
    }
    if (!cop(n) && m.walkTime <= 0) {
      action(n, idle[m.cycle++ % idle.length])
      m.wait = n.action === 'jump' ? .65 : 2.4
      m.walkTime = 3 + m.cycle % 5
      const friend = nearest(n, this.npcs, 2.6, a => a !== n && a.role === 'ped' && a.action === 'walk' && clear(n, a))
      if (friend) {
        n.yaw = angle(n, friend)
        friend.yaw = angle(friend, n)
        friend._.wait = m.wait = 2
        action(n, 'wave')
        action(friend, 'laugh')
      }
      return
    }
    const goal = m.path[m.next]
    if (distance(n, goal) < .75) m.next = (m.next + 1) % m.path.length
    m.walkTime -= dt
    this.moveNpc(n, angle(n, goal), cop(n) ? 1.68 : 1.21 + .06 * (n.variant % 5), dt, 'walk')
  }

  police(n, dt) {
    const m = n._
    const wanted = nearest(n, this.players.values(), 70, p => p.hp && p.wanted && (n.role !== 'swat' || p.wanted >= 3 || p.id === m.attacker))
    if (!wanted) {
      m.lastSeen = null
      m.suspect = null
      m.attacker = null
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
      if ((n.action === 'shoot' || n.action === 'angry') && n.age < .2) return true
      if (n.action === 'angry') action(n, 'aim')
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
      this.moveNpc(n, heading + PI / 2, 1.8, dt, 'walk')
      return true
    }
    if (target === wanted && !wanted.vehicle && d < 1.7) {
      action(n, 'angry', true)
      this.shot(n, 0, origin, end)
      this.hurt(wanted, n.role === 'swat' ? 16 : 10, n, heading, true)
      m.cooldown = .85
      return true
    }
    action(n, 'shoot', true)
    this.shot(n, 2, origin, end)
    if (target === wanted) this.hurt(wanted, n.role === 'swat' ? 12 : 7, n, heading)
    else if (target?.seats && wanted.vehicle === target.id) this.dent(target, 14, n)
    m.shots = (m.shots + 1) % 6
    m.cooldown = !m.shots ? 1.8 : n.role === 'swat' ? .68 : 1.18
    return true
  }

  npcStep(n, dt) {
    const m = n._
    m.wait = down(m.wait, dt)
    m.fear = down(m.fear, dt)
    n.speed = n.look = 0
    if (n.vehicle) return
    if (n.hit > .15 || (n.action === 'exit' && n.age < .3) || (n.action === 'stand' && n.age < .7)) return
    if (cop(n) && this.police(n, dt)) return
    if (n.role === 'clerk' || n.role === 'dealer') {
      const s = this.shops.find(s => s.clerk === n.id)
      if (s.robber || m.fear) {
        action(n, 'scared')
        if (m.fear && n.z > s.z - 1.6) this.walk(n, 0, -dt * 1.7)
      } else if (n.z < s.z - .05) {
        this.moveNpc(n, 0, 1.4, dt, 'walk')
      } else if (n.action !== 'trade' || n.age > 1.6) {
        n.yaw = 0
        const customer = nearest(n, this.players.values(), 3.3, p => p.hp)
        n.look = customer ? clamp(angle(n, customer), -.56, .56) : 0
        action(n, customer ? 'wave' : n.role === 'dealer' ? 'cross' : (this.time + n.variant) % 9 < 1.1 ? 'trade' : 'idle')
      }
      return
    }
    if (!cop(n) && !m.fear) {
      const threat = nearest(n, this.vehicles, 5, v => abs(v.speed) > 6 && cos(angle(v, n) - v.yaw) * Math.sign(v.speed) > .86)
      if (threat) this.alarm(n, threat)
    }
    if (m.fear) {
      if (m.wait) {
        action(n, 'scared')
        n.yaw = angle(n, m.threat)
      } else this.moveNpc(n, angle(m.threat, n), 4.9, dt, 'flee')
      return
    }
    if (m.car) {
      const v = this.vehicles.find(v => v.id === m.car)
      if (v.hp && !v.roll && !v._.owner && !v.seats[m.seat] && abs(v.speed) < 1 && (!m.seat || v.seats[0])) {
        if (distance(n, v) < 3 && clear(n, v)) this.board(n, v, m.seat)
        else this.moveNpc(n, angle(n, v), 2.1, dt, 'walk')
        return
      }
    }
    this.patrol(n, dt)
  }

  autopilot(v, driver, dt) {
    const m = v._
    const emergency = cop(driver) && nearest(v, this.players.values(), 160, p => p.hp && p.wanted &&
      (p.wanted >= (driver.role === 'swat' ? 4 : 2) || v.seats.some(id => this.find(id)?._.attacker === p.id)))
    let goal = m.path[m.next]
    let speed = v.kind === 'bike' ? 7 : 8.5
    v.siren = !!emergency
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
    } else if (m.blocked > 2) {
      // Back out of a jam before moving toward the passing lane.
      const x = Math.round(v.x / 48) * 48 - v.x, z = Math.round(v.z / 48) * 48 - v.z
      const side = Math.sign(x * cos(v.yaw) - z * sin(v.yaw)) || 1
      m.detour = { x: v.x + 4 * cos(v.yaw) * side, z: v.z - 4 * sin(v.yaw) * side }
      m.backing = 1.1
      m.blocked = 0
    } else if (m.detour) {
      goal = m.detour
      speed = 4
      if (distance(v, goal) < 1.5) m.detour = null
    } else if (distance(v, goal) < (v.kind === 'bike' ? 1.3 : 1.7)) {
      m.next = (m.next + 1) % m.path.length
      goal = m.path[m.next]
    }
    if (m.backing > 0 && !emergency) {
      m.backing = down(m.backing, dt)
      v.speed = -3
      return
    }
    const turn = wrap(angle(v, goal) - v.yaw)
    if (abs(turn) > .5) speed *= .52
    v.yaw = wrap(v.yaw + clamp(turn, -dt * 2.7, dt * 2.7))
    v.speed += clamp(speed - v.speed, -dt * 16, dt * 6)
    if (!emergency && this.actors.some(a => !a.vehicle && a.hp && distance(v, a) < 5 && cos(angle(v, a) - v.yaw) > .92)) {
      v.speed = 0
      m.blocked = (m.blocked || 0) + dt
    }
  }

  carStep(v, dt) {
    const m = v._, stats = vehicleStats[v.kind]
    if (!v.hp || m.abandoned > 70) {
      v.respawn = down(v.respawn, dt)
      if (v.respawn || nearest(m.home, this.actors, 3, a => a.hp) ||
          this.vehicles.some(u => u !== v && carsTouch({ ...v, ...m.home }, u))) return
      Object.assign(v, { x: m.home.x, y: ground(m.home.x, m.home.z), z: m.home.z, yaw: m.home.yaw, hp: stats.hp, speed: 0, roll: 0 })
      Object.assign(m, { owner: null, next: m.home.next, abandoned: 0, drift: 0, blocked: 0, detour: null, backing: 0 })
    }
    if (v.roll) {
      v.roll = Math.sign(v.roll) * min(PI, abs(v.roll) + dt * 4)
      m.abandoned += dt
      return
    }
    m.crash = down(m.crash, dt)
    const old = { x: v.x, y: v.y, z: v.z, yaw: v.yaw }
    let driver = this.find(v.seats[0])
    v.siren = v.kind === 'patrol' && !!driver && !driver.role
    if (driver?.role && driver._.fear && driver._.wait < .26) {
      v.speed = 0
      this.leave(driver)
      driver = null
    }
    if (driver?.role) this.autopilot(v, driver, dt)
    else if (driver) {
      const { x = 0, z = 0, brake } = driver._.input
      const speed = stats.speed
      const accel = z * v.speed < 0 ? 21 : speed * .41
      v.speed = clamp(v.speed + z * accel * dt, -speed * .42, speed)
      if (!z || brake) v.speed *= Math.exp(-dt * (brake ? 3.1 : .75))
      const turn = -x * (v.kind === 'bike' ? 2.6 : brake ? 2.45 : 1.7) * clamp(v.speed / 4, -1, 1)
      v.yaw = wrap(v.yaw + turn * dt)
      m.drift = (m.drift - turn * dt) * Math.exp(-dt * (brake ? 1.1 : 10))
    } else v.speed *= Math.exp(-dt * 3)
    m.abandoned = !v.seats.some(Boolean) && (m.owner || m.path) ? m.abandoned + dt : 0
    if (abs(v.speed) < .03) v.speed = 0
    if (v.speed) {
      const heading = v.yaw + m.drift
      v.x += sin(heading) * v.speed * dt
      v.z += cos(heading) * v.speed * dt
      v.y = ground(v.x, v.z, old.y)
      const extent = (stats.d - stats.w) / 2
      const obstacle = this.vehicles.find(u => u !== v && carsTouch(u, v))
      const wall = [-extent, 0, extent].some(t => {
        const probe = { x: v.x + sin(v.yaw) * t, y: v.y, z: v.z + cos(v.yaw) * t }
        return !moveBody(probe, 0, 0, stats.w * .5, 1.85)
      })
      if (wall || obstacle) {
        Object.assign(v, old)
        m.blocked = (m.blocked || 0) + dt
        if (abs(v.speed) > 5 && !m.crash) {
          const damage = abs(v.speed) * 2
          m.crash = .65
          this.events.push({ type: 'crash', ...eyes(v, .5) })
          if (obstacle) {
            for (const id of obstacle.seats) {
              const a = this.find(id)
              if (a) this.hurt(a, damage, driver, v.yaw)
            }
            this.dent(obstacle, damage, driver)
          }
          this.dent(v, damage, driver)
          if (v.hp && driver && !driver.role && v.kind !== 'bike' && abs(v.speed) >= 20) {
            v.roll = Math.sign(m.drift || v.speed) * .01
            v.speed = m.drift = 0
            v.siren = false
            for (const id of v.seats) if (id) this.leave(this.find(id))
            this.notice(driver.id, '車輛翻覆，靠近後按 V 扶正')
            return
          }
          for (const id of v.seats) {
            const a = this.find(id)
            if (a) {
              a.hit = .36
              a.impact = v.yaw
            }
          }
        }
        v.speed = driver?.role ? 0 : -v.speed * .23
        m.drift = 0
      } else m.blocked = 0
      for (const a of this.actors) {
        if (!a.hp || a.vehicle || abs(a.y - v.y) > 1.65 || distance(v, a) > 4) continue
        const push = contact(v, a, radius(a))
        if (!push) continue
        if (abs(v.speed) > 3 && !a.hit) {
          this.hurt(a, abs(v.speed) * 6, driver, atan2(push.x, push.z))
          v.speed *= .8
        }
        if (!moveBody(a, push.x, push.z, radius(a))) {
          Object.assign(v, old)
          v.speed = 0
        }
      }
    }
    for (let seat = 0; seat < v.seats.length; seat++) {
      const a = this.find(v.seats[seat])
      if (!a) continue
      Object.assign(a, seatPose(v, seat), { speed: v.speed })
      if (seat && a.role && a._.fear && a._.wait < .26) {
        this.leave(a)
        continue
      }
      if ((a.action === 'enter' && a.age < .38) || (a.action === 'hurt' && a.hit > .14)) continue
      action(a, a._.fear ? 'scared' : v.kind === 'bike' ? 'ride' : 'drive')
    }
  }

  revive(a) {
    const m = a._
    let pos = m.home
    if (!a.role) {
      const risk = s => {
        const at = { ...s, y: ground(s.x, s.z) }
        let score = 0
        for (const p of this.players.values()) {
          if (p === a || !p.hp) continue
          score += (p._.recent ? 100 : 12) / max(1, distance(s, p)) + (clear(p, at) ? 8 : 0)
        }
        if (nearest(at, this.actors, 1.3, b => b.hp) || nearest(at, this.vehicles, 3)) score += 1000
        return score
      }
      pos = spawns.reduce((best, s) => risk(s) < risk(best) ? s : best)
      Object.assign(a, { protect: 3, armor: 0, stamina: 100, aim: false, crouch: false })
      Object.assign(m, { stun: 0, dodge: 0, jump: false })
    }
    Object.assign(a, { x: pos.x, y: ground(pos.x, pos.z), z: pos.z, yaw: pos.yaw || 0, hp: health(a), hit: 0, speed: 0 })
    Object.assign(m, { vy: 0, fear: 0, wait: 0, cooldown: 0, next: pos.next ?? 0, turn: 0 })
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
    for (const v of this.vehicles) this.carStep(v, dt)
    for (const s of this.shops) this.shopStep(s, dt)
    this.projectiles = this.projectiles.filter(g => this.projectileStep(g, dt))
    for (const item of this.seed) if (item.ready && item.ready <= this.time) {
      delete item.ready
      this.spawnItem(item)
    }
    this.items = this.items.filter(i => !i._.expires || i._.expires > this.time)
  }
}
