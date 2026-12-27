import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {firstPersonKit,steeringHands} from '../public/first-person.js'
import {weapons,isGun} from '../public/arsenal.js'
import {fleetSpecs} from '../public/rules.js'
import {heldClip,supportPoint} from '../public/stance.js'
import {oxFur} from '../public/ox-coat.js'

const close=(a,b)=>assert.ok(a.distanceTo(b)<1e-6)
const still={x:0,y:0,z:0,yaw:0,hp:100,weapon:0,action:'idle',speed:0,age:1}

function wrist({hand,forearm}){
  close(new Vector3(0,.5,0).applyMatrix4(forearm.matrixWorld),hand.getWorldPosition(new Vector3()))
  // The final edge of the fur must remain hidden inside the palm's
  // smallest radius for the entire arm extension, even on a tilted grip.
  assert.ok(Math.hypot(.02*forearm.scale.y,.018)<.033)
}

test('The two cloven palms face the weapon or the dashboard and both forelegs share the golden coat',()=>{
  const kit=firstPersonKit(),cab=steeringHands()
  const walking=kit.update(still,0,1/60,1.7)
  const driving=cab.update({...still,kind:'sedan',steer:0})
  for(const [rig,direction] of [[walking,-1],[driving,1]]){
    assert.equal(rig.left.hand.geometry,rig.right.hand.geometry)
    for(const {hand,forearm} of [rig.left,rig.right]){
      assert.equal(hand.material.name,'ox-apricot-hoof')
      assert.equal(forearm.material,oxFur())
      const {position,uv,color}=forearm.geometry.attributes
      assert.equal(uv.count,position.count)
      assert.equal(color.count,position.count)
      assert.ok(uv.getY(0)-uv.getY(uv.count-1)>.94)
      assert.ok(color.array.every(x=>x>=.75&&x<=1))
      const p=hand.geometry.attributes.position,tips=[0,0]
      let cleft=0
      for(let i=0;i<p.count;i++){
        const y=p.getY(i),z=direction*p.getZ(i)
        if(Math.abs(y)<1e-5)cleft=Math.max(cleft,z)
        else tips[+(y>0)]=Math.max(tips[+(y>0)],z)
      }
      assert.ok(cleft>.032&&tips.every(t=>t>cleft+.021))
    }
  }
})

test('Single-player aiming and magazine changes keep both hoof pivots and the wrist seam attached',t=>{
  const kit=firstPersonKit()
  let poses=0,feeds=0
  for(const weapon of weapons.keys())if(isGun(weapon)){
    const span=weapons[weapon].reload
    for(let i=0;i<=60;i++){
      const reload=i>=10&&i<50?span*(50-i)/40:0
      const s={...still,weapon,aim:!reload,action:reload?'reload':'shoot',age:(i%10)/60,reload}
      const {left,right,tool}=kit.update(s,poses++/60,1/60,i%2?.58:16/9)
      kit.scene.updateMatrixWorld()
      const clip=heldClip(s),support=supportPoint(clip)
      close(tool.worldToLocal(left.hand.position.clone()),new Vector3().copy(support))
      close(tool.worldToLocal(right.hand.position.clone()),new Vector3(-.019,-.015,.002))
      wrist(left);wrist(right)
      if(clip.reach>.99)feeds++
    }
  }
  assert.ok(feeds>0)
  t.diagnostic(JSON.stringify({poses,feeds}))
})

test('Land, water and air controls keep the hoof wrists joined through steering and shifting',t=>{
  let poses=0
  for(const kind of Object.keys(fleetSpecs)){
    const kit=steeringHands()
    for(let i=0;i<=20;i++){
      const v={...still,kind,yaw:.6,speed:15,steer:i*.1-1,gearIndex:i<4?2:3}
      const {left,right}=kit.update(v,i/40)
      kit.root.updateMatrixWorld(true)
      wrist(left);wrist(right)
      poses++
    }
  }
  t.diagnostic(JSON.stringify({vehicles:Object.keys(fleetSpecs).length,poses}))
})
