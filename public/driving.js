import { vehicleStats, craftStats, vehiclePerformance } from './rules.js'
import { bounds, nearbyWalls } from './map.js'

const { abs, atan2, cos, hypot, max, min, sign, sin, tanh } = Math
const clamp = (n, lo, hi) => max(lo, min(hi, n))
const approach = (a, b, amount) => a + clamp(b - a, -amount, amount)

// Game tuning: mass (kg), wheelbase (m), static front load fraction,
// centre of mass height (m), peak lateral acceleration (m/s²).
const setup = {
  bike: [235, 1.56, .47, .62, 11.2], sedan: [1490, 2.95, .56, .56, 10.4],
  taxi: [1580, 2.98, .57, .57, 10.2], patrol: [1760, 3.02, .55, .6, 11.2],
  suv: [2230, 3.14, .54, .83, 9.5], sport: [1370, 2.81, .49, .46, 15.2],
  apex: [1410, 2.95, .43, .41, 16.9], gt: [1810, 3.14, .53, .49, 14.3],
  rally: [1280, 2.857, .55, .57, 15.8], nova: [1990, 3.07, .48, .46, 16.1],
  viper: [1450, 3.035, .46, .42, 18.3]
}
export const chassis = {}
for (const [kind, [mass, base, front, height, grip]] of Object.entries(setup)) {
  const { w, d } = vehicleStats[kind]
  const c = chassis[kind] = { mass, base, front, height, grip, inertia: mass * (w*w + d*d) / 12 }
  // Rack response, torque rise time, coast drag and gear engagement time.
  const bike = kind === 'bike', electric = kind === 'nova'
  c.rack = bike ? 5.85 : vehicleStats[kind].performance ? 5.35 : 5.05 * 2.95 / c.base
  // Integrating mean torque over each step needs a shorter sports ramp
  // than sampling at the end to preserve the original launch pace.
  c.rise = electric ? .079 : bike ? .094 : vehicleStats[kind].performance ? .093 : min(.148, .116 * c.mass / 1490)
  c.coast = electric ? 1.42 : bike ? 1.19 : .86 + .14 * 1490 / c.mass
  c.shift = electric ? .083 : bike ? .1 : vehicleStats[kind].performance ? .117 : .142
}

export function resetDrive(v) {
  v.speed = v.spin = v.lateral = v.steer = v.accel = v.braking = v.slip = 0
  v.power = v.shiftDelay = 0
}

const steeringSpeed = (bike, speed) => clamp((speed - (bike ? 8 : 13)) / (bike ? 16 : 32), 0, 1)

// The front tyre mesh and the contact patch take the same wheel angle.
export function steeringAngle(kind, steer, speed, turn) {
  const bike = kind === 'bike', fast = steeringSpeed(bike, abs(speed))
  const ratio = (.75 + .25 * abs(steer)) * (1 - fast * (bike ? .42 : .29))
  return steer * ratio * turn * .285 / (1 + abs(speed) * .038)
}

