import test from 'node:test'
import assert from 'node:assert/strict'
import {recordNpcs, verifyNpcs} from '../bench/npcs.js'

function observed() {
  const history = [], peers = Array.from({length:8}, (_,index)=>({index, npcHistory:[]}))
  for (const [tick,ids,total] of [[2,[1,2],3],[4,[1,2],3],[6,[2,3,4],4],[8,[2,4],4]]) {
    recordNpcs(history, tick, new Set(ids), total)
    for (const p of peers) {
      if (!p.index && (tick===2 || tick===8)) continue
      recordNpcs(p.npcHistory, tick, new Set([...ids].reverse()))
    }
  }
  return {history,peers}
}

test('NPC verification accepts changing visibility, ID order and staggered sampling edges',()=>{
  const {history,peers}=observed()
  assert.equal(history.length,3)
  assert.deepEqual(verifyNpcs(history,peers,4,6),{
    world:{min:3,max:4},synced:{min:2,max:3},framesVerified:30,sharedTicks:2
  })
})

test('NPC verification rejects an equal-size wrong roster and missing common frames',()=>{
  const {history,peers}=observed()
  const ticks=peers[0].npcHistory
  const ids=ticks[0].ids
  ticks[0].ids=[1,3]
  assert.throws(()=>verifyNpcs(history,peers,4,6),/roster mismatch/)
  ticks[0].ids=ids
  assert.throws(()=>recordNpcs(ticks,6,new Set(ids)),/out-of-order/)
  ticks.pop()
  assert.throws(()=>verifyNpcs(history,peers,4,6),/Missing NPC frame/)
})
