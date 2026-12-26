import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
import {World} from '../sim.js'
import {accounts} from '../profiles.js'
import {multiplayer} from '../network.js'
import {weapons,throwCount,ammoOffer,nearestPickup} from '../public/rules.js'
import {unpack,stepSeconds} from '../public/sync.js'

function checkStarter(p){
  assert.equal(p.money,1_000_000)
  assert.equal(p.weapon,0)
  assert.deepEqual(p.inventory.map(a=>[a.ammo,a.reserve]),[
    [0,0],[0,0],[12,720],[30,1800],[6,360],[25,1500],[5,300],[1,29],[1,29]
  ])
  assert.equal(throwCount(p,7),30)
  assert.equal(throwCount(p,8),30)
}
function stage(){
  const w=new World(),p=w.add('p','甲'),q=w.add('q','乙')
  w.npcs=[];w.shops=[];w.items=[];w.craft=[];w.vehicles=[]
  Object.assign(p,{x:0,y:0,z:144})
  Object.assign(q,{x:1.5,y:0,z:144})
  const tick=n=>{for(let i=0;i<n;i++)w.step(stepSeconds)}
  const equip=k=>w.act(p.id,'equip',k)
  const fire=()=>{
    w.input(p.id,{fire:true,aim:true,pitch:.1,yaw:0})
    tick(1)
    w.input(p.id,{})
  }
  return {w,p,q,tick,equip,fire}
}

test('new characters get separate, fully loaded kits once; resume and revival never refill them',()=>{
  const {w,p,q,tick,equip,fire}=stage()
  checkStarter(p)
  checkStarter(q)
  for(let i=0;i<weapons.length;i++){
    assert.notEqual(p.inventory[i],q.inventory[i])
    equip(i)
    assert.equal(p.weapon,i)
    assert.equal(ammoOffer(p).count,0)
  }
  equip(3);fire()
  assert.equal(p.inventory[3].ammo,29)
  p.money=17
  assert.equal(w.add(p.id,'重複'),p)
  assert.equal(w.restore(w.disconnect(p.id)),p)
  assert.equal(p.inventory[3].ammo,29)
  assert.equal(p.money,17)
  w.hurt(p,200,null,0)
  assert.equal(p.hp,0)
  assert.equal(p.inventory[3],null)
  const dropped=w.items.find(i=>i.weapon===3)
  assert.deepEqual(dropped._.ammo,{ammo:29,reserve:1800})
  tick(125)
  assert.equal(p.hp,100)
  assert.deepEqual([p.money,p.inventory[3]],[17,null])
  checkStarter(q)
})

for(let k=2;k<=6;k++)test(weapons[k].name+' · shoot, reload one round, drop, reclaim and replenish without minting a new kit',()=>{
  const {w,p,tick,equip,fire}=stage()
  const clip=weapons[k].clip,max=clip*60
  equip(k)
  fire()
  assert.deepEqual(p.inventory[k],{ammo:clip-1,reserve:max})
  w.act(p.id,'reload')
  tick(90)
  assert.deepEqual(p.inventory[k],{ammo:clip,reserve:max-1})
  w.act(p.id,'drop')
  assert.equal(p.inventory[k],null)
  w.act(p.id,'use')
  assert.deepEqual(p.inventory[k],{ammo:clip,reserve:max-1})
  assert.equal(w.items.length,0)
  const offer=ammoOffer(p)
  assert.deepEqual(offer,{held:max-1,cap:max,count:1,price:Math.ceil(70/(2*clip))})
  assert.equal(w.supply(p,'ammo'),true)
  assert.equal(w.supply(p,'ammo'),undefined)
  assert.deepEqual(p.inventory[k],{ammo:clip,reserve:max})
})