// +Z forward, +X right in the vehicle's local frame. Front wheel velocity
// includes yaw about the centre of mass, as does the rear in the opposite sense.
export function drive(v, input, dt) {
  const s = vehiclePerformance(v), c = chassis[v.kind]
  if (!(dt > 0)) return
  const wheel = clamp(-(input.x || 0), -1, 1)
  const throttle = clamp(input.z || 0, -1, 1), hand = !!input.brake
  const a = c.base * (1 - c.front), b = c.base * c.front
  const n = Math.ceil(dt * 120), h = dt / n, old = v.speed
  const bike = v.kind === 'bike'
  // Both values must survive a snapshot. A replay should continue the
  // torque ramp or gear change instead of engaging from rest at each ack.
  v.power ??= 0
  v.shiftDelay ??= 0
  for (let i = 0; i < n; i++) {
    // A resting contact can leave tiny signed impulse round-off. It is
    // already stationary and should not trigger another brake/shift cycle.
    if (abs(v.speed) < 1e-9) v.speed = 0
    const speed = abs(v.speed)
    const steer = clamp(wheel + s.pull * min(1, speed / 8), -1, 1)
    const fast = steeringSpeed(bike, speed)
    const lock = abs(v.steer)
    const unwind = !steer || v.steer * steer < 0 || abs(steer) < lock
    // A brief tap gives a lane correction. Full lock remains available
    // in a tight junction, and opposite lock unwinds the wheel first.
    const rack = unwind ? 5.55 + 2.2 * lock + fast : c.rack * (.77 + .47 * lock) * (1 - .27 * fast)
    v.steer = approach(v.steer, steer, h * rack)
    const angle = steeringAngle(v.kind, v.steer, speed, s.turn)
    const cs = cos(angle), sn = sin(angle)
    const opposing = throttle * v.speed < 0
    const brake = hand ? s.brake * (.52 + .48 * max(0, 1 - speed / 8)) : abs(throttle) * s.brake
    // Complete a stop before engaging reverse, independent of how many
    // substeps happen to fit in the current render or physics frame.
    const available = speed < .05 ? max(0, h - v.shiftDelay) : h
    const shifting = available <= 1e-9 && !!throttle && !hand
    const stop = !hand && opposing && speed <= brake * h + 1e-9
    v.braking = hand ? 1 : opposing || shifting ? abs(throttle) : 0
    if (stop && !shifting) v.shiftDelay = c.shift - max(0, h - speed / brake)
    else if (hand || speed >= .05) v.shiftDelay = 0
    else v.shiftDelay = max(0, v.shiftDelay - h)
    let longitudinal
    if (hand || shifting || opposing) {
      longitudinal = -sign(v.speed) * min(speed / h, brake)
      v.power = 0
    } else if (throttle) {
      const power = throttle * s.accel * (1 - .28 * (speed / s.speed) ** 2)
      const prev = v.power * throttle > 0 ? clamp(v.power, -s.accel, s.accel) : 0
      v.power = approach(prev, power, s.accel * available / c.rise)
      longitudinal = (prev + v.power) * .5 * (available / h)
    } else {
      // Closing the throttle removes thrust immediately. Let engine drag
      // build as the driveline unloads instead of instantly snapping to it.
      v.power = approach(v.power, 0, s.accel * h * 7)
      const drag = c.coast * (.78 + .034 * speed + .00155 * speed * speed)
      longitudinal = -sign(v.speed) * min(speed / h, drag * (1 - .7 * min(1, abs(v.power) / s.accel)))
    }
    // Weight transfers to the front wheels under braking. Locking the rear
    // wheels removes most of their lateral grip until the handbrake releases.
    const load = clamp(c.front - longitudinal * c.height / (c.base * 28), .32, .72)
    const vf = (v.lateral + a * v.spin) * cs - v.speed * sn
    const vr = v.lateral - b * v.spin
    const frontSlip = atan2(vf, max(4, speed))
    const rearSlip = atan2(vr, max(4, speed))
    const frontForce = -c.mass * load * c.grip * s.frontGrip * tanh(frontSlip * 7.4)
    const rearGrip = s.rearGrip * (hand ? 1 - .78 * min(1, speed / 7) : 1)
    const rearForce = -c.mass * (1 - load) * c.grip * tanh(rearSlip * 9.6) * rearGrip
    const fx = frontForce * cs
    const forward = v.speed + h * (longitudinal - frontForce * sn / c.mass)
    const lateral = v.lateral + h * (fx + rearForce) / c.mass
    const torque = fx * a - rearForce * b
    v.spin = clamp(v.spin + h * torque / c.inertia, -3.2, 3.2)
    const steering = min(1, abs(steer) * 3) * clamp((speed - 2) / 3, 0, 1)
    // A hard stop unloads the rear tyre, especially on the bike. Bleed
    // excess yaw as the body slides, preserving intentional handbrake drift.
    const instability = opposing ? abs(throttle) * min(1, abs(v.lateral) / 3) * (bike ? 7 : 3.5) : 0
    const damping = .95 + instability + (1 - steering) * (2.85 + fast * 3.4)
    v.spin *= Math.exp(-h * (hand && speed > 5 ? .46 : damping))
    const yaw = h * v.spin
    v.yaw += yaw
    v.lateral = lateral * cos(yaw) - forward * sin(yaw)
    v.speed = clamp(forward * cos(yaw) + lateral * sin(yaw), -min(s.speed * .42, 12), s.speed)
    const slip = max(abs(rearSlip) * 2.2, abs(frontSlip) * .65, hand ? .55 : 0)
    v.slip = approach(v.slip, min(1, slip) * min(1, hypot(speed, v.lateral) / 6), h * 6)
    // On a slide yaw can rotate lateral momentum across zero before
    // the nominal braking distance. Count that as the same single stop.
    if (stop || shifting || (hand && abs(v.speed) < .05)) v.speed = 0
    else if (opposing && !hand && throttle * v.speed >= 0) {
      v.shiftDelay = c.shift - h * abs(v.speed) / (speed + abs(v.speed))
      v.speed = 0
    } else if (speed === 0 && throttle * v.speed < 0) v.speed = 0
  }
  v.yaw = atan2(sin(v.yaw), cos(v.yaw))
  if ((!throttle || hand || v.shiftDelay > 0) && abs(v.speed) < .03 && abs(v.lateral) < .05 && abs(v.spin) < .03) {
    v.speed = v.lateral = v.spin = v.slip = 0
  }
  v.accel = (v.speed - old) / dt
}

