// Keep a clear optical path through the local avatar in tight spaces.
// Never attach these materials to a wall, a target, or a remote player.
export const clearRadius=.024,featherRadius=.068
export function selfView(canvas){
  const source=new WeakMap(),localVariants=new WeakMap(),apertures=new WeakMap()
  let variants=localVariants
  const visibility={value:1}
  const screen={value:{x:canvas.width,y:canvas.height}}
  function fade(base){
    if(variants.has(base))return variants.get(base)
    const local=base.clone()
    // Preserve depth, blend mode and render queue. Coverage dithering only
    // removes fragments inside the feather, even on opaque fur and paint.
    const cache=variants,opacity=cache===localVariants?visibility:{value:1}
    const prior=base.onBeforeCompile
    local.customProgramCacheKey=()=> 'local-sight-v2:'+base.customProgramCacheKey()
    local.onBeforeCompile=(shader,renderer)=>{
      prior.call(local,shader,renderer)
      shader.uniforms.sightSize=screen
      shader.uniforms.localVisibility=opacity
      shader.fragmentShader='uniform float localVisibility; uniform vec2 sightSize;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float radius=length(gl_FragCoord.xy - sightSize*.5)/sightSize.y;
        if(radius<=${clearRadius}) discard;
        if(radius<${featherRadius} || localVisibility<1.){
          float reveal=smoothstep(.18,.86,localVisibility);
          float bottom=1.-smoothstep(.15,.47,gl_FragCoord.y/sightSize.y);
          float coverage=mix(bottom,1.,reveal)*localVisibility*smoothstep(${clearRadius},${featherRadius},radius);
          if(coverage<=0. || fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>coverage) discard;
        }
        #include <opaque_fragment>`)
    }
    base.addEventListener('dispose',function release(){
      base.removeEventListener('dispose',release)
      cache.delete(base)
      local.dispose()
    })
    source.set(local,base)
    variants.set(base,local)
    return local
  }
  function choose(material,active){
    if(!material)return material
    if(Array.isArray(material)){
      material=source.get(material)??material
      if(!active)return material
      if(!variants.has(material)){
        const local=material.map(m=>choose(m,true))
        source.set(local,material);variants.set(material,local)
      }
      return variants.get(material)
    }
    const base=source.get(material)??material
    return active?fade(base):base
  }
  function apply(model,active,local=true){
    variants=local?localVariants:apertures
    if(!active&&!model.userData.localSight)return
    screen.value.x=canvas.width
    screen.value.y=canvas.height
    model.userData.localSight=active
    model.traverse(child=>{
      if(!child.isMesh)return
      const next=choose(child.material,active)
      if(child.material!==next)child.material=next
    })
  }
  apply.coverage=value=>{visibility.value=value}
  return apply
}
