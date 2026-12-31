import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, get } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import { accounts } from '../profiles.js'
import { throwCount } from '../public/rules.js'
import { multiplayer } from '../network.js'
import { unpack, stepSeconds, broadcastHz } from '../public/sync.js'
import {starterKit} from '../tools/starter.js'
const legacy=process.env.ROOM_PROTOCOL==='legacy'

async function waitFor(label, check, ms = 6000) {
  const end = performance.now() + ms
  while (!check()) {
    if (performance.now() > end) assert.fail('Timed out waiting for ' + label)
    await delay(15)
  }
}

async function setup(t,personal=false) {
    let host
    let url = process.env.GAME_URL
    if (!url) {
      const db=personal?await accounts({file:':memory:'}):null
      const server = createServer((req,res)=>{db?.cookie(req,res);res.end()})
      if(db)t.after(db.close)
      host=multiplayer(server,db,{airportRandom:()=>0})
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      url = 'http://127.0.0.1:' + server.address().port
      t.after(() => server.close())
    }
    const endpoint = new URL('/play', url)
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:'
    const clients = []
    t.after(() => { for (const c of clients) c.ws.terminate() })

    connect.cookie=async()=>{
      // Windows may allocate an ephemeral localhost port blocked by the Fetch API.
      const raw=process.env.GAME_URL?await fetch(url).then(async res=>{
        await res.arrayBuffer()
        return res.headers.get('set-cookie')
      }):await new Promise((resolve,reject)=>get(url,res=>{
        res.resume()
        resolve(res.headers['set-cookie'][0])
      }).on('error',reject))
      assert.ok(raw?.includes('HttpOnly')&&raw.includes('SameSite=Lax'))
      return raw.split(';')[0]
    }
    async function connect(name, code, resume, cookie, receipt) {
      const ws = new WebSocket(endpoint, { origin: new URL(url).origin, headers:cookie?{Cookie:cookie}:{} })
      const c = { ws, state: {}, hits: [], kills: [], shots: [], pings: [], bytes: 0 }
      clients.push(c)
      c.send = packet => ws.send(JSON.stringify(packet))
      ws.on('open', () => c.send({ type: 'join', sync:legacy?undefined:3, mode: code ? 'join' : 'create', name, code, resume:resume??undefined, profile:!!cookie, receipt, money:999999 }))
      ws.on('error', e => { c.error = e.message })
      ws.on('message', raw => {
        const m = JSON.parse(raw)
        if (m.type === 'welcome') Object.assign(c, m)
        if (m.type === 'left') c.left=true
        if (m.type === 'receipt') c.receipt=m.receipt
        if (m.type === 'error') c.error = m.message
        if (m.type === 'pong') c.pings.push(performance.now() - m.stamp)
        if (m.type !== 'frame') return
        if(!legacy)assert.ok([15,broadcastHz].includes(m.syncHz))
        if(m.syncHz)c.syncHz=m.syncHz
        unpack(m, c.state)
        c.bytes += raw.length
        c.host = m.host
        c.online = m.online
        for (const e of m.events) {
          if (e.type === 'shot') c.shots.push(e)
          if (e.type === 'kill') c.kills.push(e)
          if (e.type === 'hit') {
            const actor = c.state.npcs.get(e.id) ?? c.state.players.get(e.id)
            c.hits.push({ ...e, tick: m.tick, hpSeen: actor.hp, pose: actor.action, hit: actor.hit })
          }
        }
        c.onFrame?.(m)
      })
      await waitFor('first frame or rejection', () => c.online || c.error, 70000)
      if(c.online&&legacy)assert.equal(c.syncHz,15)
      return c
    }
    // Bare-target balance and shopping tests run on the local fixture.
    // Other tests retain the normal fully equipped starter kit.
    connect.bare=(...peers)=>{
      assert.ok(host,'bare target fixture requires loopback')
      for(const peer of peers){
        const room=[...host.clients].find(c=>c.room?.code===peer.code)?.room
        const actor=room?.world.players.get(peer.id)
        assert.ok(actor)
        actor.armor=actor.helmet=0
      }
    }
    return connect
}

async function shootUntil(c, yaw, pitch, check, label = 'target down on all clients', timeout = 6000) {
  const shot = { type: 'input', yaw, pitch, aim: true, fire: true }
  const hold = setInterval(() => c.send(shot), 130)
  try {
    c.send(shot)
    await waitFor(label, check, timeout)
  } finally {
    clearInterval(hold)
    c.send({ type: 'input' })
  }
}

const hasSiren = c => [...c.state.vehicles.values()].some(v => v.kind === 'patrol' && v.siren)

test('private multiplayer · real WS gunfire, shared injury/death, respawn, eight seats and reconnect',
  { timeout: 120000 }, async t => {
    const connect = await setup(t)
    const shooter = await connect('測試甲')
    assert.equal(shooter.error, undefined)
    const { code, id } = shooter
    assert.ok(shooter.private && code)
    const other = await connect('測試乙', code)
    const isolated = await connect('另一間')
    assert.equal(other.error, undefined)
    assert.equal(isolated.error, undefined)
    assert.notEqual(isolated.code, code)
    const both = [shooter, other]
    await waitFor('peer visibility', () => both.every(c => c.state.players.size === 2))
    const clerk = shooter.state.shops.get('ximen').clerk
    const npc = c => c.state.npcs.get(clerk)
    const actor = c => c.state.players.get(id)
    // Walkers and anglers stream in and out. Compare the permanent staff.
    const clerks = c => [...c.state.npcs.values()].filter(n=>n.role==='clerk').map(n=>n.id).sort().join(',')
    const staff = clerks(shooter)
    assert.equal(npc(other).role, 'clerk')
    assert.equal(npc(other).hp, 100)
    assert.equal(actor(other).weapon, 0)
    shooter.send({ type: 'act', action: 'equip', value:2 })
    shooter.send({ type: 'act', action: 'drop' })
    await waitFor('dropped pistol',()=>both.every(c=>!actor(c).inventory[2]))
    shooter.send({ type: 'act', action: 'use' })
    await waitFor('pistol pickup', () => both.every(c => actor(c).weapon === 2))
    shooter.send({type:'input',seq:1,yaw:Math.PI,pitch:-.09,heavy:true,fire:false})
    await waitFor('Q acknowledged with pistol',()=>both.every(c=>actor(c).ack===1))
    for(const c of both){
      assert.equal(actor(c).inventory[2].ammo,12)
      assert.equal(actor(c).wanted,0)
      assert.equal(c.shots.filter(s=>s.id===id).length,0)
      assert.equal(npc(c).hp,100)
    }
    shooter.send({type:'input'})
    await shootUntil(shooter, Math.PI, -.112, () => both.every(c => npc(c).hp === 0))
    const hits = c => c.hits.filter(e => e.id === clerk && e.by === id)
    assert.deepEqual(hits(shooter), hits(other))
    assert.deepEqual(hits(other).map(e=>e.damage),[35,35,30])
    for (const c of both) {
      assert.ok(c.shots.some(e => e.id === id && e.weapon === 2))
      assert.ok(actor(c).inventory[2].ammo < 12)
      assert.ok(hits(c).some(h => h.hpSeen > 0 && h.hpSeen < 100 && h.pose === 'hurt' && h.hit > 0))
      assert.ok(hits(c).every(h => h.hp === h.hpSeen))
      assert.equal(hits(c).at(-1).pose, 'dead')
      assert.equal(c.kills.filter(e => e.id === clerk && e.by === id).length, 1)
      assert.ok(actor(c).wanted > 0)
      assert.equal(hits(c).length, 3)
      assert.equal(actor(c).dispatch, 0)
      assert.equal(hasSiren(c), false)
      assert.equal(c.state.players.get(other.id).wanted, 0)
    }
    t.diagnostic('Two WS peers saw clerk HP 100 → ' + hits(other).map(e => e.hpSeen).join(' → '))
    assert.equal(isolated.state.players.size, 1)
    assert.equal(npc(isolated).hp, 100)
    assert.equal(isolated.hits.length, 0)
    isolated.send({ type: 'quit' })

    const peers = [...both, ...await Promise.all(Array.from({ length: 6 }, (_, i) => connect('乘客' + i, code)))]
    await waitFor('eight clients', () => peers.every(c => c.online?.length === 8 && c.state.players.size === 8))
    const refused = await connect('第九名', code)
    assert.match(refused.error, /已滿/)
    const start = performance.now(), bytes = other.bytes
    for (const c of peers) {
      c.send({ type: 'ping', stamp: performance.now() })
      c.send({ type: 'input', x: .5 })
    }
    await waitFor('movement visible to other peer', () => actor(other).x > 16.1)
    await waitFor('eight pongs', () => peers.every(c => c.pings.length))
    const rtt = peers.map(c => c.pings[0]).sort((a,b) => a - b)
    t.diagnostic('8 WS clients · median ping ' + ((rtt[3] + rtt[4]) / 2).toFixed(1) + ' ms')
    await waitFor('same clerk respawned once', () => peers.every(c =>
      npc(c).hp === 100 && npc(c).action !== 'dead' && clerks(c) === staff), 20000)
    const seconds = (performance.now() - start) / 1000
    t.diagnostic('8 connected for ' + seconds.toFixed(1) + ' s · observed ' +
      ((other.bytes - bytes) / seconds / 1024).toFixed(1) + ' KiB/s for one peer (JSON payload)')
    shooter.ws.close()
    await waitFor('host transfer', () => other.host === other.id && other.online.length === 7)
    const resumed = await connect('測試甲', code, shooter.resume)
    assert.equal(resumed.id, id)
    assert.equal(resumed.host, other.id)
    assert.equal(resumed.online.length, 8)
    assert.equal(clerks(resumed), staff)
    assert.equal(npc(resumed).role, 'clerk')
    for (const c of [...peers.slice(1), resumed]) c.send({ type: 'quit' })
  })