export function velocity(v) {
  const c = cos(v.yaw), s = sin(v.yaw)
  return { x: s * v.speed + c * v.lateral, z: c * v.speed - s * v.lateral }
}

// Minimum translation axis of the two rectangular footprints. The interval
// shared along the tangent gives a contact arm for off-centre impacts.
function overlap(v, b, shape, yaw, previous) {
  const x = v.x - b.x, z = v.z - b.z
  const s = vehicleStats[v.kind] ?? craftStats[v.kind], c = cos(v.yaw), t = sin(v.yaw), u = cos(yaw), r = sin(yaw)
  const a = abs(c*u + t*r), d = abs(c*r - t*u)
  const right = x*c - z*t, forward = x*t + z*c, across = x*u - z*r, along = x*r + z*u
  const p = (s.w + a*shape.w + d*shape.d)/2 - abs(right)
  const q = (s.d + d*shape.w + a*shape.d)/2 - abs(forward)
  const j = (shape.w + a*s.w + d*s.d)/2 - abs(across)
  const k = (shape.d + d*s.w + a*s.d)/2 - abs(along)
  let depth = min(p, q, j, k)
  if (depth <= 0) return null
  // The shortest push-out can be sideways after the nose clips a narrow post.
  // On a sweep, take the last separating plane crossed by the moving car.
  const dx = previous ? previous.x - v.x : 0, dz = previous ? previous.z - v.z : 0
  let nx, nz, elapsed = Infinity
  function plane(penetration, x, z, offset) {
    const side = sign(offset) || 1
    const travel = (dx*x + dz*z) * side
    const time = travel > 0 ? penetration / travel : Infinity
    if (time <= 1.000001 ? time < elapsed : elapsed === Infinity && penetration === depth) {
      if (time <= 1.000001) elapsed = time
      depth = penetration
      nx = x * side
      nz = z * side
    }
  }
  plane(p, c, -t, right)
  plane(q, t, c, forward)
  plane(j, u, -r, across)
  plane(k, r, u, along)
  const halfA = (abs(nx*t + nz*c)*s.w + abs(nx*c - nz*t)*s.d)/2
  const halfB = (abs(nx*r + nz*u)*shape.w + abs(nx*u - nz*r)*shape.d)/2
  const separation = x*nz - z*nx
  const arm = (max(-halfA, separation-halfB) + min(halfA, separation+halfB))/2
  return { nx, nz, depth, arm, otherArm: arm - separation }
}

