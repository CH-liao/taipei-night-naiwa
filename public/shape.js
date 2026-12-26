// Units are metres in the character's (+Z forward) frame, relative to feet or seat.
export const FROG_RADIUS = 0.46
const { sin, cos, abs, min, max } = Math
const clamp = x => max(0, min(1, x))
function ease(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const mix = (a, b, k) => a + (b - a) * k

// Same joint targets drive the mesh and the server's collision volumes.
export function frogPose(s) {
  const a = s.hp === 0 ? 'dead' : s.action
  const age = max(0, s.age ?? 1), t = age + (Number(s.variant) || 0) * 1.73
  const seated = s.vehicle != null || a === 'drive' || a === 'ride'
  const bike = s.kind === 'bike' || (!s.kind && a === 'ride')
  const passenger = s.seat > 0 || (s.seat !== 0 && s.role === 'passenger')
  const door = passenger ? 1 : -1
  const entering = a === 'enter' ? 1 - ease(age / .38) : 0
  const exiting = a === 'exit' ? 1 - ease(age / .32) : 0
  const fast = a === 'run' || a === 'flee', walking = fast || a === 'walk'
  const phase = t * (fast ? 17.5 : 9.4)
  const stride = walking ? sin(phase) : 0
  const laugh = a === 'laugh' || a === 'point'
  const quake = laugh ? sin(age * 16) : 0
  const scared = a === 'scared', angry = a === 'angry'
  const arms = a === 'aim' || a === 'shoot' || a === 'reload'
  const sit = a === 'sit' || a === 'cheeks'
  const fall = a === 'dead' ? ease(age / .53) : a === 'stand' ? 1 - ease(age / .65) : 0
  const squat = sit ? .22 : a === 'cover' ? .24 : scared ? .09 : exiting * .18
  const lift = a === 'jump' ? .28 * max(0, sin(clamp(age / .58) * Math.PI)) : 0
  const hit = s.hit > 0 ? sin(clamp(s.hit / .36) ** 2 * Math.PI) : 0
  const impact = (s.impact || 0) - (s.yaw || 0)
  const bounce = walking ? abs(cos(phase)) * (fast ? .049 : .027) : 0
  const duck = seated ? .29 : squat + fall * .322
  const lean = (seated ? (bike ? .14 : -.025) - (passenger ? .081 : 0) : fast ? .18 : a === 'point' ? .13 :
    a === 'laugh' ? -.23 : angry || arms ? .08 : scared ? -.12 : sit ? .09 : 0)
  const pose = {
    x: stride * .036 + (scared ? .012 * sin(t * 39) : 0) + door * (.31 * entering - .137 * exiting),
    y: lift + bounce - duck + quake * .016 - entering * .09 + .004 * sin(t * 2.8),
    z: -fall * .15 - (scared ? .06 : 0) - (seated && passenger ? .022 : 0),
    lean: lean + .21 * (entering + exiting) - fall * 1.57 + quake * .04 - hit * .26 * cos(impact),
    tilt: (a === 'chin' ? -.22 : a === 'tilt' ? .16 : stride * -.078) - hit * .25 * sin(impact),
    nod: laugh ? -.18 + quake * .07 : scared ? -.13 : arms ? .055 : .029 * sin(t * 2.1),
    roll: a === 'chin' ? -.28 : a === 'tilt' ? .26 : a === 'cheeks' ? .16 : .022 * sin(t * 2.7),
    turn: max(-.63, min(.63, (s.look || 0) + (seated && passenger ? .21 : 0) + (scared ? .36 * sin(age * 10) :
      !walking && !arms && !laugh ? .16 * sin(t * 1.4) : 0))),
    belly: 1 + .014 * sin(t * 2.6) + quake * .05 + abs(stride) * .022,
    laugh: +laugh, scared: +scared, angry: +(angry || arms), hit, fall,
    point: +(a === 'point'), trade: +(a === 'trade'), arms: +arms,
    jump: lift, sides: []
  }
  for (const d of [-1, 1]) {
    const step = stride * d, offGround = walking ? max(0, d * cos(phase)) : 0
    const forward = step * (fast ? .205 : .143)
    const hip = torsoPoint(pose, [d * .166, .455, 0])
    const foot = seated ? [d * (bike ? .27 : .165), bike ? -.19 : -.118, (bike ? .175 : .344) - (passenger ? .07 : 0)] :
      [d * (.173 + squat * .22), .044 + offGround * (fast ? .145 : .083) + lift * 1.3, forward + squat * .38]
    const knee = seated ? [d * (bike ? .285 : .18), .135, .304] :
      [d * (.169 + squat * .46), .235 + (foot[1] - .044) * .65 - squat * .26, .022 + forward * .56 + squat * .99]
    if (entering || exiting) {
      const step = entering || exiting
      knee[0] += door * (.19 * entering - .079 * exiting)
      foot[0] += door * (.24 * entering - .024 * exiting)
      if (d === door) foot[2] -= step * .158
      else foot[1] += step * .098
    }
    if (fall) {
      const ankle = torsoPoint(pose, [d * .195, .044, -.24])
      const thigh = torsoPoint(pose, [d * .214, .24, -.11])
      for (let i = 0; i < 3; i++) {
        foot[i] = mix(foot[i], ankle[i], fall)
        knee[i] = mix(knee[i], thigh[i], fall)
      }
    }
    // Right and left targets are in torso space. Hands meet the steering controls in seat space.
    let elbow = [.43, .79, .09 - step * .1], palm = [.452, .609, .125 - step * (fast ? .22 : .155)]
    let pitch = 1.34, yaw = -.3
    if (seated) {
      elbow = [.39, .793, .186]
      if (passenger) {
        palm = bike ? [.355, .701, .336] : [.168, .644, .416]
        pitch = bike ? .22 : .34
        yaw = bike ? -.35 : -1.26
      } else {
        palm = bike ? [.27, 1.003, .453] : [.18, .988, .458]
        pitch = -.1
        yaw = -.39
      }
      if (entering && d === door) {
        palm[0] += entering * .17
        palm[1] += entering * .142
        palm[2] -= entering * .263
        pitch -= entering * .85
      }
    } else if (a === 'chin' && d > 0 || a === 'cheeks') {
      elbow = [.347, .856, .34]
      palm = [.203, 1.18, .203]
      pitch = -1.27
      yaw = -.49
    } else if (a === 'point' && d < 0 || a === 'trade' && d > 0 || arms) {
      const recoil = a === 'shoot' ? max(0, 1 - age * 5) : 0
      elbow = [.319, arms ? .98 : .93, .326]
      palm = a === 'reload' ? [.135, .94, .39] :
        [arms ? .049 : .224, a === 'trade' ? .946 : 1.118 + recoil * .09, .577 - recoil * .064]
      pitch = a === 'trade' ? 0 : -.1
      yaw = -.054
    } else if (laugh || a === 'belly' || a === 'cross' || a === 'sit') {
      const cross = a === 'cross'
      elbow = [.402, cross ? .882 : .725, .263]
      palm = cross ? [-.097, .919 + d * .055, .354] :
        [.19, .702 + .043 * sin(t * 4 + d), .423 * pose.belly]
      pitch = cross ? -.14 : .176
      yaw = -1.34
    } else if (a === 'cover' || a === 'hurt') {
      elbow = [.373, .943, .304]
      palm = [.228, 1.34, .148]
      pitch = -1.28
    } else if (scared || a === 'exit' || a === 'wave' && d > 0 || a === 'stretch' || a === 'jump' || angry) {
      elbow = [.471, 1.047, .105]
      palm = [.507 + .083 * sin(t * 10), 1.316 + .031 * sin(t * 13), .189]
      pitch = -1.31
      yaw = .17
    } else if (fast) {
      palm = [.404, .88 - step * .11, .266 - step * .21]
      pitch = -.32
    } else if (fall) {
      elbow = [.49, .791, -.12]
      palm = [.589, .595, -.247]
    }
    elbow[0] *= d
    palm[0] *= d
    pose.sides.push({ hip, knee, foot, elbow, palm, pitch, yaw: yaw * d,
      ankle: offGround * .32 - 1.42 * fall, side: d })
  }
  return pose
}

function rotate([x, y, z], pitch, tilt, yaw = 0) {
  const r = x * cos(yaw) + z * sin(yaw), f = z * cos(yaw) - x * sin(yaw)
  const u = r * sin(tilt) + y * cos(tilt)
  return [r * cos(tilt) - y * sin(tilt), u * cos(pitch) - f * sin(pitch), u * sin(pitch) + f * cos(pitch)]
}

export function torsoPoint(p, [x, y, z], head = false) {
  if (head) {
    const r = rotate([x, y - 1.083, z], p.nod, p.roll, p.turn)
    x = r[0]
    y = r[1] + 1.083
    z = r[2]
  }
  const [xx, yy, zz] = rotate([x, y - .66, z], p.lean, p.tilt)
  return [xx + p.x, yy + .66 + p.y, zz + p.z]
}

export function frogParts(state) {
  const p = frogPose(state), parts = []
  function add(part, [x, y, z], rx, ry, rz) { parts.push({ x, y, z, rx, ry, rz, part }) }
  add('head', torsoPoint(p, [0, 1.313, .05], true), .222, .239, .224)
  add('body', torsoPoint(p, [0, .995, .016]), .31, .304, .299)
  add('body', torsoPoint(p, [0, .69, .04]), .422, .391, .395 * p.belly)
  for (const side of p.sides) {
    const { hip, knee, foot, elbow, palm, side: d, pitch, yaw, ankle } = side
    add('head', torsoPoint(p, [d * .112, 1.399, .236], true), .054, .056, .039)
    add('leg', hip.map((v, i) => mix(v, knee[i], .56)), .123, .149, .145)
    add('leg', knee, .109, .11, .109)
    add('leg', knee.map((v, i) => mix(v, foot[i], .43)), .079, .123, .099)
    const shoe = (y,z) => rotate([0,y,z], ankle, 0, d * .135).map((v,i) => foot[i]+v)
    add('leg', shoe(0,.038), .086, .046 + .09 * abs(sin(ankle)), .135 - .09 * sin(ankle) ** 2)
    add('leg', shoe(-.013,.137), .078, .033 + .025 * abs(sin(ankle)), .058)
    const shoulder = [d * .282, .959, .039]
    add('arm', torsoPoint(p, shoulder), .105, .11, .102)
    add('arm', torsoPoint(p, shoulder.map((v,i) => mix(v, elbow[i], .48))), .106, .11, .106)
    add('arm', torsoPoint(p, elbow), .103, .113, .11)
    add('arm', torsoPoint(p, elbow.map((v, i) => mix(v, palm[i], .54))), .092, .099, .092)
    const hand = (x,z) => {
      const offset = rotate([x, -z * sin(pitch), z * cos(pitch)], 0, 0, yaw)
      return torsoPoint(p, palm.map((v, i) => v + offset[i]))
    }
    add('arm', hand(0,.039), .086, .089, .086)
    if (p.point && d < 0) add('arm', hand(.038,.158), .033, .038, .063)
  }
  return parts
}