test('WS · switch weapons during a moving jump without stopping or firing on either client',async t=>{
  const connect=await setup(t)
  const b=await connect('觀察'),a=await connect('移動',b.code)
  const peers=[a,b],player=c=>c.state.players.get(a.id)
  const all=fn=>peers.every(c=>player(c)&&fn(player(c)))
  const forward={type:'input',x:1,yaw:Math.PI/2,sprint:true}
  a.send(forward)
  await waitFor('running',()=>all(p=>p.action==='run'&&p.x>18.6))
  const start=player(a).x
  const choose={...forward,wheel:true,jump:true}
  a.send(choose)
  await waitFor('moving jump while selecting',()=>all(p=>p.airborne&&p.x>start+.4))
  a.send({...choose,z:-1,jump:false})
  await waitFor('strafe',()=>all(p=>p.z<-8.45))
  a.send({type:'act',action:'equip',value:2})
  a.send(forward)
  const running=setInterval(()=>a.send(forward),65)
  try{
    await waitFor('running with pistol',()=>all(p=>p.weapon===2&&p.action==='run'&&p.x>start+2))
  }finally{clearInterval(running)}
  a.send({type:'input'})
  await waitFor('release',()=>all(p=>!p.speed))
  for(const c of peers){
    assert.equal(player(c).inventory[2].ammo,12)
    assert.equal(c.shots.filter(e=>e.id===a.id).length,0)
    assert.equal(player(c).wanted,0)
  }
  t.diagnostic('Both saw sprint, jumping strafe and pistol with 12 rounds. No shot.')
  for(const c of peers)c.send({type:'quit'})
})

test('WS · full starter magazines, chest and head kills, protected PvP and head bonus agree on both ends',async t=>{
  const connect=await setup(t)
  for(const [pitch,part] of [[-.065,'chest'],[-.03,'head']]){
    const a=await connect('命中甲'),b=await connect('命中乙',a.code)
    const peers=[a,b],player=c=>c.state.players.get(a.id),peer=c=>c.state.players.get(b.id)
    const clerk=a.state.shops.get('ximen').clerk
    connect.bare(a,b)
    await waitFor('two witnesses',()=>peers.every(c=>peer(c)&&player(c)))
    for(const c of peers){
      const p=player(c)
      assert.equal(p.money,1_000_000)
      assert.deepEqual(p.inventory.map(s=>[s.ammo,s.reserve]),starterKit)
    }
    const fire=(yaw,pitch)=>{
      const input={type:'input',aim:true,yaw,pitch}
      a.send({...input,fire:true})
      a.send(input)
    }
    a.send({type:'act',action:'equip',value:2})
    fire(Math.PI,pitch)
    await waitFor('clerk down on one direct hit',()=>peers.every(c=>c.kills.some(e=>e.id===clerk)))
    assert.deepEqual(a.hits,b.hits)
    for(const c of peers){
      assert.equal(c.hits.length,1)
      const h=c.hits[0]
      assert.deepEqual([h.id,h.part,h.damage,h.hpSeen,h.pose],[clerk,part,100,0,'dead'])
      assert.equal(c.kills.length,1)
      assert.equal(player(c).inventory[2].ammo,11)
      assert.equal(player(c).dispatch,0)
    }
    if(part==='chest'){
      const yaw=Math.atan2(peer(a).x-player(a).x,peer(a).z-player(a).z)
      const angle=Math.atan2(.14,Math.hypot(peer(a).x-player(a).x,peer(a).z-player(a).z))
      await delay(320)
      assert.ok(peer(a).protect>0)
      fire(yaw,angle)
      await waitFor('protected shot',()=>peers.every(c=>player(c).inventory[2].ammo===10))
      for(const c of peers)assert.equal(peer(c).hp,100)
      await waitFor('protection ends',()=>peers.every(c=>!peer(c).protect))
      fire(yaw,angle)
      await waitFor('PvP headshot',()=>peers.every(c=>peer(c).hp<100))
      assert.deepEqual(a.hits,b.hits)
      for(const c of peers){
        const h=c.hits.at(-1)
        assert.deepEqual([h.id,h.part,h.damage,peer(c).hp],[b.id,'head',85,15])
        assert.equal(c.kills.length,1)
      }
      // Turn toward the other player, clear the hit reaction and return fire.
      a.send({type:'input',yaw})
      const back={type:'input',aim:true,yaw:yaw+Math.PI,pitch:Math.atan2(-.28,2)}
      b.send({type:'act',action:'equip',value:2})
      b.send({type:'input',yaw:back.yaw})
      await delay(750)
      b.send({...back,fire:true});b.send(back)
      await waitFor('return shot',()=>peers.every(c=>player(c).hp<100))
      for(const c of peers){
        const h=c.hits.at(-1)
        assert.deepEqual([h.by,h.id,h.part,h.damage,player(c).hp],[b.id,a.id,'chest',34,66])
      }
      await delay(750)
      fire(yaw,angle)
      await waitFor('death report',()=>peers.every(c=>peer(c).death))
      for(const c of peers){
        const report=peer(c).death
        assert.deepEqual(report,c.kills.at(-1))
        assert.deepEqual([report.id,report.by,report.weapon,report.part,report.taken,report.dealt,
          report.killerHp,report.streak],[b.id,a.id,2,'head',100,34,66,1])
        assert.equal(c.hits.at(-1).damage,15)
        assert.equal(c.kills.length,2)
        assert.equal(new Set([...c.hits,...c.kills].map(e=>e.seq)).size,c.hits.length+c.kills.length)
      }
      assert.deepEqual(peer(a).death,peer(b).death)
      t.diagnostic('Protected head 100 → 100, pistol head 100 → 15. Return fire 100 → 66, shared death report 100 / 34.')
    }
    t.diagnostic('One pistol shot · '+part+' 100 → 0, one kill on each peer')
    for(const c of peers)c.send({type:'quit'})
    await waitFor('both left',()=>peers.every(c=>c.left))
  }
})

