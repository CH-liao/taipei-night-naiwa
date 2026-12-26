import { build } from 'esbuild'
import { copyFile, readFile, writeFile, mkdir } from 'node:fs/promises'

await mkdir('dist', {recursive:true})
await copyFile('public/index.html','dist/index.html')
const license = await readFile('node_modules/three/LICENSE','utf8')
await writeFile('dist/credits.txt', license)
