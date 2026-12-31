import {blocksConsole} from '../public/world-sectors.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {nearSigns,recordSign} from '../public/near-signs.js'
import {createSigns} from '../public/sign-sheet.js'
import {addressSigns} from '../public/district-atlas.js'
import {explorationArt} from '../public/exploration-art.js'

test('試飛場入口的字面高於兩側柱頂，背板與燈條都在字面後方',()=>{
  const blocks=[],panels=[],capture=(...args)=>blocks.push(args)
  explorationArt({x:1655,z:-1444,id:'bay',label:'北嶺精密設備回收廠',pieces:[]},{
    box:capture,light:capture,detail:capture,round:capture,panel:(...args)=>panels.push(args),arc(){},animate(){},
    shared:{cube:new T.BoxGeometry(),glow:new T.MeshBasicMaterial()},group:new T.Group()
  })
  assert.equal(panels.length,2)
  const [x,y,z,w,h,,yaw]=panels.find(a=>a[5]==='北嶺精密設備回收廠')
  const inspection=panels.find(a=>a[5].startsWith('查驗閘門'))
  assert.ok(inspection[0]>1602.55&&inspection[6]===Math.PI/2)
  assert.equal(yaw,Math.PI)
  assert.equal(x,1616.5)
  const posts=blocks.filter(([u,,v,b,height])=>Math.abs(u-x)<5&&v< -1484&&height>3&&b<1)
  assert.equal(posts.length,4)
  for(const [,cy,,,height] of posts)assert.ok(cy+height/2+.1<y-h/2)
  for(const [u,cy,v,b,height,d] of blocks){
    if(Math.abs(u-x)<(w+b)/2&&Math.abs(cy-y)<(h+height)/2)assert.ok(v-d/2>z)
  }
})

test('近景中文字重新繪製，鏡頭背面和遠景沿用圖集，材質快取與逐幀上傳有上限',t=>{
  const calls=[]
  const ctx={fillText:s=>calls.push(s),fillRect(){},scale(){}}
  const prior=globalThis.document
  t.after(()=>{if(prior)globalThis.document=prior;else delete globalThis.document})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const text='重力試飛場 · 機密區',atlas=createSigns([text])
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1.6,.1,800)
  const detail=nearSigns(scene),rows=[]
  recordSign(rows,0,0,-10,8,1,0,atlas.signs.ink.get(text))
  recordSign(rows,0,0,-10,5,1,0,addressSigns[0])
  recordSign(rows,0,0,-5,10,1,Math.PI,addressSigns[1])
  const frame=()=>{detail.start(camera);detail.scan(camera,rows);detail.finish()}
  calls.length=0
  frame()
  assert.deepEqual(calls,[text])
  const first=scene.children[0].material.map
  assert.equal(first.image.width,1024)
  assert.ok(first.image.height>128)
  assert.equal(first.anisotropy,8)
  frame();frame()
  assert.equal(calls.length,2)
  assert.equal(scene.children[0].material.map,first)
  assert.equal(scene.children.length,2)
  assert.ok(scene.children.every(m=>m.material.depthTest))
  camera.position.z=90
  frame()
  assert.ok(scene.children.every(m=>!m.visible))
  camera.position.z=0
  let disposed=0
  first.addEventListener('dispose',()=>disposed++)
  for(let i=0;i<14;i++){
    rows.length=0
    recordSign(rows,0,0,-6,6,1,0,addressSigns[i])
    frame()
  }
  assert.equal(disposed,1)
})

test('a close B4 or office sign only cuts away between the camera and player',()=>{
  for(const [x,y,z] of [[1572,-65,-1418],[1572,7,-1418],[1586,7,-1437]]){
    const panel={x,y:y+2.02,z:z-1.32,width:3.7}
    const p={x:x-.16,y,z:z-1.96},eye={x:x+.3,y:y+2.6,z:z+2}
    assert.ok(blocksConsole(panel,eye,p))
    assert.ok(!blocksConsole(panel,eye,{...p,z}))
    assert.ok(!blocksConsole(panel,{...eye,z:z-5},p))
    assert.ok(!blocksConsole(panel,eye,{...p,y:y+7}))
    assert.ok(!blocksConsole(panel,{...eye,x:x+5},{...p,x:x+5}))
  }
})