test('WS · buy both guards, survive a rifle headshot, match lethal report and refill on revival',async t=>{
  const connect=await setup(t,true)
  const a=await connect('夜線'),b=await connect('夜線',a.code,null,await connect.cookie())
  const peers=[a,b],player=c=>c.state.players.get(a.id),buyer=c=>c.state.players.get(b.id)
  await waitFor('two characters',()=>peers.every(c=>player(c)&&buyer(c)))
  connect.bare(b)
  await hold(b,'reach armour shop',()=>({x:(31-buyer(b).x)/2,z:buyer(b).x>29?-1:0}),()=>buyer(b).z<-11.7)
  b.send({type:'input',yaw:0})
  for(const value of ['armor','helmet','helmet'])b.send({type:'act',action:'buy',value})
  await waitFor('armour and helmet',()=>peers.every(c=>buyer(c).helmet===50&&buyer(c).armor===100&&buyer(c).money===999670))
  await hold(a,'face protected player',()=>({x:1,z:(-8-player(a).z)*.5}),()=>player(a).x>30.45)
  a.send({type:'act',action:'equip',value:5})
  a.send({type:'input',yaw:Math.PI,aim:true})
  await waitFor('stationary',()=>peers.every(c=>!buyer(c).speed&&!player(c).speed&&player(c).weapon===5))
  await delay(350)
  const fire=height=>{
    const q=buyer(a),p=player(a),x=q.x-p.x,z=q.z-p.z
    const input={type:'input',yaw:Math.atan2(x,z),pitch:Math.atan2(height-1.48,Math.hypot(x,z)),aim:true}
    a.send({...input,fire:true});a.send(input)
  }
  fire(1.59)
  await waitFor('protected rifle headshot',()=>peers.every(c=>c.hits.length))
  for(const c of peers){
    const h=c.hits[0],q=buyer(c)
    assert.deepEqual([h.id,h.damage,h.part,h.helmetLoss,q.helmet,q.armor,q.hp],[b.id,86,'head',22,28,100,14])
  }
  await delay(650)
  fire(1.2)
  await waitFor('same lethal hit',()=>peers.every(c=>buyer(c).death))
  assert.deepEqual(a.kills,b.kills)
  assert.deepEqual(a.hits,b.hits)
  for(const c of peers){
    const e=buyer(c).death
    assert.equal(c.kills.length,1)
    assert.deepEqual([e.weapon,e.part,e.killerHp,e.streak,e.taken,e.dealt],[5,'chest',100,1,100,0])
    assert.notEqual(e.attacker,e.victim)
    assert.ok(e.distance>2&&e.distance<7)
    assert.deepEqual([buyer(c).hp,c.hits[1].vestLoss,c.hits[1].damage],[0,9,14])
  }
  await waitFor('paired respawn',()=>peers.every(c=>buyer(c).hp===100&&!buyer(c).death&&buyer(c).protect>0))
  for(const c of peers){
    assert.equal(buyer(c).armor+buyer(c).helmet,150)
    c.send({type:'quit'})
  }
  await waitFor('both left',()=>peers.every(c=>c.left))
  t.diagnostic('Both peers: rifle head 100→14, helmet 50→28. Chest 14→0, vest loss 9. Same-name IDs distinct, 100 HP taken. Both refilled on revival.')
})

test('WS · opening fire drops spawn protection, exposed belly and arm have distinct damage',async t=>{
  const connect=await setup(t)
  for(const [part,height,lateral,expected] of [['belly',.94,0,39],['arm',1.08,.30,25]]){
    const a=await connect('射手'),b=await connect('迎擊',a.code)
    const peers=[a,b],victim=c=>c.state.players.get(b.id)
    await waitFor('both players',()=>peers.every(victim))
    connect.bare(b)
    const src=a.state.players.get(a.id),dst=victim(a)
    const dx=dst.x-src.x,dz=dst.z-src.z
    const yaw=Math.atan2(-dx,-dz)
    assert.ok(dst.protect>0)
    for(const c of peers)c.send({type:'act',action:'equip',value:2})
    b.send({type:'input',fire:true,aim:true,yaw,pitch:1.2})
    b.send({type:'input',yaw})
    await waitFor('protection dropped by attack',()=>peers.every(c=>!victim(c).protect&&victim(c).inventory[2].ammo===11))
    assert.ok(src.protect>0)
    b.send({type:'act',action:'equip',value:0})
    await delay(750)
    const line={type:'input',aim:true,yaw:Math.atan2(dx,dz+lateral),pitch:Math.atan2(height-1.48,Math.hypot(dx,dz))}
    a.send({...line,fire:true});a.send(line)
    await waitFor(part+' on both clients',()=>peers.every(c=>c.hits.some(h=>h.id===b.id)))
    for(const c of peers){
      const h=c.hits.find(h=>h.id===b.id)
      assert.deepEqual([h.part,h.damage,victim(c).hp],[part,expected,100-expected])
    }
    for(const c of peers)c.send({type:'quit'})
    await waitFor('both left',()=>peers.every(c=>c.left))
  }
})

test('WS · one aimed punch or baton strike at a clerk’s head has one shared impact and death',async t=>{
  const connect=await setup(t)
  for(const weapon of [0,1]){
    const a=await connect('近戰甲'),b=await connect('近戰乙',a.code)
    const both=[a,b],clerk=a.state.shops.get('ximen').clerk
    const me=c=>c.state.players.get(a.id)
    a.send({type:'act',action:'equip',value:weapon})
    await hold(a,'reach the counter',()=>({z:-1,yaw:Math.PI}),()=>me(a).z< -12.8)
    const aim={type:'input',aim:true,yaw:Math.PI,pitch:-.11}
    a.send(aim)
    await waitFor('aim on both clients',()=>both.every(c=>me(c).aim&&me(c).weapon===weapon&&!me(c).speed))
    a.send({...aim,fire:true})
    a.send(aim)
    await waitFor('one vital strike',()=>both.every(c=>c.hits.length))
    assert.deepEqual(a.hits,b.hits)
    for(const c of both){
      assert.equal(c.hits.length,1)
      const h=c.hits[0]
      assert.deepEqual([h.id,h.weapon,h.part,h.damage,h.hpSeen,h.pose],[clerk,weapon,'head',100,0,'dead'])
      assert.equal(c.kills.filter(e=>e.id===clerk&&e.by===a.id).length,1)
      assert.equal(me(c).dispatch,0)
    }
    t.diagnostic('Both peers saw one '+(weapon?'baton':'fist')+' head contact and one death')
    for(const c of both)c.send({type:'quit'})
    await waitFor('both left',()=>both.every(c=>c.left))
  }
})

