import {report,patrolTarget} from './response.js'
import {patrolSite} from './site-operations.js'
import {guardDuty,angling} from './east-watch.js'
import {busStop,crewTask} from './public/fleet-crew.js'
import {journey,behindCounter} from './street-life.js'
import {isMelee,smokeBetween} from './public/arsenal.js'
import {arcades,busStops,marketRows,walks,parked,ground,bounds} from './public/map.js'
import {weapons,fleetSpecs,roadSpecs as vehicleStats,traceWall,traceCar,moveBody,bodyRadius as radius,vehicleContact as contact,isThrowable} from './public/rules.js'
import {bearing} from './public/flight.js'
import {crossing} from './public/obstacles.js'
import {drive,carsTouch,blockedByWall} from './public/driving.js'
import {signalAt,cityTime,businessOpen} from './public/urban.js'
import {guestAction} from './park-life.js'
import {clamp,distance,angle,wrap,cop,grid,directed,down,eyes,direction,clear,nearest,action} from './simulation-common.js'

const {PI,abs,sin,cos,min,max,hypot,atan2} = Math
const idle = ['tilt', 'chin', 'cheeks', 'laugh', 'belly', 'laugh', 'point', 'wave', 'laugh', 'stretch', 'cross', 'sit', 'laugh', 'jump', 'cheer', 'yawn']
const roofs = [...arcades.map(a=>a.canopy), ...busStops.map(a=>a.roof), ...marketRows.map(a=>a.roof)]
const covered = n => roofs.some(r=>abs(n.x-r.x)<r.w/2 && abs(n.z-r.z)<r.d/2)
const shelterSpots = [
  ...arcades.flatMap(({canopy:c})=>[-9,-4,4,9].map(dx=>({x:c.x+dx,z:c.z+.42,y:0,yaw:PI}))),
  ...busStops.flatMap(b=>[-1,1].map(d=>({x:b.x-b.back*.52,z:b.z+1.76*d,y:0,yaw:-b.back*PI/2}))),
  ...marketRows.flatMap(m=>[-1,1].map(d=>({x:m.x,z:m.z+1.6*d,y:0,yaw:d<0?PI:0})))
]

