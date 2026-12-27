// No target, database, credentials or caller-supplied host are accepted.
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import WebSocket from 'ws'
import { sendAt, unpack } from '../../../public/sync.js'
import { prediction } from '../../../public/motion.js'
import { recordNpcs, verifyNpcs } from './npcs.js'

const duration = Number(process.argv[2] ?? 180)
assert.ok(process.argv.length <= 3 && Number.isInteger(duration) && duration >= 8 && duration <= 3600,
  'Usage: node infra/gcp/bench/room.js [8..3600 seconds]')
const round = n => Math.round(n * 1000) / 1000
function stats(values) {
  if (!values.length) return null
  assert.ok(values.every(Number.isFinite))
  values.sort((a, b) => a - b)
  const at = q => round(values[Math.ceil(values.length * q) - 1])
  return {n: values.length, median: at(.5), p95: at(.95), max: at(1)}
}

const peers = [], samples = new Map(), rates = {}
const ping = [], jitter = [], ack = [], shot = [], hit = [], gap = []
const walkError = [], jumpError = [], driveError = [], backwards = []
const now = () => performance.now()
let measuring = false, failure, frames = 0, checks = 0, refills = 0, missed = 0
let onlineSince, finalTick
const child = fork(new URL('./server.js', import.meta.url), [], {
  env: Object.fromEntries(['SystemRoot', 'TEMP', 'TMP'].filter(k => process.env[k]).map(k => [k, process.env[k]])),
  execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc']
})
child.on('exit', () => {failure ??= Error('Benchmark server stopped')})
child.on('error', e => {failure ??= e})
async function control(op) {
  const reply = once(child, 'message', {signal: AbortSignal.timeout(12000)})
  if (op) child.send(op)
  return (await reply)[0]
}
async function until(ready) {
  const deadline = now() + 12000
  while (!ready()) {
    if (failure) throw failure
    assert.ok(now() < deadline, 'Timeout waiting for eight local clients')
    await wait(10)
  }
}
const send = (p, msg) => p.ws.send(JSON.stringify(msg))
const player = p => p.state.players.get(p.id)
function compare(p, m) {
  // Same authoritative tick, independent unpacked data in all eight clients.
  if (m.tick < onlineSince || m.tick % 30) return
  const {players, vehicles, craft, npcs} = p.state
  const actors = rows => [...rows.values()].map(a => [a.id, a.x, a.y, a.z, a.hp, a.vehicle, a.inventory])
  const npcRows = actors(npcs).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
  const view = JSON.stringify([actors(players), npcRows, [...vehicles.values()], [...craft.values()], m.events])
  const match = samples.get(m.tick)
  if (!match) samples.set(m.tick, {view, count: 1})
  else {
    assert.ok(match.view === view, 'Different client states on tick ' + m.tick)
    if (++match.count === 8) {checks++; samples.delete(m.tick)}
  }
}
function message(p, raw) {
  const time = now(), m = JSON.parse(raw)
  if (m.type === 'error' || m.type === 'save-error') throw Error('Local server rejected request')
  if (m.type === 'welcome') {
    assert.ok(m.profile)
    p.id = m.id
    p.code = m.code
  }
  if (m.type === 'left') p.left = true
  if (m.type === 'pong' && measuring) {
    const rtt = time - m.stamp
    ping.push(rtt)
    if (p.rtt !== undefined) jitter.push(Math.abs(rtt - p.rtt))
    p.rtt = rtt
  }
  if (m.type !== 'frame') return
  unpack(m, p.state)
  p.online = m.online.length
  const me = player(p)
  const reset = m.full || p.vehicle !== me.vehicle || (!p.alive && me.hp > 0)
  p.vehicle = me.vehicle
  p.alive = me.hp > 0
  if (measuring) {
    assert.ok(p.online === 8 && p.state.players.size === 8)
    recordNpcs(p.npcHistory, m.tick, p.state.npcs)
    compare(p, m)
    frames++
    rates[m.syncHz] = (rates[m.syncHz] ?? 0) + 1
    if (m.full) refills++
    if (p.arrival) {
      gap.push(time - p.arrival)
      let expected = p.tick + 1
      while (!sendAt(expected, m.syncHz)) expected++
      if (m.tick - p.tick !== m.steps || (p.hz === m.syncHz && expected !== m.tick)) missed++
    }
    p.arrival = time
    for (const [seq, at] of p.inputs) {
      if (seq > (me.ack ?? 0)) break
      ack.push(time - at)
      p.inputs.delete(seq)
    }
    for (const e of m.events) {
      if (e.type !== 'shot' || e.id !== p.id || !p.triggers.has(e.trigger)) continue
      const latency = time - p.triggers.get(e.trigger)
      p.triggers.delete(e.trigger)
      p.shots++
      shot.push(latency)
      if (m.events.some(h => h.type === 'hit' && h.by === e.id && h.id === e.targetId && h.weapon === e.weapon)) {
        hit.push(latency)
        if (p.index === 0 && e.targetId === peers[1].id) p.confirmed = true
      }
    }
    if (!reset && me.hp) {
      if (!me.vehicle && !me.bail) {
        walkError.push(Math.hypot(p.pos.x - me.x, p.pos.z - me.z))
        if (me.airborne || p.pos.airborne) jumpError.push(Math.abs(p.pos.y - me.y))
      }
      const v = p.state.vehicles.get(me.vehicle)
      if (v && Math.abs(v.speed) > 1) p.drove = true
      if (v && p.car?.id === v.id) driveError.push(Math.hypot(p.car.x - v.x, p.car.z - v.z))
      if (p.state.craft.get(me.vehicle)?.y > 3) p.flew = true
    }
  }
  p.motion.receive(me, p.state, time, reset, m.tick)
  p.hz = m.syncHz
  p.tick = m.tick
}
async function join(port) {
  const index = peers.length, pos = {}
  const origin = 'http://127.0.0.1:' + port
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/play', {
    origin, handshakeTimeout: 5000,
    headers: {Cookie: 'tn-player-' + port + '=' + randomBytes(24).toString('hex')}
  })
  const p = {index, ws, pos, motion: prediction(pos), state: {}, inputs: new Map(), triggers: new Map(), shots: 0}
  peers.push(p)
  ws.on('error', e => {failure ??= e})
  ws.on('close', () => {if (!p.left) failure ??= Error('Unexpected disconnect')})
  ws.on('message', raw => {
    try {message(p, raw)} catch (error) {failure ??= error}
  })
  await once(ws, 'open')
  send(p, {type: 'join', sync: 2, profile: true, name: '測試' + index,
    mode: index ? 'join' : 'create', code: index ? peers[0].code : undefined})
  await until(() => p.tick)
}

