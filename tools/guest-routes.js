import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

// Only the dedicated guest edge's @web matcher. Home and /play have separate guards.
export function guestPaths({files}) {
  const keys = Object.keys(files)
  const required = ['index.html', 'game.js', 'style.css', 'credits.txt', 'intro.js']
  const video = keys.find(name => /^intro\.[0-9a-f]{64}\.mp4$/.test(name))
  if (!video || files[video] !== video.split('.')[1] || keys.length !== required.length + 1 ||
      required.some(name => !keys.includes(name))) throw Error('Unexpected guest build assets')
  return ['/game.js', '/style.css', '/credits.txt', '/healthz', '/version', '/intro.js', '/' + video]
}

export function verifyGuestMatcher(manifest, config) {
  const blocks = [...config.matchAll(/^\s*@web\s*\{([^{}]*)\}/gm)]
  if (blocks.length !== 1) throw Error('Expected one @web matcher')
  const rows = blocks[0][1].split(/\r?\n/).map(row => row.trim().replace(/\s+/g,' ')).filter(Boolean)
  const paths = rows.find(row => row.startsWith('path '))?.split(' ').slice(1) ?? []
  const expected = guestPaths(manifest)
  if (rows.length !== 2 || !rows.includes('method GET HEAD') ||
      paths.length !== expected.length || expected.some(path => !paths.includes(path))) {
    throw Error('Guest route mismatch. Expected path ' + expected.join(' '))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(readFileSync('dist/manifest.json','utf8'))
  if (process.argv[2]) verifyGuestMatcher(manifest, readFileSync(process.argv[2], 'utf8'))
  console.log('path ' + guestPaths(manifest).join(' '))
}
