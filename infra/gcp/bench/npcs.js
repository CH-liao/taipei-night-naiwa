import assert from 'node:assert/strict'

// Store the actual broadcast ticks, including gaps at reduced sync rates.
// Reuse a roster until membership changes. Map insertion order can differ
// after waking NPCs or joining a room at different times.
export function recordNpcs(history, tick, roster, world) {
  let run = history.at(-1)
  assert.ok(!run || tick > run.ticks.at(-1), 'Repeated or out-of-order NPC tick ' + tick)
  if (!run || run.world !== world || run.ids.length !== roster.size || !run.ids.every(id => roster.has(id))) {
    run = {world, ids: [...roster.keys()], ticks: []}
    history.push(run)
  }
  run.ticks.push(tick)
}

export function verifyNpcs(history, peers, onlineSince, finalTick) {
  const snapshots = new Map()
  for (const run of history) {
    const ids = new Set(run.ids)
    assert.ok(run.world > 0 && run.world >= ids.size && ids.size === run.ids.length)
    for (const tick of run.ticks) snapshots.set(tick, {world: run.world, ids, count: 0})
  }
  let framesVerified = 0
  for (const p of peers) {
    for (const run of p.npcHistory) {
      for (const tick of run.ticks) {
        const expected = snapshots.get(tick)
        assert.ok(expected && expected.ids.size === run.ids.length && run.ids.every(id => expected.ids.has(id)),
          'NPC roster mismatch on client ' + p.index + ' at tick ' + tick)
        expected.count++
        framesVerified++
      }
    }
  }
  const world = {min: Infinity, max: 0}, synced = {min: Infinity, max: 0}
  let sharedTicks = 0
  for (const [tick, snapshot] of snapshots) {
    // At either edge of measurement some sockets may still have data in flight.
    if (tick >= onlineSince && tick <= finalTick) {
      assert.equal(snapshot.count, peers.length, 'Missing NPC frame at tick ' + tick)
      sharedTicks++
    }
    if (!snapshot.count) continue
    world.min = Math.min(world.min, snapshot.world)
    world.max = Math.max(world.max, snapshot.world)
    synced.min = Math.min(synced.min, snapshot.ids.size)
    synced.max = Math.max(synced.max, snapshot.ids.size)
  }
  assert.ok(sharedTicks && synced.max, 'No shared NPC snapshots')
  return {world, synced, framesVerified, sharedTicks}
}
