// A local, expiring operator attestation. This cannot query or enforce a cloud bill.
const hour = 3_600_000
const day = 24 * hour
const peer = 'https://taipei-night-naiwa.onrender.com'
const hex32 = /^[0-9a-f]{64}$/

function requireOk(condition) {
  if (!condition) throw Error('Host review failed')
}

function timestamp(s) {
  requireOk(typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s))
  const ms = Date.parse(s)
  requireOk(Number.isFinite(ms) && new Date(ms).toISOString() === s.slice(0,-1)+'.000Z')
  return ms
}

export function review(record, {revision, origin, role}, now = Date.now()) {
  requireOk(/^[a-f0-9]{40}$/.test(revision) && record.revision === revision)
  requireOk(['active','bridge'].includes(role) && record.role === role)
  requireOk(typeof origin === 'string' && record.origin === origin && origin !== peer)
  // This host expects a public DNS name and a canonical HTTPS origin without a path.
  requireOk(/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(origin))
  requireOk(new URL(origin).origin === origin && !/\.(invalid|local|test|example)$/.test(origin))
  for (const check of ['projectAndBillingVerified','nonBillableTrial','allCostsCovered',
    'offHostRestoreVerified','singleWriterVerified','publisherApproved']) {
    requireOk(record[check] === true)
  }
  const checked = timestamp(record.checkedAtUTC)
  const expires = timestamp(record.expiresAtUTC)
  const halt = timestamp(record.haltAtUTC)
  requireOk(checked <= now && now < checked + day && now < halt && halt <= expires - 3*day)
  const {initialCredit, remainingCredit, requiredReserve, currency} = record
  requireOk(typeof currency === 'string' && /^[A-Z]{3}$/.test(currency))
  requireOk([initialCredit,remainingCredit,requiredReserve].every(x => Number.isFinite(x) && x > 0))
  requireOk(remainingCredit <= initialCredit && remainingCredit > requiredReserve)
  const warnings = []
  if (expires - now <= 7*day) warnings.push('trial-under-seven-days')
  if (remainingCredit <= Math.max(initialCredit * .2, requiredReserve * 2)) warnings.push('low-credit')
  if (Math.min(checked + day, halt) - now <= 2*hour) warnings.push('review-or-halt-under-two-hours')
  return {warnings, until:Math.min(checked + day, halt)}
}

export function appEnvironment({revision, origin, role}, secret) {
  const transfer = secret('TRANSFER_KEY')
  requireOk(hex32.test(transfer))
  const env = {GAME_ROLE:role, GAME_ORIGIN:origin, PEER_ORIGIN:peer, TRANSFER_KEY:transfer,
    GAME_HOST:'127.0.0.1', PORT:'3030', RENDER_GIT_COMMIT:revision}
  if (role === 'bridge') return env
  requireOk(role === 'active')
  const redis = secret('PLAYER_REDIS_URL')
  // No cross-cloud connections or default unauthenticated Redis users.
  requireOk(/^redis:\/\/nightline:[a-zA-Z0-9_-]{32,}@127\.0\.0\.1:6379(?:\/0)?$/.test(redis))
  const signing = secret('PLAYER_SAVE_KEY'), epoch = secret('SAVE_EPOCH')
  requireOk(typeof signing === 'string' && signing.length >= 32 && !/[\r\n\0]/.test(signing))
  requireOk(hex32.test(epoch) && new Set([epoch,signing,transfer]).size === 3)
  return {...env, PLAYER_REDIS_URL:redis, PLAYER_SAVE_KEY:signing, SAVE_EPOCH:epoch}
}

export function healthMatches(status, body, {revision,role}) {
  return status === 200 && body?.ok === true && body.revision === revision && body.role === role
}

export function nonLoopbackTx(stats) {
  const lines = stats.trim().split('\n').slice(2)
  let total = 0, found = false
  for (const line of lines) {
    const [iface, counters] = line.trim().split(':')
    if (iface === 'lo') continue
    const tx = Number(counters.trim().split(/\s+/)[8])
    requireOk(Number.isSafeInteger(tx) && tx >= 0)
    total += tx
    found = true
  }
  requireOk(found && Number.isSafeInteger(total))
  return total
}
