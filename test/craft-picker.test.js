import test from 'node:test'
import assert from 'node:assert/strict'
import {bindings,migrateKeys,keyVersion,keyHint,remap,resolveKey} from '../public/controls.js'
import {callSector} from '../public/summon-ui.js'

test('v1 overrides retain physical shortcuts by meaning and migrate just once',()=>{
  assert.equal(bindings.KeyP,'地圖')
  assert.equal(bindings.KeyY,'切換人稱')
  assert.equal(bindings.KeyM,'特殊載具召喚')
  assert.deepEqual(migrateKeys({}),{})
  assert.deepEqual(migrateKeys({KeyP:'KeyP',KeyM:'KeyM'}),{})
  const old={KeyP:'KeyE',KeyE:'KeyP',KeyM:'KeyW',KeyW:'KeyM',KeyG:'KeyY'}
  const keys=migrateKeys(old)
  assert.deepEqual(keys,{KeyY:'KeyE',KeyE:'KeyP',KeyP:'KeyW',KeyW:'KeyM',KeyG:'KeyY',KeyM:'KeyG'})
  assert.equal(keyHint(keys,'P 地圖　M 召喚　Y 切換人稱'),'W 地圖　G 召喚　E 切換人稱')
  assert.deepEqual(migrateKeys(keys,keyVersion),keys)
  for(const name of Object.keys(bindings))assert.equal(resolveKey(keys,keys[name]??name),name)
  assert.equal(resolveKey(migrateKeys({KeyP:'KeyM',KeyM:'KeyP'}),'KeyM'),'KeyY')
  assert.equal(resolveKey(migrateKeys({KeyJ:'KeyY'}),'KeyY'),'KeyJ')
})

test('all old single swaps including Y and malformed settings yield one physical key per action',()=>{
  const names=Object.keys(bindings)
  function check(config){
    const keys=migrateKeys(config)
    assert.equal(new Set(names.map(name=>keys[name]??name)).size,names.length)
    assert.deepEqual(migrateKeys(keys,keyVersion),keys)
    for(const name of names)assert.equal(resolveKey(keys,keys[name]??name),name)
    return keys
  }
  for(const bad of [null,'oops',[],{KeyW:2,KeyE:'Escape',KeyP:'Tab',Bad:'KeyP',KeyT:['KeyR']},
    {KeyP:'KeyX',KeyM:'KeyX',KeyY:'KeyM',KeyC:'Digit2'}])check(bad)
  const oldNames={KeyC:'ControlLeft',KeyV:'AltLeft',Backquote:'KeyC',Semicolon:'KeyV'}
  const old=names.filter(k=>k!=='KeyY').map(k=>oldNames[k]??k)
  const meaning=name=>({KeyP:'KeyY',KeyM:'KeyP',ControlLeft:'KeyC',AltLeft:'KeyV',KeyC:'Backquote',KeyV:'Semicolon'})[name]??name
  for(const action of old)for(const physical of [...old,'KeyY','Minus','Semicolon','Backquote']){
    if(action===physical)continue
    const custom={[action]:physical}
    if(old.includes(physical))custom[physical]=action
    const keys=check(custom)
    for(const [name,key] of Object.entries(custom))
      assert.equal(resolveKey(keys,key),['ControlLeft','AltLeft'].includes(key)?null:meaning(name))
  }
  const keys={}
  assert.ok(remap(keys,'KeyM','Home'))
  assert.equal(keyHint(keys,'M 召喚　Home 回正'),'Home 召喚　M 回正')
  assert.deepEqual(migrateKeys(keys,keyVersion),keys)
})

test('selector follows clockwise cardinal directions with a central cancellation area',()=>{
  const r=240
  for(const [x,y,i] of [[0,-130,0],[130,1,1],[0,130,2],[-130,-2,3],[0,-90,-1],[98,0,-1],[99,0,1],[1,1,-1],[50,-10,-1],[NaN,1,-1]])
    assert.equal(callSector(x,y,r),i)
})