test('WS · sustained gunfire triggers a shared patrol response, excludes observers and ends after 8 s of silence',
  { timeout: 120000 }, async t => {
    const connect = await setup(t)
    const first = await connect('觀察甲')
    assert.ok(first.private && first.code)
    const shooter = await connect('射手', first.code)
    const second = await connect('觀察乙', first.code)
    const observers = [first, second], peers = [...observers, shooter]
    for (const c of peers) assert.equal(c.error, undefined)
    await waitFor('three players in one room', () => peers.every(c => c.online.length === 3))
    const actor = c => c.state.players.get(shooter.id)
    const shop = shooter.state.shops.get('forge')
    const dealer = c => c.state.npcs.get(shop.clerk)

    const p = actor(shooter)
    await hold(shooter,'approach the armoury',()=>({x:1,z:(-7.4-p.z)/2,sprint:p.x<27}),()=>p.x>30.15)
    await hold(shooter,'reach the dealer',()=>({x:(31-p.x)/1.5,z:-1}),()=>p.z<-12)
    shooter.send({type:'input'})
    const money = p.money
    shooter.send({ type:'act', action:'equip', value:3 })
    shooter.send({ type:'act', action:'drop' })
    await waitFor('discard old SMG',()=>peers.every(c=>!actor(c).inventory[3]))
    shooter.send({ type: 'act', action: 'buy', value: 3 })
    await waitFor('SMG purchased at counter', () => peers.every(c => actor(c).weapon === 3 && actor(c).money < money))

    for (const c of peers) c.onFrame = ({ tick, events }) => {
      if (events.some(e => e.type === 'shot' && e.id === shooter.id)) c.lastShot = tick
      for (const bystander of observers) {
        const b = c.state.players.get(bystander.id)
        if (!b || b.dispatch || b.wanted || b.hp !== 100) c.involved = bystander.id
      }
      if (!c.called && actor(c)?.dispatch > 0 && actor(c).wanted >= 4 && hasSiren(c)) {
        c.called = c.shots.filter(e => e.id === shooter.id && e.weapon === 3).length
      }
      if (c.called && !actor(c).dispatch && !hasSiren(c)) c.withdrawn ??= tick
    }
    const dx = dealer(shooter).x - p.x, dz = dealer(shooter).z - p.z
    await shootUntil(shooter, Math.atan2(dx, dz), Math.atan2(-.71, Math.hypot(dx, dz)),
      () => peers.every(c => dealer(c).hp === 0))
    for (const c of peers) {
      assert.ok(c.hits.filter(e => e.id === shop.clerk && e.by === shooter.id).length >= 6)
      assert.equal(c.called, undefined)
    }
    // A full SMG supply now empties before the 8 s dispatch threshold.
    await delay(4300)
    await shootUntil(shooter, 0, 1.3, () => peers.every(c => c.called), 'patrol sirens after sustained fire', 22000)
    await waitFor('police stand down', () => peers.every(c => c.withdrawn), 16000)
    for (const c of peers) {
      c.onFrame = null
      assert.ok(c.called >= 75)
      assert.equal(c.involved, undefined)
      assert.ok(actor(c).hp > 0)
      assert.ok(Math.abs(c.withdrawn - c.lastShot - 8 / stepSeconds) <= Math.ceil(1/(c.syncHz*stepSeconds)))
    }
    for (const c of peers) c.send({ type: 'quit' })
    t.diagnostic('3 peers saw patrol sirens at ' + shooter.called + ' shots and withdrawal ' +
      (shooter.withdrawn - shooter.lastShot) + ' ticks after the last shot')
  })

test('WS · shared store progress and reward, PvP, same-room player respawn', async t => {
  const connect = await setup(t)
  const a = await connect('甲')
  assert.equal(a.error, undefined)
  const b = await connect('乙', a.code)
  assert.equal(b.error, undefined)
  const peers = [a, b]
  const store = c => c.state.shops.get('ximen')
  const player = c => c.state.players.get(a.id)
  const target = c => c.state.players.get(b.id)
  const money = player(a).money
  a.send({ type: 'act', action: 'equip', value:2 })
  a.send({ type: 'input', z: -1, sprint: true })
  await waitFor('entered store', () => peers.every(c => player(c).z < -11.3 && !player(c).speed))
  a.send({ type: 'act', action: 'rob' })
  await waitFor('robbery in progress', () => peers.every(c => store(c).robber === a.id &&
    store(c).progress > 0 && c.state.npcs.get(store(c).clerk).action === 'scared'))
  await waitFor('reward and cooldown', () => peers.every(c => store(c).cooldown > 0 && player(c).wanted > 0))
  assert.ok(player(a).money > money)
  assert.equal(player(b).money, player(a).money)
  const dx = target(a).x - player(a).x, dz = target(a).z - player(a).z
  await shootUntil(a, Math.atan2(dx, dz), Math.atan2(-.38, Math.hypot(dx, dz)),
    () => peers.every(c => target(c).action === 'dead' && target(c).respawn > 0))
  for (const c of peers) {
    assert.equal(target(c).hp, 0)
    assert.ok(c.kills.some(e => e.by === a.id && e.id === b.id))
    assert.equal(target(c).wanted, 0)
  }
  await waitFor('same player respawned', () => peers.every(c => target(c).hp === 100 && target(c).protect > 0))
  for (const c of peers) c.send({ type: 'quit' })
})

test('WS · owner controls, team membership, shared pins, checkpoints, reconnect and cross-room progress',async t=>{
  const connect=await setup(t,true),cookie=await connect.cookie()
  const a=await connect('領隊',null,null,cookie),b=await connect('同行',a.code)
  const act=(c,action,value)=>c.send({type:'act',action,value})
  act(b,'lockRoom',true)
  act(a,'transfer',b.id)
  await waitFor('host transfer',()=>a.host===b.id&&b.host===b.id)
  act(b,'lockRoom',true)
  const both=fn=>[a,b].every(c=>fn(c.state.players.get(a.id),c.state.players.get(b.id)))
  act(b,'squad',true);act(a,'squad',true)
  act(a,'pin',{x:24,z:-61})
  await waitFor('party and marker',()=>both((x,y)=>x.team&&x.team===y?.team&&x.pin?.x===24))
  act(a,'pin',{x:720,z:-249,y:-4.2,delivery:'ignore'})
  await waitFor('basement marker',()=>both(x=>x.pin?.y===-4.2&&x.pin.x===720&&x.pin.z===-249&&!x.pin.delivery))
  act(a,'pin',{x:720,z:-249,y:0})
  await waitFor('same block, street marker',()=>both(x=>x.pin?.y===0))
  const denied=await connect('候補',a.code)
  assert.match(denied.error,/暫停/)
  act(a,'job',0)
  await waitFor('shared step',()=>both(x=>x.job?.index===1))
  act(b,'job',0)
  await waitFor('shared deadline',()=>both((x,y)=>x.job.until===y.job?.until))
  a.ws.close()
  await waitFor('member offline',()=>!b.state.players.has(a.id))
  const r=await connect('重連',a.code,a.resume,cookie)
  const p=r.state.players.get(r.id)
  assert.equal(p.team,'crew');assert.equal(p.job.index,1)
  r.send({type:'quit'})
  await waitFor('deposit',()=>r.left)
  const fresh=await connect('跨房',null,null,cookie)
  assert.equal(fresh.state.players.get(fresh.id).job.index,1)
  assert.ok(!fresh.state.players.get(fresh.id).team)
  for(const c of [fresh,b])c.send({type:'quit'})
  await waitFor('both final saves before closing storage',()=>fresh.left&&b.left)
})