test('full carry limits reject redundant buys; replacing a dropped gun still supplies only a standard store pack',()=>{
  const w=new World(),p=w.add('p','甲')
  Object.assign(p,{x:31,z:-12.5})
  for(let i=1;i<weapons.length;i++){
    w.act(p.id,'equip',i)
    w.act(p.id,'buy',i)
    w.act(p.id,'buy','ammo')
  }
  w.act(p.id,'equip',0)
  checkStarter(p)
  w.act(p.id,'equip',2)
  w.act(p.id,'drop')
  w.act(p.id,'buy',2)
  assert.equal(p.money,1_000_000-weapons[2].price)
  assert.deepEqual(p.inventory[2],{ammo:12,reserve:24})
})

test('legacy receipts retain empty and missing slots, zero balances, empty magazines, upgrades and mission progress',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const lease=await db.open('legacy')
  const {p}=stage()
  Object.assign(p,{money:0,armor:0,weapon:5,garage:['sport'],mods:{sport:2},styles:{sport:47},
    completed:4,job:{kind:0,index:2,until:Date.now()+30000,bonus:true},
    inventory:[{ammo:0,reserve:0},null,{ammo:1,reserve:6},null,null,{ammo:0,reserve:0},null]})
  const receipt=await lease.save(p,true)
  const next=await db.open('legacy',receipt),q=new World().add('q','另一房')
  checkStarter(q)
  next.restore(q)
  assert.deepEqual(q.inventory,[...p.inventory,null,null])
  for(const key of ['money','armor','weapon','garage','mods','styles','job','completed'])assert.deepEqual(q[key],p[key])
  await next.save(q,true)
  const last=await db.open('legacy'),r=new World().add('r','另一名')
  last.restore(r)
  assert.deepEqual(r.inventory,q.inventory)
  assert.equal(r.money,0)
  await last.release()
})

test('throwable launch saved before recovery keeps precisely 29; no launch or receipt is repeated',async t=>{
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  for(const k of [7,8]){
    const lease=await db.open('p'+k)
    const {w,p,equip,fire}=stage()
    equip(k);fire()
    assert.deepEqual(p.inventory[k],{ammo:0,reserve:29})
    const receipt=await lease.save(w.disconnect(p.id),true)
    const next=await db.open('p'+k,receipt),q=new World().add('q','乙')
    next.restore(q)
    assert.equal(q.weapon,k)
    assert.deepEqual(q.inventory[k],{ammo:1,reserve:28})
    assert.equal(throwCount(q),29)
    await next.release()
  }
})

test('a parallel guest cannot transfer issued units via death or a partial stack; normal later loot remains transferable',()=>{
  const {w,p,q,tick,equip,fire}=stage()
  w.markGuestKit(p)
  q.inventory[8]=q.inventory[2]=null
  equip(8);fire();tick(15)
  assert.equal(throwCount(p),29)
  w.give(p,8,{ammo:1,reserve:0})
  w.act(p.id,'drop')
  w.act(q.id,'use')
  assert.equal(throwCount(q),1)
  assert.equal(nearestPickup(q,w.items),undefined)
  assert.equal(w.items.length,1)
  assert.equal(w.items[0].count,29)
  w.act(p.id,'use')
  assert.equal(throwCount(p),29)
  equip(2)
  p.protect=0
  w.hurt(p,200,null,0)
  assert.equal(p.hp,0)
  w.act(q.id,'use')
  assert.equal(q.inventory[2],null)
  assert.equal(w.items[0].bound,p.id)
  assert.equal(Object.hasOwn(w.snapshot().players[0],'issued'),false)
  // An ordinary dropped weapon can be picked up and handed back.
  q.x=9
  q.inventory[2]={ammo:4,reserve:9}
  w.act(q.id,'equip',2)
  w.act(q.id,'drop')
  tick(125)
  Object.assign(p,{x:q.x+1.5,z:q.z})
  w.act(p.id,'use')
  assert.deepEqual(p.inventory[2],{ammo:4,reserve:9})
  w.act(p.id,'drop')
  w.act(q.id,'use')
  assert.deepEqual(q.inventory[2],{ammo:4,reserve:9})
  assert.equal(w.items.length,1)
  assert.equal(w.items[0].bound,p.id)
})

