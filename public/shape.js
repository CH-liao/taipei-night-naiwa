// Units are metres in the character's (+Z forward) frame, relative to feet or seat.
export const FROG_RADIUS = 0.46
const { sin, cos, abs, min, max, PI } = Math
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
  const chair = a === 'chair'
  const seated = chair || s.vehicle != null || a === 'drive' || a === 'ride'
  const bike = s.kind === 'bike' || (!s.kind && a === 'ride')
  const steer = bike ? s.steer || 0 : 0
  const passenger = s.seat > 0 || (s.seat !== 0 && s.role === 'passenger')
  const brace = seated && !chair && a !== 'enter' ? clamp(s.brace || 0) : 0
  const door = passenger ? 1 : -1
  const entering = a === 'enter' ? 1 - ease(age / .38) : 0
  const exiting = a === 'exit' ? 1 - ease(age / .32) : 0
  const fast = a === 'run' || a === 'flee', jog = a === 'jog', back = a === 'back', lateral = a === 'sidestep'
  const walking = fast || jog || back || lateral || a === 'walk'
  const character = (s.variant || 0) % 5
  const rate = (fast ? 3.15 : jog ? 2.35 : 1.65) * (1 + character * .018)
  const phase = (t * rate) % 1
  const stride = walking ? sin(phase * 2 * PI) : 0
  const stop = a === 'brake' ? 1 - ease(age / .37) : 0
  const land = a === 'jump' ? max(0, 1 - abs(age - .55) / .1) : 0
  const laugh = a === 'laugh' || a === 'point'
  const quake = laugh ? sin(age * 16) : 0
  const surprise = a === 'surprise'
  const scared = a === 'scared' || back || surprise, angry = a === 'angry'
  const warn = a === 'warn', punch = a === 'punch'
  const point = a === 'point' || warn
  const strike = punch ? ease(age / .14) * (1 - ease((age-.14) / .23)) : 0
  const trade = a === 'trade', register = a === 'register'
  const keying = register ? 1 : trade ? 1 - ease((age - .36) / .31) : 0
  const pass = trade ? ease((age - .62) / .37) * (1 - ease((age - 1.27) / .33)) : 0
  const arms = a === 'aim' || a === 'shoot' || a === 'reload'
  const sit = a === 'sit' || a === 'cheeks'
  const fall = a === 'dead' ? ease(age / .53) : a === 'stand' ? 1 - ease(age / .65) : 0
  const squat = sit ? .22 : a === 'cover' ? .24 : surprise ? .018 : scared ? .09 : exiting * .18 + .07 * (land + stop)
  const lift = a === 'jump' ? .28 * sin(clamp(age / .5) * PI) : 0
  const hit = s.hit > 0 ? sin(clamp(s.hit / .36) ** 2 * Math.PI) : 0
  const impact = (s.impact || 0) - (s.yaw || 0)
  const bounce = abs(stride) * (fast ? .049 : jog ? .037 : .027) * (1 + .05 * character)
  const duck = seated ? .295 : squat + fall * .305
  const lean = chair ? .023 : seated ? (bike ? .14 : -.025) - (passenger ? .081 : 0) :
    fast ? .18 : jog ? .095 : a === 'point' ? .13 : a === 'laugh' ? -.23 :
    register || trade ? .122 : angry || arms || warn ? .08 : punch ? .16 * strike :
    scared ? -.12 : sit ? .09 : a === 'stretch' ? -.092 : 0
  const slant = a === 'chin' ? -.22 : a === 'tilt' ? .16 : stride * -.078
  const pose = {
    x: stride * .036 + (scared ? .012 * sin(t * 39) : 0) + door * (.31 * entering - .137 * exiting),
    y: lift + bounce - duck + quake * .016 - entering * .09 + .004 * sin(t * 2.8),
    z: chair ? .125 : -fall * .15 - (scared ? .06 : 0) - (seated && passenger ? .022 : 0),
    lean: lean + brace * (passenger ? .24 : .126) + .21 * (entering + exiting) - .19 * stop - fall * 1.57 + quake * .04 + hit * .31 * cos(impact),
    tilt: slant - hit * .25 * sin(impact) - steer * .22,
    nod: laugh ? -.18 + quake * .07 : scared ? -.13 : keying ? .26 * keying : arms ? .055 : .029 * sin(t * 2.1) + brace * .21,
    roll: a === 'chin' ? -.28 : a === 'tilt' ? .26 : a === 'cheeks' ? .16 : .022 * sin(t * 2.7),
    turn: max(-.63, min(.63, (s.look || 0) + steer * .29 + .49 * keying + (seated && passenger ? .21 : 0) + (scared ? .36 * sin(age * 10) :
      !walking && !arms && !laugh ? .16 * sin(t * 1.4) : 0))),
    belly: 1 + .014 * sin(t * 2.6) + quake * .05 + abs(stride) * .022,
    laugh: +laugh, scared: max(+scared,brace*.68), surprise: max(+surprise,brace), angry: +(angry || arms || warn || punch), hit, fall,
    smile: +(a === 'tilt' || a === 'cheer' || a === 'belly'), point: +point,
    trade: trade ? ease((age-.43)/.21) * (1 - ease((age-1.34)/.16)) : 0, arms: +arms,
    jump: lift, sides: []
  }
  for (const d of [-1, 1]) {
    // During stance, slide the local foot back at the same speed as the advancing body.
    const contact = fast ? .255 : jog ? .38 : .5
    const cycle = (phase + (d > 0 ? .5 : 0)) % 1
    const swing = max(0, (cycle - contact) / (1 - contact))
    const offGround = walking ? sin(PI * swing) : 0
    const step = walking ? cycle <= contact ? 1 - 2 * cycle / contact : -cos(PI * swing) : 0
    const pace = abs(s.speed || (fast ? 4.9 : jog ? 2.45 : 1.31))
    const travel = step * min(.235, pace * contact / (rate * 2))
    const forward = lateral ? 0 : back ? -travel : travel
    const hip = torsoPoint(pose, [d * .166, .455, 0])
    const sideStep = lateral ? (s.side || 1) * travel * .62 : 0
    const foot = chair ? [d * .171, -.375, .461] :
      seated ? [d * (bike ? .27 : .165), bike ? -.19 : -.118, (bike ? .175 : .344) - (passenger ? .07 : 0)] :
      [d * (.173 + squat * .22) + sideStep, .045 + offGround * (fast ? .145 : .083) + lift * 1.3, forward + squat * .38 + .135 * stop]
    const knee = chair ? [d * .188, -.021, .45] : seated ? [d * (bike ? .285 : .18), .135, .304] :
      [d * (.169 + squat * .46), .235 + (foot[1] - .044) * .65 - squat * .26, .022 + forward * .56 + squat * .99]
    knee[0] += sideStep * .65
    if (entering || exiting) {
      const step = entering || exiting
      knee[0] += door * (.19 * entering - .079 * exiting)
      foot[0] += door * (.24 * entering - .024 * exiting)
      if (d === door) foot[2] -= step * .158
      else foot[1] += step * .098
    }
    const angle = offGround * .32 - 1.42 * fall
    if (fall) {
      const ankle = torsoPoint(pose, [d * .195, .044, -.24])
      const thigh = torsoPoint(pose, [d * .214, .24, -.11])
      for (let i = 0; i < 3; i++) {
        foot[i] = mix(foot[i], ankle[i], fall)
        knee[i] = mix(knee[i], thigh[i], fall)
      }
      // Keep the rolling heel tangent to the road during collapse and recovery.
      foot[1] = max(foot[1], .038 * sin(angle) + Math.hypot(.045 * cos(angle), .135 * sin(angle)))
      knee[1] = max(knee[1], .118)
    }
    // Right and left targets are in torso space. Hands meet the steering controls in seat space.
    let elbow = [.43, .79, .09 - step * .1], palm = [.452, .609, .125 - step * (fast ? .22 : .155)]
    let pitch = 1.34, yaw = -.3, grip = 0
    if (chair) {
      elbow = [.37, .78, .236]
      palm = [.21, .563, .392]
      pitch = .48
      yaw = -1.22
    } else if (seated) {
      elbow = [.39, .793, .186]
      if (passenger) {
        palm = bike ? [.355, .701, .336] : [.168, .644, .416]
        pitch = bike ? .22 : .34
        yaw = bike ? -.35 : -1.26
        if (brace) {
          palm[0] = mix(palm[0], .206, brace)
          palm[1] = mix(palm[1], 1.145, brace)
          palm[2] = mix(palm[2], .248, brace)
          pitch = mix(pitch, -1.31, brace)
          yaw = mix(yaw, -.35, brace)
          elbow[1] += .083 * brace
        }
      } else {
        const target = bike ? [d * .27, .64, .5] : [d * .18, .71, .45]
        palm = toTorso(pose, target)
        palm[0] *= d
        pitch = -.1
        yaw = -.39
        grip = 1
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
    } else if ((trade || register) && d > 0) {
      const key = toTorso(pose, [.48, .955 + .024 * cos(age * 22), .659])
      const handoff = toTorso(pose, [.173, .864 + .134 * pass, .62 + .225 * pass])
      palm = handoff.map((v,i) => mix(v,key[i],keying))
      elbow = [.335 + .113 * keying, .848, .366 + .079 * pass]
      pitch = .11 + .092 * keying
      yaw = -.13
      grip = .34 * pose.trade
    } else if (punch) {
      const reach = d < 0 ? strike : 0
      elbow = [.297, .95 + .068 * reach, .365]
      palm = [.169, 1.115, .368 + .37 * reach]
      pitch = -.18
      yaw = -.26
      grip = 1
    } else if (point && d < 0 || arms) {
      const recoil = a === 'shoot' ? max(0, 1 - age * 5) : 0
      elbow = [.319, arms ? .98 : .93, .326]
      if (a === 'reload') {
        const insert = ease(age / .76)
        palm = d < 0 ? [.068, 1.067, .464] : [.217 - .178 * insert, .76 + .213 * insert, .387 + .077 * insert]
      } else palm = [arms ? .049 : .224, 1.118 + recoil * .09, .577 - recoil * .064]
      pitch = -.1
      yaw = -.054
      grip = arms ? .93 : .86
    } else if (laugh || a === 'belly' || a === 'cross' || a === 'sit' || register || trade) {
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
    } else if (a === 'stretch' || a === 'cheer') {
      const stretch = a === 'stretch', reach = stretch ? ease(age / .62) : .5 + .5 * sin(t * 13 + d)
      elbow = [.427 + .06 * (1-reach), 1.076 + .14 * reach, .04]
      palm = [.422 + .102 * (1-reach), 1.266 + .167 * reach, stretch ? -.019 : .176]
      pitch = -1.46
      yaw = .24
    } else if (scared || a === 'exit' || a === 'wave' && d > 0 || a === 'jump' || angry) {
      elbow = [.471, 1.047, .105]
      palm = surprise ? [.464, 1.159, .279] : [.507 + .083 * sin(t * 10), 1.316 + .031 * sin(t * 13), .189]
      pitch = -1.31
      yaw = .17
      if (angry) grip = 1
    } else if (fast || jog) {
      palm = [.404, .88 - step * .11, .266 - step * .21]
      pitch = -.32
    } else if (fall) {
      elbow = [.49, .791, -.12]
      palm = [.589, .595, -.247]
    }
    elbow[0] *= d
    palm[0] *= d
    pose.sides.push({ hip, knee, foot, elbow, palm, pitch, yaw: yaw * d, grip,
      ankle: angle, side: d })
  }
  return pose
}

