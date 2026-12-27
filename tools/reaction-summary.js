// Read the foreground WebGL runs produced by pace.js --reaction. Every marker
// is on the same performance.now() clock. draw = work submitted, not scanout.
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'

const dir=process.argv[2]||'evidence/review-m'
const round=x=>Math.round(x*100)/100
function stats(values){
  values.sort((a,b)=>a-b)
  const at=p=>round(values[Math.ceil(p*values.length)-1])
  return [at(.5),at(.95),at(1)]
}
function analyse(file){
  const [header,...lines]=readFileSync(dir+'/'+file,'utf8').trim().split(/\r?\n/)
  const keys=header.split(',')
  const rows=lines.map(line=>{
    const cells=line.split(',')
    return Object.fromEntries(keys.map((key,i)=>[key,key==='events'?cells[i]:Number(cells[i])]))
  })
  const events=rows.flatMap((r,i)=>r.events.split('|').map(v=>{
    const [key,raw]=v.split('@'),[ms,arg]=raw.split(':')
    return {key,t:Number(ms),i,arg}
  }))
  const times=k=>events.filter(e=>e.key===k).map(e=>e.t)
  const draws=times('draw')
  assert.equal(draws.length,rows.length)
  assert.ok(times('seats').every(n=>n===8))
  const goal=rows[0]
  const record={file,frames:lines.length,size:[goal.bufferWidth,goal.bufferHeight],
    hz:goal.events.match(/rate@(\d+)/)[1],ping:stats(times('ping')),frameMs:stats(rows.map(r=>r.rafMs)),
    cpu:stats(rows.map(r=>r.cpuMs)),fps:round(1000*(rows.length-1)/(rows.at(-1).ms-goal.ms)),
    idleTurns:rows.filter(r=>!r.turnSource&&(r.dyaw||r.dpitch)).length,
    correctionCm:stats(rows.map(r=>100*Math.hypot(r.correctionX,r.correctionZ)))}
  if(file.includes('-pistol-')){
    const shots=times('B').slice(1) // consume the first complete gesture to acquire camera control
    assert.equal(shots.length,6)
    for(const key of ['confirm','pistol','recoil','flash']){
      const feedback=times(key)
      assert.equal(feedback.length,6,file+': '+key)
      record[key]=feedback.map((t,i)=>round(t-shots[i]))
      assert.ok(record[key].every(ms=>ms>=0))
    }
    record.firstDraw=events.filter(e=>e.key==='flash').map(({i},n)=>round(draws[i]-shots[n]))
  }else if(file.includes('-steering-')){
    record.warps=rows.filter(r=>r.peak>=430).map(r=>round(r.dyaw*180/Math.PI))
    record.wheel=rows.filter(r=>r.wheel&&r.w&&r.sprint).length
    record.weapon=rows.at(-1).weapon
  }else{
    const {t,i}=events.find(e=>e.key==='K'&&e.arg==='KeyW')
    const initial=rows[i-1]
    for(const key of ['anchor','server','cam']){
      const j=rows.findIndex((r,j)=>j>=i&&Math.hypot(r[key+'X']-initial[key+'X'],r[key+'Z']-initial[key+'Z'])>.0001)
      assert.ok(j>=i,file+': '+key)
      record[key+'Ms']=round(draws[j]-t)
    }
    const jump=events.find(e=>e.key==='K'&&e.arg==='Space')
    if(file.includes('-run-')){
      const j=rows.findIndex((r,j)=>j>=jump.i&&r.anchorY>rows[jump.i-1].anchorY+.005)
      assert.ok(j>=jump.i)
      record.jumpMs=round(draws[j]-jump.t)
    }
  }
  return record
}
const list=readdirSync(dir).filter(f=>/^look-(before|after)-(run|drive|pistol|steering)-\d+\.csv$/.test(f))
assert.ok(list.length)
console.log(JSON.stringify(list.sort().map(analyse),null,2))
