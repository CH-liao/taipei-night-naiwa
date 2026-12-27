import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { appEnvironment, nonLoopbackTx } from './review.mjs'
import { deployment, healthy, verified } from './check.mjs'

function secret(name) {
  // Do not trim or re-encode the existing signing key.
  const data = readFileSync(join(process.env.CREDENTIALS_DIRECTORY, name))
  return new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(data)
}

function tx() {
  return nonLoopbackTx(readFileSync('/proc/net/dev', 'utf8'))
}

function arm() {
  const state = deployment()
  const decision = verified(state)
  const env = appEnvironment(state, secret)
  for (const key of ['PLAYER_REDIS_URL','PLAYER_SAVE_KEY','SAVE_EPOCH','PLAYER_DB']) delete process.env[key]
  Object.assign(process.env, env)
  let bytes = tx(), t = performance.now(), usage = process.cpuUsage()
  const wall = Date.now(), monotonic = t
  if (decision.warnings.length) console.warn('Nightline review', ...decision.warnings)

  // Never enable another writer on failure. The entry point must drain on SIGTERM.
  const guard = setInterval(async () => {
    try {
      const elapsed = performance.now() - monotonic
      if (Date.now() < wall + elapsed - 5000) throw Error('Clock moved backwards')
      const {warnings} = verified(state)
      const now = performance.now(), dt = now - t
      if (dt >= 59_000) {
        const next = tx(), current = process.cpuUsage()
        const cores = (current.user+current.system-usage.user-usage.system)/(dt*1000)
        const stats = {event:'nightline-minute', seconds:Math.round(dt/1000),
          cpuPercentOneCore:Math.round(cores*1000)/10, rssBytes:process.memoryUsage.rss(),
          hostTxBytes:next >= bytes ? next-bytes : null, warnings}
        bytes = next
        usage = current
        t = now
        stats.healthy = await healthy(state)
        console.info(JSON.stringify(stats))
        if (!stats.healthy) throw Error('Health check failed')
      }
    } catch {
      clearInterval(guard)
      console.error('Nightline approval or monitoring invalid. Draining. Keep standby frozen.')
      process.kill(process.pid, 'SIGTERM')
    }
  }, 10_000)
  guard.unref()
}

try { arm() }
catch {
  // No exception details here. Parsing or credential failures can include secret text.
  console.error('Nightline preflight failed. Check host review, version and credentials.')
  process.exit(78)
}