function controls(p, t, step) {
  const i = p.index, me = player(p)
  if (me.vehicle) {
    if (me.kind === 'heli') return {x: -.6, z: .4, jump: me.y < 12}
    return {x: .18 * Math.sin(t + i), z: (t % 6 < 3 ? .7 : -.7)}
  }
  if (i < 2 && t < 1.7) {
    const partner = p.state.players.get(peers[1 - i].id)
    const x = partner.x - me.x, z = partner.z - me.z
    return {x: 0, z: 0, yaw: Math.atan2(x, z), pitch: Math.atan2(-.28, Math.hypot(x, z)),
      aim: true, fire: i === 0 && (step === 8 || step === 33)}
  }
  const angle = i + t * .86
  const fire = step % 31 === 11
  return {x: Math.sin(angle), z: Math.cos(angle), yaw: angle, pitch: -.06,
    sprint: i % 2 === 1, jump: (step + 7 * i) % 83 === 0, aim: fire, fire}
}
function advance(p, time, t, dt, step, input) {
  if (input) {
    const c = p.controls = p.motion.send({type: 'input', ...controls(p, t, step)}, time)
    p.inputs.set(c.seq, time)
    if (c.fire) p.triggers.set(c.seq, time)
    for (const [seq, trigger] of p.triggers) if (time - trigger > 5000) p.triggers.delete(seq)
    send(p, c)
    if (step % 15 === 0) send(p, {type: 'ping', stamp: now()})
    if (step % 30 === 0 && player(p).weapon !== 2 && !player(p).vehicle) send(p, {type:'act', action:'equip', value:2})
  }
  const me = player(p), c = p.controls, {x, z} = p.pos
  p.car = p.motion.frame(dt, c, me, p.state, time)
  if (me.hp && !me.vehicle && !me.bail && (c.x || c.z)) {
    const progress = (p.pos.x - x) * c.x + (p.pos.z - z) * c.z
    if (progress < -.001) backwards.push(-progress)
  }
}

