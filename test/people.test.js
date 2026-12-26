import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {person} from '../public/people.js'
import {strikePeak} from '../public/feedback.js'

function player(){
  const m=person({id:'p1'})
  return (action,age,changes={})=>{
    const s={hp:100,speed:0,pitch:0,yaw:0,weapon:0,action,age,...changes}
    m.rotation.y=s.yaw
    m.userData.update(s,age,1/60)
    m.updateMatrixWorld()
    const at=(key,z=0)=>m.getObjectByName(key).localToWorld(new Vector3(0,0,z))
    return {left:at('leftFist'),right:at('rightFist'),head:at('head'),tip:at('held',.585)}
  }
}

test('jab, cross and finishing swing alternate, reach forward and recover',()=>{
  const pose=player(),rest=pose('idle',0)
  const peaks=[0,1,2].map(combo=>pose('punch',strikePeak(0,false,combo),{combo}))
  for(const [i,p] of peaks.entries()){
    const [hand,guard]=i===1?[p.right,p.left]:[p.left,p.right]
    assert.ok(hand.z>.75&&Math.abs(hand.x)<.1&&hand.y>1&&hand.y<1.36)
    assert.ok(guard.z<.4&&guard.y>1.2)
  }
  assert.ok(peaks[2].left.z>peaks[0].left.z+.06)
  assert.ok(pose('punch',.17,{combo:2}).left.x>.12)
  const wind=pose('heavy',.08),hit=pose('heavy',strikePeak(0,true,0))
  assert.ok(wind.left.z<rest.left.z&&hit.left.z>peaks[2].left.z)
  assert.deepEqual(pose('heavy',.26),rest)
})

test('baton arcs across the forward line and resets without a weapon switch',()=>{
  const pose=player(),baton={weapon:1}
  const rest=pose('idle',0,baton)
  for(const heavy of [false,true]){
    const action=heavy?'heavy':'punch',peak=strikePeak(1,heavy,0)
    const lead=pose(action,peak-.05,baton),hit=pose(action,peak,baton),follow=pose(action,peak+.04,baton)
    assert.ok(lead.tip.x<-.4&&follow.tip.x>.5)
    assert.ok(Math.abs(hit.tip.x)<.1&&hit.tip.z>1.3&&hit.tip.y>.75&&hit.tip.y<1.35)
    for(let i=0;i<=26;i++)assert.ok(pose(action,i/100,{...baton,crouch:true}).tip.y>.04)
    assert.deepEqual(pose('idle',0,baton),rest)
  }
})

test('stagger follows world impact direction for different player headings and clears',()=>{
  const pose=player()
  for(const yaw of [0,1.9,Math.PI]){
    const rest=pose('idle',0,{yaw})
    for(const impact of [0,Math.PI/2,Math.PI,-Math.PI/2]){
      const hit=pose('hurt',.08,{yaw,impact,hit:.28})
      const offset=hit.head.sub(rest.head)
      assert.ok(offset.dot(new Vector3(Math.sin(impact),0,Math.cos(impact)))>.12)
      assert.deepEqual(pose('idle',0,{yaw,impact,hit:0}),rest)
    }
  }
})