test('WS · walk into the showroom, pay once, deliver to both clients and preserve title on reconnect',async t=>{
  const connect=await setup(t)
  const a=await connect('見證人'),b=await connect('車主',a.code)
  const buyer=c=>c.state.players.get(b.id)
  const car=c=>[...c.state.vehicles.values()].find(v=>v.owner===b.id)
  const send=()=> {
    const p=buyer(b)
    b.send({type:'input',x:((p.z>-12?22:24)-p.x)/2.8,z:-1,sprint:true})
  }
  const walk=setInterval(()=>b.send({type:'input',x:1}),75)
  try{
    await waitFor('pass the bench',()=>buyer(b).x>22)
  }finally{clearInterval(walk)}
  const walking=setInterval(send,75)
  try{
    send()
    await waitFor('sales desk',()=>buyer(b).z<-74,18000)
  }finally{
    clearInterval(walking)
    b.send({type:'input'})
  }
  const buy={type:'act',action:'buy',value:'sport'}
  b.send(buy);b.send(buy)
  await waitFor('owner and observer delivery',()=>[a,b].every(c=>car(c)&&buyer(c).garage.includes('sport')))
  for(const c of [a,b]){
    assert.equal(buyer(c).money,998900)
    assert.deepEqual(buyer(c).garage,['sport'])
    assert.equal(car(c).kind,'sport')
    assert.equal(car(c).id,car(a).id)
    assert.equal(car(c).z,-59.5)
    assert.equal([...c.state.vehicles.values()].filter(v=>v.owner===b.id).length,1)
  }
  b.ws.close()
  await waitFor('owner disconnect',()=>!buyer(a))
  const restored=await connect('車主',a.code,b.resume)
  assert.equal(restored.id,b.id)
  assert.deepEqual(buyer(restored).garage,['sport'])
  assert.equal(car(restored).id,car(a).id)
  assert.equal(buyer(restored).money,998900)
  t.diagnostic('Same delivery and title after two purchase requests and reconnect. 1000000 → 998900.')
  for(const c of [a,restored])c.send({type:'quit'})
})

test('WS · two peers see the same jab, cross, third blow and heavy finish with real HP loss', async t => {
  const connect=await setup(t),a=await connect('連擊甲'),b=await connect('連擊乙',a.code)
  const peers=[a,b],target=c=>c.state.players.get(b.id)
  connect.bare(b)
  b.send({type:'input',yaw:-Math.PI/2})
  a.send({type:'input',x:.32,yaw:Math.PI/2})
  await waitFor('melee range and protection expired',()=>peers.every(c=>
    target(c)?.protect===0&&c.state.players.get(a.id).x>16.7))
  // Three taps on the shooter's clock. Holding until the spectator sees
  // the third hit may start a fourth swing while their packet is in flight.
  const tap=heavy=>{
    a.send({type:'input',fire:!heavy,heavy,yaw:Math.PI/2})
    a.send({type:'input',yaw:Math.PI/2})
  }
  for(let i=0;i<3;i++){
    if(i)await delay(560) // past the 360 ms cooldown, inside the 850 ms combo
    tap(false)
  }
  await waitFor('three blows',()=>peers.every(c=>c.hits.length>=3))
  await delay(900)
  tap(true)
  await waitFor('survives first heavy',()=>peers.every(c=>c.hits.length>=4))
  await delay(900)
  tap(true)
  // At point blank range the forearm is between the fists and chest.
  await waitFor('second heavy',()=>peers.every(c=>c.hits.length>=5))
  await delay(900)
  tap(true)
  await waitFor('heavy finish',()=>peers.every(c=>c.kills.length>0))
  assert.deepEqual(a.hits,b.hits)
  for(const c of peers){
    assert.deepEqual(c.hits.map(e=>[e.id,e.damage,e.hpSeen,e.heavy,e.combo]),[
      [b.id,12,88,false,0],[b.id,12,76,false,1],[b.id,12,64,false,2],
      [b.id,22,42,true,0],[b.id,22,20,true,0],[b.id,20,0,true,0]])
    assert.ok(c.hits.every(e=>e.weapon===0&&e.part==='arm'&&e.point&&e.hp===e.hpSeen))
    assert.equal(c.kills.length,1)
    assert.equal(c.state.players.get(a.id).dispatch,0)
    assert.equal(target(c).action,'dead')
    c.send({type:'quit'})
  }
  t.diagnostic('Both players · '+a.hits.map(e=>'tick '+e.tick+' · '+e.damage+' damage -> '+e.hpSeen+' HP').join(', ')+' · no dispatch')
})

test('WS · two moving players, shared sedan, driver and passenger seat updates', async t => {
  const connect = await setup(t)
  const a = await connect('乘客')
  assert.equal(a.error, undefined)
  const b = await connect('駕駛', a.code)
  assert.equal(b.error, undefined)
  const peers = [a, b]
  a.send({ type: 'input', x: 1, z: .5 })
  b.send({ type: 'input', x: 1, z: 1 })
  await waitFor('near car', () => peers.every(c => peers.every((p, i) => {
    const player = c.state.players.get(p.id)
    return player && player.x > 17 + i * 2 && !player.speed
  })))
  b.send({ type: 'act', action: 'enter' })
  await waitFor('driver boarded', () => peers.every(c => c.state.players.get(b.id).vehicle))
  const id = a.state.players.get(b.id).vehicle
  const car = c => c.state.vehicles.get(id)
  const x = car(a).x
  assert.equal(car(a).kind, 'sedan')
  a.send({ type: 'act', action: 'enter', value: 'passenger' })
  await waitFor('shared seats', () => peers.every(c => c.state.players.get(a.id).vehicle === id))
  for (const c of peers) {
    assert.deepEqual(car(c).seats, [b.id, a.id])
    assert.equal(c.state.players.get(b.id).seat, 0)
    assert.equal(c.state.players.get(a.id).seat, 1)
  }
  b.send({ type: 'input', z: 1 })
  await waitFor('shared driving', () => peers.every(c => car(c).x > x + .2 && c.state.players.get(a.id).speed > 0))
  const before=target=>[target.hp,target.armor,target.money,target.wanted]
  const saved=before(a.state.players.get(b.id))
  b.ws.close()
  await waitFor('driver left room and car',()=>!a.state.players.has(b.id)&&car(a).seats[0]===null)
  assert.equal(car(a).seats[1],a.id)
  const restored=await connect('駕駛',a.code,b.resume)
  assert.equal(restored.id,b.id)
  assert.deepEqual(before(restored.state.players.get(b.id)),saved)
  assert.equal(restored.state.players.get(b.id).vehicle,null)
  assert.equal(car(restored).seats[0],null)
  for (const c of [a,restored]) c.send({ type: 'quit' })
})

