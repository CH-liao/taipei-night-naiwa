import * as T from 'three'

// Grade the finished colour buffer, keeping the scene's depth intact.
// Only living actors redraw into it. Walls, cars and terrain still win
// the depth test, including when only part of a player is exposed.
export function thermalLens(){
  const size=new T.Vector2(),lens=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const cold=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms:{frame:{value:null}},
    vertexShader:`varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D frame;
      varying vec2 coord;
      void main(){
        float l=dot(texture2D(frame,coord).rgb,vec3(.24,.66,.10));
        vec3 sky=mix(vec3(.025,.035,.11),vec3(.21,.40,.63),smoothstep(.01,.9,l));
        gl_FragColor=vec4(sky,1.);
      }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),cold)
  quad.frustumCulled=false
  const heat=new T.MeshNormalMaterial({depthWrite:false})
  heat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/,`
      float facing=clamp(abs(normal.z),0.,1.);
      vec3 hot=mix(vec3(1.,.19,.03),vec3(1.,.85,.14),smoothstep(.05,.62,facing));
      gl_FragColor=vec4(mix(hot,vec3(1.,1.,.84),smoothstep(.64,1.,facing)),1.);
    }`)
  }
  const layer=29,selected=[]
  function select(obj){
    if(obj.isMesh&&!obj.layers.isEnabled(layer)){
      obj.layers.enable(layer)
      selected.push(obj)
    }
  }
  return (renderer,scene,camera,actors)=>{
    renderer.getDrawingBufferSize(size)
    const frame=cold.uniforms.frame
    if(frame.value?.image.width!==size.x||frame.value.image.height!==size.y){
      frame.value?.dispose()
      frame.value=new T.FramebufferTexture(size.x,size.y)
    }
    renderer.copyFramebufferToTexture(frame.value)
    const {background,overrideMaterial}=scene,mask=camera.layers.mask,clear=renderer.autoClear
    try{
      renderer.autoClear=false
      renderer.render(quad,lens)
      if(!actors.length)return
      for(const actor of actors)actor.traverseVisible(select)
      camera.layers.set(layer)
      scene.background=null
      scene.overrideMaterial=heat
      renderer.render(scene,camera)
    }finally{
      for(const obj of selected)obj.layers.disable(layer)
      selected.length=0
      camera.layers.mask=mask
      scene.overrideMaterial=overrideMaterial
      scene.background=background
      renderer.autoClear=clear
    }
  }
}
