import test from 'node:test'
import assert from 'node:assert/strict'
import { maxRewind } from '../lag.js'
import { isLauncher, weapons } from '../public/arsenal.js'
import { measure } from '../tools/arsenal-latency.js'

const {summary,rows,rounds,exchanges}=measure()
const tag=r=>[r.mode,r.ms,r.peer,r.fps,r.jitter,r.late].join('/')

test('Aimed click followed by a same-tick flick costs one round, one trace and at most one actual hit',()=>{
  assert.equal(rows.length,156)
  for(const r of rows){
    assert.ok(r.predicted&&r.accepted&&!r.duplicate,tag(r))
    assert.deepEqual([r.rayCount,r.debit,r.pending],[1,1,0],tag(r))
    assert.ok(r.hits===0||r.hits===1,tag(r))
    assert.equal(r.damage,r.hits?{arm:25,belly:39,chest:34}[r.part]:0,tag(r))
    assert.notEqual(r.part,'head','forged region '+tag(r))
    assert.ok(r.queueMs>=0&&r.queueMs<=33.34,tag(r))
    assert.ok(r.processedMs<=r.reportMs&&r.processedMs<=r.peerMs,tag(r))
    assert.ok(r.rewindMs>0&&r.rewindMs<=maxRewind*1000,tag(r))
  }
})

test('World vs first-person sight at 20–200ms, including reversals, jumping, crouch and a moving shooter',()=>{
  for(const group of [summary.normal,summary.jitter]){
    assert.equal(group.count,48)
    assert.equal(group.onTarget,36)
    assert.equal(group.mismatches,0)
    assert.ok(group.liveMismatches>0)
  }
  for(const r of rows.filter(r=>r.mode==='strafe'&&r.hz===30)){
    assert.ok(r.targetOffset>.4&&r.shooterOffset>0,tag(r))
    assert.ok(r.screen&&r.hits,tag(r))
  }
})

test('RTT is measured per shooter, a long-hidden target stays safe even on a deliberately delayed click',()=>{
  assert.equal(maxRewind,.25)
  assert.equal(summary.asymmetric.mismatches,0)
  for(const r of rows.filter(r=>r.ms!==r.peer)){
    assert.equal(r.rewindMs,r.ms+50,tag(r))
  }
  for(const r of rows.filter(r=>r.mode==='covered'||r.mode==='opening')){
    assert.equal(r.hits,0,tag(r))
    assert.equal(r.screen,false,tag(r))
  }
  assert.ok(rows.some(r=>r.mode==='closing'&&r.hits&&!r.live))
  for(const r of rows.filter(r=>r.late)){
    assert.equal(r.screen,true,tag(r))
    assert.ok(r.processedMs>maxRewind*1000,tag(r))
    assert.equal(r.hits,0,tag(r))
  }
})

test('15 Hz, 15 fps and variable delivery keep the 250 ms cap and never turn occlusion into an award',()=>{
  const slow=rows.filter(r=>r.fps===15)
  assert.equal(slow.length,48)
  for(const r of slow){
    if(r.screen!==!!r.hits){
      // With the limit reached a moving target can outrun the displayed
      // pose. Do not turn those bounded misses into stale hits through cover.
      assert.ok(r.screen&&r.ms===200&&r.rewindMs===250&&!r.hits,tag(r))
    }
  }
  assert.ok(summary.jitterLowFps.mismatches<=2)
})

test('A simultaneous two-player exchange works in either order on asymmetric links',()=>{
  for(const {ms,peer,rounds,damage,debits} of exchanges){
    assert.deepEqual(debits,[1,1])
    assert.deepEqual(damage.slice().sort(),[['a',34],['b',34]])
    assert.deepEqual(rounds.slice().sort(),[['a',Math.ceil(ms*.015)],['b',Math.ceil(peer*.015)]])
  }
})

test('First firearm cues, Gatling startup, single pellet settlement and projectile impacts have distinct clocks',()=>{
  assert.equal(rounds.length,17)
  for(const r of rounds){
    assert.equal(r.debit,1,r.weapon)
    assert.equal(r.hitCount,1,r.weapon)
    if(r.k!==8){
      assert.ok(r.cueSound&&r.confirmed,r.weapon)
      assert.equal(r.cueMs,r.k===19?450:0,r.weapon)
    }else assert.equal(r.cueMs,null)
    assert.equal(r.launch,r.k===19?14:1,r.weapon)
    if(isLauncher(r.k)||r.k===8){
      assert.equal(r.traces,0)
      assert.ok(r.impact>r.launch)
      assert.equal(r.blast,r.impact)
      if(r.k!==20)assert.equal(r.blast,Math.round(weapons[r.k].fuse*30))
    }else{
      assert.equal(r.traces,1,r.weapon)
      assert.equal(r.pellets,r.k===4?7:weapons[r.k].pellets??1,r.weapon)
      assert.equal(r.impact,r.launch,r.weapon)
    }
  }
  assert.ok(rounds.find(r=>r.k===19).spin)
})