// Follow the pavement to the next east-west block using only normal movement
// input. Slow on approach so the final stop is stable across packet cadences.
async function walkToApex(a,b,offset=0){
  const car=[...a.state.vehicles.values()].find(v=>v.kind==='apex'&&!v.seats[0]&&v.x===14&&v.z===42.65)
  assert.ok(car)
  const x=car.x+offset,z=car.z-2.75
  const waypoints=[[9.7,-7.6],[9.7,z],[x,z]]
  let done=false
  a.onFrame=()=>{
    if(done)return
    const p=a.state.players.get(a.id)
    const [tx,tz]=waypoints[0],dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz)
    if(d<.45){
      if(waypoints.length>1){waypoints.shift();return}
      done=true
      a.send({type:'input'})
    }else a.send({type:'input',x:dx/d,z:dz/d,sprint:d>2.5,crouch:d<1.5})
  }
  try{
    await waitFor('walk to parked apex',()=>done&&[a,b].every(c=>{
      const p=c.state.players.get(a.id)
      return !p.speed&&!p.crouch&&p.hp===100&&Math.hypot(p.x-x,p.z-z)<.8
    }),20000)
  }finally{
    a.onFrame=null
    a.send({type:'input'})
  }
  return car
}

test('WS · two clients see the same performance fleet, driver, acceleration and handbrake', async t => {
  const connect=await setup(t)
  const a=await connect('試駕'),b=await connect('觀眾',a.code)
  const peers=[a,b]
  for(const c of peers){
    const fleet=[...c.state.vehicles.values()]
    assert.equal(fleet.length,41)
    assert.equal(new Set(fleet.map(v=>v.kind)).size,11)
  }
  const car=await walkToApex(a,b)
  const id=car.id,start=car.x
  a.send({type:'act',action:'enter'})
  const both=check=>peers.every(c=>check(c.state.vehicles.get(id)))
  await waitFor('shared driver',()=>both(v=>v.seats[0]===a.id))
  a.send({type:'input',z:1})
  // Wait for a real acceleration snapshot on both peers. The safety timeout
  // releases the throttle even if one client stops receiving frames.
  try{await waitFor('shared acceleration',()=>both(v=>v.x>start+.15&&v.speed>2),900)}
  finally{a.send({type:'input',brake:true})}
  await waitFor('braked',()=>both(v=>v.speed===0))
  assert.ok(both(v=>v.x>start+.15&&v.hp===310&&v.seats[0]===a.id))
  assert.ok(peers.every(c=>!hasSiren(c)))
  for(const c of peers)c.send({type:'quit'})
})

test('WS · broken glass is identical for the shooter, witness and a late joiner',async t=>{
  const connect=await setup(t)
  const a=await connect('射手'),b=await connect('目擊者',a.code)
  const car=await walkToApex(a,b,2.5)
  const panes=[[],[]]
  for(const [i,c] of [a,b].entries())c.onFrame=m=>{
    for(const e of m.events)if(e.id===car.id&&e.type==='glass')panes[i].push({...e,tick:m.tick})
  }
  a.send({type:'act',action:'equip',value:2})
  await waitFor('pickup',()=>a.state.players.get(a.id).weapon===2)
  const p=a.state.players.get(a.id)
  // Same roof and pane-7 intersections as the original low coupe test,
  // expressed relative to the car for a shooter who walked up to the bay.
  const aim=(x,y,z)=>{
    const dx=car.x+x-p.x,dz=car.z+z-p.z
    return {type:'input',fire:true,aim:true,yaw:Math.atan2(dx,dz),pitch:Math.atan2(y-1.48,Math.hypot(dx,dz))}
  }
  a.send(aim(.245,1.083,-.535))
  a.send({type:'input'})
  await waitFor('roof shot',()=>[a,b].every(c=>c.shots.some(e=>e.id===a.id)))
  await delay(340)
  for(const c of [a,b])assert.equal(c.state.vehicles.get(car.id).hp,275)
  for(const list of panes)assert.equal(list.length,0)
  const fire=aim(.214,.89,-.851)
  const trigger=()=>{a.send(fire);a.send({type:'input'})}
  trigger()
  await waitFor('one pane on both clients',()=>panes.every(list=>list.length))
  assert.deepEqual(panes[0],panes[1])
  assert.equal(panes[0].length,1)
  const c=await connect('後進者',a.code)
  assert.equal(panes[0][0].pane,7)
  const mask=1<<panes[0][0].pane
  for(const client of [a,b,c])assert.equal(client.state.vehicles.get(car.id).broken,mask)
  await delay(340)
  trigger()
  await waitFor('repeat shot',()=>[a,b].every(c=>c.shots.filter(e=>e.id===a.id).length>=3))
  for(const list of panes)assert.equal(list.length,1)
  for(const client of [a,b,c])client.send({type:'quit'})
})

test('WS · airborne pistol shot, movement, dodge rejection and landing agree on both clients', async t => {
  const connect = await setup(t)
  const a = await connect('跳射甲')
  assert.equal(a.error, undefined)
  const b = await connect('觀察乙', a.code)
  assert.equal(b.error, undefined)
  const peers = [a, b], clerk = a.state.shops.get('ximen').clerk
  const actor = (c, id) => c.state.players.get(id)
  a.send({ type: 'act', action: 'equip', value:2 })
  await waitFor('both players and pistol', () => peers.every(c => actor(c, b.id) && actor(c, a.id)?.weapon === 2))
  const startZ = actor(a, a.id).z, startX = actor(a, b.id).x
  for (const c of peers) {
    c.flight = new Map(peers.map(p => [p.id, []]))
    c.onFrame = ({ tick, events }) => {
      for (const [id, rows] of c.flight) {
        const p = actor(c, id)
        // Capture the entire flight and first grounded sample by server tick, not arrival time.
        if (!p || (!p.airborne && !rows.at(-1)?.airborne)) continue
        const { x, y, z, vy, airborne, action, hp, stamina, ack } = p
        const shot = events.some(e => e.type === 'shot' && e.id === id && e.weapon === 2)
        rows.push({ tick, x, y, z, vy, airborne, action, hp, stamina, ack, shot, clerkHP: c.state.npcs.get(clerk).hp })
      }
      if (actor(c, b.id)?.action === 'dodge') c.dodged = true
    }
  }
  const aim = { type: 'input', yaw: Math.PI, pitch: -.15, z: -1, aim: true }
  a.send({ ...aim, jump: true, fire: true, seq: 1 })
  a.send({ ...aim, seq: 2 })
  b.send({ type: 'input', jump: true, x: 1, seq: 1 })
  // The unarmed observer has no shot cooldown. Mark the attempt with the next ordered input.
  await delay(170)
  b.send({ type: 'act', action: 'dodge' })
  b.send({ type: 'input', x: 1, seq: 2 })
  await waitFor('two landings on both clients', () => peers.every(c =>
    peers.every(p => c.flight.get(p.id).at(-1)?.airborne === false)))
  assert.deepEqual(a.flight, b.flight)
  for (const rows of a.flight.values()) {
    assert.ok(rows.some(r => r.airborne && r.vy > 0))
    assert.ok(rows.some(r => r.airborne && r.vy < 0))
    assert.ok(rows.slice(0, -1).every(r => r.y > 0 && r.airborne === true))
    assert.ok(rows.every(r => r.hp === 100 && r.stamina === undefined && r.action !== 'dodge'))
    const landed = rows.at(-1)
    assert.deepEqual([landed.y, landed.vy, landed.clerkHP], [0, 0, 65])
  }
  const shooter = a.flight.get(a.id), observer = a.flight.get(b.id)
  assert.ok(shooter.some(r => r.shot && r.airborne && r.action === 'shoot' && r.z < startZ && r.clerkHP === 65))
  assert.ok(observer.some(r => r.ack === 2 && r.airborne && r.x > startX))
  for (const c of peers) {
    assert.ok(!c.dodged)
    assert.ok(c.hits.some(h => h.by === a.id && h.id === clerk && h.hpSeen === 65))
  }
  b.send({ type: 'act', action: 'dodge' })
  await waitFor('same dodge accepted on the ground', () => peers.every(c => c.dodged))
  t.diagnostic('Both peers saw the jump shot, clerk HP 100 → 65 and zero vertical speed on landing')
  for (const c of peers) c.send({ type: 'quit' })
})

