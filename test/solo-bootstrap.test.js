import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

// Evaluate the browser's bundled map in isolation for each startup mode.
// A skip must take effect at the next task, with no half-built tables.
test('browser startup yields to input and preserves every wall and pickup on skip',async t=>{
  const bundle=await build({stdin:{contents:`
    export {walls} from './map.js'
    export {decor,solids,regionRoads} from './world-regions.js'
    export {supplyPoints} from './supply-points.js'
  `,resolveDir:fileURLToPath(new URL('../public/',import.meta.url))},
    format:'esm',bundle:true,minify:true,write:false})
  const url='data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64')
  const old=globalThis.tnIntro
  t.after(()=>{if(old===undefined)delete globalThis.tnIntro;else globalThis.tnIntro=old})
  async function load(mode){
    let count=0
    globalThis.tnIntro={active:mode!=='cover',async yieldTask(){
      await new Promise(resolve=>setImmediate(resolve))
      count++
      if(mode==='skip')this.active=false
    }}
    const data=await import(url+'#'+mode)
    assert.ok(data.walls.length&&data.supplyPoints.length)
    if(mode==='play')assert.ok(count>=3)
    else assert.equal(count,mode==='skip'?1:0)
    return createHash('sha256').update(JSON.stringify(data)).digest('hex')
  }
  const control=await load('cover')
  assert.equal(await load('skip'),control)
  assert.equal(await load('play'),control)
})
