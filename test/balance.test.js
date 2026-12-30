import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../sim.js'
import {accounts} from '../profiles.js'
import {pvp,falloff,rangeBands,pvpDamage,mitigate} from '../public/balance.js'
import {weapons,canSupply} from '../public/rules.js'
import {stepSeconds as dt,unpack} from '../public/sync.js'

const approved=[[32,16,12],[65,34,25],[85,34,25],[38,24,17],[24,16,12],[108,36,27],[150,90,70],
  null,null,[82,43,32],[50,24,18],[99,48,36],[75,30,22],[44,27,20],[20,13,10],
  [88,30,23],[119,44,33],[175,98,74],[117,63,47],[21,12,9]]
const bands=[null,null,[12,32,128,.85,.6],[9,24,108,.75,.4],[5,13,60,.45,.06],[24,54,180,.95,.8],[50,100,1720,1,.95],
  null,null,null,null,[13,35,148,.89,.65],[10,26,104,.8,.48],[10,32,126,.81,.45],[4,12,52,.4,.05],
  [19,45,164,.92,.73],[31,68,218,.97,.86],[60,144,2080,1,.96],[35,78,1450,.96,.85],[14,42,168,.84,.35]]
const rounds=[7,3,3,5,1,3,2],intervals=[Math.ceil(.36/dt),Math.ceil(.52/dt),4,2,12,4,20]
function room(){
  const w=new World(),p=w.add('p','阿明'),q=w.add('q','阿明')
  Object.assign(p,{x:-74,z:139,y:0,number:1,protect:0,yaw:Math.PI/2})
  Object.assign(q,{x:-72.7,z:139,y:0,number:2,protect:0,yaw:-Math.PI/2})
  w.npcs=[];w.vehicles=[];w.craft=[];w.shops=[];w.actors=[p,q]
  return {w,p,q}
}

// Fix the surface at a precise range, including fractions of a millimetre
// either side of a band. The real ray against meshes is covered in vitals.
function rangeTest(k,part,metres,kit=false,limit=1){
  const {w,p,q}=room()
  if(!kit)Object.assign(q,{armor:0,helmet:0})
  w.act('p','equip',k)
  const end={x:p.x+metres,y:1.48,z:p.z}
  let pellets=0
  w.trace=()=>({end,target:q,part:typeof part==='string'?part:part[pellets++%7]})
  const hits=[],shots=[],kills=[]
  for(let tick=0;tick<600&&q.hp&&shots.length<limit;tick++){
    if(!(tick%2))w.input('p',{fire:true,aim:true,yaw:p.yaw})
    w.step(dt)
    for(const e of w.snapshot().events){
      if(e.type==='shot'&&e.first)shots.push(tick)
      if(e.type==='hit')hits.push({...e,tick})
      if(e.type==='kill')kills.push(e)
    }
  }
  return {w,p,q,hits,shots,kills}
}

test('agreed PvP values, distance limits and continuous falloff at every breakpoint',()=>{
  assert.deepEqual(pvp,approved)
  assert.deepEqual(rangeBands,bands)
  for(let k=0;k<approved.length;k++){
    if(k===7||k===8)continue
    const [head,chest,arm]=approved[k]
    for(const [zone,expected] of Object.entries({head,neck:chest*1.5,chest,belly:chest*1.15,arm,thigh:arm,shin:chest*.65,foot:chest*.5})){
      assert.equal(pvpDamage(k,zone,1),expected)
      if([0,1,9,10].includes(k))continue
      const [near,mid,far,b,c]=bands[k]
      assert.equal(far,weapons[k].range)
      for(const [d,scale] of [[near,1],[(near+mid)/2,(1+b)/2],[mid,b],[(mid+far)/2,(b+c)/2],[far,c]]){
        assert.ok(Math.abs(pvpDamage(k,zone,d)-expected*scale)<1e-8)
        assert.ok(Math.abs(falloff(k,d-.0001)-scale)<.0001)
        if(d!==far)assert.ok(Math.abs(falloff(k,d+.0001)-scale)<.0001)
      }
      assert.equal(falloff(k,far+.001),0)
    }
    for(let d=0;d<weapons[k].range;d+=.1)assert.ok(falloff(k,d+.1)<=falloff(k,d)+1e-8)
  }
})