async function hold(a, label, controls, done, timeout = 9000) {
  const send = () => a.send({ type: 'input', ...controls() })
  const timer = setInterval(send, 100)
  try {
    send()
    await waitFor(label, done, timeout)
  } finally {
    clearInterval(timer)
  }
}

test('WS · electric pole impact, lateral skid and final tilt agree across two clients', async t => {
  const connect = await setup(t)
  const a = await connect('駕駛'), b = await connect('觀眾', a.code)
  const peers = [a, b]
  const driver = () => a.state.players.get(a.id)
  const patrol = [...a.state.vehicles.values()].find(v => v.kind === 'patrol' && v.x === -5.3 && v.z === -28)
  assert.ok(patrol)
  const vehicle = c => c.state.vehicles.get(patrol.id)
  for (const c of peers) {
    c.impacts = []
    c.skids = new Map()
    c.onFrame = ({ tick, events }) => {
      const v = vehicle(c)
      for (const e of events) if (e.type === 'pole' && e.id === v.id) c.impacts.push({ tick, ...e })
      if (v.seats[0] === a.id && v.braking && v.slip > .35 && Math.abs(v.lateral) > 1) {
        c.skids.set(tick, [v.speed, v.lateral, v.spin, v.steer, v.slip])
      }
    }
  }
  // Run along the pavement to the unoccupied patrol car, then reverse with
  // a shallow right turn into the pole. Full lock now circles past it. No test-only spawning or server controls.
  await hold(a, 'crossing', () => ({ x: -1, z: -.04, sprint: true }), () => driver().x < -6.4)
  await hold(a, 'patrol car', () => ({ x: (-7.1 - driver().x) / 5, z: -1, sprint: true }), () => driver().z < -26)
  a.send({ type: 'input' })
  a.send({ type: 'act', action: 'enter' })
  await waitFor('shared driver', () => peers.every(c => vehicle(c).seats[0] === a.id))
  await hold(a, 'pole strike', () => ({ x: .55, z: -1 }), () => a.impacts.length)
  // Continue through the impact, then brake with lateral momentum.
  await hold(a, 'skid approach', () => ({ z:1 }), () => vehicle(a).speed > 12)
  await hold(a, 'initiate turn', () => ({z:1,x:1}), () => Math.abs(vehicle(a).lateral)>.6, 1600)
  await hold(a, 'handbrake', () => ({ x: 1, brake: true }), () => peers.every(c => vehicle(c).speed === 0))
  a.send({ type: 'input' })
  const horizontal = Math.round(Math.PI / 2 * 1000) / 1000
  await waitFor('fallen pole', () => peers.every(c => c.state.poles.get(a.impacts[0].pole)?.tilt === horizontal))
  assert.deepEqual(a.impacts, b.impacts)
  assert.equal(a.impacts.length, 1)
  const hit = a.impacts[0]
  assert.deepEqual([hit.x, hit.y, hit.z], [-6.86, 0, -34])
  assert.ok(a.skids.size > 0)
  assert.deepEqual(a.skids, b.skids)
  const fallen = peers.map(c => c.state.poles.get(hit.pole))
  assert.equal(fallen[0].fallYaw, fallen[1].fallYaw)
  assert.ok(fallen.every(f => f.respawn > 0 && f.respawn < 30))
  assert.ok(peers.every(c => vehicle(c).hp < 350 && !vehicle(c).roll))
  t.diagnostic('Both clients saw pole ' + hit.pole + ' fall at tick ' + hit.tick + ' and ' + a.skids.size + ' matching skid frames')
  for (const c of peers) c.send({ type: 'quit' })
})

test('WS · walk to the airfield, fly, lose and reacquire lock, then verify the same missile and damage', async t => {
  const connect = await setup(t)
  const a = await connect('飛行員'), b = await connect('塔台', a.code)
  const peers = [a,b]
  const pilot = () => a.state.players.get(a.id)
  const byKind = (c,kind) => [...c.state.craft.values()].find(v => v.kind === kind)
  const bike = c => byKind(c,'hoverbike'), target = c => byKind(c,'heli')
  const hp = target(a).hp
  for (const c of peers) {
    c.flight = []
    c.path = new Map()
    c.onFrame = ({ tick, events }) => {
      for (const e of events) if (e.by === a.id && ['lost','locked','launch','burst'].includes(e.type)) {
        c.flight.push({tick,...e})
      }
      for (const g of c.state.projectiles.values()) if (g.kind === 'bolt') c.path.set(tick,[g.id,g.x,g.y,g.z])
    }
  }
  await hold(a, 'crossing', () => ({ x:-1, sprint:true }), () => pilot().x < .5)
  await hold(a, 'airfield', () => ({ x:-pilot().x/3, z:1, sprint:true }), () => pilot().z > 113, 32000)
  a.send({type:'input'})
  a.send({type:'act',action:'enter'})
  await waitFor('pilot', () => peers.every(c => bike(c).seats[0] === a.id))
  await hold(a, 'climb', () => ({ jump:true, x:-1 }), () => bike(a).y > 3)
  await hold(a, 'level flight', () => ({}), () => peers.every(c => !bike(c).grounded && !bike(c).vy))
  // The second guest must actually board. An empty helicopter is not a target.
  const tower=()=>b.state.players.get(b.id)
  const axis=d=>Math.max(-1,Math.min(1,d/2))
  for(const [x,z] of [[17,0],[0,0],[0,105],[48,105],[48,120],[58,120]]){
    await hold(b,'walk to helicopter '+x+','+z,()=>({x:axis(x-tower().x),z:axis(z-tower().z),sprint:true}),
      ()=>Math.hypot(x-tower().x,z-tower().z)<.48,32000)
  }
  b.send({type:'input'})
  b.send({type:'act',action:'enter'})
  await waitFor('tower boarded',()=>peers.every(c=>target(c).seats[0]===b.id))
  const aim = { coax:true, yaw:1.505, pitch:-Math.atan(bike(a).y/61) }
  await hold(a, 'begin lock', () => aim, () => bike(a).target === target(a).id && bike(a).lock > .16)
  await hold(a, 'lost lock', () => ({}), () => peers.every(c => c.flight.some(e => e.type === 'lost')))
  await hold(a, 'reacquired', () => aim, () => peers.every(c => bike(c).lock === 1))
  await hold(a, 'launch', () => ({...aim, fire:true}), () => bike(a).gunWait > 0)
  a.send({type:'input'})
  await waitFor('shared impact', () => peers.every(c => target(c).hp < hp))
  assert.deepEqual(a.flight, b.flight)
  // A held trigger may begin a new partial lock before the release arrives.
  const events=a.flight.map(e=>e.type)
  // At 85 ms the first lock can complete before the release packet arrives.
  assert.match(events.join(','),/^(locked,)?lost,locked,launch,((locked,)?lost,)?burst$/)
  const launch=a.flight.find(e=>e.type==='launch')
  assert.ok(a.flight.every(e => e.target === target(a).id))
  assert.equal(launch.projectile, a.flight.at(-1).projectile)
  assert.ok(a.path.size > 5 && [...a.path.values()].every(p => p[0] === launch.projectile))
  assert.deepEqual(a.path,b.path)
  assert.ok(peers.every(c => target(c).hp === hp - 100))
  await hold(a,'landing', () => ({crouch:true}), () => peers.every(c => bike(c).grounded))
  t.diagnostic('Both peers tracked '+a.path.size+' matching projectile frames, impact tick '+a.flight.at(-1).tick+' HP '+hp+' -> '+target(a).hp)
  for (const c of peers) c.send({type:'quit'})
})

