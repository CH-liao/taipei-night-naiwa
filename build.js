import { build } from 'esbuild'
import { copyFile, readFile, writeFile, mkdir } from 'node:fs/promises'
import {join} from 'node:path'
import {protocol,format,sourceVersion,revisionOfSources,digest,distribution} from './release.js'

const {release,intro}=sourceVersion()
const out=file=>join(distribution,file)
await mkdir(distribution, {recursive:true})
const html=await readFile('public/index.html','utf8')
if(html.split('__INTRO_URL__').length!==2)throw Error('Expected one intro URL in public/index.html')
const index=html.replace('__INTRO_URL__','/'+intro)
  .replace('<head>','<head>\n<meta name="tn-release" content="'+release+'">\n<meta name="tn-recovery" content="0">')
  .replaceAll('/style.css"','/style.css?v='+release+'"')
  .replaceAll('/intro.js"','/intro.js?v='+release+'"')
  .replaceAll('/game.js"','/game.js?v='+release+'"')
await writeFile(out('index.html'),index)
await copyFile('public/style.css',out('style.css'))
await copyFile('public/intro.js',out('intro.js'))
await copyFile('public/intro.mp4',out(intro))
await build({entryPoints:['public/game.js'],bundle:true,format:'esm',outfile:out('game.js'),minify:true,legalComments:'inline',
  // Let the initial DOM and media request reach the browser before
  // evaluating the world tables. Never wait on video data or autoplay.
  banner:{js:'if(globalThis.tnIntro?.active)await new Promise(r=>setTimeout(r,80));'},
  define:{__TN_RELEASE__:JSON.stringify(release)}})
const license = await readFile('node_modules/three/LICENSE','utf8')
await writeFile(out('credits.txt'), license)
const files={}
for(const f of ['index.html','style.css','intro.js','game.js','credits.txt',intro])files[f]=digest(await readFile(out(f)))
if('intro.'+files[intro]+'.mp4'!==intro||revisionOfSources()!==release)throw Error('Sources changed during build')
await writeFile(out('manifest.json'),JSON.stringify({release,protocol,format,files}))
console.log('Built',release,'protocol',protocol,'save format',format)
