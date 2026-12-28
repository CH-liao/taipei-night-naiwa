// Keep a clear optical path through the local avatar in tight spaces.
// Never attach these materials to a wall, a target, or a remote player.
export const clearRadius=.024,featherRadius=.068
export function selfView(canvas){
  const source=new WeakMap(),variants=new WeakMap()
  const screen={value:{x:canvas.width,y:canvas.height}}
  function fade(base){
    if(variants.has(base))return variants.get(base)
    const local=base.clone()
    // Preserve depth, blend mode and render queue. Coverage dithering only
    // removes fragments inside the feather, even on opaque fur and paint.
    const prior=base.onBeforeCompile
    local.customProgramCacheKey=()=> 'local-sight-v2:'+base.customProgramCacheKey()
    local.onBeforeCompile=(shader,renderer)=>{
      prior.call(local,shader,renderer)
      shader.uniforms.sightSize=screen
      shader.fragmentShader='uniform vec2 sightSize;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float radius=length(gl_FragCoord.xy - sightSize*.5)/sightSize.y;
        if(radius<=${clearRadius}) discard;
        if(radius<${featherRadius}){
          float coverage=smoothstep(${clearRadius},${featherRadius},radius);
          if(fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>coverage) discard;
        }
        #include <opaque_fragment>`)
    }
    base.addEventListener('dispose',function release(){
      base.removeEventListener('dispose',release)
      variants.delete(base)
      local.dispose()
    })
    source.set(local,base)
    variants.set(base,local)
    return local
  }
  function choose(material,active){
    if(!material)return material
    if(Array.isArray(material)){
      if(!active)return source.get(material)??material
      if(source.has(material))return material
      if(!variants.has(material)){
        const local=material.map(m=>choose(m,true))
        source.set(local,material);variants.set(material,local)
      }
      return variants.get(material)
    }
    const base=source.get(material)??material
    return active?fade(base):base
  }
  function apply(model,active){
    if(!active&&!model.userData.localSight)return
    screen.value.x=canvas.width
    screen.value.y=canvas.height
    model.userData.localSight=active
    model.traverse(child=>{
      if(!child.isMesh)return
      child.material=choose(child.material,active)
    })
  }
  return apply
}