for(let k=0;k<7;k++) test('PvP matrix and timed fire · '+weapons[k].name,t=>{
  const close=rangeTest(k,'chest',1,false,10)
  assert.equal(close.shots.length,rounds[k])
  assert.equal(close.kills.length,1)
  assert.equal(close.kills[0].taken,100)
  assert.equal(close.kills[0].dealt,0)
  assert.equal(close.kills[0].victim,'阿明 #2')
  assert.equal(close.kills[0].attacker,'阿明 #1')
  for(const zone of ['head','neck','chest','belly','arm','thigh','shin','foot']){
    for(const kit of [false,true]){
      const {q,hits,kills}=rangeTest(k,zone,1,kit)
      assert.equal(hits.length,1)
      const raw=pvpDamage(k,zone,1)*(k===4?7:1)
      const loss=Math.round(raw*(!kit?1:zone==='head'?.8:['chest','belly'].includes(zone)?.75:1))
      assert.equal(q.hp,Math.max(0,100-loss),zone)
      assert.equal(hits[0].absorbed,Math.round(raw)-loss)
      assert.equal(kills.length,Number(!q.hp))
    }
  }
  const protectedBody=rangeTest(k,'chest',1,true,12)
  assert.equal(protectedBody.kills.length,1)
  const far=k<2?null:rangeTest(k,'chest',weapons[k].range-.01,false,32)
  if(far)assert.equal(far.kills.length,1)
  const sequence=close.shots.length>1?close.shots:protectedBody.shots
  const cadence=sequence[1]-sequence[0]
  assert.equal(cadence,intervals[k])
  // Timed from first to final contact. Winding up a melee blow is separate.
  const data=r=>[r.hits.length,r.hits[0].damage,Math.round((r.hits.at(-1).tick-r.hits[0].tick)*1000*dt)]
  const expectedMid=k===4?.45:bands[k]?.[3]
  const mid=k<2?null:rangeTest(k,'chest',bands[k][1],false,24)
  if(mid)assert.equal(mid.hits[0].damage,Math.min(100,Math.round(approved[k][1]*(k===4?7:1)*expectedMid)))
  t.diagnostic(JSON.stringify({k,ticks:cadence,rpm:Math.round(1800/cadence),close:data(close),vest:data(protectedBody),mid:mid&&data(mid),far:far&&data(far)}))
})

test('unmodified runway rays, default punches and held aimed fire hit a standing chest',t=>{
  // Keep every pellet within the torso at point blank range, even at full spread.
  for(let k=0;k<7;k++){
    const {w,p,q}=room()
    q.armor=q.helmet=0
    q.x=p.x+(k<2?1.35:k===4?1.55:3.2)
    w.act(p.id,'equip',k)
    const hits=[]
    for(let tick=0;tick<200&&q.hp;tick++){
      w.input('p',{fire:true,aim:k>=2,yaw:p.yaw,pitch:Math.atan2(1.20-1.48,q.x-p.x)})
      w.step(dt)
      for(const e of w.snapshot().events)if(e.type==='hit')hits.push([tick,e.part,e.damage])
    }
    assert.equal(hits.length,rounds[k],JSON.stringify(hits))
    assert.equal(q.hp,0)
    assert.ok(hits.every(e=>e[1]==='chest'))
    t.diagnostic('runway '+k+' '+JSON.stringify(hits))
  }
})

for(const [k,damage] of [[3,38],[13,44]])test('SMG '+k+' needs three close headshots against full health and cannot one-shot an NPC',()=>{
  const {hits,kills}=rangeTest(k,'head',1,false,3)
  assert.deepEqual(hits.map(hit=>hit.damage),[damage,damage,100-2*damage])
  assert.equal(kills.length,1)
  const {w}=room()
  const npc={role:'ped',hp:100}
  assert.equal(w.directDamage(npc,'head',k,1),damage)
  assert.equal(w.directDamage(npc,'head',k,1),w.directDamage({...npc,hp:5},'head',k,1))
})
test('helmet only protects head, cracked gear stops at remaining durability, no duplicate shield',()=>{
  const {q,hits}=rangeTest(5,'head',1,true)
  assert.deepEqual([q.hp,q.armor,q.helmet,hits[0].absorbed],[14,100,28,22])
  assert.equal(rangeTest(6,'head',1,true).q.hp,0)
  const {w,p,q:target}=room()
  target.armor=2;target.helmet=1
  w.hurt(target,34,p,0,{part:'chest',weapon:2})
  w.hurt(target,48,p,0,{part:'head',weapon:3})
  w.hurt(target,12,p,0,{part:'arm',weapon:0})
  const e=w.events.filter(x=>x.type==='hit')
  assert.deepEqual(e.map(x=>[x.damage,x.absorbed,x.vestBroken,x.helmetBroken]),
    [[32,2,true,false],[47,1,false,true],[12,0,false,false]])
  assert.equal(target.hp,9)
  assert.equal(new Set(e.map(x=>x.seq)).size,3)
  for(let n=0;n<132;n++){
    const head=n*.725,torso=(131-n)*.639
    const m=mitigate({armor:5,helmet:7},head+torso,head,torso)
    assert.equal(m.helmetLoss+m.vestLoss+m.damage,Math.round(head+torso))
    assert.ok(m.helmetLoss>=0&&m.helmetLoss<=7&&m.vestLoss>=0&&m.vestLoss<=5)
  }
})

