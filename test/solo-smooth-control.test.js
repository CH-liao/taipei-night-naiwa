import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector2} from 'three'
import {rearMirror} from '../public/mirror.js'
import {actorRange,qualityName,ultraRatio,loadControl,freshOptions} from '../public/quality.js'
import {projectileTrails} from '../public/projectile-trails.js'

function meter(){
  let ms=0
  const control=loadControl()
  control.sample(0,'ultraLow',false,true,true)
  return function run(seconds,delta=40,aim=false,large=true,quality='ultraLow',active=true){
    const until=ms+seconds*1000
    while(ms<until)control.sample(ms+=delta,quality,aim,active,large)
    return control.level
  }
}
test('require sustained slow presentation, reduce decor first and restore after stable headroom',()=>{
  const run=meter()
  assert.equal(run(2.7),0)
  assert.equal(run(1),1)
  assert.equal(run(5),1)
  assert.equal(run(1),2)
  assert.equal(run(6,20),2)
  assert.equal(run(4,20),1)
  assert.equal(run(9,20),0)
})
test('CPU-limited, small, aiming, inactive, and non-opted-in views never chase resolution',()=>{
  const cpu=meter()
  assert.equal(cpu(10),2)
  assert.equal(cpu(6),1)
  assert.equal(cpu(21),1)
  assert.equal(meter()(24,40,true),0)
  assert.equal(meter()(30,40,false,false),1)
  const aiming=meter()
  assert.equal(aiming(10),2)
  assert.equal(aiming(10,20,true),2)
  assert.equal(aiming(1,20,true,true,'ultraLow',false),0)
  for(const q of ['low','mid','high','unknown'])assert.equal(meter()(24,40,false,true,q),0)
})
test('ratio and settings never leak an old profile choice into a new play session',()=>{
  const old={volume:11,quality:'high',keys:{KeyW:'KeyC'},firstPerson:true}
  assert.deepEqual(freshOptions(old),{volume:11,keys:old.keys,firstPerson:true})
  assert.equal(old.quality,'high')
  for(const v of ['test',NaN,'__proto__','constructor',undefined])assert.equal(qualityName(v),'mid')
  for(const [w,h,p,x,y] of [[1920,1080,0,1056,594],[1920,1080,2,960,540],[1280,720,0,704,396]]){
    const ratio=ultraRatio(w,h,p)
    assert.deepEqual([Math.floor(w*ratio),Math.floor(h*ratio)],[x,y])
  }
  assert.equal(ultraRatio(800,450,2),.69)
})
test('short weapon never removes a distant incoming projectile, shooter or occupied hull',()=>{
  for(const limit of [45,84,216]){
    for(const actor of [{kind:'bolt'},{kind:'rocket'},{weapon:22},{web:true},{bomb:true}]){
      assert.equal(actorRange('projectiles',actor,false,limit,330),330)
    }
    for(const group of ['players','vehicles','craft','npcs']){
      assert.equal(actorRange(group,{action:'shoot'},group==='vehicles'||group==='craft',limit,330),270)
    }
    assert.equal(actorRange('items',{},false,limit,330),limit)
    assert.equal(actorRange('craft',{},false,limit,330),Math.max(178,limit))
  }
})
test('the rear mirror stays live every frame and releases the old multisample target on changes',()=>{
  const options={quality:'low'},mirror=rearMirror(options)
  const targets=[],seen=[]
  const renderer={
    getDrawingBufferSize(p){return p.copy(new Vector2(704,396))},
    setRenderTarget(t){if(t)targets.push(t)},getRenderTarget(){return null},
    render(scene,lens){seen.push(lens)}
  }
  const v={kind:'sedan',x:0,y:0,z:0,hp:100,yaw:0}
  assert.ok(mirror.update(v,true))
  mirror.capture(renderer,{})
  let disposed=0
  targets[0].addEventListener('dispose',()=>disposed++)
  options.quality='ultraLow'
  for(let i=0;i<4;i++){
    v.z++
    mirror.update(v,true)
    mirror.capture(renderer,{})
  }
  assert.equal(disposed,1)
  assert.equal(seen.length,5)
  assert.ok(seen.every(c=>c===mirror.camera))
  assert.deepEqual(targets.map(t=>t.samples),[2,0,0,0,0])
  assert.equal(new Set(targets).size,2)
  options.quality='high'
  mirror.capture(renderer,{})
  assert.equal(targets.at(-1).samples,2)
  mirror.reset()
})
test('projectile paths remain continuous at low frame rates, with no extra lifetime or reveal',()=>{
  const source=new Map([['a',{x:0,y:10,z:1,kind:'bolt'}]])
  const runs=['low','ultraLow','mid','high'].map(quality=>projectileTrails({quality}))
  for(let i=0;i<7;i++){
    source.get('a').x=i*9
    for(const r of runs)r.update(.065,source)
    for(const r of runs.slice(1)){
      assert.equal(r.mesh.count,runs[0].mesh.count)
      assert.deepEqual(r.mesh.instanceMatrix.array.subarray(0,r.mesh.count*16),runs[0].mesh.instanceMatrix.array.subarray(0,r.mesh.count*16))
    }
  }
  assert.ok(runs[0].mesh.count>0)
  assert.ok(runs[1].mesh.material.uniforms.minWidth.value>runs[0].mesh.material.uniforms.minWidth.value)
  for(const r of runs){
    r.update(.7,source)
    assert.equal(r.mesh.visible,false)
  }
})