async function waitFor(label,ok){
  const end=performance.now()+6000
  while(!ok()){
    if(performance.now()>end)assert.fail('Timed out waiting for '+label)
    await delay(12)
  }
}

test('loopback WS · simultaneous tabs keep the old signed save isolated; normal players may exchange their weapons',async t=>{
  const db=await accounts({file:':memory:'}),server=createServer(),clients=[]
  multiplayer(server,db)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{
    for(const c of clients)c.ws.terminate()
    await new Promise(resolve=>server.close(resolve))
    db.close()
  })
  const port=server.address().port
  const cookie=x=>'tn-player-'+port+'='+x.repeat(48)
  const key=db.cookie({headers:{cookie:cookie('a')},socket:{localPort:port}})
  const {p}=stage(),lease=await db.open(key)
  p.money=27
  p.inventory[6]=null
  p.inventory[2]={ammo:0,reserve:1}
  await lease.save(p,true)
  async function join(identity,code,resume,profile=true){
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/play',{headers:{Cookie:cookie(identity)}})
    const c={ws,state:{},me(){return this.state.players?.get(this.id)},
      send:m=>ws.send(JSON.stringify(m)),act:(action,value)=>c.send({type:'act',action,value})}
    clients.push(c)
    ws.on('message',data=>{
      const msg=JSON.parse(data)
      if(msg.type==='welcome')Object.assign(c,msg)
      if(msg.type==='frame')unpack(msg,c.state)
      if(msg.type==='error')c.error=msg.message
      if(msg.type==='left')c.left=true
    })
    await once(ws,'open')
    c.send({type:'join',name:'同名',mode:code?'join':'create',code,profile,resume,money:1200,inventory:[],starter:false})
    await waitFor('first frame',()=>c.me()||c.error)
    assert.equal(c.error,undefined)
    return c
  }
  const quit=async c=>{c.send({type:'quit'});await waitFor('confirmed quit',()=>c.left)}
  const main=await join('a'),guest=await join('a',main.code)
  assert.equal(main.profile,true)
  assert.equal(guest.profile,false)
  checkStarter(guest.me())
  assert.deepEqual([main.me().money,main.me().inventory[6]],[27,null])
  guest.act('equip',6);guest.act('drop')
  await waitFor('bound drop',()=>[...main.state.items.values()].some(a=>a.bound===guest.id&&a.weapon===6))
  assert.equal(nearestPickup(main.me(),main.state.items),undefined)
  main.act('use');main.act('equip',1)
  await waitFor('processed input',()=>main.me().weapon===1)
  assert.equal(main.me().inventory[6],null)
  guest.ws.terminate()
  await waitFor('guest detached',()=>!main.state.players.has(guest.id))
  const resumed=await join('a',main.code,guest.resume,false)
  assert.equal(resumed.id,guest.id)
  assert.equal(resumed.me().inventory[6],null)
  resumed.act('use')
  await waitFor('guest recovers personal drop',()=>resumed.me().inventory[6])
  await quit(resumed);await quit(main)
  const owner=await join('a'),other=await join('b',owner.code)
  assert.equal(other.profile,true)
  checkStarter(other.me())
  assert.equal(owner.me().money,27)
  assert.deepEqual(owner.me().inventory[2],{ammo:0,reserve:1})
  assert.equal(owner.me().inventory[6],null)
  other.act('equip',6);other.act('drop')
  await waitFor('transferable drop',()=>nearestPickup(owner.me(),owner.state.items)?.weapon===6)
  owner.act('use')
  await waitFor('owner loots',()=>owner.me().inventory[6])
  assert.deepEqual(owner.me().inventory[6],{ammo:5,reserve:300})
  await quit(other);await quit(owner)
  const a=await join('a'),b=await join('b',a.code)
  assert.equal(a.me().money,27)
  assert.deepEqual(a.me().inventory[6],{ammo:5,reserve:300})
  assert.equal(b.me().inventory[6],null)
  await quit(b);await quit(a)
})
