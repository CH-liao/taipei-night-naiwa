// Run from the root of the integrated copy. Only an in-memory test database is used.
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const here=path=>import(pathToFileURL(join(process.cwd(),path)))
const {World}=await here('sim.js'),{accounts}=await here('profiles.js'),{validKit,kitMask}=await here('public/sport-package.js'),{fleetPrices,carPrices}=await here('public/rules.js')
const {weapons,reserveLimit}=await here('public/arsenal.js')
const world=new World(),garage=Object.keys(fleetPrices)
assert.equal(garage.length,47)
assert.equal(weapons.length,24)
const db=await accounts({file:':memory:'})
let seed=347,val=()=>{seed=seed*16807%2147483647;return seed/2147483647}
let max=0,min=99999,formats={},n=0
try{
for(let trial=0;trial<128;trial++){
 const id='visitor'+trial,a=await db.open(id),p=world.add('p1','A')
 const all=garage.slice()
 for(let i=garage.length-1;i>0;i--){const j=Math.floor(val()*(i+1));[all[i],all[j]]=[all[j],all[i]]}
 p.garage=all;p.favorites=garage.slice()
 p.heat=val()
 p.inventory=weapons.map((w,k)=>{let ammo=w.throwable?1:Math.floor(val()*(w.clip+1));return {ammo,reserve:Math.floor(val()*(reserveLimit(k)-(w.throwable?ammo:0)+1))}})
 // Combine optional fields to stress size. Normal jobs can use a subset.
 p.job={kind:19,index:3,until:Date.now()+65000,bonus:true,carrier:'test-carrier-'+trial,fare:'test-fare-'+trial,cone:'test-cone-'+trial,lapStart:1000*val()}
 p.money=Math.floor(val()*99999999);p.completed=123;p.kits={};p.mods={};p.styles={}
 for(const k of all){
  p.styles[k]=Math.floor(val()*(carPrices[k]?48:6));p.mods[k]=Math.floor(val()*3)
  do p.kits[k]=kitMask(k)&Math.floor(val()*131072);while(!validKit(p.kits[k],k))
 }
 // Deliberately vary insertion order for each part of the receipt.
 for(const key of ['mods','kits','styles','favorites']){
   const keys=garage.slice()
   for(let i=garage.length-1;i>0;i--){const j=Math.floor(val()*(i+1));[keys[i],keys[j]]=[keys[j],keys[i]]}
   p[key]=key==='favorites'?keys:Object.fromEntries(keys.map(k=>[k,p[key][k]]))
 }
 await a.save(p,true)
 const b=await db.open(id),q=world.add('p2','B')
 b.restore(q)
 assert(b.initialReceipt)
 const len=b.initialReceipt.length,key=b.initialReceipt.slice(0,3)
 formats[key]=(formats[key]||0)+1
 max=Math.max(max,len);min=Math.min(min,len)
 for(const k of ['money','job','heat','completed','garage','favorites','inventory','styles','mods','kits','weapon'])assert.deepEqual(p[k],q[k],k)
 assert(len<=1700);n++
 await b.save(q,true)
 world.players.clear()
}
}finally{db.close()}
console.log({n,min,max,formats})
