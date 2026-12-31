import * as T from 'three'

// Keep the normal atlas at a distance. Re-rasterise only large, facing text
// in the camera frustum. Bound both uploads per frame and resident memory.
export function nearSigns(scene){
  const square=new T.PlaneGeometry(),slots=[],cache=new Map()
  const point=new T.Vector3(),local=new T.Vector3(),inverse=new T.Quaternion(),visible=[]
  let generation=0
  function use(p){
    const {key,w,h,inset,paint}=p.art
    let map=cache.get(key)
    if(!map){
      if(generation)return
      generation++
      const c=document.createElement('canvas')
      const scale=1024/Math.max(w,h)
      c.width=Math.round(scale*w);c.height=Math.round(scale*h)
      const ctx=c.getContext('2d')
      if(!ctx?.scale)return
      ctx.scale(c.width/w,c.height/h)
      paint(ctx)
      map=new T.CanvasTexture(c)
      map.colorSpace=T.SRGBColorSpace
      map.anisotropy=8
      map.offset.set(inset/w,inset/h)
      map.repeat.set(1-2*inset/w,1-2*inset/h)
    }
    cache.delete(key);cache.set(key,map)
    return map
  }
  function start(camera){
    inverse.copy(camera.quaternion).invert()
    visible.length=0;generation=0
  }
  function scan(camera,panels){
    if(!panels||typeof document==='undefined')return
    for(const p of panels){
      if(p.hidden)continue
      const q=point.set(p.x,p.y,p.z).sub(camera.position)
      if(q.x*p.dx+q.z*p.dz>=0||q.lengthSq()>3600)continue
      local.copy(q).applyQuaternion(inverse)
      const depth=-local.z,projection=camera.projectionMatrix.elements
      const extent=Math.max(p.w,p.h)
      if(depth<.04||extent*projection[5]/depth<.27)continue
      // Avoid an upload when only the blank border peeks into the frustum.
      const faceOn=Math.abs(camera.quaternion.x)+Math.abs(camera.quaternion.z)<.001
      if(Math.abs(local.x)>depth/projection[0]+p.w/2||Math.abs(local.y)>depth/projection[5]+(faceOn?p.h*.4:extent*.5))continue
      p.depth=depth/extent
      visible.push(p)
    }
  }
  function finish(){
    visible.sort((a,b)=>a.depth-b.depth)
    let i=0
    for(const p of visible){
      if(i===6)break
      const map=use(p)
      if(!map)continue
      if(!slots[i]){
        const m=new T.Mesh(square,new T.MeshBasicMaterial({map,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}))
        m.name='close-sign'
        scene.add(m);slots.push(m)
      }
      const m=slots[i++]
      m.material.map=map;m.visible=true
      m.position.set(p.x+p.dx*.003,p.y,p.z+p.dz*.003)
      m.rotation.y=p.yaw;m.scale.set(p.w,p.h,1)
    }
    for(;i<slots.length;i++)slots[i].visible=false
    if(cache.size>12){
      const key=cache.keys().next().value
      cache.get(key).dispose();cache.delete(key)
    }
  }
  return {start,scan,finish}
}
export function recordSign(list,x,y,z,w,h,yaw,art){
  list.push({x,y,z,w,h,yaw,art,dx:Math.sin(yaw),dz:Math.cos(yaw)})
}