export function carsTouch(a, b, previous) {
  if (abs(a.x - b.x) > 11 || abs(a.z - b.z) > 11) return null
  const sa = craftStats[a.kind], sb = craftStats[b.kind]
  if (sa || sb) {
    if (a.y + (sa ?? vehicleStats[a.kind]).height <= b.y ||
        b.y + (sb ?? vehicleStats[b.kind]).height <= a.y) return null
  } else if (abs(a.y - b.y) > 1.7) return null
  return overlap(a, b, sb ?? vehicleStats[b.kind], b.yaw, previous)
}

export function blockedByWall(v, stats, previous, limits = bounds) {
  const c = abs(cos(v.yaw)), s = abs(sin(v.yaw))
  const rx = (stats.w*c + stats.d*s)/2, rz = (stats.w*s + stats.d*c)/2
  if (v.x - rx < limits.minX) return { nx: 1, nz: 0, depth: limits.minX - v.x + rx }
  if (v.x + rx > limits.maxX) return { nx: -1, nz: 0, depth: v.x + rx - limits.maxX }
  if (v.z - rz < limits.minZ) return { nx: 0, nz: 1, depth: limits.minZ - v.z + rz }
  if (v.z + rz > limits.maxZ) return { nx: 0, nz: -1, depth: v.z + rz - limits.maxZ }
  for (const b of nearbyWalls(v.x, v.z, max(rx, rz))) {
    if (v.y >= b.base + b.h - .01 || v.y + stats.height <= b.base || b.style==='deck'&&v.y>b.base) continue
    if (abs(v.x - b.x) >= rx + b.w/2 || abs(v.z - b.z) >= rz + b.d/2) continue
    const hit = overlap(v, b, b, 0, previous)
    if (hit) return hit
  }
  return null
}

function impulse(v, nx, nz, normal, tangent, arm) {
  const c = chassis[v.kind], s = sin(v.yaw), t = cos(v.yaw)
  const x = nx*normal - nz*tangent, z = nz*normal + nx*tangent
  const side = (t*x - s*z) / c.mass
  v.speed += (s*x + t*z) / c.mass
  v.lateral += side
  v.spin = clamp(v.spin + normal*arm/c.inertia, -3.2, 3.2)
  // A tripping impulse must overcome the energy needed to pivot the centre
  // of mass above the outside tyre. Straight-on impacts don't cause a roll.
  const halfTrack = vehicleStats[v.kind].w * .43
  const rise = hypot(c.height, halfTrack) - c.height
  const work = (.26 * side * c.height) ** 2 / (halfTrack**2 + c.height**2)
  return { delta: abs(normal) / c.mass, flip: work > 19.62 * rise ? sign(side) : 0 }
}

export function impact(v, other, { nx, nz, arm = 0, otherArm = 0 }) {
  const a = chassis[v.kind], b = other && chassis[other.kind]
  const va = velocity(v), vb = other ? velocity(other) : { x: 0, z: 0 }
  const x = va.x - vb.x, z = va.z - vb.z
  const closing = -(x*nx + z*nz + v.spin*arm - (other?.spin || 0)*otherArm)
  if (closing <= 0) return null
  const slide = z*nx - x*nz
  const scrape = closing < abs(slide) * .32
  const direction = -(nx*sin(v.yaw) + nz*cos(v.yaw))
  const face = scrape ? 'scrape' : abs(direction) < .6 ? 'side' : direction > 0 ? 'front' : 'rear'
  const inverse = 1/a.mass + arm**2/a.inertia + (b ? 1/b.mass + otherArm**2/b.inertia : 0)
  const restitution = scrape || closing < 2 ? 0 : other ? .16 : .2
  const normal = (1 + restitution)*closing / inverse
  const tangent = -clamp(slide / inverse, -.28*normal, .28*normal)
  const first = impulse(v, nx, nz, normal, tangent, arm)
  const second = other && impulse(other, nx, nz, -normal, -tangent, otherArm)
  return { face, closing, first, second }
}
