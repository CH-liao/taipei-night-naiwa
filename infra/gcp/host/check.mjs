import { readFileSync, realpathSync, lstatSync } from 'node:fs'
import { get } from 'node:http'
import { healthMatches, review } from './review.mjs'

export function deployment() {
  const root = realpathSync('.')
  const match = /^\/srv\/nightline\/releases\/([a-f0-9]{40})$/.exec(root)
  if (!match) throw Error('Expected a pinned release')
  return {revision:match[1],origin:process.env.GAME_ORIGIN,role:process.env.GAME_ROLE}
}

export function verified(state) {
  const path = '/etc/nightline/review.json'
  const file = lstatSync(path)
  if (!file.isFile() || file.uid !== 0 || (file.mode & 0o037) || file.size > 4096)
    throw Error('Invalid host review file')
  return review(JSON.parse(readFileSync(path, 'utf8')), state)
}

export function healthy(state) {
  return new Promise(resolve => {
    // Fixed loopback target. No redirects, cookies, credentials or proxy environment.
    const req = get({host:'127.0.0.1',port:3030,path:'/healthz',agent:false,
      signal:AbortSignal.timeout(3000)}, res => {
      let body = ''
      res.on('data', chunk => {
        body += chunk
        if (body.length > 4096) res.destroy()
      })
      res.on('error', () => resolve(false))
      res.on('end', () => {
        try { resolve(healthMatches(res.statusCode, JSON.parse(body), state)) }
        catch { resolve(false) }
      })
      res.on('close', () => resolve(false))
    })
    req.on('error', () => resolve(false))
  })
}
