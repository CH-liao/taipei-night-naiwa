import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'

// The release id ties both ends of a game together. It is independent of
// the deployment host's revision tag and the saved inventory schema.
export const protocol=3,format=2
export function revisionOfSources(){
  const h=createHash('sha256')
  for(const dir of ['./','./public/']){
    const root=new URL(dir,import.meta.url)
    for(const name of readdirSync(root).filter(n=>/\.(js|html|css)$/.test(n)||n==='package-lock.json').sort()){
      const body=Buffer.from(readFileSync(new URL(name,root),'utf8').replaceAll('\r\n','\n'))
      h.update(dir+name+'\0'+body.length+'\0').update(body)
    }
  }
  return h.digest('hex').slice(0,16)
}
export const digest=body=>createHash('sha256').update(body).digest('hex')
