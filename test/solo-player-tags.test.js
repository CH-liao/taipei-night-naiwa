import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,AdditiveBlending} from 'three'
import {makeCraft,buildCraft} from '../public/craft.js'
import {projectPlayer,placeName,playerTags} from '../public/player-tags.js'

const me={id:'viewer',hp:100},p={id:'target',name:'試駕',hp:100,x:300,y:0,z:-940}
const empty=new Map()
function lens(x,y,z,goal=p){
  const c=new PerspectiveCamera(55,1,.035,330)
  c.position.set(x,y,z)
  c.lookAt(goal.x,goal.y+1.65,goal.z)
  c.updateMatrixWorld()
  return c
}
test('names project beyond model clipping planes and at flight ceiling, without exposing offscreen or inactive actors',()=>{
  for(const camera of [lens(300,500,-940),lens(700,2,-940),lens(300,500,-550)]){
    const tag=projectPlayer(camera,me,p,empty,empty,empty)
    assert.ok(tag.metres>330&&Math.abs(tag.x-.5)<.001&&Math.abs(tag.y-.5)<.001)
    for(const patch of [{hp:0},{role:'local'},{id:me.id}]){
      assert.ok(!projectPlayer(camera,me,{...p,...patch},empty,empty,empty))
    }
    camera.rotateY(Math.PI);camera.updateMatrixWorld()
    assert.ok(!projectPlayer(camera,me,p,empty,empty,empty))
  }
  assert.ok(!projectPlayer(lens(1000,2,-940),me,p,empty,empty,empty))
})
test('building, smoke and vehicle cover still hide names, while a seat anchors the passenger',()=>{
  const behind={...p,x:23,z:-14}
  assert.ok(!projectPlayer(lens(16,1.6,-14,behind),me,behind,empty,empty,empty))
  const c=lens(450,1.65,-940)
  assert.equal(projectPlayer(c,me,p,empty,empty,empty).metres,150)
  const smoke=new Map([['s',{kind:'smoke',x:380,y:.5,z:-940,fuse:4}]])
  assert.ok(!projectPlayer(c,me,p,empty,empty,smoke))
  const tank={kind:'tank',id:'v',x:370,y:0,z:-940,yaw:0}
  const cars=new Map([['v',tank]])
  assert.ok(!projectPlayer(c,me,p,cars,empty,empty))
  const tag=projectPlayer(c,me,{...p,vehicle:'v',seat:0},cars,empty,empty)
  assert.ok(tag&&Math.abs(tag.metres-80)<2)
})
test('eight coincident rider names stay separated without moving the pointer',()=>{
  for(const y of [.08,.5,.96]){
    const stack=[]
    for(let i=0;i<8;i++){
      const placed=placeName({x:.5,y},540,668,stack)
      assert.ok(placed.bottom>20&&placed.bottom<668)
      assert.equal(placed.y,Math.round(y*668))
    }
    assert.equal(new Set(stack.map(a=>a.bottom)).size,8)
  }
})
test('only online names render, text stays literal, team and protection status clear on exit',()=>{
  const make=()=>({style:{},classList:{toggle(){}},append(...children){this.children=children},remove(){this.removed=true}})
  globalThis.document={createElement:make}
  try{
    const hud=make(),update=playerTags(hud),c=lens(450,1.65,-940)
    const remote={...p,name:'<b>測試</b>',protect:1,team:2}
    const players=new Map([[p.id,remote]])
    const draw=online=>update(c,me,players,empty,empty,empty,online,540,668)
    draw([])
    assert.equal(hud.children,undefined)
    draw([p.id])
    const [tag]=hud.children
    assert.equal(tag.children[0].textContent,remote.name)
    assert.equal(tag.children[1].textContent,'保護中')
    remote.protect=0
    draw([p.id])
    assert.equal(tag.children[1].textContent,'150 m')
    draw([])
    assert.ok(tag.hidden)
    update()
    assert.ok(tag.removed)
  }finally{delete globalThis.document}
})
test('UFO flight corona shares geometry, brightens at speed, turns off after landing and destruction',()=>{
  const model=buildCraft('ufo')
  const u=makeCraft('ufo',0,model),other=makeCraft('ufo',1,model)
  const field=u.getObjectByName('driveField'),second=other.getObjectByName('driveField')
  assert.ok(!field.visible&&!second.visible)
  assert.equal(field.geometry,second.geometry)
  assert.notEqual(field.material,second.material)
  assert.equal(field.material.blending,AdditiveBlending)
  assert.ok(field.material.depthTest&&!field.material.depthWrite)
  const update=patch=>u.userData.update({kind:'ufo',hp:255,speed:0,grounded:false,...patch},1,.033)
  update({})
  assert.ok(field.visible&&!second.visible)
  const idle=field.material.opacity
  update({speed:28})
  assert.ok(field.material.opacity>idle)
  update({grounded:true})
  assert.ok(!field.visible)
  update({hp:0,destroyed:true})
  assert.ok(!field.visible)
  u.userData.dispose();other.userData.dispose()
})

test('air-to-ground tags acquire early without extending ground or air-to-air range',()=>{
  const c=lens(1080,250,-940),pilot={...me,vehicle:'f'}
  const aircraft=new Map([['f',{kind:'jet',id:'f',grounded:false}]])
  assert.ok(projectPlayer(c,pilot,p,empty,aircraft,empty).metres>800)
  assert.ok(!projectPlayer(c,pilot,{...p,parachute:true},empty,aircraft,empty))
  assert.ok(!projectPlayer(lens(1490,300,-940),pilot,p,empty,aircraft,empty))
  aircraft.get('f').grounded=true
  assert.ok(!projectPlayer(c,pilot,p,empty,aircraft,empty))
})
