import { build } from 'esbuild'
import { copyFile, readFile, writeFile, mkdir } from 'node:fs/promises'
import {protocol,format,revisionOfSources,digest} from './release.js'

const release=revisionOfSources()
await mkdir('dist', {recursive:true})
const index=(await readFile('public/index.html','utf8'))
  .replace('<head>','<head>\n<meta name="tn-release" content="'+release+'">\n<meta name="tn-recovery" content="0">')
  .replace('/style.css"','/style.css?v='+release+'"')
  .replace('/game.js"','/game.js?v='+release+'"')
await writeFile('dist/index.html',index)
await copyFile('public/style.css','dist/style.css')
await build({entryPoints:['public/game.js'],bundle:true,format:'esm',outfile:'dist/game.js',minify:true,legalComments:'inline',
  define:{__TN_RELEASE__:JSON.stringify(release)}})
const license = await readFile('node_modules/three/LICENSE','utf8')
await writeFile('dist/credits.txt', license)
const files={}
for(const f of ['index.html','style.css','game.js','credits.txt'])files[f]=digest(await readFile('dist/'+f))
if(revisionOfSources()!==release)throw Error('Sources changed during build')
await writeFile('dist/manifest.json',JSON.stringify({release,protocol,format,files}))
console.log('Built',release,'protocol',protocol,'save format',format)
