// Only the benchmark parent may start this in-process fixture. Never call
// server.js, bind a public port, load .env, or open a file/Redis profile.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { multiplayer } from '../../../network.js'
import { accounts } from '../../../profiles.js'

assert.ok(process.send && process.connected, 'Start with node infra/gcp/bench/room.js')
process.on('disconnect', () => process.exit(0))
const profiles = await accounts({file: ':memory:'})
const server = createServer((req, res) => res.writeHead(404).end())
const wss = multiplayer(server, profiles)
server.listen(0, '127.0.0.1')
await once(server, 'listening')
process.send({port: server.address().port})

const loop = monitorEventLoopDelay({resolution: 10})
let room, cpu, start, frame, timer, peak
const round = n => Math.round(n * 100) / 100
const sample = () => {peak = Math.max(peak, process.memoryUsage.rss())}
process.on('message', op => {
  if (op === 'seat') {
    const sockets = [...wss.clients]
    room = sockets[0].room
    assert.equal(sockets.length, 8)
    assert.ok(sockets.every(s => s.room === room && s.member.profile))
    const world = room.world
    const players = sockets.map(s => world.players.get(s.member.id))
    // Only the initial seating uses a fixture. Movement, flight, combat,
    // networking, persistence and snapshot cadence run unmodified.
    for (const [i, kind] of [[5, 'sport'], [6, 'taxi'], [7, 'heli']]) {
      const v = [...world.vehicles, ...world.craft].find(v => v.kind === kind && !v.seats.some(Boolean))
      assert.ok(v)
      world.board(players[i], v, 0)
      assert.equal(players[i].vehicle, v.id)
    }
    process.send({npcs: world.npcs.length})
  } else if (op === 'start') {
    loop.enable()
    peak = 0
    sample()
    timer = setInterval(sample, 1000)
    cpu = process.cpuUsage()
    frame = room.frame
    start = performance.now()
    process.send({started: true})
  } else if (op === 'stop') {
    const seconds = (performance.now() - start) / 1000
    const used = process.cpuUsage(cpu)
    clearInterval(timer)
    loop.disable()
    sample()
    process.send({
      seconds: round(seconds), simHz: round((room.frame - frame) / seconds),
      cpuPercentOfOneCore: round((used.user + used.system) / 1e4 / seconds),
      sampledPeakRssMiB: round(peak / 2 ** 20),
      heapUsedAtEndMiB: round(process.memoryUsage().heapUsed / 2 ** 20),
      loopDelayP95ms: round(loop.percentile(95) / 1e6)
    })
  } else if (op === 'close') {
    server.close(() => {
      profiles.close()
      process.disconnect()
    })
  }
})