try {
  const {port} = await control()
  for (let i = 0; i < 8; i++) await join(port)
  const {npcs} = await control('seat')
  for (const p of peers) {
    p.npcHistory = []
    if (p.index < 5) send(p, {type:'act', action:'equip', value:2})
  }
  await until(() => peers.every(p => p.online === 8 && !player(p).protect &&
    (p.index < 5 ? player(p).weapon === 2 : player(p).vehicle)))
  await control('start')
  onlineSince = Math.max(...peers.map(p => p.tick)) + 1
  for (const p of peers) p.startBytes = p.ws._socket.bytesRead
  const start = now()
  measuring = true
  let last = start, step = 0, next = start, render = start
  while (now() - start < duration * 1000) {
    if (failure) throw failure
    const time = now(), input = time >= next
    for (const p of peers) advance(p, time, (time - start) / 1000, Math.min(.05, (time - last) / 1000), step, input)
    if (input) {step++; next = Math.max(time, next + 1000 / 30)}
    last = time
    render = Math.max(time, render + 1000 / 60)
    await wait(Math.max(1, render - now()))
  }
  measuring = false
  const elapsed = (now() - start) / 1000
  finalTick = Math.min(...peers.map(p => p.tick))
  const bytes = peers.reduce((n, p) => n + p.ws._socket.bytesRead - p.startBytes, 0)
  const {npcHistory, ...server} = await control('stop')
  for (const p of peers) send(p, {type:'quit'})
  await until(() => peers.every(p => p.left))
  if (failure) throw failure
  const npcSync = verifyNpcs(npcHistory, peers, onlineSince, finalTick)
  assert.equal(npcSync.framesVerified, frames)
  const checksOk = checks > 0 && [...samples.keys()].every(tick => tick > finalTick)
  const shooters = peers.filter(p => p.shots > 0).length
  const drivers = peers.filter(p => p.drove).length
  const passed = checksOk && !missed && !refills && peers[0].confirmed === true && shooters >= 3 &&
    drivers === 2 && peers[7].flew === true && ping.length > 8 && ack.length > 0 && jumpError.length > 0
  console.log(JSON.stringify({
    passed, mode:'loopback-ws-memory', node:process.version, platform:process.platform,
    peers:peers.length, npcs, npcSync, seconds:round(elapsed), sharedSamples:checks, shooters, drivers,
    confirmedPlayerHit:!!peers[0].confirmed, helicopterAbove3m:!!peers[7].flew, server,
    inputHz:round(step / elapsed), receivedHzPerClient:round(frames / elapsed / 8),
    framesByAdvertisedHz:rates, missed, refills,
    serverToClientsBytes:bytes, projectedGiBPerHour:round(bytes * 3600 / elapsed / 2 ** 30),
    pingMs:stats(ping), consecutivePingDeltaMs:stats(jitter), snapshotGapMs:stats(gap),
    inputToAckMs:stats(ack), inputToShotMs:stats(shot), inputToHitMs:stats(hit),
    predictionGapM:{walkXZ:stats(walkError), jumpY:stats(jumpError), carXZ:stats(driveError)},
    backwardsStepsOver1mm:backwards.length, backwardsM:stats(backwards)
  }))
  if (!passed) process.exitCode = 1
  child.send('close')
  await once(child, 'exit', {signal: AbortSignal.timeout(3000)})
} finally {
  for (const p of peers) p.ws.terminate()
  if (child.exitCode === null && child.signalCode === null) child.kill()
}
