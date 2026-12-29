import {trailerPose} from './utility-kinematics.js'
import * as T from 'three'
import {roadSpecs as vehicleStats} from './rules.js'

// Dedicated rear lens, reflected horizontally on the final screen.
// Its frustum is included during actor selection, even at a full stop.
export function rearMirror(options={}){
  const camera=new T.PerspectiveCamera(26,4.6,.035,330)
  const frustum=new T.Frustum(),matrix=new T.Matrix4()
  const layer=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const plane=new T.PlaneGeometry(2,2),material=new T.MeshBasicMaterial()
  const image=new T.Mesh(plane,material)
  const frame=new T.Mesh(plane,new T.MeshBasicMaterial({color:0x151925}))
  const px=new T.Vector2()
  image.position.z=-.5;frame.position.z=-.6
  layer.add(frame,image)
  let target,visible=false,lastWidth,lastHeight,lastEconomy
  function update(v,driver){
    visible=!!(driver&&v&&v.kind!=='bike'&&!vehicleStats[v.kind]?.bike&&v.hp&&!v.roll)
    if(!visible)return false
    const spec=vehicleStats[v.kind]
    const towed=v.kind==='semi'&&!v.mode,base=towed?trailerPose(v):v
    const offset=towed?spec.trailer.d*.5+.16:spec.d*.5+.09
    camera.rotation.set(towed?-.22:-.142,base.yaw,0,'YXZ')
    camera.position.set(base.x-Math.sin(base.yaw)*offset,base.y+(towed?2.86:spec.belt+.25),base.z-Math.cos(base.yaw)*offset)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    return true
  }
  function size(renderer){
    renderer.getDrawingBufferSize(px)
    const economy=options.quality==='ultraLow'
    if(target&&px.x===lastWidth&&px.y===lastHeight&&lastEconomy===economy)return
    if(lastEconomy!==economy)reset()
    lastEconomy=economy
    lastWidth=px.x;lastHeight=px.y
    const w=Math.max(1,Math.round(Math.min(px.x*.239,px.y*.45))),h=Math.max(1,Math.round(w/4.6))
    if(!target){
      target=new T.WebGLRenderTarget(w,h,{samples:economy?0:2})
      target.texture.repeat.x=-1;target.texture.offset.x=1
      material.map=target.texture
      material.needsUpdate=true
    }
    if(target.width!==w||target.height!==h)target.setSize(w,h)
    image.scale.set(w/px.x,h/px.y,1)
    frame.scale.set((w+7)/px.x,(h+7)/px.y,1)
    frame.position.y=image.position.y=.945-h/px.y
  }
  function prepare(renderer,scene){
    // Offscreen city shaders use linear light. Compile their variants while
    // preparing the lobby and compile the display quad in the screen pass.
    size(renderer)
    const prev=renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    try{
      const city=renderer.compileAsync(scene,camera)
      renderer.setRenderTarget(prev)
      return Promise.all([city,renderer.compileAsync(layer,ortho)])
    }finally{renderer.setRenderTarget(prev)}
  }
  function capture(renderer,scene){
    if(!visible)return
    size(renderer)
    const prev=renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    try{renderer.render(scene,camera)}
    finally{renderer.setRenderTarget(prev)}
  }
  function draw(renderer){
    if(!visible)return
    const clear=renderer.autoClear
    renderer.autoClear=false
    try{renderer.clearDepth();renderer.render(layer,ortho)}
    finally{renderer.autoClear=clear}
  }
  function reset(){
    target?.dispose()
    target=null;material.map=null
  }
  return {update,prepare,capture,draw,frustum,camera,reset}
}