test('WS · a second tab cannot hand the owner equipment purchased with its guest balance',async t=>{
  const connect=await setup(t,true)
  const cookie=await connect.cookie()
  const owner=await connect('個人',null,null,cookie),guest=await connect('訪客',owner.code,null,cookie)
  assert.ok(owner.profile&&!guest.profile)
  const peers=[owner,guest],actor=c=>c.state.players.get(guest.id)
  const act=(action,value)=>guest.send({type:'act',action,value})
  for(const k of [6,8]){act('equip',k);act('drop')}
  await waitFor('guest cleared both slots',()=>peers.every(c=>actor(c)&&!actor(c).inventory[6]&&!actor(c).inventory[8]))
  await hold(guest,'reach forge',()=>({x:(31-actor(guest).x)/2,z:actor(guest).x>29?-1:0}),()=>actor(guest).z<-11.7)
  guest.send({type:'input'})
  act('buy',6);act('buy','ammo');act('drop')
  act('buy',8);act('drop')
  const purchases=c=>[...c.state.items.values()].filter(item=>item.z< -11&&Math.abs(item.x-31)<2)
  await waitFor('both paid drops',()=>peers.every(c=>actor(c).money===998470&&purchases(c).length===2))
  for(const c of peers){
    assert.equal(c.state.players.get(owner.id).money,1_000_000)
    assert.deepEqual(purchases(c).map(i=>[i.weapon,i.count,i.bound]),[[6,undefined,guest.id],[8,3,guest.id]])
  }
  act('use');act('use')
  await waitFor('only guest reclaimed both',()=>peers.every(c=>actor(c).inventory[6]?.reserve===20&&throwCount(actor(c),8)===3))
  for(const c of peers)c.send({type:'quit'})
  await waitFor('release profile before closing storage',()=>peers.every(c=>c.left))
  t.diagnostic('Guest purchases 1,100 + 70 + 360. Both peers observed the same owner restrictions and recovery.')
})

test('WS · browser identities, concurrent tab, throw, shop, stale receipt, disconnect and another room',async t=>{
  const connect=await setup(t,true)
  const cookie=await connect.cookie(),other=await connect.cookie()
  assert.notEqual(cookie,other)
  const a=await connect('投擲',null,null,cookie)
  assert.equal(a.profile,true,a.error)
  const b=await connect('觀察',a.code,null,cookie)
  assert.equal(b.profile,false)
  const peers=[a,b]
  const p=c=>c.state.players.get(a.id)
  const count=c=>throwCount(p(c),8)
  for(const c of peers){
    c.fx=[]
    c.onFrame=({tick,events})=>{
      for(const e of events)if(e.weapon===8&&e.id===a.id)c.fx.push({tick,...e})
    }
  }
  await waitFor('new players full',()=>peers.every(c=>p(c)&&count(c)===30&&p(c).money===1_000_000))
  a.send({type:'act',action:'equip',value:8})
  a.send({type:'act',action:'drop'})
  await waitFor('entire stack dropped',()=>peers.every(c=>!p(c).inventory[8]))
  await hold(a,'grenade pickup',()=>({x:1,z:(-9-p(a).z)/2}),()=>p(a).x>=25.4)
  a.send({type:'input'})
  a.send({type:'act',action:'use'})
  await waitFor('stack three',()=>peers.every(c=>count(c)===3))
  const aim={type:'input',aim:true,yaw:0,pitch:.12}
  await hold(a,'prime',()=>aim,()=>peers.every(c=>p(c).primed))
  a.send({type:'input'})
  await waitFor('cancel',()=>peers.every(c=>!p(c).primed))
  assert.equal(count(a),3)
  const old=a.receipt
  assert.ok(old)
  await hold(a,'single detonation',()=>({...aim,fire:true}),()=>peers.every(c=>c.fx.some(e=>e.type==='boom')))
  a.send({type:'input'})
  assert.deepEqual(a.fx,b.fx)
  assert.equal(a.fx.filter(e=>e.type==='shot').length,1)
  assert.equal(a.fx.filter(e=>e.type==='boom').length,1)
  assert.ok(a.fx.some(e=>e.type==='bounce'))
  assert.equal(count(b),2)
  await hold(a,'arms counter',()=>({x:(31-p(a).x)/2,z:p(a).x>29?-1:0}),()=>p(a).z<-11.7)
  a.send({type:'input'})
  await waitFor('clerk back from cover',()=>peers.every(c=>!c.state.shops.get('forge').paused),9500)
  const purchase={type:'act',action:'buy',value:8,order:1}
  a.send(purchase)
  a.send(purchase)
  await waitFor('paid stack',()=>peers.every(c=>count(c)===5&&p(c).money===999640))
  const quit=async c=>{c.send({type:'quit'});await waitFor('quit ack',()=>c.left)}
  await quit(a)
  await quit(b)
  const stranger=await connect('投擲',null,null,other,a.receipt)
  const mine=c=>c.state.players.get(c.id)
  assert.equal(mine(stranger).money,1_000_000)
  assert.equal(throwCount(mine(stranger),8),30)
  await quit(stranger)
  const changed=await connect('改名',null,null,cookie,old)
  assert.notEqual(a.code,changed.code)
  assert.equal(changed.profile,true)
  assert.equal(mine(changed).money,999640)
  assert.equal(throwCount(mine(changed),8),5)
  assert.equal(mine(changed).inventory[2].ammo,12)
  changed.send({type:'input',fire:true,aim:true,yaw:0,pitch:.22})
  await waitFor('four',()=>throwCount(mine(changed),8)===4)
  changed.ws.terminate()
  const again=await connect('重開',null,null,cookie,old)
  assert.equal(again.profile,true)
  assert.equal(throwCount(mine(again),8),4)
  assert.equal(mine(again).money,999640)
  await quit(again)
  await delay(2150)
  const late=await connect('重返舊房',changed.code)
  assert.equal(late.state.projectiles.size,0,'a vacated room must not freeze an armed fuse')
  await quit(late)
  const rollback=await connect('舊分頁',changed.code,changed.resume,cookie,old)
  assert.ok(rollback.error)
  t.diagnostic('Same shot, '+a.fx.filter(e=>e.type==='bounce').length+' bounces and blast. 3 -> 2 -> 5 -> 4. 1000000 -> 999640; guest isolated and stale reconnect refused.')
})
