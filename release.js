import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

// The release id ties both ends of a game together. It is independent of
// the deployment host's revision tag and the saved inventory schema.
export const protocol=3,format=2
export const distribution=process.env.NIGHTLINE_DIST||fileURLToPath(new URL('./dist/',import.meta.url))
export const digest=body=>createHash('sha256').update(body).digest('hex')
export function sourceVersion(base=import.meta.url){
  const h=createHash('sha256')
  let intro
  for(const dir of ['./','./public/']){
    const root=new URL(dir,base)
    const included=n=>/\.(js|html|css)$/.test(n)||n==='package-lock.json'||(dir==='./public/'&&n==='intro.mp4')
    for(const name of readdirSync(root).filter(included).sort()){
      const path=new URL(name,root)
      // Normalize checkout line endings only for text. The MP4 fingerprint
      // stays stable across code releases and covers every byte of both tracks.
      const body=name==='intro.mp4'?readFileSync(path):Buffer.from(readFileSync(path,'utf8').replaceAll('\r\n','\n'))
      if(name==='intro.mp4'){
        if(!body.length)throw Error('Empty public/intro.mp4')
        intro='intro.'+digest(body)+'.mp4'
      }
      h.update(dir+name+'\0'+body.length+'\0').update(body)
    }
  }
  if(!intro)throw Error('Missing public/intro.mp4')
  return {release:h.digest('hex').slice(0,16),intro}
}
export const revisionOfSources=()=>sourceVersion().release
