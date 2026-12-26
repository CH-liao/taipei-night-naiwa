import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {tracks} from '../public/tracks.js'
import {autoFullscreen} from '../public/fullscreen.js'
import {poseTrack} from '../public/camera.js'

test('fullscreen waits for the resized surface, releases on Esc, never blocks reconnect',async()=>{
  for(const outcome of ['resize','exit','reject','hang']){
    const win=new EventTarget(),page=new EventTarget(),queue=new Map()
    let count=0,requests=0,joined=false
    win.requestAnimationFrame=cb=>{queue.set(++count,cb);return count}
    win.cancelAnimationFrame=id=>queue.delete(id)
    page.defaultView=win
    page.documentElement={requestFullscreen(){
      requests++
      if(outcome==='hang')return new Promise(()=>{})
      if(outcome==='reject')return Promise.reject(Error('refused'))
      page.fullscreenElement=this
      return Promise.resolve()
    }}
    const join=autoFullscreen(page)
    const first=join().then(()=>{joined=true})
    await join()
    assert.equal(requests,1)
    if(outcome==='exit'||outcome==='resize'){
      assert.ok(!joined)
      win.dispatchEvent(new Event('resize'))
      win.dispatchEvent(new Event('resize'))
      assert.equal(queue.size,1)
      if(outcome==='resize'){
        queue.get(count)()
        assert.ok(!joined)
        queue.get(count)()
      }else{
        page.fullscreenElement=null
        page.dispatchEvent(new Event('fullscreenchange'))
        assert.equal(queue.size,0)
      }
    }
    await first
    assert.ok(joined)
    const before=count
    win.dispatchEvent(new Event('resize'))
    assert.equal(count,before)
  }
})

test('skidding, steering and brake interpolation use the same snapshot pair as the body',()=>{
  const display=poseTrack(),v={id:'v1',seats:[],speed:9,yaw:0,x:0,y:0,z:0,kind:'sport',hp:180}
  const cars=new Map([[v.id,v]])
  display(cars,0,{received:0,tick:0})
  Object.assign(v,{steer:1,slip:1,braking:1,accel:-3,lateral:2,z:.6})
  const a=display(cars,.1,{received:1000/15,tick:2}).get(v.id)
  for(const field of ['steer','slip','braking','accel','lateral','z'])assert.ok(Math.abs(a[field]-v[field]*.5)<1e-6)
})

test('tyres leave paired, bounded traces, never connect a teleport and clear between rooms',()=>{
  const parent=new Group(),update=tracks(parent,null),[marks,cloud]=parent.children
  const v={id:'v1',kind:'sport',hp:120,x:0,y:0,z:0,speed:14,slip:0,yaw:0}
  const cars=new Map([[v.id,v]])
  update(cars,0)
  v.slip=.8
  update(cars,.1)
  v.z=.5
  update(cars,.15)
  assert.equal(marks.count,2)
  assert.equal(cloud.visible,true)
  v.z=-80
  update(cars,.16)
  assert.equal(marks.count,2)
  for(let n=1;n<600;n++){v.z+=.21;update(cars,.16+n/60)}
  assert.equal(marks.count,1024)
  cars.clear()
  update(cars,11)
  assert.equal(cloud.visible,false)
  update()
  assert.equal(marks.count,0)
})