export const withNpcAI=Base=>class extends Base {
  crime(p,levels,victim){report(this,p,levels,victim)}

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
    if (step>0 && Number.isFinite(step)) n.y = max(n.y,step)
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
    } else if (!cop(n) && near && (near.action === 'jump' || near.action === 'dodge') && (!m.laughed || this.time > m.laughed + 3.8)) {
      m.laughed = this.time
      m.greeting = true
      m.wait = 2.4
      action(n, n.variant % 5 ? 'laugh' : 'point')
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
      const routine=m.routine
      const gestures=routine&&m.cycle%2?routine:idle
      action(n,gestures[m.cycle++%gestures.length])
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
    const search=patrolTarget(this,n,75), wanted=search?.p
    if (!wanted) {
      m.lastSeen = null
      m.suspect = null
      return false
    }
    const visible=search.visible
    if (visible) {
      m.lastSeen = { x: wanted.x, z: wanted.z }
      wanted._.heat = max(wanted._.heat, 3)
      if (m.suspect !== wanted.id) {
        m.suspect = wanted.id
        m.cooldown = .65
        action(n, 'angry')
      }
    }
    const dest=search.point
    const heading = angle(n, dest)
    const d = distance(n, dest)
    if(visible&&wanted.wanted<3){
      if(d>5)this.moveNpc(n,heading,2.8,dt,'run')
      else {n.yaw=heading;action(n,'warn')}
      return true
    }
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
    m.cooldown = !m.shots ? 1.2 : n.role === 'swat' ? .68 : 1.18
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
    if(m.hornUntil>this.time&&!m.fear&&!n.vehicle)n.look=clamp(wrap(m.hornYaw-n.yaw),-1.03,1.03)
    // The server sends the immediate eye target and the slower neck angle.
    // Thus clients looking at the same head also aim at its current hitbox.
    n.gaze=Math.round(n.look*20)/20 || 0
    n.look=Math.round((prior+clamp((m.delayedLook||0)-prior,-dt*2.6,dt*2.6))*100)/100 || 0
    m.delayedLook=n.gaze
    if (n.role==='ped') {
      if (n.carry && this.time>m.carryUntil) n.carry=null
      n.umbrella=!m.indoor&&n.y>=0&&n.form!=='egg'&&!m.angler&&!m.fear&&!n.vehicle&&this.weather.rain>.27+.067*(n.variant%5)&&!m.trip?.sheltered&&!covered(n)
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
    if(n.job==='guard')return guardDuty(this,n,dt)
    if(m.indoor)return patrolSite(this,n,dt)
    if(m.parkRole&&!m.fear)return guestAction(this,n,dt)
    if(m.angler&&!m.fear)return angling(this,n,dt)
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
    const bend=wrap(turn-v.yaw)
    const indicator=m.detour?wrap(angle(v,m.detour)-v.yaw):toCorner<15?bend:0
    v.blink=abs(indicator)>.34?(indicator<0?1:2):0
    const rain = this.weather?.wetness??this.weather?.rain??0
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
      const line=spec.bike||v.kind==='bike'?d:d-(abs(x)<305&&abs(z)<305?1.2:0)
      if (phase === 'red' || phase === 'yellow' && line > v.speed*v.speed / 17) brake(max(0,line),'signal')
    }
    // At pursuit speeds the normal 16 m neighbourhood can be shorter
    // than the stopping distance even at full braking. Scan the swept
    // lane ahead before a second responder runs into a stopped patrol.
    const lookAhead=emergency?max(16,v.speed*v.speed/24+front+6):16
    for (const actor of this.actors) {
      // Yield to the landing point as soon as a passenger starts stepping out.
      if (!actor.hp || actor.vehicle&&!actor.transfer?.out) continue
      const a=actor.transfer?.out?actor.transfer.foot:actor
      if (abs(a.y - v.y) > 1.6) continue
      const dx = a.x - v.x, dz = a.z - v.z
      if (abs(dx) > lookAhead-2 || abs(dz) > lookAhead-2) continue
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
      if (abs(dx)>lookAhead || abs(dz)>lookAhead) continue
      const ahead = dx * sx + dz * sz
      // Yield only to an approaching siren on the same level and route.
      // Keep moving through the junction so an ambulance cannot be boxed in.
      if(!emergency&&u.siren&&ahead<0&&u.speed>v.speed+.5&&
          abs(dx*sz-dz*sx)<3.9&&cos(u.yaw-v.yaw)>.73&&toCorner>8){
        speed=min(speed,3.4)
        reason='yield'
      }
      if (ahead <= 0) continue
      const other = fleetSpecs[u.kind]
      const skew = abs(sin(u.yaw-v.yaw)), parallel = abs(cos(u.yaw-v.yaw))
      const width = (spec.w + other.w * parallel + other.d * skew) / 2
      const lateral = dx * sz - dz * sx
      if(!emergency&&!m.detour&&bend>.66&&toCorner>2.5&&toCorner<12&&
         cos(u.yaw-v.yaw)<-.78&&u.speed>.7&&ahead>toCorner-2&&
         ahead-toCorner<u.speed*1.8+2.6)brake(toCorner-front-1.5,'yield',u)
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
    const search=cop(driver)&&patrolTarget(this,driver,160,true)
    const emergency=search?.p
    let goal = m.path[m.next]
    let speed = v.kind === 'bike' ? 7 : vehicleStats[v.kind].performance ? 9.5 : 8.5
    if(driver.job==='pressDriver')speed=6.4
    v.siren = !!emergency
    if (cop(driver) && !emergency && distance(v, m.home) < 2) {
      v.speed = 0
      return
    }
    if (emergency) {
      const d = distance(v, search.point)
      if ((d < 12 && search.visible && !emergency.vehicle) || m.blocked > 1.5 || d < 5) {
        v.speed = 0
        for (const id of v.seats) {
          const a = this.find(id)
          if (a && cop(a)) this.leave(a)
        }
        return
      }
      // At high alert, cut across the suspect's route instead of following the bumper.
      let target = search.point
      if (search.visible && emergency.wanted >= 3 && d > 10) {
        const move = emergency._.input
        const bearing = emergency.vehicle ? emergency.yaw : atan2(move.x || 0, move.z || 0)
        // Stagger a lead unit and a trailing unit. Never project from an
        // unseen heading. At three stars keep the interception shallow.
        const leadTime=driver.role==='swat'?-.28:emergency.wanted===5?1.8:emergency.wanted===4?1:.52
        const lead = emergency.speed * min(d / 18,leadTime)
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

}