function rotate([x, y, z], pitch, tilt, yaw = 0) {
  const r = x * cos(yaw) + z * sin(yaw), f = z * cos(yaw) - x * sin(yaw)
  const u = r * sin(tilt) + y * cos(tilt)
  return [r * cos(tilt) - y * sin(tilt), u * cos(pitch) - f * sin(pitch), u * sin(pitch) + f * cos(pitch)]
}

function toTorso(p, [x,y,z]) {
  const v = rotate([x-p.x, y-.66-p.y, z-p.z], -p.lean, 0)
  const local = rotate(v, 0, -p.tilt)
  local[1] += .66
  return local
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
  if (state.role === 'rider') add('head', torsoPoint(p,[0,1.433,-.026],true),.247,.202,.25)
  if (['driver','clerk','cop','swat'].includes(state.role)) {
    add('head', torsoPoint(p,[0,1.519,.041],true),.203,.071,.195)
    add('head', torsoPoint(p,[0,1.475,.198],true),.17,.023,.144)
  }
  add('body', torsoPoint(p, [0, .995, .016]), .31, .304, .299)
  const belly = .397 * p.belly
  add('body', torsoPoint(p, [0, .689, .042 * p.belly]), .422,
    Math.hypot(.394 * cos(p.lean), belly * sin(p.lean)), Math.hypot(.394 * sin(p.lean), belly * cos(p.lean)))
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
