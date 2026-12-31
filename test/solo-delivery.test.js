import assert from 'node:assert/strict'
import test from 'node:test'
import {stations} from '../public/gunnery.js'
import {World} from '../sim.js'
import {command} from '../missions.js'
import {fleetMenu,callModels,callGroups,callSector,craftPicker} from '../public/summon-ui.js'
import {marine,fleetSpecs,nearestCar,craftSpecs} from '../public/rules.js'
import {deliveries} from '../public/map.js'
import {releaseSummon} from '../summon-system.js'
import {previewCraft} from '../public/summon-sites.js'
import {stepSeconds as dt,unpack} from '../public/sync.js'

test('eight compass groups and short menu each contain the complete catalogue exactly once',()=>{
  assert.deepEqual(fleetMenu.map(c=>c.title),['車輛','飛機','船','特殊'])
  assert.deepEqual(fleetMenu[0].children.map(c=>c.title),['二輪','一般四輪','工程車','跑車'])
  assert.deepEqual(fleetMenu[1].children.map(c=>c.title),['直升機','戰機','商務機'])
  assert.deepEqual(fleetMenu[1].children[1].models,['jet','stealth','vtol','b2','mirage'])
  assert.ok(fleetMenu[0].children[0].models.includes('maglev'))
  assert.ok(fleetMenu[0].children[2].models.includes('amphibian'))
  assert.ok(callGroups[7].includes('amphibian'))
  assert.ok(fleetMenu[3].models.includes('hovercar')&&stations.hovercar)
  assert.ok(fleetMenu[0].models.every(k=>!stations[k]))
  assert.ok(!fleetMenu[2].children)
  assert.deepEqual(fleetMenu[3].children.map(c=>[c.title,...c.models]),[
    ['機甲與戰車','mech','spider','railtank'],
    ['軍用車輛','tank','apc','military','salvo','falcon','tractor'],
    ['陸空載具','fang','hovercar','mammoth','hoverbike','skycar','jetpack'],
    ['飛碟與空中堡壘','ufo','ufo2','hive','skyfort','invert','voidwalker']
  ])
  assert.equal(new Set(fleetMenu[3].models).size,21)
  assert.deepEqual(fleetMenu[2].models.slice().sort(),[...Object.keys(fleetSpecs).filter(marine),'storm'].sort())
  assert.deepEqual(callGroups[2],['水上載具',...fleetMenu[2].models])
  assert.deepEqual(fleetMenu.flatMap(c=>c.models).sort(),Object.keys(fleetSpecs).sort())
  assert.equal(callModels.length,68)
  assert.deepEqual([...callModels].sort(),Object.keys(fleetSpecs).sort())
  assert.deepEqual(callGroups.flatMap(g=>g.slice(1)).sort(),Object.keys(fleetSpecs).sort())
  assert.equal(callSector(0,0,160),-1)
  for(const [i,g] of [0,4,1,5,2,6,3,7].entries())assert.equal(callSector(140*Math.sin(i*Math.PI/4),-140*Math.cos(i*Math.PI/4),160),g)
})

function select(p,w,k){
  const el=()=>({setAttribute(){},querySelector:el})
  const rows=callModels.map(el),confirm=el(),choices=el(),panel={
    addEventListener(){},querySelectorAll:()=>rows,querySelector:key=>key==='#callConfirm'?confirm:key==='#fleetChoices'?choices:el(),
    close(){this.open=false}
  }
  const asked=[]
  const ui=craftPicker({},panel,()=>{panel.open=true},v=>asked.push(v),m=>assert.fail(m),q=>asked.push(q))
  const state=unpack({...structuredClone(w.snapshot()),full:true},{})
  ui.start(1,{})
  ui.release(p,state,150)
  assert.ok(rows.every(row=>row.hidden))
  const choose=choice=>choices.onclick({target:{closest:()=>({dataset:{choice}})}})
  const index=fleetMenu.findIndex(c=>c.models.includes(k))
  choose(index)
  if(fleetMenu[index].children){
    assert.ok(rows.every(row=>row.hidden))
    choose(fleetMenu[index].children.findIndex(c=>c.models.includes(k)))
  }
  assert.equal(rows[callModels.indexOf(k)].hidden,false)
  rows[callModels.indexOf(k)].onclick()
  if(fleetSpecs[k].facility){
    assert.equal(panel.open,false)
    assert.deepEqual(asked.map(q=>[q.x,q.z]),[k==='kraken'?[-1530,15]:[1616,-1493]])
    return
  }
  assert.equal(confirm.disabled,false)
  confirm.onclick();confirm.onclick()
  assert.deepEqual(asked,[k])
  return previewCraft(p,k,state)
}

