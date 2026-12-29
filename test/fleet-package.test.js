import test from 'node:test'
import {deflateRawSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {command} from '../missions.js'
import {encodePayload,decodePayload} from '../profile-payload.js'
import {accounts} from '../profiles.js'
import {nearbyBays} from '../public/contracts.js'
import {fleetPrices,carPrices,roadSpecs,vehiclePerformance} from '../public/rules.js'
import {chassis,drive,resetDrive} from '../public/driving.js'
import {traction,shift} from '../public/powertrain.js'
import {quote,validKit,kitMask} from '../public/sport-package.js'

const maxKit=131071-1-512
test('large 60-title receipt saves and restores every kit, tune, job and wallet without dropping the backup',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const lease=await db.open('all')
  const w=new World(),p=w.add('a','甲')
  p.garage=Object.keys(fleetPrices).reverse()
  assert.equal(p.garage.length,60)
  p.mods={};p.styles={};p.kits={}
  p.job={kind:19,index:3,until:Date.now()+65000,bonus:true}
  p.completed=123456;p.money=999888777
  for(const [k,i] of p.garage.map((k,i)=>[k,i])){
    p.mods[k]=i%2+1
    if(carPrices[k]){
      p.kits[k]=maxKit-(i%2)*4-(k==='nova'?4096:0)
      p.styles[k]=47-i%6
    }else{
      p.styles[k]=i%6
      p.kits[k]=kitMask(k)&maxKit
    }
  }
  p.favorites=[...p.garage].reverse()
  await lease.save(p,true)
  const second=await db.open('all'),q=w.add('b','乙')
  assert.ok(second.initialReceipt.length<=1700)
  t.diagnostic('full garage signed backup length '+second.initialReceipt.length)
  second.restore(q)
  for(const k of ['money','job','garage','favorites','mods','styles','kits','completed','inventory'])assert.deepEqual(q[k],p[k],k)
  const restored=decodePayload(second.initialReceipt.split('.')[0])
  // Check the actual 60-title payload against the existing 1,700 byte envelope.
  const legacy='z1_'+deflateRawSync(JSON.stringify(restored)).toString('base64url')
  assert.ok(second.initialReceipt.startsWith(legacy.length+44<=1700?'z1_':'z2_'))
  const larger={...restored,
    inventory:Array.from({length:64},(_,i)=>({ammo:5+i%29,reserve:i*13%251})),
    slots:[0,9,4,11,17,2,3,12],sling:3,holster:4,arsenalVersion:1}
  const packed=encodePayload(larger)
  assert.ok(packed.length+44<=1700)
  assert.deepEqual(decodePayload(packed),larger)
  t.diagnostic('synthetic 64-slot receipt size including signature '+(packed.length+44))
  await second.release()
})
test('small saves preserve old JSON encoding and compressed profiles enforce a size ceiling',()=>{
  const data={starterClaimed:true,money:12,garage:['apex'],mods:{apex:1},styles:{apex:47}}
  const legacy=Buffer.from(JSON.stringify(data)).toString('base64url')
  assert.equal(encodePayload(data),legacy)
  assert.deepEqual(decodePayload(legacy),data)
  assert.throws(()=>encodePayload({oversized:'x'.repeat(65536)}))
})
test('only owned kits can be applied once, quotes ignore forged price and stale base, and occupied cars are protected',()=>{
  const world=new World(),room={world},p=world.add('a','一')
  const change=(kit,prior=0,kind='apex')=>command(room,p.id,'kit',{kind,prior,kit,cost:-100000})
  const wallet=p.money
  change(1)
  p.garage=['apex','tank','nova']
  change(4096,0,'nova')
  for(const k of [3,1536,131072,-1,1.5,'32',null,{},false]){assert.ok(!validKit(k));change(k)}
  // Tracks take a paint finish but must reject a rubber tyre upgrade.
  change(512,0,'tank')
  const v=world.callCar(p,'apex',nearbyBays(p))
  assert.ok(v)
  v.seats[1]='other';change(1);v.seats[1]=null
  assert.equal(p.money,wallet)
  change(maxKit);change(maxKit);change(2)
  assert.equal(p.money,wallet-quote(0,maxKit))
  assert.equal(v.kit,maxKit)
  assert.equal(world.snapshot().vehicles.find(a=>a.id===v.id).kit,maxKit)
  assert.equal(world.snapshot().players[0].kits.apex,maxKit)
  change(0,maxKit)
  assert.equal(v.kit,0)
  assert.equal(p.money,wallet-quote(0,maxKit))
  p.money=0;change(1)
  assert.equal(v.kit,0)
})
test('tyres, engine, ratios, brakes, suspension, diff and downforce change the shared solver',()=>{
  const c=chassis.viper
  const run=(kit,surface='asphalt')=>{
    const v={kind:'viper',kit,surface,yaw:0,hp:300}
    resetDrive(v);v.speed=28
    for(let i=0;i<36;i++)drive(v,{x:.55,z:1},1/120)
    return v
  }
  const base=run(0)
  for(const kit of [16,32,512,1024,2048,4096,16384,32768,65536])assert.notEqual(run(kit).yaw,base.yaw,String(kit))
  assert.ok(vehiclePerformance(run(8192)).brake>vehiclePerformance(base).brake)
  assert.ok(vehiclePerformance(run(65536)).speed<vehiclePerformance(base).speed)
  const mu=(kit,surface)=>traction({kit,surface},c)
  assert.ok(mu(512,'wet')<mu(0,'wet')&&mu(1024,'wet')>mu(0,'wet'))
  assert.ok(mu(16384,'gravel')<mu(0,'gravel'))
  const a={kit:4096},b={}
  for(const v of [a,b])shift(v,c,c.range[0],1/120)
  assert.ok(a.shiftTime<b.shiftTime)
})