test('mixed pellets charge only the intended armour pools and cause one hit and one death',()=>{
  const r=rangeTest(4,['chest','head','arm','neck','chest','head','thigh'],1,true)
  assert.deepEqual([r.hits.length,r.kills.length,r.hits[0].part,r.hits[0].damage],[1,1,'head',100])
  assert.equal(r.q.helmet,40)
  assert.equal(r.q.armor,92)
  assert.equal(r.q.death.part,'head')
  assert.equal(r.q.death.distance,1)
})

test('helmet shop, full cap and signed cross-room save keep vest and head separate',async t=>{
  const w=new World(),p=w.add('p','甲')
  const shop=w.shops.find(s=>s.id==='forge')
  assert.deepEqual([p.armor,p.helmet],[100,50])
  Object.assign(p,{x:shop.x,z:shop.z+2,armor:0,helmet:0})
  w.act('p','buy','helmet');w.act('p','buy','helmet')
  assert.equal(canSupply(p,'helmet'),false)
  assert.deepEqual([p.money,p.helmet,p.armor],[999850,50,0])
  w.act('p','buy','armor')
  assert.deepEqual([p.money,p.helmet,p.armor],[999670,50,100])
  p.protect=0
  w.hurt(p,108,null,0,{weapon:5,part:'head'})
  const db=await accounts({file:':memory:'})
  t.after(db.close)
  const receipt=await (await db.open('qa')).save(p,true)
  const lease=await db.open('qa',receipt),q=new World().add('q','乙')
  lease.restore(q);await lease.release()
  assert.deepEqual([q.money,q.helmet,q.armor],[999670,28,100])
  w.hurt(p,90,null,0,{weapon:6,part:'chest'})
  assert.equal(p.hp,0)
  await (await db.open('qa')).save(p,true)
  const after=await db.open('qa',receipt)
  after.restore(q);await after.release()
  assert.deepEqual([q.money,q.helmet,q.armor],[999670,0,0])
})

test('kill records persist for reconnect, count only actual damage, and expire at respawn',()=>{
  const {w,p,q}=room()
  p.armor=0
  w.hurt(p,34,q,0,{weapon:2,part:'chest'})
  w.hurt(q,85,p,0,{weapon:2,part:'head'})
  w.hurt(q,85,p,0,{weapon:2,part:'head'})
  const death=q.death
  assert.deepEqual([death.killerHp,death.dealt,death.taken,death.streak],[66,34,100,1])
  const frame=w.snapshot()
  for(const replica of [{},{}])assert.deepEqual(unpack(JSON.parse(JSON.stringify({...frame,full:true})),replica).players.get('q').death,JSON.parse(JSON.stringify(death)))
  w.restore(w.disconnect('q'))
  assert.deepEqual(q.death,death)
  for(let i=0;i<121;i++)w.step(dt)
  assert.equal(q.death,null)
  assert.ok(q.protect>0)
  assert.equal(p._.taken.get(q),undefined)
  for(const [id,expected,time] of [['r',2,4.2],['s',3,7],['u',1,13]]){
    const a=w.add(id,id);a.protect=a.helmet=0
    w.time=time;w.hurt(a,120,p,0,{weapon:5,part:'head'})
    assert.equal(a.death.streak,expected)
  }
})

test('same-frame trades, environment, suicide and disconnected projectiles have distinct records',()=>{
  const {w,p,q}=room()
  w.hurt(p,101,q,0,{blast:8})
  w.hurt(q,101,p,0,{blast:8})
  assert.equal(p.death.killerHp,0)
  assert.equal(q.death.killerHp,0)
  assert.equal(p.death.dealt,100)
  assert.equal(q.death.dealt,100)
  assert.equal(q.death.weapon,8)
  assert.equal(q.death.streak,0)
  const fall=w.add('f','甲');fall.protect=0
  w.hurt(fall,120,null,0,{cause:'fall'})
  assert.equal(fall.death.attacker,'環境')
  assert.equal(fall.death.streak,0)
  const own=w.add('s','自己');own.protect=0
  w.hurt(own,120,own,0,{blast:7})
  assert.equal(own.death.by,own.id)
  assert.equal(own.death.killerHp,null)
  const left=w.add('l','離線'),victim=w.add('v','乙')
  victim.protect=0
  w.disconnect(left.id)
  w.hurt(victim,120,left,0,{blast:8})
  assert.equal(victim.death.attacker,'離線')
  assert.equal(victim.death.streak,0)
})
