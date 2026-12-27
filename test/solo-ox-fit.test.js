import test from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import {Matrix4,PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three'
import {followCamera} from '../public/camera.js'
import {selfView} from '../public/self-view.js'
import {person} from '../public/people.js'
import {isGun,weapons} from '../public/arsenal.js'
import {oxFur} from '../public/ox-coat.js'
import {warmOxHead} from '../public/ox-head.js'
import {warmOxBody} from '../public/ox-body.js'

test('equipped ox follows the centre lens at four zooms, both shoulders and interrupted transitions',t=>{
  const center=new Vector2(),ray=new Raycaster(),projected=new Vector3(),cars=new Map()
  const s={id:'p1',x:0,z:127,yaw:Math.PI,pitch:-.09,hp:100,armor:100,helmet:50,weapon:3,holster:12,sling:17,speed:0}
  const m=person(s),shared=person(s),coat=shared.getObjectByName('ox-coat').material
  let frames=0,hide=0,masked=0,maxPx=0
  for(const distance of [.65,.8,1,1.4])for(const fov of [50,60,85])for(const shoulder of [-1,1])for(const hz of [15,60]){
    const [width,height]=hz===15?[1918,1198]:[1825,1066],dt=1/hz
    const camera=new PerspectiveCamera(fov,width/height,.035,330),follow=followCamera(camera)
    const v={yaw:s.yaw,pitch:s.pitch,settings:{distance,fov,shoulder}}
    const clear=selfView({width,height})
    for(let i=0;i<hz*2;i++){
      const at=i*dt,jump=at-.3
      s.aim=v.aim=at>.24&&at<.33||at>.69&&at<1.29
      s.airborne=jump>0&&jump<6.5/9.5
      s.y=s.airborne?6.5*jump-9.5*jump*jump:0
      s.vy=s.airborne?6.5-19*jump:0
      s.crouch=at>1.31&&at<1.65
      s.age=at%.15;s.action=at>.13&&at<1.58?'shoot':'idle'
      m.position.copy(s);m.rotation.y=s.yaw;m.userData.update(s,at,dt);m.updateMatrixWorld(true)
      const rig=follow(s,s,v,cars,dt)
      clear(m,!rig.hideSelf)
      camera.fov=rig.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
      ray.setFromCamera(center,camera)
      ray.ray.at(30,projected).project(camera)
      maxPx=Math.max(maxPx,Math.abs(projected.x)*width*.5,Math.abs(projected.y)*height*.5)
      frames++
      if(rig.hideSelf){hide++;continue}
      const hit=ray.intersectObject(m,true).find(h=>{
        for(let o=h.object;o;o=o.parent)if(!o.visible)return false
        return true
      })
      if(hit){
        masked++
        const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'}
        hit.object.material.onBeforeCompile(shader)
        assert.match(shader.fragmentShader,/if\(radius<=0\.024\) discard/)
        assert.deepEqual(shader.uniforms.sightSize.value,{x:width,y:height})
      }
    }
    clear(m,false)
    assert.equal(m.getObjectByName('ox-coat').material,coat)
    assert.equal(shared.getObjectByName('ox-coat').material,coat)
  }
  t.diagnostic(JSON.stringify({frames,hide,masked,maxPx}))
  assert.equal(frames,3600)
  assert.ok(maxPx<.001)
  m.userData.dispose();shared.userData.dispose()
})

test('the background comb, synchronous coat and failed worker produce the same 2K pigment',async t=>{
  const saved=globalThis.Worker,reader=URL.createObjectURL
  let bytes,terminated=0,ran=false
  try{
    // Node accepts module blobs through resolveObjectURL, not its Worker constructor.
    URL.createObjectURL=blob=>{bytes=blob.text();return reader(blob)}
    globalThis.Worker=class{
      constructor(){
        bytes.then(source=>{
          this.job=new Worker("const {parentPort}=require('node:worker_threads');const postMessage=(a,t)=>parentPort.postMessage(a,t);"+source,{eval:true})
          this.job.once('message',data=>{ran=true;this.onmessage({data})})
          this.job.once('error',e=>this.onerror({preventDefault(){t.diagnostic(e.message)}}))
        })
      }
      terminate(){terminated++;this.job.terminate()}
    }
    const remote=await import('../public/ox-coat.js?thread')
    const pending=remote.prepareNap()
    assert.equal(remote.prepareNap(),pending)
    await pending
    assert.ok(ran)
    assert.equal(terminated,1)
    const pixels=oxFur().map.image.data
    assert.equal(pixels.length,2048*2048*4)
    assert.deepEqual(remote.oxFur().map.image.data,pixels)
    globalThis.Worker=class{constructor(){throw Error('worker unavailable')}}
    const local=await import('../public/ox-coat.js?fallback')
    await local.prepareNap()
    assert.deepEqual(local.oxFur().map.image.data,pixels)
  }finally{
    URL.createObjectURL=reader
    if(saved)globalThis.Worker=saved
    else delete globalThis.Worker
  }
})

test('limbs keep independent bones, shared meshes and release the four bone textures on exit',t=>{
  const chunks=[]
  for(const gen of [warmOxHead(),warmOxBody()]){
    let step
    do{
      const start=performance.now()
      step=gen.next()
      chunks.push(+(performance.now()-start).toFixed(3))
    }while(!step.done)
  }
  const a=person({id:'p1',look:0}),b=person({id:'p2',look:0})
  const skins=m=>{const result=[];m.traverse(x=>{if(x.isSkinnedMesh)result.push(x)});return result}
  const legs=skins(a),other=skins(b)
  assert.equal(legs.length,4)
  let disposed=0
  for(const [i,m] of legs.entries()){
    const bone=m.skeleton
    assert.equal(m.geometry,other[i].geometry)
    assert.notEqual(bone,other[i].skeleton)
    assert.equal(m.material,oxFur())
    bone.computeBoneTexture()
    bone.boneTexture.addEventListener('dispose',()=>disposed++)
  }
  a.userData.dispose()
  a.userData.dispose()
  assert.equal(disposed,4)
  assert.ok(legs.every(m=>m.skeleton.boneTexture===null))
  t.diagnostic(JSON.stringify({geometryStepsMs:chunks,disposed}))
})

test('raised barrels clear the cheek and muzzle across 59 pitch angles and both aim states',t=>{
  const p=new Vector3(),q=new Matrix4(),inverse=new Matrix4()
  let frames=0,vertices=0,min=Infinity
  for(const weapon of [...weapons.keys()].filter(isGun)){
    const s={id:'p1',hp:100,x:0,y:0,z:0,yaw:0,pitch:0,speed:0,weapon,age:1,action:'idle'},m=person(s)
    for(const aim of [false,true])for(let i=-29;i<=29;i++){
      Object.assign(s,{aim,pitch:i*.05})
      for(let j=0;j<16;j++)m.userData.update(s,j/60,1/60)
      m.updateMatrixWorld(true)
      inverse.copy(m.getObjectByName('ox-face').matrixWorld).invert()
      m.getObjectByName('held').traverseVisible(child=>{
        if(!child.isMesh)return
        q.multiplyMatrices(inverse,child.matrixWorld)
        const xyz=child.geometry.attributes.position
        for(let j=0;j<xyz.count;j++){
          const {x,y,z}=p.fromBufferAttribute(xyz,j).applyMatrix4(q)
          // Two conservative local ellipsoids for the snout and the skull.
          // These probes do not replace per-triangle, in-motion inspection.
          const snout=(x/.133)**2+((y+.143)/.09)**2+((z-.205)/.094)**2
          const skull=(x/.225)**2+(y/.206)**2+(z/.185)**2
          min=Math.min(min,snout,skull)
          vertices++
        }
      })
      assert.ok(min>=1,'held tool '+weapon+' pitch '+s.pitch+' aim '+aim)
      frames++
    }
  }
  t.diagnostic(JSON.stringify({frames,vertices,minNormalizedDistance:Math.sqrt(min)}))
})
