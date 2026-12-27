import { setTimeout as wait } from 'node:timers/promises'
import { deployment, healthy, verified } from './check.mjs'

// ExecStartPost gates the edge listener until the expected revision answers.
try {
  const state = deployment()
  verified(state)
  const deadline = performance.now() + 30_000
  while (!(await healthy(state))) {
    if (performance.now() >= deadline) throw Error('Health check failed')
    await wait(500)
  }
} catch {
  console.error('Nightline readiness or release verification failed')
  process.exitCode = 1
}
