import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {review, appEnvironment, healthMatches, nonLoopbackTx} from './review.mjs'

// Synthetic timestamps and values only. No credentials, network or services.
const state = {revision:'f'.repeat(40), origin:'https://game.example.org',role:'active'}
const now = Date.UTC(2031,0,1,12)
const good = {...state,projectAndBillingVerified:true,nonBillableTrial:true,allCostsCovered:true,
  offHostRestoreVerified:true,singleWriterVerified:true,publisherApproved:true,
  checkedAtUTC:'2031-01-01T00:00:00Z', expiresAtUTC:'2031-01-20T00:00:00Z',
  haltAtUTC:'2031-01-17T00:00:00Z',currency:'USD',initialCredit:100,remainingCredit:80,requiredReserve:10}

test('blank review, missing approval, wrong origin, old version or different role block launch', () => {
  const blank = JSON.parse(readFileSync(new URL('review.example.json', import.meta.url),'utf8'))
  assert.throws(() => review(blank,state,now))
  assert.deepEqual(review(good,state,now),{warnings:[],until:Date.UTC(2031,0,2)})
  for (const k of Object.keys(good)) {
    assert.throws(() => review({...good,[k]:undefined},state,now),k)
  }
  for (const k of Object.keys(good).filter(k => good[k] === true)) {
    for (const v of [false,'true']) assert.throws(() => review({...good,[k]:v},state,now))
  }
  for (const changed of [{role:'bridge'},{revision:'b'.repeat(40)},{origin:'https://other.example.org'}])
    assert.throws(() => review(good,{...state,...changed},now))
  for (const origin of ['http://game.example.org','https://taipei-night-naiwa.onrender.com',
    'https://game.example.org/','https://x.invalid','https://game.example.org:3030','https://a:b@game.example.org']) {
    assert.throws(() => review({...good,origin},{...state,origin},now))
  }
})

test('24 hour review expiry, halt boundary and three day reserve fail closed', () => {
  for (const change of [{checkedAtUTC:'2031-01-01T12:00:01Z'}, {expiresAtUTC:'2031-02-30T00:00:00Z'},
    {haltAtUTC:'2031-01-17T00:00:01Z'}, {haltAtUTC:'2031-01-01T12:00:00Z'},
    {checkedAtUTC:'2030-12-31T12:00:00Z'}, {checkedAtUTC:'2031-01-01'},
    {currency:''},{remainingCredit:NaN},{remainingCredit:'80'},{initialCredit:79},
    {requiredReserve:0},{requiredReserve:80},{requiredReserve:81}])
    assert.throws(() => review({...good,...change},state,now))
  const close = {...good,remainingCredit:20,expiresAtUTC:'2031-01-07T00:00:00Z',
    haltAtUTC:'2031-01-01T13:00:00Z'}
  assert.deepEqual(review(close,state,now).warnings,[
    'trial-under-seven-days','low-credit','review-or-halt-under-two-hours'])
})

test('bridge never asks for writer secrets, active mode restricts Redis and binds to loopback', () => {
  const secrets = {PLAYER_REDIS_URL:'redis://nightline:'+'a'.repeat(40)+'@127.0.0.1:6379/0',
    PLAYER_SAVE_KEY:'b'.repeat(40),TRANSFER_KEY:'d'.repeat(64),SAVE_EPOCH:'e'.repeat(64)}
  const env = appEnvironment(state,key => secrets[key])
  assert.equal(env.GAME_HOST,'127.0.0.1')
  assert.equal(env.PORT,'3030')
  assert.equal(env.RENDER_GIT_COMMIT,state.revision)
  const bridge = appEnvironment({...state,role:'bridge'},key => {
    assert.equal(key,'TRANSFER_KEY')
    return secrets[key]
  })
  for (const k of ['PLAYER_SAVE_KEY','PLAYER_REDIS_URL','SAVE_EPOCH']) assert.equal(bridge[k],undefined)
  for (const change of [{PLAYER_REDIS_URL:'redis://127.0.0.1:6379'},
    {PLAYER_REDIS_URL:secrets.PLAYER_REDIS_URL.replace('127.0.0.1','remote.example.org')},
    {PLAYER_SAVE_KEY:''},{PLAYER_SAVE_KEY:secrets.PLAYER_SAVE_KEY+'\n'},
    {TRANSFER_KEY:secrets.SAVE_EPOCH},{SAVE_EPOCH:'short'}])
    assert.throws(() => appEnvironment(state,key => ({...secrets,...change})[key]))
})

test('local health and transmit counters reject invalid evidence and exclude loopback', () => {
  const {revision,role} = state
  const body = {ok:true,revision,role}
  assert.ok(healthMatches(200,body,state))
  assert.ok(!healthMatches(200,{...body,revision:revision.slice(0,8)},state))
  assert.ok(!healthMatches(503,body,state))
  assert.ok(!healthMatches(200,{...body,revision:'local'},state))
  assert.ok(!healthMatches(200,{...body,role:'bridge'},state))
  assert.ok(!healthMatches(200,{...body,ok:false},state))
  const header = 'Inter-| Receive | Transmit\n face |bytes packets ...\n'
  const row = (name,bytes) => name+': 1 2 3 4 5 6 7 8 '+bytes+' 1 0 0 0 0 0 0\n'
  assert.equal(nonLoopbackTx(header+row(' lo',555)+row(' ens4',10)+row('eth1',20)),30)
  assert.throws(() => nonLoopbackTx(header+row(' lo',555)))
  assert.throws(() => nonLoopbackTx(header+row('eth1','bad')))
})
