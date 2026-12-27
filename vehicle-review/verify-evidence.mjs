// Run with Node from any directory after unpacking the local evidence archive.
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {resolve,dirname,sep} from 'node:path'

const dir=dirname(fileURLToPath(import.meta.url))
const root=dirname(dir)
const check=path=>{
  const file=resolve(dir,path)
  assert(file.startsWith(root+sep)&&existsSync(file),path)
  return file
}
const read=path=>readFileSync(check(path),'utf8')
const evidence='../evidence/vehicle-overhaul/'
const {data}=JSON.parse(read('index.html').split('const {data,tags}=')[1].split('\n')[0])
const summary=JSON.parse(read('replication.json'))
const csv=read('acceptance.csv').trim().split('\n').slice(1)
assert.equal(csv.length,47)
assert.equal(new Set(data.map(row=>row.k)).size,47)
const grid=new Set(), photos=new Set()
const totals=new Map([[46329,0],[46335,0]])
for(const letter of 'ABCDEF'){
  const png=readFileSync(check(evidence+'originals/'+letter+'.png'))
  assert.equal(png.readUInt32BE(16),1199)
  assert.equal(png.readUInt32BE(20),1312)
}
for(const [index,row] of data.entries()){
  const {k,ref,name,files}=row
  assert(csv[index].startsWith([ref,k,name,''].join(',')),k)
  if(k!=='sedan')for(const cell of ref.split('/'))grid.add(cell)
  for(const view of 'studio quarter rear cabin front back left right top far night rain damage driving remote custom'.split(' '))assert(files[view],k+' '+view)
  for(const path of Object.values(files)){
    const full=check(path)
    assert(!photos.has(full),'Duplicate photo '+path)
    photos.add(full)
  }
  for(const [run,total] of totals){
    const get=role=>JSON.parse(read(evidence+'run-'+run+'/'+k+'-'+role+'.json'))
    const a=get('drive'),b=get('peer')
    assert(a.kind===k&&b.kind===k&&a.id===b.id,k)
    const other=new Map(b.samples.map(s=>[s[0],s]))
    let shared=0
    for(const sample of a.samples){
      if(!other.has(sample[0]))continue
      assert.equal(sample.length,15)
      assert.deepEqual(sample,other.get(sample[0]),k+' at '+sample[0])
      shared++
    }
    assert(shared>0,k)
    if(run===46335)assert.equal(row.shared,shared)
    totals.set(run,total+shared)
  }
}
assert.equal(data.length,47)
assert.equal(grid.size,48)
assert.equal(photos.size,843)
assert.equal(totals.get(46335),summary.pairs)
let links=0
for(const name of readdirSync(dir).filter(f=>f.endsWith('.md'))){
  for(const match of read(name).matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)){
    if(match[1].startsWith('https://'))continue
    check(match[1])
    links++
  }
}
console.log({models:data.length,cells:grid.size,photos:photos.size,commonTicks:Object.fromEntries(totals),links})