for(const k of callModels.filter(k=>fleetSpecs[k].facility))test('M routes without summoning '+k,()=>{
  const w=new World(),p=w.add('p','旅程')
  select(p,w,k)
  assert.ok(!w.events.some(e=>e.type==='craftDelivery'))
})
for(const k of callModels.filter(k=>!fleetSpecs[k].facility))test('solo M menu to F driver and powered departure · '+k,t=>{
  const w=new World(),p=w.add('p','旅程')
  const before=JSON.stringify([p.money,p.garage,p.mods,p.kits,p.styles])
  const at=select(p,w,k)
  command({world:w},p.id,'callCraft',k)
  const evt=w.events.findLast(e=>e.type==='craftDelivery')
  assert.ok(evt,JSON.stringify(w.events.slice(-2)))
  const list=craftSpecs[k]?w.craft:w.vehicles
  const v=list.find(q=>q.id===evt.vehicle)
  assert.equal(v.kind,k)
  assert.ok(v.loan&&v.summoned)
  assert.equal(p.callCooldown,7.5)
  assert.ok(Math.hypot(evt.x-at.x,evt.z-at.z)<.03,'preview and actual differ')
  assert.equal(before,JSON.stringify([p.money,p.garage,p.mods,p.kits,p.styles]))
  if(k==='hive'){
    assert.ok(evt.distance<150)
    if(evt.distance>=18)assert.equal(evt.reason,'近處空間不足')
  }else if(k==='skyfort'||k==='voidwalker'){
    assert.ok(evt.distance<65)
    if(evt.distance>=18)assert.equal(evt.reason,'近處空間不足')
  }else if(!marine(k)&&!craftSpecs[k]?.runway&&k!=='jet')assert.ok(evt.distance<18)
  const {x,y,z}=evt
  Object.assign(p,{x,y,z,yaw:Math.atan2(v.x-x,v.z-z)})
  assert.ok(w.free(p,{...p}),'boarding point blocked')
  assert.equal(nearestCar(p,w.vehicles,w.craft,w.players),v)
  w.act(p.id,'enter')
  assert.ok(p.transfer&&p.transfer.duration<=10)
  const ticks=Math.ceil(p.transfer.duration/dt)+1
  for(let frame=0;p.transfer&&frame<ticks;frame++)w.step(dt)
  assert.equal(p.vehicle,v.id)
  assert.equal(v.seats[0],p.id)
  const from={x:v.x,y:v.y,z:v.z}
  const lift=!!craftSpecs[k]&&!marine(k)&&!['lumen','maglev','skycar'].includes(k)
  if(['heli','gunship','tandem'].includes(k))for(let j=0;j<90;j++){w.input(p.id,{z:1});w.step(dt)}
  let first=-1
  for(let tick=0;tick<30;tick++){
    const rise=lift&&k!=='jet'&&!craftSpecs[k].runway
    w.input(p.id,{z:rise&&tick<16?0:1,jump:lift,brake:lift,sprint:true})
    w.step(dt)
    if(first<0&&Math.hypot(v.speed,v.vy||0)>.01)first=tick+1
  }
  const metres=Math.hypot(v.x-from.x,v.z-from.z,v.y-from.y)
  t.diagnostic(JSON.stringify({k,walk:+evt.distance.toFixed(2),m:+metres.toFixed(2),first,hp:v.hp,loss:fleetSpecs[k].hp-v.hp}))
  assert.equal(p.vehicle,v.id)
  assert.ok(metres>.15&&v.hp>0,'blocked at departure')
  assert.equal(v.hp,fleetSpecs[k].hp,'damage during first second')
})

test('free M rentals leave purchased cars, tuning, balances and separate garage deliveries intact',()=>{
  const w=new World(),p=w.add('p','試車')
  p.garage=['apex'];p.mods={apex:2}
  const stored=w.callCar(p,'apex',deliveries)
  assert.ok(stored)
  const money=p.money
  w.act(p.id,'callCraft','apex')
  const loan=w.vehicles.find(u=>u.loan)
  assert.ok(loan&&loan!==stored)
  assert.equal(loan.mod,0)
  assert.equal(stored.mod,2)
  loan.hp=13
  w.act(p.id,'callCraft','bus')
  assert.ok(w.vehicles.includes(loan))
  w.time=16;w.act(p.id,'callCraft','heli')
  assert.ok(w.vehicles.includes(loan)&&w.craft.some(u=>u.loan))
  w.time=32;w.act(p.id,'callCraft','apex')
  assert.equal(w.vehicles.find(u=>u.loan)?.hp,13)
  releaseSummon(w,p.id)
  assert.equal(w.vehicles.some(u=>u.loan),false)
  assert.ok(w.vehicles.includes(stored))
  assert.equal(p.money,money)
  assert.deepEqual(p.garage,['apex'])
  assert.deepEqual(p.mods,{apex:2})
})
