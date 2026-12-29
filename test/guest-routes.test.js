import test from 'node:test'
import assert from 'node:assert/strict'
import {guestPaths, verifyGuestMatcher} from '../tools/guest-routes.js'

const hash = 'a'.repeat(64)
const clip = 'intro.' + hash + '.mp4'
const files = Object.fromEntries(['index.html','game.js','style.css','credits.txt','intro.js',clip].map(f => [f,hash]))
const routes = '/game.js /style.css /credits.txt /healthz /version'
const base = '@web {\n  method GET HEAD\n  path ' + routes
const valid = base + ' /intro.js /' + clip + '\n}'

test('old guest edge rejects the new release before game activation', () => {
  for (const tail of ['', ' /intro.js',' /'+clip]) {
    assert.throws(() => verifyGuestMatcher({files},base + tail + '\n}'), /route mismatch/)
  }
})

test('guest edge accepts the exact video and JS, excluding account routes', () => {
  verifyGuestMatcher({files},valid.replaceAll('\n','\r\n'))
  for (const bad of [valid.replace(clip,'*.mp4'),valid.replace('HEAD','HEAD POST'),
    valid.replace('/intro.js','/intro.js /admin'),valid.replace(hash,'b'.repeat(64))]) {
    assert.throws(() => verifyGuestMatcher({files},bad))
  }
})

test('unexpected files and mismatched clip hash stop route generation', () => {
  assert.throws(() => guestPaths({files:{...files,[clip]:'b'.repeat(64)}}))
  assert.throws(() => guestPaths({files:{...files,'private.json':hash}}))
})
